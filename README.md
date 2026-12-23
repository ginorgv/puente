# Puente — MVP técnico listo para Railway

App de **primeras citas** entre Cuba y extranjeros: planes con +1, regalos virtuales y conversación con traducción.
Stack: **Next.js 15 (PWA) + Fastify + Prisma + PostgreSQL (+ Redis opcional) + Socket.IO**, dos apps independientes en el mismo repo para desplegar cada una como servicio de Railway.

```
puente/
├─ apps/
│  ├─ api/    Fastify + Prisma + Socket.IO + pagos (manual | Stripe)
│  └─ web/    Next.js 15 App Router + PWA (manifest + service worker)
├─ scripts/gen-icons.mjs
└─ README.md
```

---

## 1. Qué ya funciona en este scaffold

- **Auth**: registro (`/registro`) y login (`/login`) **separados**, con **email + contraseña** (hash scrypt, sesión JWT de 30 días). Se mantiene **“Entrar con código por email”** como alternativa/cuentas antiguas (OTP de 6 dígitos; en desarrollo se imprime en logs y se acepta `AUTH_DEV_CODE=000000`, en producción el bypass se desactiva). El rol ADMIN se asigna al arrancar con `ADMIN_EMAIL` (+ `ADMIN_PASSWORD` opcional) y el panel `/admin` aparece en el menú y como redirección tras el login de un admin.
- **Perfiles** (nombre, edad 18+, país/ciudad, lado Cuba/exterior).
- **Autoarranque (bootstrap)**: al iniciar, la API garantiza los productos de monedas y, si defines `ADMIN_EMAIL`, crea/asegura ese usuario como ADMIN. No necesitas ejecutar el seed para tener productos ni admin.
- **Verificación de identidad**: el usuario solicita verificación y el admin aprueba/rechaza. Solo perfiles verificados pueden **aplicar** a un plan.
- **Planes con +1**: listar, crear, detalle, aplicar, elegir +1, cancelar. La **dirección exacta** solo se revela al anfitrión o al +1 elegido.
- **Match = cita**: al elegir una postulación se crea Match + Conversación y se abre el chat.
- **Chat** con Socket.IO y **traducción automática ES⇄EN** con DeepL (si hay `DEEPL_API_KEY`; si no, se muestra solo el original).
- **Moderación anti-estafa** básica en mensajes (bloquea solicitudes de dinero/datos bancarios).
- **Billetera de monedas** con **ledger de doble entrada** (cada movimiento crea un `LedgerEntry` con saldo resultante).
- **Regalos virtuales** (rosa, café, corazón, serenata, diamante, corona) con reparto **65% / 35%** configurable (`HOST_SHARE`).
- **Pagos por adaptador**: `manual` (beta: un admin confirma la orden y acredita monedas) y `stripe` (Checkout por REST + webhook firmado). Cambiar de proveedor no toca el resto de la app.
- **Retiros**: el usuario solicita y se descuentan monedas; el admin aprueba o rechaza (si rechaza, devuelve). El desembolso real es manual y **es fase 3 legal**.
- **Panel admin**: stats, órdenes pendientes, acreditación de monedas, verificaciones, reportes, retiros, usuarios y baneo.
- **PWA**: manifest, service worker (shell offline + `/offline`), iconos PNG generados, registro automático y botón de instalación en Chrome/Android.
- **Healthcheck** `/health` para Railway.

### Pendiente a propósito (siguientes iteraciones)
- Chat **de pago por minuto** y **salas de voz en vivo** (la UI y el ledger ya están preparados; falta el medidor de tiempo y la facturación por minuto).
- KYC real con proveedor (Sumsub/Onfido/Persona) y moderación de imágenes/audio.
- Push notifications reales (el SW ya tiene el handler; falta backend de suscripción/VAPID).
- Pagos por tienda (Google Play Billing / Apple IAP) y pasarelas adicionales (Paddle, USDT).
- Migraciones Prisma (hoy el contenedor usa `prisma db push` para el MVP).

---

## 2. Probar en local

Requisitos: Node 22+, PostgreSQL 14+ (o Docker) y opcionalmente Redis.

```bash
cd puente

# 1) Dependencias (dos apps independientes)
npm --prefix apps/api install
npm --prefix apps/web install

# 2) Variables de entorno
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
# edita apps/api/.env con tu DATABASE_URL local

# 3) Crear el esquema y datos demo
cd apps/api
npx prisma db push
npm run seed
npm run dev            # API en http://localhost:8080

# 4) En otra terminal
cd apps/web
npm run dev            # Web en http://localhost:3000
```

### Opción rápida sin instalar Postgres (Postgres embebido)

Si no tienes Postgres ni Docker (por ejemplo, en Windows), el repo incluye una herramienta de desarrollo en `.tools/` que descarga y levanta un Postgres temporal en `127.0.0.1:5432` con base `puente`, usuario `postgres` y contraseña `postgres`:

