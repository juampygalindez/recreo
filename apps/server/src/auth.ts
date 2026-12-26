import { betterAuth } from 'better-auth';
import { bearer } from 'better-auth/plugins/bearer';
import type pg from 'pg';
import type { Config } from './config.ts';
import type { SendMail } from './mail.ts';

/** Written by our own middleware from the socket or the trusted proxy, never taken from the client. */
export const IP_HEADER = 'x-recreo-ip';
const DAY = 86_400;

export function createAuth(pool: pg.Pool, config: Config, send: SendMail) {
  // Not awaited: the response time must not reveal whether the address has an account
  const post = (to: string, subject: string, text: string) => {
    send({ to, subject, text }).catch((e: Error) => console.error(JSON.stringify({ level: 'error', at: 'mail', message: e.message })));
  };
  return betterAuth({
    database: pool,
    baseURL: config.baseUrl,
    secret: config.secret,
    trustedOrigins: [config.baseUrl],
    telemetry: { enabled: false },
    plugins: [bearer()],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) =>
        post(
          user.email,
          'Cambiar tu contraseña de Recreo',
          `Hola.\n\nPara elegir una contraseña nueva, abrí este enlace:\n${config.baseUrl}/clave?token=${encodeURIComponent(token)}\n\nVence en una hora. Si no lo pediste, ignorá este mensaje.`,
        ),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendVerificationEmail: async ({ user, url }) =>
        post(
          user.email,
          'Confirmá tu correo en Recreo',
          `Hola.\n\nConfirmá que este correo es tuyo:\n${url}\n\nSi no creaste una cuenta en Recreo, ignorá este mensaje.`,
        ),
    },
    user: { deleteUser: { enabled: true } },
    // A teacher should not have to sign in again during the school year
    session: { expiresIn: 90 * DAY, updateAge: DAY },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 60,
      // Per address. A whole school shares one, so these leave room for a staff room on its first day
      customRules: {
        '/sign-in/email': { window: 60, max: 20 },
        '/sign-up/email': { window: 3600, max: config.production ? 60 : 1000 },
        '/request-password-reset': { window: 3600, max: 5 },
        '/reset-password': { window: 60, max: 5 },
        '/delete-user': { window: 60, max: 5 },
      },
    },
    // Explicit, because the library turns these checks off when it detects a test runner
    advanced: {
      disableOriginCheck: false,
      disableCSRFCheck: false,
      ipAddress: { ipAddressHeaders: [IP_HEADER] },
      useSecureCookies: config.production,
    },
  });
}
export type Auth = ReturnType<typeof createAuth>;
