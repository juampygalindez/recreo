import type { Config } from './config.ts';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}
export type SendMail = (mail: Mail) => Promise<void>;

export function createMailer(config: Config): SendMail {
  const { mail } = config;
  if (!mail) return async m => console.log(`\n--- mail to ${m.to} ---\n${m.subject}\n\n${m.text}\n---`);
  return async m => {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: { authorization: `Bearer ${mail.resendKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: mail.from, to: [m.to], subject: m.subject, text: m.text }),
    });
    if (!res.ok) throw new Error(`mail provider answered ${res.status}`);
  };
}
