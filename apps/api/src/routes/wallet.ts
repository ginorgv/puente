import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db';
import { env } from '../env';
import { requireUser } from '../auth';
import { applyLedger } from '../ledger';
import { payments } from '../payments';
import { HttpError } from '../errors';

export async function walletRoutes(app: FastifyInstance): Promise<void> {
  app.get('/wallet', { preHandler: requireUser }, async (request) => {
    const userId = request.user.sub;
    await prisma.wallet.upsert({ where: { userId }, update: {}, create: { userId } });
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId } });

    const [products, entries, orders, payouts] = await Promise.all([
      prisma.product.findMany({ where: { active: true }, orderBy: { priceCents: 'asc' } }),
      prisma.ledgerEntry.findMany({ where: { walletId: wallet.id }, orderBy: { createdAt: 'desc' }, take: 30 }),
      prisma.order.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 20, include: { product: true } }),
      prisma.payout.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 10 }),
    ]);

    return { wallet, products, entries, orders, payouts, provider: payments.name };
  });

  app.post('/wallet/orders', { preHandler: requireUser }, async (request, reply) => {
    const parsed = z.object({ productCode: z.string().min(1) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Producto inválido' });

    const product = await prisma.product.findUnique({ where: { code: parsed.data.productCode } });
    if (!product || !product.active) return reply.code(404).send({ error: 'Producto no disponible' });

    const user = await prisma.user.findUniqueOrThrow({ where: { id: request.user.sub }, select: { id: true, email: true } });
    const order = await prisma.order.create({
      data: {
        userId: user.id,
        productId: product.id,
        provider: payments.name,
        amountCents: product.priceCents,
        currency: product.currency,
      },
    });

    const successUrl = env.stripeSuccessUrl || `${env.appUrl}/billetera?ok=1`;
    const cancelUrl = env.stripeCancelUrl || `${env.appUrl}/billetera?cancel=1`;

    try {
      const checkout = await payments.createCheckout({
        orderId: order.id,
        product: {
          code: product.code,
          name: product.name,
          coins: product.coins,
          priceCents: product.priceCents,
          currency: product.currency,
        },
        userEmail: user.email,
        successUrl,
        cancelUrl,
      });
      const updated = await prisma.order.update({
        where: { id: order.id },
        data: { providerRef: checkout.providerRef, provider: checkout.provider },
      });
      return reply.code(201).send({ order: updated, checkoutUrl: checkout.checkoutUrl, provider: checkout.provider });
    } catch (err) {
      await prisma.order.update({ where: { id: order.id }, data: { status: 'FAILED' } });
      return reply.code(502).send({ error: err instanceof Error ? err.message : 'No se pudo iniciar el pago' });
    }
  });

  // Retiro: solo registra la solicitud y descuenta las monedas.
  // El pago real lo gestiona un admin (fase 3, requiere validación legal).
  app.post('/wallet/payouts', { preHandler: requireUser }, async (request, reply) => {
    const parsed = z.object({ coins: z.number().int().min(100).max(1_000_000) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Mínimo 100 monedas' });

    try {
      const payout = await prisma.$transaction(async (tx) => {
        const created = await tx.payout.create({
          data: { userId: request.user.sub, coins: parsed.data.coins, note: 'Solicitud desde la app' },
        });
        await applyLedger(tx, {
          userId: request.user.sub,
          delta: -parsed.data.coins,
          type: 'PAYOUT',
          note: 'Solicitud de retiro',
          refId: created.id,
        });
        return created;
      });
      return reply.code(201).send({ payout });
    } catch (err) {
      if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'No se pudo solicitar el retiro' });
    }
  });
}
