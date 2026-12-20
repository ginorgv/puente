import type { FastifyInstance } from 'fastify';
import type { Server as SocketServer } from 'socket.io';
import { z } from 'zod';
import { prisma } from '../db';
import { requireUser } from '../auth';
import { checkMessage } from '../moderation';
import { translateText } from '../translate';

const idParams = z.object({ id: z.string().min(1) });

export async function conversationRoutes(app: FastifyInstance, io: SocketServer): Promise<void> {
  app.get('/conversations', { preHandler: requireUser }, async (request) => {
    const me = request.user.sub;
    const convs = await prisma.conversation.findMany({
      where: { match: { OR: [{ hostId: me }, { guestId: me }] } },
      include: {
        match: {
          include: {
            plan: { select: { id: true, title: true, startsAt: true, zone: true, category: true } },
            host: { select: { id: true, name: true, side: true, profile: true } },
            guest: { select: { id: true, name: true, side: true, profile: true } },
          },
        },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
    });

    const conversations = convs.map((conv) => {
      const other = conv.match.hostId === me ? conv.match.guest : conv.match.host;
      return {
        id: conv.id,
        plan: conv.match.plan,
        other,
        lastMessage: conv.messages[0] ?? null,
        createdAt: conv.createdAt,
      };
    });
    return { conversations };
  });

  async function assertParticipant(conversationId: string, userId: string) {
    const conv = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { match: true },
    });
    if (!conv) return { ok: false as const, status: 404, error: 'Conversación no encontrada' };
    if (conv.match.hostId !== userId && conv.match.guestId !== userId) {
      return { ok: false as const, status: 403, error: 'No participas en esta conversación' };
    }
    return { ok: true as const, conv };
  }

  app.get('/conversations/:id/messages', { preHandler: requireUser }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ error: 'Conversación inválida' });
    const check = await assertParticipant(params.data.id, request.user.sub);
    if (!check.ok) return reply.code(check.status).send({ error: check.error });

    const messages = await prisma.message.findMany({
      where: { conversationId: params.data.id },
      orderBy: { createdAt: 'asc' },
      take: 200,
      include: { sender: { select: { id: true, name: true, side: true, profile: true } } },
    });
    return { messages, me: request.user.sub };
  });

  app.post('/conversations/:id/messages', { preHandler: requireUser }, async (request, reply) => {
    const params = idParams.safeParse(request.params);
    const parsed = z.object({ body: z.string().min(1).max(1000) }).safeParse(request.body);
    if (!params.success || !parsed.success) return reply.code(400).send({ error: 'Mensaje inválido' });

    const check = await assertParticipant(params.data.id, request.user.sub);
    if (!check.ok) return reply.code(check.status).send({ error: check.error });

    const moderation = checkMessage(parsed.data.body);
    if (!moderation.ok) return reply.code(422).send({ error: moderation.reason });

    // Traduce: los usuarios en Cuba escriben español (se traduce a EN) y al revés
    const sender = await prisma.user.findUnique({ where: { id: request.user.sub }, select: { side: true } });
    const target = sender?.side === 'LOCAL' ? 'EN' : 'ES';
    const translated = await translateText(parsed.data.body, target).catch(() => null);

    const message = await prisma.message.create({
      data: {
        conversationId: params.data.id,
        senderId: request.user.sub,
        body: parsed.data.body,
        translatedBody: translated,
      },
    });

    io.to(`conversation:${params.data.id}`).emit('message:new', message);
    return reply.code(201).send({ message });
  });
}
