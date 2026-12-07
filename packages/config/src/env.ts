import { z } from 'zod';

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

const commaSeparatedUrls = z
  .string()
  .min(1)
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()).min(1));

const PLACEHOLDER_MARKER = 'change-me';

/** Environment contract for apps/api. Parsed once at startup; the process exits on failure. */
export const apiEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_HOST: z.string().min(1).default('0.0.0.0'),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    API_CORS_ORIGINS: commaSeparatedUrls,
    API_TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
    API_SWAGGER_ENABLED: booleanString.default(false),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
    RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(120),
    /** Public web origin used to build links in emails (verify email, reset password). */
    APP_WEB_URL: z.url().default('http://localhost:3000'),
    /** 'console' prints emails (incl. links) to the log — development only. 'disabled' sends nothing. */
    EMAIL_TRANSPORT: z.enum(['console', 'disabled', 'brevo']).default('console'),
    /** Secret. Set only in the hosting provider's environment settings, never in the repository. */
    EMAIL_API_KEY: z.string().min(10).optional(),
    /** Sender address; must be verified with the email provider. */
    EMAIL_FROM: z.email().optional(),
    EMAIL_FROM_NAME: z.string().min(1).max(80).default('ImpactAlign'),
    SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(1440).default(720),
    SESSION_ABSOLUTE_HOURS: z.coerce.number().int().min(1).max(720).default(168),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    AUTH_MAX_FAILED_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
    AUTH_LOCKOUT_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
    /** Per-IP limit for credential endpoints (login, register, forgot/reset password). */
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),
    /** Directory for private evidence files (local disk). Use object storage in production. */
    UPLOAD_DIR: z.string().min(1).default('./storage/uploads'),
    /** 'local' = disk (development and tests). 's3' = S3-compatible object storage (Cloudflare R2, AWS S3). */
    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    S3_BUCKET: z.string().min(3).max(63).optional(),
    /** Use 'auto' for Cloudflare R2. */
    S3_REGION: z.string().min(1).default('auto'),
    /** Needed for R2 (https://<account-id>.r2.cloudflarestorage.com); leave empty for AWS S3. */
    S3_ENDPOINT: z.url().optional(),
    /** Secrets. Set only in the hosting provider's environment settings, never in the repository. */
    S3_ACCESS_KEY_ID: z.string().min(8).optional(),
    S3_SECRET_ACCESS_KEY: z.string().min(16).optional(),
    HEALTH_CHECK_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(2_000),
    MONGODB_URI: z
      .string()
      .min(1)
      .refine((v) => v.startsWith('mongodb://') || v.startsWith('mongodb+srv://'), {
        message: 'must start with mongodb:// or mongodb+srv://',
      }),
    REDIS_URL: z
      .string()
      .min(1)
      .refine((v) => v.startsWith('redis://') || v.startsWith('rediss://'), {
        message: 'must start with redis:// or rediss://',
      }),
  })
  .superRefine((env, ctx) => {
    if (env.EMAIL_TRANSPORT === 'brevo') {
      if (!env.EMAIL_API_KEY) {
        ctx.addIssue({ code: 'custom', path: ['EMAIL_API_KEY'], message: 'required for brevo' });
      }
      if (!env.EMAIL_FROM) {
        ctx.addIssue({ code: 'custom', path: ['EMAIL_FROM'], message: 'required for brevo' });
      }
    }
    if (env.STORAGE_DRIVER === 's3') {
      for (const name of ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const) {
        if (!env[name]) {
          ctx.addIssue({
            code: 'custom',
            path: [name],
            message: 'required when STORAGE_DRIVER=s3',
          });
        }
      }
    }
    if (env.NODE_ENV !== 'production') return;
    const addIssue = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });

    if (env.MONGODB_URI.includes(PLACEHOLDER_MARKER)) {
      addIssue('MONGODB_URI', 'contains a placeholder credential; set a real secret');
    }
    if (env.REDIS_URL.includes(PLACEHOLDER_MARKER)) {
      addIssue('REDIS_URL', 'contains a placeholder credential; set a real secret');
    }
    if (env.API_CORS_ORIGINS.some((origin) => !origin.startsWith('https://'))) {
      addIssue('API_CORS_ORIGINS', 'must use https:// origins in production');
    }
    if (env.EMAIL_TRANSPORT === 'console') {
      addIssue('EMAIL_TRANSPORT', "'console' would log secret links; use a real email transport");
    }
    if (!env.APP_WEB_URL.startsWith('https://')) {
      addIssue('APP_WEB_URL', 'must use https:// in production');
    }
    if (env.API_SWAGGER_ENABLED) {
      addIssue('API_SWAGGER_ENABLED', 'API docs UI must be disabled in production');
    }
  });

export type ApiEnv = z.infer<typeof apiEnvSchema>;

export class EnvValidationError extends Error {
  readonly issues: readonly string[];
  constructor(scope: string, issues: readonly string[]) {
    super(`Invalid ${scope} environment:\n${issues.map((i) => `  - ${i}`).join('\n')}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

function formatIssues(error: z.ZodError): string[] {
  // Only variable names and messages — never the offending values (they may be secrets).
  return error.issues.map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`);
}

export function parseApiEnv(source: Record<string, string | undefined>): ApiEnv {
  const result = apiEnvSchema.safeParse(source);
  if (!result.success) throw new EnvValidationError('API', formatIssues(result.error));
  return result.data;
}

/** Environment contract for the Next.js apps (public values only — never secrets). */
export const webEnvSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.url().default('http://localhost:3000'),
  NEXT_PUBLIC_API_URL: z.url().default('http://localhost:4000'),
});

export type WebEnv = z.infer<typeof webEnvSchema>;

export function parseWebEnv(source: Record<string, string | undefined>): WebEnv {
  const result = webEnvSchema.safeParse(source);
  if (!result.success) throw new EnvValidationError('web', formatIssues(result.error));
  return result.data;
}