```bash
cd puente
npm --prefix .tools install
npm run dev:db         # deja Postgres corriendo (terminal 1)

# Terminal 2
cd apps/api
npx prisma db push
npm run seed
npm run dev            # API en http://localhost:8080

# Terminal 3
cd apps/web
npm run dev            # Web en http://localhost:3000
```

`.tools/pgdata/` y `.tools/node_modules/` están ignorados por git; no forman parte del despliegue. Para detener la base, `Ctrl+C` en la terminal de `dev:db`.

**Usuarios demo** (contraseña para todos: `puente1234`; también puedes entrar con código `000000` en desarrollo):

| Email | Rol | Notas |
|---|---|---|
| `admin@puente.local` | ADMIN | Panel `/admin` |
| `mariela@puente.local` | LOCAL (Cuba) | Verificada, publica el plan demo |
| `luis@puente.local` | FOREIGNER | Verificado, 550 monedas |

Los usuarios nuevos se crean en **`/registro`** (nombre, email, contraseña, edad 18+, país/ciudad). Para poder **aplicar** a un plan, el usuario debe estar verificado: solicita la verificación en **Billetera** y un admin la aprueba en `/admin` (o usa uno de los demo ya verificados).

**Probar el flujo completo:** entra como `luis`, ve a `/planes`, abre el plan de Mariela, postúlate; luego entra como `mariela`, abre el plan, elige a Luis como +1 y se abre el chat. En el chat prueba la traducción (si configuras DeepL) y envía un regalo (necesitas saldo: usa el panel admin para acreditarte monedas).

---

## 3. Desplegar en Railway

Railway despliega cada carpeta como un servicio. Necesitas 3 servicios: **Postgres**, **api** y **web** (Redis opcional).

### 3.1 Subir el repo
```bash
cd puente
git init && git add . && git commit -m "Puente MVP"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/puente.git
git push -u origin main
```

### 3.2 Crear el proyecto y Postgres
1. En Railway: **New Project → Deploy from GitHub Repo** → elige el repo.
2. Añade **New → Database → PostgreSQL**. Queda como servicio `Postgres` con `DATABASE_URL`.
3. (Opcional) **New → Database → Redis**; guarda su `REDIS_URL`.

### 3.3 Servicio `api`
- **New → GitHub Repo** (o **Empty Service** conectado al repo).
- **Settings → Root Directory:** `apps/api`.
- **Settings → Build:** detecta el `Dockerfile` + `railway.json`.
- **Variables:**
  - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (referencia de Railway)
  - `REDIS_URL` = `${{Redis.REDIS_URL}}` (si lo añades)
  - `JWT_SECRET` = cadena larga y aleatoria (mín. 32)
  - `WEB_ORIGIN` = URL pública del servicio web, p. ej. `https://puente-web.up.railway.app`
  - `APP_URL` = URL del servicio web
  - `NODE_ENV` = `production`
  - `AUTH_DEV_CODE` = **vacío** (en producción el bypass está desactivado de todos modos)
  - `ADMIN_EMAIL` = **tu email** (será ADMIN automáticamente al arrancar; úsalo para entrar a `/admin`)
  - `ADMIN_PASSWORD` = contraseña inicial para ese admin (se aplica solo si aún no tiene contraseña; puedes cambiarla luego desde la app)
  - `PAYMENT_PROVIDER` = `manual`
  - `MAIL_FROM`, `RESEND_API_KEY` (opcional; sin Resend el código se imprime en logs)
  - `DEEPL_API_KEY` (opcional)
- **Settings → Networking:** genera el dominio público (o usa dominio propio). Anota la URL `https://api-....up.railway.app`.
- Healthcheck: `railway.json` ya apunta a `/health`.
- Deploy. El contenedor ejecuta `prisma db push`, crea los productos y el admin (si `ADMIN_EMAIL` está definido) y arranca la API.

**Datos demo (opcional):** los productos y el admin ya se crean solos. Si además quieres los usuarios demo (`mariela@puente.local`, `luis@puente.local`) y el plan de ejemplo, ejecuta una vez en el servicio `api` (Shell de Railway o `railway ssh`):
```bash
npm run seed
```
Sin seed también puedes usar la app: entra en `/login` con el email de `ADMIN_EMAIL` y la contraseña de `ADMIN_PASSWORD` (o con “Código por email”, cuyo OTP aparece en los **logs** de la API si no configuraste Resend) y solicita verificación desde **Billetera**.

### 3.4 Servicio `web`
- **New → GitHub Repo** → **Root Directory:** `apps/web` (usa su `Dockerfile` + `railway.json`).
- **Variables** (se incrustan en el build, así que deben existir antes del primer deploy; si las cambias, haz **Redeploy**):
  - `NEXT_PUBLIC_API_URL` = `https://api-....up.railway.app`
  - `NEXT_PUBLIC_SOCKET_URL` = la misma URL de la API
