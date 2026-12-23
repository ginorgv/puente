import { prisma } from './db';
import { env } from './env';
import { hashPassword } from './password';

const PRODUCTS = [
  { code: 'coins_100', name: '100 monedas', coins: 100, priceCents: 99 },
  { code: 'coins_550', name: '550 monedas', coins: 550, priceCents: 499 },
  { code: 'coins_1200', name: '1,200 monedas', coins: 1200, priceCents: 999 },
  { code: 'coins_2500', name: '2,500 monedas', coins: 2500, priceCents: 1999 },
];

/**
 * Arranque idempotente (se ejecuta en cada inicio del contenedor):
 * - Garantiza los productos de monedas.
 * - Si existe ADMIN_EMAIL, crea/asegura ese usuario como ADMIN.
 * - Si además hay ADMIN_PASSWORD, le asigna contraseña SOLO si todavía no tiene una
 *   (así no pisa una contraseña que el admin haya cambiado desde la app).
 * No crea usuarios demo ni planes; para eso está `npm run seed`.
 */
export async function bootstrap(): Promise<void> {
  for (const p of PRODUCTS) {
    await prisma.product.upsert({
      where: { code: p.code },
      update: { name: p.name, coins: p.coins, priceCents: p.priceCents, active: true },
      create: { ...p, currency: 'USD' },
    });
  }

  if (env.adminEmail) {
    const email = env.adminEmail.toLowerCase().trim();
    const existing = await prisma.user.findUnique({ where: { email } });
    const passwordHash = env.adminPassword ? hashPassword(env.adminPassword) : undefined;

    const user = existing
      ? await prisma.user.update({
          where: { id: existing.id },
          data: {
            role: 'ADMIN',
            emailVerified: true,
            ...(!existing.passwordHash && passwordHash ? { passwordHash } : {}),
          },
        })
      : await prisma.user.create({
          data: {
            email,
            role: 'ADMIN',
            emailVerified: true,
            name: 'Admin Puente',
            ...(passwordHash ? { passwordHash } : {}),
          },
        });

    await prisma.profile.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id, displayName: user.name ?? 'Admin Puente', age: 30, bio: 'Equipo Puente.' },
    });
    await prisma.wallet.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
  }
}
