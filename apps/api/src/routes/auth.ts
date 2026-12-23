import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../db';
import { env } from '../env';
import { sendMail } from '../mail';
import { emailPattern, requireUser, sanitizeUser } from '../auth';
import { rateLimit } from '../redis';
import { hashPassword, verifyPassword } from '../password';

const hashCode = (email: string, code: string) =>
  crypto.createHash('sha256').update(`${email.toLowerCase()}:${code}`).digest('hex');

const emailSchema = z.string().regex(emailPattern);
const SHORT_MESSAGE = 'En desarrollo puedes usar el código configurado (por defecto 000000).';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  // ---------- Registro con contraseña ----------
  app.post('/auth/register', async (request, reply) => {
    const parsed = z
      .object({
        email: emailSchema,
        password: z.string().min(8).max(200),
        name: z.string().min(2).max(80),
        age: z.number().int().min(18).max(99),
        side: z.enum(['LOCAL', 'FOREIGNER']),
        country: z.string().max(60).optional(),
        city: z.string().max(60).optional(),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Datos inválidos: revisa nombre, email, contraseña (mínimo 8 caracteres) y edad (18 o más).',
      });
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return reply.code(409).send({ error: 'Ya existe una cuenta con este email. Inicia sesión.' });

    try {
      const user = await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email,
            name: parsed.data.name,
            side: parsed.data.side,
            country: parsed.data.country || null,
            city: parsed.data.city || null,
            emailVerified: true,
            passwordHash: hashPassword(parsed.data.password),
          },
        });
        await tx.profile.create({
          data: { userId: created.id, displayName: parsed.data.name, age: parsed.data.age },
        });
        await tx.wallet.create({ data: { userId: created.id } });
        return created;
      });

      const token = app.jwt.sign({ sub: user.id, role: user.role }, { expiresIn: '30d' });
      return reply.code(201).send({ token, user: sanitizeUser(user) });
    } catch {
      return reply.code(409).send({ error: 'Ya existe una cuenta con este email. Inicia sesión.' });
    }
  });

  // ---------- Login con email + contraseña ----------
  app.post('/auth/login', async (request, reply) => {
    const parsed = z.object({ email: emailSchema, password: z.string().min(1).max(200) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Email o contraseña inválidos' });

    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return reply.code(401).send({ error: 'Email o contraseña incorrectos' });
    if (user.isBanned) return reply.code(403).send({ error: 'Cuenta suspendida' });
    if (!user.passwordHash) {
      return reply
        .code(400)
        .send({ error: 'Esta cuenta no tiene contraseña. Entra con "Código por email" o crea una cuenta nueva.' });
    }
    if (!verifyPassword(parsed.data.password, user.passwordHash)) {
      return reply.code(401).send({ error: 'Email o contraseña incorrectos' });
    }

    const token = app.jwt.sign({ sub: user.id, role: user.role }, { expiresIn: '30d' });
    return { token, user: sanitizeUser(user) };
  });

  // ---------- Entrar con código por email (alternativa / cuentas antiguas) ----------
  app.post('/auth/request-code', async (request, reply) => {
    const parsed = z.object({ email: emailSchema }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Email inválido' });

    const email = parsed.data.email.toLowerCase();
    const allowed = await rateLimit(`${email}:request-code`, 45);
    if (!allowed) return reply.code(429).send({ error: 'Espera un momento antes de solicitar otro código' });

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    await prisma.otpCode.deleteMany({ where: { email } });
    await prisma.otpCode.create({
      data: { email, codeHash: hashCode(email, code), expiresAt: new Date(Date.now() + 10 * 60 * 1000) },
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
    const parsed = z.object({ email: emailSchema, code: z.string().length(6) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Datos inválidos' });

    const email = parsed.data.email.toLowerCase();
    const { code } = parsed.data;

    const devOk = env.nodeEnv !== 'production' && !!env.authDevCode && code === env.authDevCode;
    let normalOk = false;
    if (!devOk) {
      const otp = await prisma.otpCode.findFirst({ where: { email }, orderBy: { createdAt: 'desc' } });
      normalOk = !!otp && otp.codeHash === hashCode(email, code) && otp.expiresAt.getTime() > Date.now();
    }
    if (!devOk && !normalOk) return reply.code(400).send({ error: 'Código inválido o vencido' });

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return reply.code(404).send({ error: 'No existe una cuenta con este email. Crea una cuenta primero.' });
    }
    if (user.isBanned) return reply.code(403).send({ error: 'Cuenta suspendida' });

    await prisma.otpCode.deleteMany({ where: { email } });
    const updated = await prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } });
    await prisma.wallet.upsert({ where: { userId: updated.id }, update: {}, create: { userId: updated.id } });

    const token = app.jwt.sign({ sub: updated.id, role: updated.role }, { expiresIn: '30d' });
    return { token, user: sanitizeUser(updated) };
  });

  app.get('/auth/me', { preHandler: requireUser }, async (request) => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: request.user.sub },
      include: { profile: true, wallet: true, verification: true },
    });
    const safe = sanitizeUser(user);
    return { user: { ...safe, hasPassword: !!user.passwordHash } };
  });
}
