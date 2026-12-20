import type { FastifyInstance } from 'fastify';
import { prisma } from '../db';
import { isOnline } from '../redis';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', async (_request, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { ok: true, db: 'up', ts: new Date().toISOString() };
    } catch {
      return reply.code(503).send({ ok: false, db: 'down' });
    }
  });

  app.get('/presence/:userId', async (request, reply) => {
    const { userId } = request.params as { userId: string };
    if (!userId) return reply.code(400).send({ error: 'Usuario inválido' });
    return { online: await isOnline(userId) };
  });
}
