import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/password';

// Carga .env en desarrollo (Prisma Client no lo hace por sí solo)
try {
  if (process.env.NODE_ENV !== 'production') {
    (process as unknown as { loadEnvFile?: (p: string) => void }).loadEnvFile?.('.env');
  }
} catch {
  // sin .env: se usan variables del entorno
}

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'puente1234';

const PRODUCTS = [
  { code: 'coins_100', name: '100 monedas', coins: 100, priceCents: 99 },
  { code: 'coins_550', name: '550 monedas', coins: 550, priceCents: 499 },
  { code: 'coins_1200', name: '1,200 monedas', coins: 1200, priceCents: 999 },
  { code: 'coins_2500', name: '2,500 monedas', coins: 2500, priceCents: 1999 },
];

async function upsertUser(input: {
  email: string;
  name: string;
  role: 'USER' | 'ADMIN';
  side: 'LOCAL' | 'FOREIGNER';
  country: string;
  city: string;
  age: number;
  bio: string;
  verified?: boolean;
}) {
  const user = await prisma.user.upsert({
    where: { email: input.email },
    update: {
      name: input.name,
      role: input.role,
      side: input.side,
      country: input.country,
      city: input.city,
      emailVerified: true,
      isVerified: input.verified ?? true,
      passwordHash: hashPassword(DEMO_PASSWORD),
    },
    create: {
      email: input.email,
      name: input.name,
      role: input.role,
      side: input.side,
      country: input.country,
      city: input.city,
      emailVerified: true,
      isVerified: input.verified ?? true,
      passwordHash: hashPassword(DEMO_PASSWORD),
    },
  });
  await prisma.profile.upsert({
    where: { userId: user.id },
    update: { displayName: input.name, age: input.age, bio: input.bio, languages: ['Español', 'Inglés básico'], intentions: ['Relación seria', 'Amistad'] },
    create: { userId: user.id, displayName: input.name, age: input.age, bio: input.bio, languages: ['Español', 'Inglés básico'], intentions: ['Relación seria', 'Amistad'] },
  });
  await prisma.wallet.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id } });
  return user;
}

async function main() {
  for (const p of PRODUCTS) {
    await prisma.product.upsert({
      where: { code: p.code },
      update: { name: p.name, coins: p.coins, priceCents: p.priceCents, active: true },
      create: { ...p, currency: 'USD' },
    });
  }

  const admin = await upsertUser({ email: 'admin@puente.local', name: 'Admin Puente', role: 'ADMIN', side: 'FOREIGNER', country: 'España', city: 'Madrid', age: 35, bio: 'Equipo Puente.' });
  const mariela = await upsertUser({ email: 'mariela@puente.local', name: 'Mariela', role: 'USER', side: 'LOCAL', country: 'Cuba', city: 'La Habana', age: 27, bio: 'Me encanta la música, la playa y conocer gente de otros países. Busco una relación real.' });
  const luis = await upsertUser({ email: 'luis@puente.local', name: 'Luis', role: 'USER', side: 'FOREIGNER', country: 'España', city: 'Madrid', age: 34, bio: 'Me gusta viajar y la comida cubana.' });

  // Saldo demo para Luis (solo si aún no tiene movimientos)
  const luisWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: luis.id } });
  const hasEntry = await prisma.ledgerEntry.findFirst({ where: { walletId: luisWallet.id } });
  if (!hasEntry) {
    const updated = await prisma.wallet.update({ where: { id: luisWallet.id }, data: { coinBalance: 550 } });
    await prisma.ledgerEntry.create({ data: { walletId: updated.id, delta: 550, balanceAfter: 550, type: 'GRANT', note: 'Saldo demo de bienvenida' } });
  }

  const existingPlan = await prisma.plan.findFirst({ where: { hostId: mariela.id } });
  if (!existingPlan) {
    await prisma.plan.create({
      data: {
        hostId: mariela.id,
        title: 'Cena en un paladar habanero',
        category: 'cena',
        description: 'Busco alguien para probar un paladar nuevo, conversar y pasarla bien. La dirección exacta la comparto cuando hagamos match.',
        startsAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        zone: 'Vedado, La Habana',
        exactAddress: 'Calle 29 e/ B y C, Vedado, La Habana',
      },
    });
  }

  console.log('Seed listo.');
  console.log('Usuarios demo:');
  console.log('  admin   ->', admin.email, '(rol ADMIN)');
  console.log('  mariela ->', mariela.email, '(LOCAL, verificada)');
  console.log('  luis    ->', luis.email, '(FOREIGNER, verificada, 550 monedas)');
  console.log('Contraseña demo para todos:', DEMO_PASSWORD);
  console.log('Código de acceso en desarrollo:', process.env.AUTH_DEV_CODE || '(revisa los logs del correo)');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