- **Importante (build en Dockerfile):** Railway no pasa las variables del servicio al build de un Dockerfile salvo que el Dockerfile las declare con `ARG`. `apps/web/Dockerfile` ya declara `ARG NEXT_PUBLIC_API_URL` y `ARG NEXT_PUBLIC_SOCKET_URL` en la etapa de build. Si no existieran, el bundle se compilaría con el valor por defecto `http://localhost:8080` y verías `Failed to fetch` / `ERR_CONNECTION_REFUSED`.
- Si cambias el dominio de la web o del API, actualiza estas variables (y `WEB_ORIGIN`/`APP_URL` en `api`) y haz **Redeploy** en ambos.
- **Settings → Networking:** genera el dominio público.
- Deploy. Healthcheck `/`.

### 3.5 Cerrar el círculo
1. Actualiza en `api` la variable `WEB_ORIGIN` con el dominio final de `web` y redespliega (CORS).
2. Entra a la web en `/login` con el email de `ADMIN_EMAIL` y la contraseña de `ADMIN_PASSWORD` (o usa “Código por email”, que aparece en los logs de `api` como `[mail:dev]` si no configuraste Resend). Al ser ADMIN, el login te lleva a `/admin` y el menú muestra **Panel admin**. (Si ejecutaste `npm run seed`, los demo usan la contraseña `puente1234`.)
3. Instala la PWA: en Android/Chrome aparece el botón **Instalar app**; en iOS: **Compartir → Añadir a pantalla de inicio** (iOS 16.4+ para push).

### 3.6 Notas de operación
- **Redis** es opcional: sin él, presencia y rate limit funcionan en memoria por réplica. Con más de una réplica, añádelo.
- **Backups**: activa los backups del Postgres de Railway y/o programa `pg_dump` a un bucket (Cloudflare R2 / Railway Bucket). No guardes archivos en el disco del contenedor.
- **Región**: elige US East para EE. UU./Canadá/Cuba o Europa para España; no se cambia sin migrar.
- **Coste orientativo MVP**: Railway Hobby ($5/mes + uso) + Postgres ≈ $20–50/mes; R2/DeepL/SMS aparte.

---

## 4. Pagos: cómo está montado y qué hacer después

El flujo de dinero está **aislado en `apps/api/src/payments/`**:

```
routes/wallet.ts  →  payments.createCheckout(...)
                  →  payments.verifyWebhook(...)   (routes/webhooks.ts)
                  →  applyLedger(...)              (src/ledger.ts)
```

- **Ahora (beta):** `PAYMENT_PROVIDER=manual`. El usuario crea una orden (`PENDING`), el admin la confirma en `/admin` y se acreditan las monedas vía ledger. No se cobra dinero real.
- **Stripe (fase 1):** poner `PAYMENT_PROVIDER=stripe`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL`. Webhook: `POST https://api-....up.railway.app/webhooks/stripe`.
  - **No lo actives en producción todavía** sin resolver: entidad fuera de Cuba, KYC de Stripe, cumplimiento OFAC y política de negocios restringidos (dating/regalos es alto riesgo).
- **Otras pasarelas (Paddle, Lemon Squeezy, USDT):** implementa `PaymentProvider` en un archivo nuevo y cámbialo en `payments/index.ts`. El resto de la app no cambia.
- **Retiros a anfitrionas en Cuba:** el endpoint solo registra la solicitud y descuenta monedas. El desembolso real **no está automatizado** a propósito: requiere validación legal (sanciones, remesas, licencias). No prometas retiros en efectivo hasta tener esa vía resuelta.

> **Aviso legal.** Nada de esto es asesoría legal. Antes de cobrar dinero real o pagar a residentes en Cuba, valida la estructura con un abogado de sanciones (OFAC/Cuba), un abogado cubano y el país de la sociedad.

---

## 5. Variables de entorno

