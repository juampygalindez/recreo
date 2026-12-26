import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type pg from 'pg';
import { z } from 'zod';

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];
export const PHOTOS_A_DAY = 30,
  PHOTO_BYTES = 5 * 1024 * 1024;
export type ReadPhoto = (image: Buffer, type: PhotoType) => Promise<{ last: string; first: string }[]>;

const List = z.object({ names: z.array(z.object({ last: z.string(), first: z.string() })) });
const PROMPT = `The image is a photo of a class list from a secondary school in Argentina, printed or handwritten.
Return every student in the order of the list. "last" is the surname, "first" the given names. Lists usually write the surname first, often followed by a comma.
Keep accents and ñ. Write names in normal capitalisation. Leave out numbers, ID numbers, marks, headings and crossed-out lines.
If a name cannot be read, leave it out instead of guessing. If the image is not a list of people, return an empty list.`;

export function createPhotoReader(apiKey: string): ReadPhoto {
  const client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 });
  return async (image, type) => {
    const res = await client.beta.messages.parse({
      model: 'claude-opus-5-6',
      max_tokens: 16_000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: betaZodOutputFormat(List) },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: type, data: image.toString('base64') } },
            { type: 'text', text: PROMPT },
          ],
        },
      ],
    });
    if (res.stop_reason !== 'end_turn' || !res.parsed_output) throw new Error(`no usable answer: ${res.stop_reason}`);
    return res.parsed_output.names.slice(0, 80);
  };
}

/** Counts the attempt before calling the model, so a loop cannot run up the bill. */
export async function takePhotoTurn(pool: pg.Pool, account: string): Promise<boolean> {
  await pool.query('insert into sync_account (id) values ($1) on conflict do nothing', [account]);
  const r = await pool.query(
    `update sync_account set photos = case when photo_day = current_date then photos + 1 else 1 end, photo_day = current_date
    where id = $1 and (photo_day is distinct from current_date or photos < $2)`,
    [account, PHOTOS_A_DAY],
  );
  return r.rowCount === 1;
}
