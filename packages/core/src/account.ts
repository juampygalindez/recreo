import type { Name } from './text.ts';
import type { Store } from './store.ts';
import { AuthLost, type SyncRequest, type SyncResponse, type Transport } from './sync.ts';

export interface User {
  id: string;
  name: string;
  email: string;
}
/** `message` is ready to show to the teacher. */
export class ApiError extends Error {}

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: 'El correo o la contraseña no coinciden.',
  USER_ALREADY_EXISTS: 'Ya hay una cuenta con ese correo. Entrá con tu contraseña.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Ya hay una cuenta con ese correo. Entrá con tu contraseña.',
  INVALID_EMAIL: 'Revisá el correo: parece incompleto.',
  PASSWORD_TOO_SHORT: 'La contraseña necesita al menos 8 caracteres.',
  INVALID_PASSWORD: 'La contraseña no es correcta.',
  INVALID_TOKEN: 'Ese enlace ya venció. Pedí uno nuevo.',
};

export interface ApiOptions {
  /** Empty on the web, where the server and the app share the origin. */
  base: string;
  online(): boolean;
  /** The phone sends a token; the browser uses its cookie. */
  token?: { get(): string | null; set(token: string | null): void };
}
export type Api = ReturnType<typeof createApi>;

export function createApi({ base, online, token }: ApiOptions) {
  async function call(path: string, init: { body?: unknown; type?: string; signal?: AbortSignal } = {}): Promise<Response> {
    const bearer = token?.get(),
      raw = init.type !== undefined;
    let res: Response;
    try {
      res = await fetch(base + path, {
        method: init.body === undefined ? 'GET' : 'POST',
        credentials: token ? 'omit' : 'same-origin',
        headers: {
          ...(init.body === undefined ? {} : { 'content-type': init.type ?? 'application/json' }),
          ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
        },
        ...(init.body === undefined ? {} : { body: raw ? (init.body as BodyInit) : JSON.stringify(init.body) }),
        ...(init.signal ? { signal: init.signal } : {}),
      });
    } catch (e) {
      if (init.signal?.aborted) throw e;
      throw new ApiError(
        online()
          ? 'No pudimos comunicarnos con el servidor. Probá de nuevo en un rato.'
          : 'No hay internet. Probá cuando vuelva la conexión.',
      );
    }
    const fresh = res.headers.get('set-auth-token');
    if (fresh) token?.set(fresh);
    return res;
  }
  async function auth<T>(path: string, body: unknown): Promise<T> {
    const res = await call(`/api/auth/${path}`, { body }),
      data = (await res.json().catch(() => null)) as { code?: string } | null;
    if (res.ok) return data as T;
    if (res.status === 429) throw new ApiError('Hubo muchos intentos seguidos. Esperá un minuto y probá de nuevo.');
    throw new ApiError(MESSAGES[data?.code ?? ''] ?? 'Algo falló de nuestro lado. Probá de nuevo en un rato.');
  }
  const user = ({ user: u }: { user: User }): User => ({ id: u.id, name: u.name, email: u.email });

  const transport: Transport = {
    online,
    async send(req: SyncRequest, signal: AbortSignal): Promise<SyncResponse> {
      const res = await call('/v1/sync', { body: req, signal });
      // 409: someone else signed in on this device
      if (res.status === 401 || res.status === 409) throw new AuthLost();
      if (!res.ok) throw new ApiError(`sync ${res.status}`);
      return (await res.json()) as SyncResponse;
    },
  };
  return {
    transport,
    signUp: async (d: { name: string; email: string; password: string }) => user(await auth('sign-up/email', d)),
    signIn: async (d: { email: string; password: string }) => user(await auth('sign-in/email', d)),
    signOut: async () => {
      try {
        await auth('sign-out', {});
      } finally {
        token?.set(null);
      }
    },
    forgotPassword: (email: string) => auth('request-password-reset', { email }),
    resetPassword: (t: string, newPassword: string) => auth('reset-password', { token: t, newPassword }),
    deleteAccount: async (password: string) => {
      await auth('delete-user', { password });
      token?.set(null);
    },
    /** Whether this server can read a photographed list. */
    async canReadPhotos(): Promise<boolean> {
      const res = await call('/v1/config');
      return res.ok && ((await res.json()) as { photo: boolean }).photo;
    },
    async readPhoto(image: Blob | ArrayBuffer | Uint8Array, type: string): Promise<Name[]> {
      const res = await call('/v1/roster/photo', { body: image, type });
      if (res.ok) return ((await res.json()) as { names: Name[] }).names;
      throw new ApiError(
        res.status === 429
          ? 'Llegaste al máximo de fotos por hoy. Podés pegar la lista o subir un Excel.'
          : res.status === 401
            ? 'Tu sesión venció. Entrá de nuevo para leer fotos.'
            : 'No pudimos leer esa foto. Probá con más luz, o pegá la lista.',
      );
    },
  };
}

export const accountOf = (db: Store): User | null =>
  db.meta.account ? { id: db.meta.account, name: db.meta.name ?? '', email: db.meta.email ?? '' } : null;
/**
 * Ties this device's data to an account. What was loaded before signing in goes up with it.
 * Returns false when the data belongs to someone else: the caller has to wipe it first.
 */
export function joinAccount(db: Store, u: User): boolean {
  const mine = db.meta.account;
  if (mine && mine !== u.id) return false;
  db.setMeta({ account: u.id, name: u.name, email: u.email, ...(mine ? {} : { cursor: '0' }) });
  if (!mine) db.markAllDirty();
  return true;
}
/** First use: nobody set anything up yet, or the setup was left halfway. */
export const needsSetup = (db: Store) =>
  !db.ephemeral && (db.meta.setup === 'open' || (db.meta.setup !== 'done' && !db.all('school').length));
