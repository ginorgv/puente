import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db';
import { requireUser, sanitizeUser } from '../auth';

export async function meRoutes(app: FastifyInstance): Promise<void> {
  app.get('/me', { preHandler: requireUser }, async (request) => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: request.user.sub },
      include: { profile: true, wallet: true, verification: true },
    });
    return { user: sanitizeUser(user) };
  });

  app.put('/me/profile', { preHandler: requireUser }, async (request, reply) => {
    const parsed = z
      .object({
        displayName: z.string().min(2).max(60),
        age: z.number().int().min(18).max(99),
        bio: z.string().max(600).optional(),
        photoUrl: z.string().url().or(z.literal('')).optional(),
        gender: z.string().max(30).optional(),
        languages: z.array(z.string().max(30)).max(8).optional(),
        intentions: z.array(z.string().max(40)).max(6).optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Perfil inválido (edad mínima 18)' });

    const { displayName, age, bio, photoUrl, gender, languages, intentions } = parsed.data;
    const profile = await prisma.profile.upsert({
      where: { userId: request.user.sub },
      update: {
        displayName,
        age,
        bio: bio ?? null,
        photoUrl: photoUrl || null,
        gender: gender ?? null,
        ...(languages ? { languages } : {}),
        ...(intentions ? { intentions } : {}),
      },
      create: {
        userId: request.user.sub,
        displayName,
        age,
        bio: bio ?? null,
        photoUrl: photoUrl || null,
        gender: gender ?? null,
        languages: languages ?? [],
        intentions: intentions ?? [],
      },
    });
    return { profile };
  });

  app.post('/me/verification', { preHandler: requireUser }, async (request, reply) => {
    const parsed = z
      .object({
        selfieUrl: z.string().url().or(z.literal('')).optional(),
        note: z.string().max(300).optional(),
      })
      .safeParse(request.body ?? {});
    if (!parsed.success) return reply.code(400).send({ error: 'Solicitud inválida' });

    const existing = await prisma.verification.findUnique({ where: { userId: request.user.sub } });
    if (existing?.status === 'APPROVED') return { verification: existing };

    const verification = await prisma.verification.upsert({
      where: { userId: request.user.sub },
      update: { status: 'PENDING', note: parsed.data.note ?? null, selfieUrl: parsed.data.selfieUrl || null },
      create: {
        userId: request.user.sub,
        status: 'PENDING',
        note: parsed.data.note ?? null,
        selfieUrl: parsed.data.selfieUrl || null,
      },
    });
    return reply.code(201).send({ verification });
  });

  app.post('/me/reports', { preHandler: requireUser }, async (request, reply) => {
    const parsed = z
      .object({
        targetId: z.string().min(1),
        reason: z.string().min(2).max(80),
        details: z.string().max(600).optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Reporte inválido' });
    if (parsed.data.targetId === request.user.sub) return reply.code(400).send({ error: 'No puedes reportarte a ti mismo' });

    const report = await prisma.report.create({
      data: {
        reporterId: request.user.sub,
        targetId: parsed.data.targetId,
        reason: parsed.data.reason,
        details: parsed.data.details ?? null,
      },
    });
    return reply.code(201).send({ report });
  });
}
