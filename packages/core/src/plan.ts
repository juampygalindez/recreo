/** Individual pedagogical projects (PPI). Restricted: screens read this only behind the phone's lock. */
import type { Goal, PlanNote, PlanNoteKind, Ppi, With } from './model.ts';
import { newId } from './model.ts';
import type { Now } from './queries.ts';
import type { Store } from './store.ts';
import { clean } from './text.ts';

/** The one in force. */
export const planOf = (db: Store, student: string): With<Ppi> | null => {
  const p = db.get('plan', student);
  return p && !p.ended ? p : null;
};
const paragraph = (t: string, max: number) =>
  t
    .replace(/\u0000/g, '')
    .trim()
    .slice(0, max);
/** Starts it, changes it, or opens again one that was closed. Goals without words are dropped. */
export function savePlan(db: Store, student: string, d: { goals: Goal[]; focus: string[]; adaptations: string }, now: Now) {
  db.tx(w =>
    w.put('plan', student, {
      student,
      from: db.get('plan', student)?.from ?? now.today,
      goals: d.goals.flatMap(g => {
        const text = clean(g.text, 400);
        return text ? [{ ...g, text }] : [];
      }),
      focus: d.focus,
      adaptations: paragraph(d.adaptations, 3000),
    }),
  );
}
export const newGoal = (text = ''): Goal => ({ id: newId(), text, contents: [] });
/** Adds or takes one id and leaves the rest as they are, also those this screen cannot show. */
export const toggled = (ids: string[], id: string) => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]);
export function setGoalDone(db: Store, student: string, goal: string, done: boolean, now: Now) {
  const p = db.get('plan', student);
  if (!p) return;
  db.tx(w =>
    w.patch('plan', student, {
      goals: p.goals.map(g => {
        if (g.id !== goal) return g;
        const { done: _, ...open } = g;
        return done ? { ...open, done: now.today } : open;
      }),
    }),
  );
}
/** Closes it. What was recorded stays. */
export const endPlan = (db: Store, student: string, now: Now) => db.tx(w => w.patch('plan', student, { ended: now.today }));
export const deletePlan = (db: Store, student: string) =>
  db.tx(w => {
    for (const n of db.by('planNote', 'student', student)) w.del('planNote', n.id);
    w.del('plan', student);
  });
/** Advances and difficulties, the newest first. */
export const planNotes = (db: Store, student: string): With<PlanNote>[] =>
  db.by('planNote', 'student', student).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
export function addPlanNote(db: Store, student: string, kind: PlanNoteKind, text: string, now: Now, goal?: string): boolean {
  const t = clean(text, 1200);
  if (t) db.tx(w => w.put('planNote', newId(), { student, date: now.today, kind, text: t, ...(goal ? { goal } : {}) }));
  return !!t;
}
export const deletePlanNote = (db: Store, id: string) => db.tx(w => w.del('planNote', id));
