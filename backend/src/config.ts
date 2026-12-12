import { z } from 'zod';

const DEV_JWT_SECRET = 'dev-only-jwt-secret-change-me-0123456789';
const DEV_OTP_SECRET = 'dev-only-otp-secret-change-me';

const booleanString = z.enum(['true', 'false']).transform((v) => v === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1).default('postgres://rapid:rapid@localhost:5433/rapid_dispatch'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters').default(DEV_JWT_SECRET),
  JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(8 * 60 * 60),

  OTP_SECRET: z.string().min(16, 'OTP_SECRET must be at least 16 characters').default(DEV_OTP_SECRET),
  OTP_TEST_MODE: booleanString.default(true),
  OTP_TTL_SECONDS: z.coerce.number().int().positive().default(5 * 60),
  OTP_RESEND_SECONDS: z.coerce.number().int().nonnegative().default(60),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
});

export interface Config {
  env: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  corsOrigin: string;
  jwt: {
    secret: string;
    expiresInSeconds: number;
  };
  otp: {
    secret: string;
    /** When true, the OTP is also returned in the API response so it can be tested without SMS. */
    testMode: boolean;
    ttlSeconds: number;
    resendSeconds: number;
    maxAttempts: number;
  };
}

/** Builds the typed config from an environment object. Throws with every problem listed. */
export function parseConfig(env: NodeJS.ProcessEnv): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  const e = result.data;

  if (e.NODE_ENV === 'production' && (e.JWT_SECRET === DEV_JWT_SECRET || e.OTP_SECRET === DEV_OTP_SECRET)) {
    throw new Error('JWT_SECRET and OTP_SECRET must be set to real secrets in production');
  }

  return {
    env: e.NODE_ENV,
    port: e.PORT,
    databaseUrl: e.DATABASE_URL,
    corsOrigin: e.CORS_ORIGIN,
    jwt: { secret: e.JWT_SECRET, expiresInSeconds: e.JWT_EXPIRES_IN_SECONDS },
    otp: {
      secret: e.OTP_SECRET,
      testMode: e.OTP_TEST_MODE,
      ttlSeconds: e.OTP_TTL_SECONDS,
      resendSeconds: e.OTP_RESEND_SECONDS,
      maxAttempts: e.OTP_MAX_ATTEMPTS,
    },
  };
}

/** Loads backend/.env (if present) into process.env, then parses it. Used by entry points only. */
export function loadConfig(): Config {
  try {
    process.loadEnvFile();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  return parseConfig(process.env);
}
