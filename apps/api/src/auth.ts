import type { FastifyReply, FastifyRequest } from 'fastify';

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; role: 'USER' | 'ADMIN' };
    user: { sub: string; role: 'USER' | 'ADMIN' };
  }
}

export async function requireUser(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  try {
    await request.jwtVerify();
  } catch {
    reply.code(401).send({ error: 'No autorizado' });
  }
}

export async function requireAdmin(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  await requireUser(request, reply);
  if (reply.sent) return;
  if (request.user.role !== 'ADMIN') {
    reply.code(403).send({ error: 'Solo administradores' });
  }
}

export async function optionalUser(request: FastifyRequest): Promise<void> {
  try {
    await request.jwtVerify();
  } catch {
    // usuario anónimo
  }
}

/** Quita campos sensibles antes de devolver un usuario al cliente. */
export function sanitizeUser<T>(user: T): Omit<T, 'otpHash' | 'otpExpiresAt' | 'passwordHash'> {
  if (!user || typeof user !== 'object') {
    return user as unknown as Omit<T, 'otpHash' | 'otpExpiresAt' | 'passwordHash'>;
  }
  const clone = { ...(user as Record<string, unknown>) };
  delete clone.otpHash;
  delete clone.otpExpiresAt;
  delete clone.passwordHash;
  return clone as unknown as Omit<T, 'otpHash' | 'otpExpiresAt' | 'passwordHash'>;
}

export const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
