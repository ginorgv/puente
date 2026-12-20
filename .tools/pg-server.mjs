// Postgres embebido SOLO para desarrollo local (no forma parte del despliegue).
// Uso: node .tools/pg-server.mjs   (o `npm run dev:db` desde la raíz)
import EmbeddedPostgres from 'embedded-postgres';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(import.meta.dirname, '..');
const dataDir = path.join(root, '.tools', 'pgdata');
const port = Number(process.env.PGPORT || 5432);
const user = 'postgres';
const password = 'postgres';
const dbName = 'puente';

fs.mkdirSync(path.dirname(dataDir), { recursive: true });

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  port,
  user,
  password,
  persistent: true,
  autoRehydrateSymlinks: true,
  // UTF-8 como en producción (Railway Postgres); si no, Windows usa WIN1252
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  onLog: (message) => console.log('[pg]', message),
  onError: (err) => console.error('[pg]', err),
});

async function main() {
  const alreadyInit = fs.existsSync(path.join(dataDir, 'PG_VERSION'));
  if (!alreadyInit) {
    console.log('[pg] Inicializando cluster…');
    await pg.initialise();
  }
  await pg.start();
  console.log(`[pg] Escuchando en 127.0.0.1:${port}`);

  try {
    await pg.createDatabase(dbName);
    console.log(`[pg] Base "${dbName}" creada`);
  } catch {
    console.log(`[pg] La base "${dbName}" ya existe (o no se pudo crear), continúo`);
  }

  console.log(`[pg] DATABASE_URL=postgresql://${user}:${password}@127.0.0.1:${port}/${dbName}?schema=public`);

  const shutdown = async () => {
    try {
      await pg.stop();
    } catch {
      // ignorar
    }
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  // Mantener vivo el proceso mientras Postgres corre
  setInterval(() => undefined, 1 << 30);
}

main().catch((err) => {
  console.error('[pg] Error:', err);
  process.exit(1);
});
