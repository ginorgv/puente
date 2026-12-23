import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db';
import { requireAdmin } from '../auth';
import { applyLedger } from '../ledger';
import { HttpError } from '../errors';

const idParams = z.object({ id: z.string().min(1) });

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', async () => {
    // no-op: cada ruta declara requireAdmin explícitamente
  });

  app.get('/admin/stats', { preHandler: requireAdmin }, async () => {
    const [users, verified, openPlans, matches, pendingOrders, reportsOpen, paidOrders, pendingVerifications, pendingPayouts] =
      await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { isVerified: true } }),
        prisma.plan.count({ where: { status: 'OPEN' } }),
        prisma.match.count(),
        prisma.order.count({ where: { status: 'PENDING' } }),
        prisma.report.count({ where: { status: 'OPEN' } }),
        prisma.order.findMany({ where: { status: 'PAID' }, select: { amountCents: true } }),
        prisma.verification.count({ where: { status: 'PENDING' } }),
        prisma.payout.count({ where: { status: 'REQUESTED' } }),
      ]);

    const revenueCents = paidOrders.reduce((sum, order) => sum + order.amountCents, 0);

    return {
      users,
      verified,
      openPlans,
      matches,
      pendingOrders,
      reportsOpen,
      pendingVerifications,
      pendingPayouts,
      revenueCents,
    };
  });

  // ---------- Órdenes (pago manual) ----------
  app.get('/admin/orders', { preHandler: requireAdmin }, async (request) => {
    const query = z
      .object({ status: z.enum(['PENDING', 'PAID', 'FAILED', 'REFUNDED']).optional() })
      .safeParse(request.query);
    const orders = await prisma.order.findMany({
      where: { status: query.success && query.data.status ? query.data.status : 'PENDING' },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { user: { select: { id: true, email: true, name: true } }, product: true },
    });
    return { orders };
  });

  app.post('/admin/orders/:id/confirm', { preHandler: requireAdmin }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'Orden inválida' });

    try {
      const order = await prisma.$transaction(async (tx) => {
        const found = await tx.order.findUnique({ where: { id: params.data.id }, include: { product: true } });
        if (!found) throw new HttpError(404, 'Orden no encontrada');
        if (found.status === 'PAID') return found;

        const updated = await tx.order.update({
          where: { id: found.id },
          data: { status: 'PAID', paidAt: new Date() },
        });
        await applyLedger(tx, {
          userId: found.userId,
          delta: found.product.coins,
          type: 'PURCHASE',
          note: `Compra confirmada: ${found.product.name}`,
          refId: found.id,
        });
        return updated;
      });
      return { order };
    } catch (err) {
      if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
      throw err;
    }
  });

  // ---------- Acreditar monedas manualmente ----------
  app.post('/admin/wallet/grant', { preHandler: requireAdmin }, async (request, reply) => {
    const parsed = z
      .object({
        userId: z.string().min(1),
        coins: z.number().int().min(-1_000_000).max(1_000_000),
        note: z.string().max(200).optional(),
      })
      .safeParse(request.body);
    if (!parsed.success || parsed.data.coins === 0) return reply.code(400).send({ error: 'Datos inválidos' });

    try {
      const result = await prisma.$transaction(async (tx) => {
        const entry = await applyLedger(tx, {
          userId: parsed.data.userId,
          delta: parsed.data.coins,
          type: 'GRANT',
          note: parsed.data.note ?? 'Ajuste de administrador',
        });
        const wallet = await tx.wallet.findUniqueOrThrow({ where: { userId: parsed.data.userId } });
        return { entry, wallet };
      });
      return reply.code(201).send(result);
    } catch (err) {
      if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'No se pudo acreditar' });
    }
  });

  // ---------- Verificaciones ----------
  app.get('/admin/verifications', { preHandler: requireAdmin }, async (request) => {
    const query = z
      .object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional() })
      .safeParse(request.query);
    const verifications = await prisma.verification.findMany({
      where: { status: query.success && query.data.status ? query.data.status : 'PENDING' },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: { user: { select: { id: true, email: true, name: true, country: true, city: true, side: true, profile: true } } },
    });
    return { verifications };
  });

  app.post('/admin/verifications/:id/decide', { preHandler: requireAdmin }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const parsed = z.object({ approve: z.boolean() }).safeParse(request.body);
    if (!params.success || !parsed.success) return reply.code(400).send({ error: 'Datos inválidos' });

    try {
      const verification = await prisma.$transaction(async (tx) => {
        const found = await tx.verification.findUnique({ where: { id: params.data.id } });
        if (!found) throw new HttpError(404, 'Verificación no encontrada');
        const updated = await tx.verification.update({
          where: { id: found.id },
          data: { status: parsed.data.approve ? 'APPROVED' : 'REJECTED' },
        });
        await tx.user.update({ where: { id: found.userId }, data: { isVerified: parsed.data.approve } });
        return updated;
      });
      return { verification };
    } catch (err) {
      if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
      throw err;
    }
  });

  // ---------- Reportes ----------
  app.get('/admin/reports', { preHandler: requireAdmin }, async () => {
    const reports = await prisma.report.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        reporter: { select: { id: true, email: true, name: true } },
        target: { select: { id: true, email: true, name: true } },
      },
    });
    return { reports };
  });

  app.post('/admin/reports/:id/resolve', { preHandler: requireAdmin }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const parsed = z.object({ status: z.enum(['RESOLVED', 'DISMISSED', 'REVIEWING']) }).safeParse(request.body);
    if (!params.success || !parsed.success) return reply.code(400).send({ error: 'Datos inválidos' });
    const report = await prisma.report.update({
      where: { id: params.data.id },
      data: { status: parsed.data.status },
    });
    return { report };
  });

  // ---------- Retiros ----------
  app.get('/admin/payouts', { preHandler: requireAdmin }, async (request) => {
    const query = z
      .object({ status: z.enum(['REQUESTED', 'APPROVED', 'REJECTED', 'PAID']).optional() })
      .safeParse(request.query);
    const payouts = await prisma.payout.findMany({
      where: { status: query.success && query.data.status ? query.data.status : 'REQUESTED' },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: { user: { select: { id: true, email: true, name: true, country: true, city: true } } },
    });
    return { payouts };
  });

  app.post('/admin/payouts/:id/decide', { preHandler: requireAdmin }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const parsed = z.object({ approve: z.boolean(), note: z.string().max(200).optional() }).safeParse(request.body);
    if (!params.success || !parsed.success) return reply.code(400).send({ error: 'Datos inválidos' });

    try {
      const payout = await prisma.$transaction(async (tx) => {
        const found = await tx.payout.findUnique({ where: { id: params.data.id } });
        if (!found) throw new HttpError(404, 'Retiro no encontrado');
        if (found.status !== 'REQUESTED') throw new HttpError(400, 'El retiro ya fue procesado');

        if (parsed.data.approve) {
          // El desembolso real se hace fuera de la app (fase 3 con validación legal)
          return tx.payout.update({
            where: { id: found.id },
            data: { status: 'APPROVED', note: parsed.data.note ?? found.note },
          });
        }

        const rejected = await tx.payout.update({
          where: { id: found.id },
          data: { status: 'REJECTED', note: parsed.data.note ?? found.note },
        });
        await applyLedger(tx, {
          userId: found.userId,
          delta: found.coins,
          type: 'ADJUSTMENT',
          note: 'Retiro rechazado: devolución de monedas',
          refId: found.id,
        });
        return rejected;
      });
      return { payout };
    } catch (err) {
      if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
      throw err;
    }
  });

  // ---------- Usuarios ----------
  app.get('/admin/users', { preHandler: requireAdmin }, async (request) => {
    const query = z.object({ q: z.string().optional() }).safeParse(request.query);
    const q = query.success && query.data.q ? query.data.q.trim() : '';
    const users = await prisma.user.findMany({
      where: q
        ? {
            OR: [
              { email: { contains: q, mode: 'insensitive' } },
              { name: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { createdAt: 'desc' },
      take: 60,
      include: { profile: true, wallet: true, verification: true },
    });
    return { users: users.map((u) => ({ ...u, otpHash: undefined, otpExpiresAt: undefined, passwordHash: undefined })) };
  });

  app.post('/admin/users/:id/ban', { preHandler: requireAdmin }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const parsed = z.object({ banned: z.boolean() }).safeParse(request.body);
    if (!params.success || !parsed.success) return reply.code(400).send({ error: 'Datos inválidos' });
    const user = await prisma.user.update({
      where: { id: params.data.id },
      data: { isBanned: parsed.data.banned },
      select: { id: true, email: true, name: true, isBanned: true },
    });
    return { user };
  });
}
