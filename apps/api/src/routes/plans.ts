import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db';
import { optionalUser, requireUser } from '../auth';
import { HttpError } from '../errors';

const idParams = z.object({ id: z.string().min(1) });

const createPlanSchema = z.object({
  title: z.string().min(3).max(90),
  category: z.string().min(2).max(30),
  description: z.string().min(10).max(600),
  startsAt: z.string().min(4),
  zone: z.string().min(2).max(80),
  exactAddress: z.string().max(160).optional(),
});

export async function planRoutes(app: FastifyInstance): Promise<void> {
  // Listado público de planes (sin dirección exacta)
  app.get('/plans', async (request) => {
    const query = z
      .object({ category: z.string().optional(), status: z.enum(['OPEN', 'MATCHED', 'CANCELLED']).optional() })
      .safeParse(request.query);

    const where: { category?: string; status: 'OPEN' | 'MATCHED' | 'CANCELLED' } = {
      status: query.success && query.data.status ? query.data.status : 'OPEN',
    };
    if (query.success && query.data.category) where.category = query.data.category;

    const plans = await prisma.plan.findMany({
      where,
      orderBy: { startsAt: 'asc' },
      take: 60,
      include: {
        host: {
          select: {
            id: true,
            name: true,
            isVerified: true,
            side: true,
            country: true,
            city: true,
            profile: true,
          },
        },
        _count: { select: { applications: true } },
      },
    });

    return { plans: plans.map(({ exactAddress: _exact, ...rest }) => rest) };
  });

  // Detalle: el anfitrión ve postulaciones; el visitante ve la suya. La dirección exacta solo se revela al hacer match
  app.get('/plans/:id', async (request, reply) => {
    await optionalUser(request);
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'Plan inválido' });

    const plan = await prisma.plan.findUnique({
      where: { id: params.data.id },
      include: {
        host: { select: { id: true, name: true, isVerified: true, side: true, country: true, city: true, profile: true } },
        match: { select: { id: true, hostId: true, guestId: true, conversation: { select: { id: true } } } },
      },
    });
    if (!plan) return reply.code(404).send({ error: 'Plan no encontrado' });

    const viewerId = request.user?.sub ?? null;
    const isHost = viewerId === plan.hostId;
    const isGuest = !!viewerId && plan.match?.guestId === viewerId;

    if (!isHost && !isGuest) plan.exactAddress = null;

    let applications: unknown[] = [];
    if (isHost) {
      applications = await prisma.application.findMany({
        where: { planId: plan.id },
        orderBy: { createdAt: 'asc' },
        include: {
          applicant: { select: { id: true, name: true, isVerified: true, side: true, country: true, city: true, profile: true } },
        },
      });
    } else if (viewerId) {
      applications = await prisma.application.findMany({
        where: { planId: plan.id, applicantId: viewerId },
        include: { applicant: { select: { id: true, name: true, isVerified: true, side: true, profile: true } } },
      });
    }

    return { plan, applications, viewerId, isHost };
  });

  app.post('/plans', { preHandler: requireUser }, async (request, reply) => {
    const parsed = createPlanSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Datos del plan inválidos' });

    const startsAt = new Date(parsed.data.startsAt);
    if (Number.isNaN(startsAt.getTime()) || startsAt.getTime() < Date.now() - 60_000) {
      return reply.code(400).send({ error: 'La fecha debe ser válida y futura' });
    }

    const profile = await prisma.profile.findUnique({ where: { userId: request.user.sub } });
    if (!profile) return reply.code(400).send({ error: 'Completa tu perfil antes de publicar un plan' });

    const plan = await prisma.plan.create({
      data: {
        hostId: request.user.sub,
        title: parsed.data.title,
        category: parsed.data.category,
        description: parsed.data.description,
        startsAt,
        zone: parsed.data.zone,
        exactAddress: parsed.data.exactAddress?.trim() || null,
      },
    });

    return reply.code(201).send({ plan: { ...plan, exactAddress: plan.exactAddress } });
  });

  app.post('/plans/:id/apply', { preHandler: requireUser }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const parsed = z.object({ message: z.string().min(5).max(400) }).safeParse(request.body);
    if (!params.success || !parsed.success) return reply.code(400).send({ error: 'Solicitud inválida' });

    const plan = await prisma.plan.findUnique({ where: { id: params.data.id } });
    if (!plan) return reply.code(404).send({ error: 'Plan no encontrado' });
    if (plan.status !== 'OPEN') return reply.code(400).send({ error: 'El plan ya no está abierto' });
    if (plan.hostId === request.user.sub) return reply.code(400).send({ error: 'No puedes aplicar a tu propio plan' });

    const me = await prisma.user.findUnique({ where: { id: request.user.sub } });
    if (!me?.isVerified) {
      return reply.code(403).send({ error: 'Verifica tu identidad para aplicar a un plan' });
    }

    const existing = await prisma.application.findUnique({
      where: { planId_applicantId: { planId: plan.id, applicantId: request.user.sub } },
    });
    if (existing) return reply.code(409).send({ error: 'Ya aplicaste a este plan' });

    const application = await prisma.application.create({
      data: { planId: plan.id, applicantId: request.user.sub, message: parsed.data.message },
    });
    return reply.code(201).send({ application });
  });

  app.post('/plans/:id/accept', { preHandler: requireUser }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const parsed = z.object({ applicationId: z.string().min(1) }).safeParse(request.body);
    if (!params.success || !parsed.success) return reply.code(400).send({ error: 'Datos inválidos' });

    try {
      const result = await prisma.$transaction(async (tx) => {
        const plan = await tx.plan.findUnique({ where: { id: params.data.id } });
        if (!plan) throw new HttpError(404, 'Plan no encontrado');
        if (plan.hostId !== request.user.sub) throw new HttpError(403, 'Solo el anfitrión puede elegir');
        if (plan.status !== 'OPEN') throw new HttpError(400, 'El plan ya no está abierto');

        const application = await tx.application.findUnique({ where: { id: parsed.data.applicationId } });
        if (!application || application.planId !== plan.id) throw new HttpError(404, 'Solicitud no encontrada');
        if (application.status !== 'PENDING') throw new HttpError(400, 'La solicitud ya fue procesada');

        await tx.application.update({ where: { id: application.id }, data: { status: 'ACCEPTED' } });
        await tx.application.updateMany({
          where: { planId: plan.id, id: { not: application.id }, status: 'PENDING' },
          data: { status: 'REJECTED' },
        });
        await tx.plan.update({ where: { id: plan.id }, data: { status: 'MATCHED' } });

        const match = await tx.match.create({
          data: { planId: plan.id, hostId: plan.hostId, guestId: application.applicantId },
        });
        const conversation = await tx.conversation.create({ data: { matchId: match.id } });

        return { match, conversation };
      });
      return result;
    } catch (err) {
      if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
      throw err;
    }
  });

  app.post('/plans/:id/cancel', { preHandler: requireUser }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'Plan inválido' });

    const plan = await prisma.plan.findUnique({ where: { id: params.data.id } });
    if (!plan) return reply.code(404).send({ error: 'Plan no encontrado' });
    if (plan.hostId !== request.user.sub) return reply.code(403).send({ error: 'Solo el anfitrión puede cancelar' });
    if (plan.status !== 'OPEN') return reply.code(400).send({ error: 'El plan ya no está abierto' });

    const updated = await prisma.plan.update({ where: { id: plan.id }, data: { status: 'CANCELLED' } });
    return { plan: updated };
  });
}
