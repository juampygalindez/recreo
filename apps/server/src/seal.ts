import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * Restricted rows are stored as `{ _sealed: 'v1.<nonce>.<ciphertext and tag>' }`, AES-256-GCM. The account, table and
 * id are authenticated with it, so a sealed value opens only in its own row. A client cannot send `_sealed`: unknown
 * fields are dropped before.
 */
const TAG = 16;
export const DEV_KEY = createHash('sha256').update('recreo-development-data-key').digest();

/** 32 bytes in base64, as `openssl rand -base64 32` writes them, or null. */
export const parseKey = (text: string) => (/^[A-Za-z0-9+/]{43}=$/.test(text) ? Buffer.from(text, 'base64') : null);

const place = (account: string, c: string, id: string) => Buffer.from(JSON.stringify([account, c, id]));

export function seal(key: Buffer, account: string, c: string, id: string, d: object): { _sealed: string } {
  const nonce = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG }).setAAD(place(account, c, id)),
    body = Buffer.concat([cipher.update(JSON.stringify(d), 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return { _sealed: `v1.${nonce.toString('base64')}.${body.toString('base64')}` };
}
/** What was stored before sealing comes back as it is. Null when a sealed value does not open here. */
export function open(key: Buffer, account: string, c: string, id: string, d: object): object | null {
  if (!('_sealed' in d)) return d;
  try {
    const [version, nonce, data] = String(d._sealed).split('.'),
      body = Buffer.from(data!, 'base64');
    if (version !== 'v1') return null;
    const cipher = createDecipheriv('aes-256-gcm', key, Buffer.from(nonce!, 'base64'), { authTagLength: TAG })
      .setAAD(place(account, c, id))
      .setAuthTag(body.subarray(-TAG));
    return JSON.parse(Buffer.concat([cipher.update(body.subarray(0, -TAG)), cipher.final()]).toString('utf8')) as object;
  } catch {
    return null;
  }
}