### `apps/api/.env`
| Variable | Obligatoria | Descripción |
|---|---|---|
| `DATABASE_URL` | Sí | Postgres (Railway la referencia) |
| `JWT_SECRET` | Sí (prod) | Secreto de firma; en prod no puede empezar por `dev-secret` |
| `WEB_ORIGIN` | Sí (prod) | Orígenes CORS separados por coma |
| `APP_URL` | Sí (prod) | URL de la web (para redirecciones de pago) |
| `PORT` | No | 8080 por defecto |
| `NODE_ENV` | No | `production` en Railway |
| `AUTH_DEV_CODE` | No | Bypass solo en desarrollo; vacío en producción |
| `ADMIN_EMAIL` | No | Email que será ADMIN automáticamente al arrancar la API |
| `ADMIN_PASSWORD` | No | Contraseña inicial del admin (solo si aún no tiene contraseña) |
| `REDIS_URL` | No | Redis para presencia/rate limit entre réplicas |
| `MAIL_FROM`, `RESEND_API_KEY` | No | Email real; sin Resend el código va a logs |
| `DEEPL_API_KEY` | No | Traducción; sin key no se traduce |
| `PAYMENT_PROVIDER` | No | `manual` (defecto) o `stripe` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_SUCCESS_URL`, `STRIPE_CANCEL_URL` | No | Solo con Stripe |

### `apps/web/.env.local`
| Variable | Descripción |
|---|---|
| `NEXT_PUBLIC_API_URL` | URL pública de la API (se incrusta en el build) |
| `NEXT_PUBLIC_SOCKET_URL` | URL de WebSockets (normalmente la misma API) |

---

## 6. Endpoints principales

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| POST | `/auth/request-code` | — | Envía código OTP al email |
| POST | `/auth/verify` | — | Verifica código, crea/actualiza usuario y devuelve JWT |
| GET | `/auth/me` | JWT | Usuario, perfil, wallet y verificación |
| GET | `/plans` | — | Planes abiertos (sin dirección exacta) |
| GET | `/plans/:id` | Opcional | Detalle; postulaciones visibles al anfitrión |
| POST | `/plans` | JWT | Publicar plan |
| POST | `/plans/:id/apply` | JWT + verificado | Postularse como +1 |
| POST | `/plans/:id/accept` | JWT (anfitrión) | Elegir +1 → crea match y conversación |
| POST | `/plans/:id/cancel` | JWT (anfitrión) | Cancelar plan |
| GET | `/conversations` | JWT | Lista de conversaciones |
| GET | `/conversations/:id/messages` | JWT (participante) | Historial |
| POST | `/conversations/:id/messages` | JWT (participante) | Enviar mensaje (moderación + traducción) |
| GET | `/gifts` | — | Catálogo de regalos y reparto |
| POST | `/gifts/send` | JWT (participante) | Enviar regalo (ledger + socket) |
| GET | `/wallet` | JWT | Saldo, productos, movimientos, órdenes, retiros |
| POST | `/wallet/orders` | JWT | Crear orden de compra de monedas |
| POST | `/wallet/payouts` | JWT | Solicitar retiro (descuenta monedas) |
| GET | `/admin/stats` | ADMIN | Métricas |
| GET | `/admin/orders` + `POST /admin/orders/:id/confirm` | ADMIN | Confirmar pago manual |
| POST | `/admin/wallet/grant` | ADMIN | Acreditar/ajustar monedas |
| GET | `/admin/verifications` + `POST /admin/verifications/:id/decide` | ADMIN | Aprobar/rechazar verificación |
| GET | `/admin/reports` + `POST /admin/reports/:id/resolve` | ADMIN | Moderación |
| GET | `/admin/payouts` + `POST /admin/payouts/:id/decide` | ADMIN | Aprobar/rechazar retiro |
| GET | `/admin/users` + `POST /admin/users/:id/ban` | ADMIN | Usuarios |
| POST | `/webhooks/:provider` | Firma | Webhook de pagos |
| GET | `/health` | — | Healthcheck |

**Socket.IO** (`/socket.io`, auth `{ token }`): eventos `conversation:join`, `conversation:leave`; emite `message:new` y `gift:received`.

---

## 7. Scripts útiles

```bash
# Raíz
npm run install:all     # instalar ambas apps
npm run dev:db          # Postgres embebido para desarrollo local
npm run dev:api         # API en watch
npm run dev:web         # Next dev
npm run build:api
npm run build:web
npm run icons           # regenerar iconos PWA

# apps/api
npm run seed            # datos demo + productos
npm run prisma:generate
npm run typecheck

# apps/web
npm run typecheck
```

---

## 8. Seguridad mínima antes de abrir al público

- `JWT_SECRET` largo y aleatorio; `AUTH_DEV_CODE` vacío; `WEB_ORIGIN` con el dominio real.
- HTTPS (Railway lo da), backups de Postgres y prueba de restauración.
- Moderación de imágenes/audio y KYC real antes de escalar.
- Términos, privacidad, política de reembolsos y verificación de edad (18+).
- Revisar la lista de negocios restringidos de la pasarela y la estructura legal/sanciones.
- No guardar secretos en el repo; usar variables de Railway.

---

*Scaffold generado y verificado: `typecheck` de API y web OK, build de API OK, build de Next OK (11 rutas) y smoke test de la API (`/` y `/gifts`). También se probó el flujo completo en local con Postgres: login OTP, plan demo, postulación, match, chat, regalo (65/35 en el ledger), billetera y panel admin.*
