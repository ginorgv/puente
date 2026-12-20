import type { FastifyInstance } from 'fastify';
import { prisma } from '../db';
import { payments } from '../payments';
import { applyLedger } from '../ledger';

export async function webhookRoutes(app: FastifyInstance): Promise<void> {
  app.post('/webhooks/:provider', async (request, reply) => {
    const { provider } = request.params as { provider: string };
    if (provider !== payments.name) return reply.code(404).send({ error: 'Proveedor no configurado' });

    const rawBody = (request as unknown as { rawBody?: string }).rawBody ?? JSON.stringify(request.body ?? {});
    const result = await payments
      .verifyWebhook(rawBody, request.headers as Record<string, string | string[] | undefined>)
      .catch(() => null);

    if (!result) return reply.code(400).send({ error: 'Firma inválida o proveedor sin webhooks' });

    try {
      await prisma.$transaction(async (tx) => {
        const existing = await tx.paymentEvent.findUnique({
          where: { provider_eventId: { provider, eventId: result.eventId } },
        });
        if (existing) return;

        const order = result.orderId
          ? await tx.order.findUnique({ where: { id: result.orderId }, include: { product: true } })
          : null;

        await tx.paymentEvent.create({
          data: {
            provider,
            eventId: result.eventId,
            orderId: order?.id ?? null,
            payload: JSON.parse(rawBody) as object,
          },
        });

        if (result.type === 'checkout.session.completed' && order && order.status !== 'PAID') {
          await tx.order.update({ where: { id: order.id }, data: { status: 'PAID', paidAt: new Date() } });
          await applyLedger(tx, {
            userId: order.userId,
            delta: order.product.coins,
            type: 'PURCHASE',
            note: `Compra ${order.product.name}`,
            refId: order.id,
          });
        }
      });

      return { received: true };
    } catch (err) {
      app.log.error(err);
      return reply.code(500).send({ error: 'Error procesando webhook' });
    }
  });
}
