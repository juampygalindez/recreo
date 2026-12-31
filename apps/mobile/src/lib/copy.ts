import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

const PREFIX = 'recreo-copia-',
  MAX = 40 * 1024 * 1024;

/**
 * A copy has names and marks in the clear. The one that was handed to the share menu is removed the next time:
 * whoever receives it may still be reading it when the menu closes.
 */
export function dropCopies() {
  try {
    for (const f of Paths.cache.list()) if (f instanceof File && f.name.startsWith(PREFIX)) f.delete();
  } catch (e) {
    console.warn(e);
  }
}
/** Opens the phone's share menu with the copy of a day. */
export async function shareCopy(text: string, day: string) {
  dropCopies();
  const f = new File(Paths.cache, `${PREFIX}${day}.json`);
  f.write(text);
  await shareAsync(f.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Guardar la copia' });
}
/** The text of the chosen file, or null when the picker is closed. Any type: phones disagree about what a `.json` is. */
export async function pickCopy(): Promise<string | null> {
  const r = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: true }),
    a = r.assets?.[0];
  if (!a) return null;
  const f = new File(a.uri);
  try {
    if ((f.size ?? 0) > MAX) throw new Error('size');
    return await f.text();
  } finally {
    try {
      f.delete();
    } catch {
      /* the cache cleans itself */
    }
  }
}
