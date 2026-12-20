import type { FastifyInstance } from 'fastify';
import type { Server as SocketServer } from 'socket.io';
import { z } from 'zod';
import { prisma } from '../db';
import { requireUser } from '../auth';
import { applyLedger } from '../ledger';
import { HttpError } from '../errors';

export const GIFTS = [
  { code: 'rosa', name: 'Rosa', coins: 10 },
  { code: 'cafe', name: 'Café', coins: 25 },
  { code: 'corazon', name: 'Corazón', coins: 50 },
  { code: 'serenata', name: 'Serenata', coins: 80 },
  { code: 'diamante', name: 'Diamante', coins: 200 },
  { code: 'corona', name: 'Corona', coins: 500 },
] as const;

/** Porcentaje de cada regalo que recibe quien lo recibe (resto: plataforma). */
export const HOST_SHARE = 0.65;

export async function giftRoutes(app: FastifyInstance, io: SocketServer): Promise<void> {
  app.get('/gifts', async () => ({ gifts: GIFTS, hostShare: HOST_SHARE }));

  app.post('/gifts/send', { preHandler: requireUser }, async (request, reply) => {
    const parsed = z
      .object({ conversationId: z.string().min(1), giftCode: z.string().min(1) })
      .safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Regalo inválido' });

    const gift = GIFTS.find((g) => g.code === parsed.data.giftCode);
    if (!gift) return reply.code(404).send({ error: 'Regalo no encontrado' });

    try {
      const result = await prisma.$transaction(async (tx) => {
        const conv = await tx.conversation.findUnique({
          where: { id: parsed.data.conversationId },
          include: { match: true },
        });
        if (!conv) throw new HttpError(404, 'Conversación no encontrada');

        const me = request.user.sub;
        if (conv.match.hostId !== me && conv.match.guestId !== me) {
          throw new HttpError(403, 'No participas en esta conversación');
        }
        const recipientId = conv.match.hostId === me ? conv.match.guestId : conv.match.hostId;
        const recipientCoins = Math.max(1, Math.floor(gift.coins * HOST_SHARE));

        await applyLedger(tx, {
          userId: me,
          delta: -gift.coins,
          type: 'GIFT_SENT',
          note: `Regalo enviado: ${gift.name}`,
          refId: conv.id,
        });
        await applyLedger(tx, {
          userId: recipientId,
          delta: recipientCoins,
          type: 'GIFT_RECEIVED',
          note: `Regalo recibido: ${gift.name}`,
          refId: conv.id,
        });

        return { recipientId, recipientCoins };
      });

      io.to(`user:${result.recipientId}`).emit('gift:received', {
        gift,
        coins: result.recipientCoins,
        conversationId: parsed.data.conversationId,
      });

      return reply.code(201).send({ ok: true, gift, recipientCoins: result.recipientCoins });
    } catch (err) {
      if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
      return reply.code(400).send({ error: err instanceof Error ? err.message : 'No se pudo enviar el regalo' });
    }
  });
}
