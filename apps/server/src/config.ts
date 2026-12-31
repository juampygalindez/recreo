import { DEV_KEY, parseKey } from './seal.ts';

/** Read once at start, so a missing value stops the process instead of failing on the first request. */
export interface Config {
  databaseUrl: string;
  port: number;
  baseUrl: string;
  secret: string;
  /** Seals the restricted rows at rest. */
  dataKey: Buffer;
  production: boolean;
  /** Set only behind a proxy that appends the real address to X-Forwarded-For. */
  trustProxy: boolean;
  mail: { resendKey: string; from: string } | null;
  anthropicKey: string | null;
  webDir: string | null;
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const production = env.NODE_ENV === 'production',
    missing: string[] = [];
  const need = (name: string, dev: string) => {
    const v = env[name];
    if (v) return v;
    if (production) missing.push(name);
    return dev;
  };
  const dataKey = env.DATA_KEY ? parseKey(env.DATA_KEY) : null;
  if (env.DATA_KEY && !dataKey) throw new Error('DATA_KEY must be 32 bytes in base64: openssl rand -base64 32');
  const config: Config = {
    production,
    databaseUrl: need('DATABASE_URL', 'postgres://recreo@127.0.0.1:5439/recreo'),
    baseUrl: need('BASE_URL', 'http://localhost:5173').replace(/\/$/, ''),
    secret: need('AUTH_SECRET', 'only-for-development-not-a-secret-0123456789'),
    dataKey: dataKey ?? DEV_KEY,
    port: Number(env.PORT ?? 8787),
    trustProxy: env.TRUST_PROXY === '1',
    mail: env.RESEND_API_KEY && env.MAIL_FROM ? { resendKey: env.RESEND_API_KEY, from: env.MAIL_FROM } : null,
    anthropicKey: env.ANTHROPIC_API_KEY || null,
    webDir: env.WEB_DIR || null,
  };
  if (!dataKey && production) missing.push('DATA_KEY');
  if (missing.length) throw new Error(`Missing environment variables: ${missing.join(', ')}`);
  if (production && config.secret.length < 32) throw new Error('AUTH_SECRET needs at least 32 characters');
  if (production && !config.baseUrl.startsWith('https://')) throw new Error('BASE_URL must use https');
  if (production && !config.mail) throw new Error('RESEND_API_KEY and MAIL_FROM are required, or nobody can recover a password');
  return config;
}
