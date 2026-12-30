import { expect, test } from 'vitest';
import * as r from './index.ts';

const now = { today: '2026-11-19', time: '09:12' };
function room() {
  const db = new r.Store(),
    school = r.addSchool(db, 'EES 1', now)!;
  r.addCourses(db, school, '5A Literatura');
  const c = r.courses(db)[0]!;
  r.addStudents(db, c.group, [
    { last: 'Pérez', first: 'Juan' },
    { last: 'Gómez', first: 'María' },
  ]);
  const [maria, juan] = r.students(db, c) as [r.S, r.S];
  return { db, c, maria, juan };
}

test('one touch notes the same event for several students, and one undo takes it back', () => {
  const { db, c, maria, juan } = room();
  r.logEvent(db, [maria.id, juan.id], 'good', now);
  expect(r.courseNotes(db, c).map(n => [n.who.first, n.kind, n.text, n.date])).toEqual([
    ['Juan', 'good', 'Participó en clase', now.today],
    ['María', 'good', 'Participó en clase', now.today],
  ]);
  db.undo();
  expect(r.courseNotes(db, c)).toEqual([]);
});

test('a detail replaces the usual words and keeps the kind', () => {
  const { db, juan } = room();
  r.logEvent(db, [juan.id], 'conduct', now, 'Dos avisos por hablar');
  expect(r.notesOf(db, juan.id)[0]).toMatchObject({ kind: 'conduct', text: 'Dos avisos por hablar' });
});

test('counts by kind, also from a date on', () => {
  const { db, juan } = room();
  r.logEvent(db, [juan.id], 'good', { ...now, today: '2026-10-01' });
  r.logEvent(db, [juan.id], 'extra', now);
  r.addNote(db, juan.id, 'Vino con el libro nuevo', now);
  expect(r.tally(db, juan.id)).toEqual({ good: 1, extra: 1, missing: 0, conduct: 0, help: 0 });
  expect(r.tally(db, juan.id, '2026-11-01')).toMatchObject({ good: 0, extra: 1 });
});

test.each<[string, r.NoteKind | undefined]>([
  ['Se portó mal durante la clase y tuvo dos llamados de atención', 'conduct'],
  ['Participó muy bien y merece un punto adicional', 'extra'],
  ['Participó muy bien', 'good'],
  ['No entregó el trabajo práctico', 'missing'],
  ['Debe el TP de poesía', 'missing'],
  ['Le cuesta sostener la lectura en voz alta', 'help'],
  ['No participó', undefined],
  ['No molestó en toda la hora', undefined],
  ['No se portó mal', undefined],
  ['Nunca le faltó el respeto a nadie', undefined],
  ['Hoy no le cuesta nada', undefined],
  ['Leyó sin dificultad', undefined],
  ['No se destacó', undefined],
  ['No es muy bueno en esto', undefined],
  ['No estudió y se portó mal', 'conduct'],
  ['No terminó, le cuesta la sintaxis', 'help'],
  ['No faltó nunca, muy bien', 'good'],
  ['Entregó el trabajo', undefined],
  ['Llegó tarde', undefined],
])('"%s" is %s', (text, kind) => expect(r.noteKind(text)).toBe(kind));

test('a dictated note is saved with its kind', () => {
  const { db, c, juan } = room();
  r.saveVoice(db, r.parseVoice(db, 'Juan Pérez se portó mal durante la clase', c.id, now).items);
  expect(r.notesOf(db, juan.id)[0]?.kind).toBe('conduct');
});

test('a detail added later changes the words, not the kind, and is one undo', () => {
  const { db, juan } = room(),
    [id] = r.logEvent(db, [juan.id], 'good', now);
  r.editNote(db, id!, 'No entregó la carpeta pero expuso muy bien');
  expect(r.notesOf(db, juan.id)[0]).toMatchObject({ kind: 'good', text: 'No entregó la carpeta pero expuso muy bien' });
  r.editNote(db, id!, '  ');
  db.undo();
  expect(r.notesOf(db, juan.id)[0]).toMatchObject({ kind: 'good', text: 'Participó en clase' });
});
