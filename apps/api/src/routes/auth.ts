import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db';
import { env } from '../env';
import { sendMail } from '../mail';
import { emailPattern, requireUser, sanitizeUser } from '../auth';
import { rateLimit } from '../redis';

const hashCode = (email: string, code: string) =>
  crypto.createHash('sha256').update(`${email.toLowerCase()}:${code}`).digest('hex');

const emailSchema = z.string().regex(emailPattern);
const SHORT_MESSAGE = 'En desarrollo puedes usar el código configurado (por defecto 000000).';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/auth/request-code', async (request, reply) => {
    const parsed = z.object({ email: emailSchema }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Email inválido' });

    const email = parsed.data.email.toLowerCase();
    const allowed = await rateLimit(`${email}:request-code`, 45);
    if (!allowed) return reply.code(429).send({ error: 'Espera un momento antes de solicitar otro código' });

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    const otpHash = hashCode(email, code);
    const otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.user.upsert({
      where: { email },
      update: { otpHash, otpExpiresAt },
      create: { email, otpHash, otpExpiresAt },
    });

    await sendMail(
      email,
      'Tu código de Puente',
      `Tu código para entrar en Puente es ${code}. Vence en 10 minutos. Si no lo pediste, ignora este mensaje.`,
    );

    return {
      ok: true,
      message: 'Te enviamos un código de 6 dígitos.',
      hint: env.nodeEnv !== 'production' ? SHORT_MESSAGE : undefined,
    };
  });

  app.post('/auth/verify', async (request, reply) => {
    const parsed = z
      .object({
        email: emailSchema,
        code: z.string().length(6),
        name: z.string().min(1).max(80).optional(),
        age: z.number().int().min(18).max(99).optional(),
        side: z.enum(['LOCAL', 'FOREIGNER']).optional(),
        country: z.string().max(60).optional(),
        city: z.string().max(60).optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Datos inválidos' });

    const email = parsed.data.email.toLowerCase();
    const { code, name, age, side, country, city } = parsed.data;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return reply.code(400).send({ error: 'Solicita un código primero' });
    if (user.isBanned) return reply.code(403).send({ error: 'Cuenta suspendida' });

    const devOk = env.nodeEnv !== 'production' && !!env.authDevCode && code === env.authDevCode;
    const normalOk =
      user.otpHash === hashCode(email, code) &&
      !!user.otpExpiresAt &&
      user.otpExpiresAt.getTime() > Date.now();
    if (!devOk && !normalOk) return reply.code(400).send({ error: 'Código inválido o vencido' });

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        otpHash: null,
        otpExpiresAt: null,
        ...(name ? { name } : {}),
        ...(side ? { side } : {}),
        ...(country ? { country } : {}),
        ...(city ? { city } : {}),
      },
    });

    if (age) {
      const displayName = name ?? updated.name ?? email.split('@')[0];
      await prisma.profile.upsert({
        where: { userId: updated.id },
        update: { age, ...(name ? { displayName: name } : {}) },
        create: { userId: updated.id, displayName, age },
      });
    }

    await prisma.wallet.upsert({ where: { userId: updated.id }, update: {}, create: { userId: updated.id } });

    const token = app.jwt.sign({ sub: updated.id, role: updated.role }, { expiresIn: '30d' });
    return { token, user: sanitizeUser(updated) };
  });

  app.get('/auth/me', { preHandler: requireUser }, async (request) => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: request.user.sub },
      include: { profile: true, wallet: true, verification: true },
    });
    return { user: sanitizeUser(user) };
  });
}
