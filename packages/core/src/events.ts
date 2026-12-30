import type { NoteKind } from './model.ts';
import { newId } from './model.ts';
import type { C, Now, S } from './queries.ts';
import { notesOf, students } from './queries.ts';
import type { Store, Writer } from './store.ts';
import { clean, norm } from './text.ts';

/** How each kind reads as a button, and what is written when nothing is added. */
export const EVENTS: Record<NoteKind, { name: string; text: string }> = {
  good: { name: 'Participó', text: 'Participó en clase' },
  extra: { name: 'Punto extra', text: 'Sumó un punto extra' },
  missing: { name: 'No entregó', text: 'No entregó lo pedido' },
  conduct: { name: 'Conducta', text: 'Llamado de atención' },
  help: { name: 'Le cuesta', text: 'Necesita ayuda con el tema' },
};
/** Good things add up; the rest is only counted. */
export const isGood = (k: NoteKind | undefined) => k === 'good' || k === 'extra';

/** Whether the words are said, and not to deny them: "no se portó mal" is no warning. The "no" of another part does not count. */
const said = (t: string, words: RegExp) => {
  const at = t.search(words);
  if (at < 0) return false;
  const before = t
    .slice(0, at)
    .split(/[.,]| (?:y|pero|aunque|porque) /)
    .at(-1)!;
  return !/\b(no|ni|sin|nunca|tampoco|casi|poco|dejo)\b/.test(before);
};
/** What a sentence is about. Only what is clear: anything else stays a plain observation. */
export function noteKind(text: string): NoteKind | undefined {
  const t = norm(text);
  if (/\bpuntos? (extra|adicional|de mas|a favor)|\bporotos?\b/.test(t))
    return /\b(sin|no)\b.*\b(punto|poroto)/.test(t) ? undefined : 'extra';
  if (
    /\b(no|ni|sin|nunca|tampoco) (me |nos |lo |la |los |las |hizo ni )?(entreg|trajo|trajeron|hizo la tarea|hicieron la tarea|presento)|\bdebe (el|la|los|las|un|una) (tp|trabajo|tarea|carpeta|entrega)/.test(
      t,
    )
  )
    return 'missing';
  if (
    said(
      t,
      /llamados? de atencion|port(o|aron|a|an) (muy |re |bastante )?mal|mala conducta|mal comportamiento|falt(o|aron|a) el respeto|insult|peleo|pelearon|le pego|molest(o|a|aron|an)\b|interrump/,
    )
  )
    return 'conduct';
  if (said(t, /\bles? cuesta|\bdificultad|\bno (entiende|entendio|comprende|comprendio)|se traba/)) return 'help';
  if (/particip\w* (poco|nada)/.test(t)) return undefined;
  if (said(t, /particip|\bexcelente|muy (bien|buen|buena)|ayud(o|a) a|se destac|port(o|aron) (muy )?bien/)) return 'good';
  return undefined;
}
/** The row of an observation, the same from a touch, a sentence or the student's card. */
export function putNote(w: Writer, student: string, date: string, text: string, kind = noteKind(text)): string {
  const id = newId();
  w.put('note', id, { student, date, text: clean(text, 600), ...(kind ? { kind } : {}) });
  return id;
}
/** The same event for one or several students, as one change. Returns the notes it wrote. */
export function logEvent(db: Store, who: string[], kind: NoteKind, now: Now, text = ''): string[] {
  if (!who.length) return [];
  return db.tx(w => who.map(id => putNote(w, id, now.today, clean(text, 600) || EVENTS[kind].text, kind)));
}
/** Other words for a note. It stays the kind of event it was. */
export const editNote = (db: Store, id: string, text: string) => {
  const t = clean(text, 600);
  if (t) db.tx(w => w.patch('note', id, { text: t }));
};
export type Tally = Record<NoteKind, number>;
export function tally(db: Store, student: string, from = ''): Tally {
  const n: Tally = { good: 0, extra: 0, missing: 0, conduct: 0, help: 0 };
  for (const x of notesOf(db, student)) if (x.kind && x.date >= from) n[x.kind]++;
  return n;
}
/** What was noted about anyone in the course, the newest first. */
export const courseNotes = (db: Store, c: C, from = '') =>
  db.memo(`notes/${c.id}/${from}`, () =>
    students(db, c)
      .flatMap((s: S) => notesOf(db, s.id).flatMap(n => (n.date >= from ? [{ ...n, who: s }] : [])))
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
  );
