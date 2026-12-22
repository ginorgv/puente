import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import { Server as SocketServer } from 'socket.io';
import { env } from './env';
import { prisma } from './db';
import { presenceDel, presenceSet } from './redis';
import { HttpError } from './errors';
import { authRoutes } from './routes/auth';
import { meRoutes } from './routes/me';
import { healthRoutes } from './routes/health';
import { planRoutes } from './routes/plans';
import { conversationRoutes } from './routes/conversations';
import { walletRoutes } from './routes/wallet';
import { giftRoutes } from './routes/gifts';
import { adminRoutes } from './routes/admin';
import { webhookRoutes } from './routes/webhooks';
import { bootstrap } from './bootstrap';

function parseOrigins(value: string): true | string[] {
  if (value === '*') return true;
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function main() {
  const app = Fastify({ logger: true, trustProxy: true, bodyLimit: 5 * 1024 * 1024 });

  // Guardar el cuerpo crudo (necesario para verificar la firma de webhooks)
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    const raw = typeof body === 'string' ? body : body.toString('utf8');
    (req as unknown as { rawBody?: string }).rawBody = raw;
    try {
      done(null, raw ? JSON.parse(raw) : {});
    } catch (err) {
      done(err as Error, undefined);
    }
  });

  const origins = parseOrigins(env.webOrigin);
  await app.register(cors, { origin: origins, credentials: true });
  await app.register(jwt, { secret: env.jwtSecret });

  app.setErrorHandler((error: unknown, _request, reply) => {
    if (error instanceof HttpError) return reply.code(error.status).send({ error: error.message });
    const err = error as { code?: string; statusCode?: number; message?: string };
    if (err.code === 'FST_ERR_VALIDATION') {
      return reply.code(400).send({ error: err.message ?? 'Solicitud inválida' });
    }
    app.log.error(error);
    const status = err.statusCode ?? 500;
    return reply.code(status).send({ error: status >= 500 ? 'Error interno' : err.message ?? 'Error' });
  });

  app.get('/', async () => ({ name: 'Puente API', ok: true }));

  // ---------- Realtime (chat y regalos) ----------
  const io = new SocketServer(app.server, { cors: { origin: origins, credentials: true } });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error('unauthorized'));
    try {
      const payload = app.jwt.verify<{ sub: string; role: string }>(token);
      socket.data.userId = payload.sub;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    socket.join(`user:${userId}`);
    void presenceSet(userId);

    socket.on('conversation:join', async (conversationId: string) => {
      try {
        const conv = await prisma.conversation.findUnique({
          where: { id: conversationId },
          include: { match: true },
        });
        if (conv && (conv.match.hostId === userId || conv.match.guestId === userId)) {
          socket.join(`conversation:${conversationId}`);
        }
      } catch {
        // ignorar
      }
    });

    socket.on('conversation:leave', (conversationId: string) => {
      socket.leave(`conversation:${conversationId}`);
    });

    socket.on('disconnect', () => {
      void presenceDel(userId);
    });
  });

  await authRoutes(app);
  await meRoutes(app);
  await healthRoutes(app);
  await planRoutes(app);
  await conversationRoutes(app, io);
  await walletRoutes(app);
  await giftRoutes(app, io);
  await adminRoutes(app);
  await webhookRoutes(app);

  // Productos + admin opcional (idempotente)
  await bootstrap().catch((err) => app.log.error(err, 'bootstrap falló'));

  await app.listen({ port: env.port, host: '0.0.0.0' });
  app.log.info(`Puente API lista en :${env.port} (pagos: ${env.paymentProvider})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
