FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NODE_ENV=production

# Prisma necesita OpenSSL
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
# Incluye devDependencies: tsc, prisma CLI y tsx se usan en build y en `db push`/seed
RUN npm ci --include=dev

COPY . .
# Valor solo para que `prisma generate` / `tsc` compilen; en runtime Railway inyecta el real
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
RUN npm run build

EXPOSE 8080

# Sincroniza el esquema con la base y arranca la API.
# En un MVP usamos db push; cuando el esquema se estabilice, cambia a
# `prisma migrate deploy` generando antes las migraciones en tu máquina.
CMD ["sh", "-c", "npx prisma db push --skip-generate && node dist/index.js"]
