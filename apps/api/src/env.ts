const isProd = process.env.NODE_ENV === 'production';
try {
  if (!isProd) {
    (process as unknown as { loadEnvFile?: (p: string) => void }).loadEnvFile?.('.env');
  }
} catch {
  // sin .env: usamos variables del entorno
}

function req(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 8080),
  databaseUrl: req('DATABASE_URL', 'postgresql://postgres:postgres@localhost:5432/puente?schema=public'),
  redisUrl: process.env.REDIS_URL || '',
  jwtSecret: req('JWT_SECRET', 'dev-secret-change-me-please-32chars-min'),
  webOrigin: process.env.WEB_ORIGIN || '*',
  authDevCode: process.env.AUTH_DEV_CODE || '',
  adminEmail: process.env.ADMIN_EMAIL || '',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  mailFrom: process.env.MAIL_FROM || 'Puente <hola@puente.local>',
  resendApiKey: process.env.RESEND_API_KEY || '',
  deeplApiKey: process.env.DEEPL_API_KEY || '',
  paymentProvider: (process.env.PAYMENT_PROVIDER || 'manual').toLowerCase() === 'stripe' ? 'stripe' : 'manual',
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  stripeSuccessUrl: process.env.STRIPE_SUCCESS_URL || '',
  stripeCancelUrl: process.env.STRIPE_CANCEL_URL || '',
} as const;

if (env.nodeEnv === 'production' && env.jwtSecret.startsWith('dev-secret')) {
  throw new Error('Configura un JWT_SECRET seguro en producción');
}
