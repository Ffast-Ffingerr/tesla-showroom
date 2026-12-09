const { z } = require('zod');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_BASE_URL: z.string().url().default('http://localhost:3000'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  DATABASE_URL: z.string().min(1),
  PG_SSL: z.enum(['true', 'false']).default('false'),
  SESSION_SECRET: z.string().min(16),
  CSRF_SECRET: z.string().min(16),
  COOKIE_SECRET: z.string().min(16),
  STRIPE_PUBLISHABLE_KEY: z.string().default(''),
  STRIPE_SECRET_KEY: z.string().default(''),
  STRIPE_WEBHOOK_SECRET: z.string().default(''),
  PAYPAL_ENV: z.enum(['sandbox', 'live']).default('sandbox'),
  PAYPAL_CLIENT_ID: z.string().default(''),
  PAYPAL_CLIENT_SECRET: z.string().default(''),
  PAYPAL_WEBHOOK_ID: z.string().default(''),
  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  EMAIL_FROM: z.string().default('no-reply@example.com'),
  GOOGLE_MAPS_API_KEY: z.string().default(''),
  DEFAULT_APPOINTMENT_FEE_CENTS: z.coerce.number().int().nonnegative().default(15000),
  DEFAULT_TAX_RATE_BPS: z.coerce.number().int().nonnegative().default(825),
  VEHICLE_DEPOSIT_MODE: z.enum(['true', 'false']).default('false'),
  VEHICLE_DEPOSIT_CENTS: z.coerce.number().int().nonnegative().default(250000),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

module.exports = parsed.data;
