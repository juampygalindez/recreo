import { isRestricted, TABLES, type Table, type Tables } from './model.ts';
import type { Row, Store } from './store.ts';

/** A copy file is the live rows as JSON. A PPI never goes in it: not its rows, nor the record that one was changed. */
const APP = 'recreo.copy',
  VERSION = 1;
export interface Copy {
  /** When it was made, in milliseconds. */
  made: number;
  rows: (Row & { d: object })[];
  schools: number;
  courses: number;
  students: number;
  marks: number;
}

export const makeCopy = (db: Store, made = Date.now()) =>
  JSON.stringify({ app: APP, version: VERSION, made, rows: db.liveRows().filter(r => !isRestricted(r.c, r.d!)) });

const OTHER = 'Este archivo no es una copia de Recreo.',
  BROKEN = 'El archivo está cortado o dañado.',
  NEWER = 'Esta copia es de una versión más nueva de Recreo. Actualizá la app.',
  UNKNOWN = 'La copia tiene datos que esta versión no conoce. Actualizá la app.';
const plain = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const moment = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) > 0;
/** The same ids the server takes, without the names every object already has. */
const good = (id: unknown): id is string =>
  typeof id === 'string' && /^[\w.:-]{1,120}$/.test(id) && !['__proto__', 'constructor', 'prototype'].includes(id);

/** Checks a file before anything of it is written. The error is said to the teacher as it is. */
export function readCopy(text: string): Copy | { error: string } {
  if (!text.trim()) return { error: 'El archivo está vacío.' };
  let file: unknown;
  try {
    file = JSON.parse(text, (k, v: unknown) => {
      if (k === '__proto__') throw new Error(k);
      return v;
    });
  } catch {
    return { error: text.startsWith(`{"app":"${APP}"`) ? BROKEN : OTHER };
  }
  if (!plain(file) || file.app !== APP) return { error: OTHER };
  const { version, made, rows } = file;
  if (typeof version === 'number' && version > VERSION) return { error: NEWER };
  if (version !== VERSION || !moment(made) || !Array.isArray(rows)) return { error: BROKEN };
  const seen = new Set<string>(),
    out: Copy['rows'] = [],
    count: Partial<Record<Table, number>> = {};
  for (const x of rows as unknown[]) {
    if (!plain(x) || typeof x.c !== 'string') return { error: BROKEN };
    const c = x.c as Table,
      { id, d, at } = x;
    if (!TABLES.includes(c)) return { error: UNKNOWN };
    if (!good(id) || !plain(d) || !moment(at) || isRestricted(c, d) || seen.has(`${c}/${id}`)) return { error: BROKEN };
    seen.add(`${c}/${id}`);
    count[c] = (count[c] ?? 0) + 1;
    out.push({ c, id, d, at });
  }
  return {
    made,
    rows: out,
    schools: count.school ?? 0,
    courses: count.course ?? 0,
    students: count.student ?? 0,
    marks: count.mark ?? 0,
  };
}

/** A day of a student is a sign or an absence, in two tables under one id. Being late goes with either. */
function replaced(db: Store, { c, id, d, at }: Copy['rows'][number]) {
  const other = c === 'work' ? 'attendance' : c === 'attendance' && (d as { v?: string }).v !== 'T' ? 'work' : null,
    here = other && db.row(other, id);
  return !!here && !!here.d && here.at > at && (here.d as { v?: string }).v !== 'T';
}
/**
 * Brings back what is missing here, also what was deleted, and replaces only what is older than the copy.
 * One change, so one undo. It never deletes. Answers how many rows it wrote.
 */
export function restoreCopy(db: Store, copy: Copy): number {
  // Decided before writing: what is restored now is newer than anything in the copy
  const rows = copy.rows.filter(r => {
    const mine = db.row(r.c, r.id);
    if (mine?.d && (mine.at >= r.at || JSON.stringify(mine.d) === JSON.stringify(r.d))) return false;
    return !replaced(db, r);
  });
  db.tx(w => {
    for (const { c, id, d } of rows) w.put(c, id, d as Tables[Table]);
  });
  return rows.length;
}
