/** What teachers type, paste and import. Pure functions. */
export interface Name {
  last: string;
  first: string;
}
export const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9., ]/g, ' ')
    .trim();
export const clean = (s: unknown, max = 80) =>
  String(s ?? '')
    .replace(/[<>\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    // Never half an emoji: Postgres refuses it
    .replace(/[\uD800-\uDBFF]$/, '');
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const fmt = (n: number | null | undefined) => (n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ','));
export const fmt1 = (n: number | null | undefined) => (n == null ? '' : fmt(Math.round(n * 10) / 10));
export const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

export type ParsedMark =
  { kind: 'empty' } | { kind: 'absent' } | { kind: 'mark'; n: number } | { kind: 'error'; message: string; suggestion: number | null };
export function parseMark(raw: unknown, min = 1, max = 10): ParsedMark {
  const t = String(raw ?? '').trim();
  if (!t) return { kind: 'empty' };
  if (/^a(us(ente)?)?\.?$/i.test(t)) return { kind: 'absent' };
  if (!/^\d+([.,]\d{1,2})?$/.test(t)) return { kind: 'error', message: `«${t}» no es una nota`, suggestion: null };
  const n = Number(t.replace(',', '.'));
  if (n >= min && n <= max) return { kind: 'mark', n };
  return {
    kind: 'error',
    message: `${t} está fuera de la escala ${min} a ${max}`,
    suggestion: n > max && n / 10 >= min && n / 10 <= max ? n / 10 : null,
  };
}
export const parseClip = (text: string) =>
  String(text)
    .replace(/\r/g, '')
    .replace(/\n$/, '')
    .split('\n')
    .map(r => r.split('\t').map(c => c.trim()));

/** The student a free-form name refers to. Null when nobody, or more than one person, fits. */
export function findStudent<S extends Name>(name: unknown, students: S[]): S | null {
  const q = norm(name)
    .replace(/[.,]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1);
  if (!q.length) return null;
  const words = (s: S) => norm(`${s.last} ${s.first}`).split(/\s+/);
  const hits = students.filter(s => {
    const w = words(s);
    return q.every(x => w.some(y => y.startsWith(x)));
  });
  if (hits.length < 2) return hits[0] ?? null;
  const exact = hits.filter(s => {
    const w = words(s);
    return q.every(x => w.includes(x));
  });
  return exact.length === 1 ? exact[0]! : null;
}

export type Quick<S> =
  | { who: S; kind: 'open' }
  | { who: S; kind: 'A' }
  | { who: S; kind: 'T' }
  | { who: S; kind: 'mark'; value: string }
  | { who: S; kind: 'note'; value: string };
/** "Benítez 8" / "Sofía llegó tarde" / "Bruno no trajo la carpeta" */
export function parseQuick<S extends Name>(text: string, students: S[]): Quick<S> | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  for (let k = Math.min(3, words.length); k > 0; k--) {
    const head = words.slice(0, k);
    if (!head.every(w => norm(w).length > 1 && !/\d/.test(w))) continue;
    const who = findStudent(head.join(' '), students);
    if (!who) continue;
    const rest = words.slice(k).join(' '),
      r = norm(rest);
    if (!rest) return { who, kind: 'open' };
    if (/^\d+([.,]\d+)?$/.test(r)) return { who, kind: 'mark', value: r.replace('.', ',') };
    if (/^(falto|falta|ausente|no vino)$/.test(r)) return { who, kind: 'A' };
    if (/^(tarde|llego tarde)$/.test(r)) return { who, kind: 'T' };
    return { who, kind: 'note', value: rest[0]!.toUpperCase() + rest.slice(1) };
  }
  return null;
}

export type Cell = string | number | boolean | Date | null | undefined;
export interface SheetMatch<S> {
  cols: { c: number; name: string }[];
  rows: { label: string; student: S | null; cells: Cell[] }[];
}
/** Matches an imported sheet against a course: which column has names, which ones have marks. */
export function readSheet<S extends Name>(rows: Cell[][], students: S[]): SheetMatch<S> | null {
  const width = Math.max(0, ...rows.map(r => r.length));
  const nameOf = (r: Cell[], c: number, two: boolean) => (two ? `${r[c] ?? ''} ${r[c + 1] ?? ''}` : r[c]);
  let best = { n: 0, c: 0, two: false };
  for (let c = 0; c < width; c++)
    for (const two of [false, true]) {
      const n = rows.filter(r => findStudent(nameOf(r, c, two), students)).length;
      if (n > best.n) best = { n, c, two };
    }
  if (!best.n) return null;
  const first = rows.findIndex(r => findStudent(nameOf(r, best.c, best.two), students));
  const head = first > 0 ? rows[first - 1]! : [];
  const body = rows.slice(first).filter(r => String(nameOf(r, best.c, best.two) ?? '').trim());
  const cols: { c: number; name: string }[] = [];
  for (let c = best.c + (best.two ? 2 : 1); c < width; c++)
    if (body.some(r => /^\d+([.,]\d+)?$/.test(String(r[c] ?? '').trim())))
      cols.push({ c, name: String(head[c] ?? '').trim() || `Columna ${c + 1}` });
  return {
    cols,
    rows: body.map(r => ({
      label: String(nameOf(r, best.c, best.two)).trim(),
      student: findStudent(nameOf(r, best.c, best.two), students),
      cells: r,
    })),
  };
}

const MINOR = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'en', 'a', 'al', 'da', 'di']);
export const title = (s: unknown) =>
  String(s ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .split(' ')
    .map((w, i) => (i && MINOR.has(w) ? w : w.replace(/(^|[-'’(])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())))
    .join(' ');

export type ParsedCourse = { ok: true; name: string; subject: string } | { ok: false; text: string };
/** "3B Lengua, 5° A: Literatura". A subject written once covers the courses next to it, unless `subject` says which one it is. */
export function parseCourses(text: string, subject = ''): ParsedCourse[] {
  const out = String(text)
    .split(/[,;\n]+|\s+y\s+(?=\d)|\s+(?=\d{1,2}\s*[°º]?\s*[a-z](?![a-zñáéíóú]))/i)
    .map(t => t.trim())
    .filter(Boolean)
    .map((t): ParsedCourse => {
      const m = t.match(
        /^(\d{1,2})\s*(?:ero|er|ro|do|to|mo|vo|no|[°ºª])?\s*(?:año\s*)?(?:["“']?(\d{1,2})\s*(?:[ªº°]|(?=[\s:–—-]|$))\s*|["“']?([a-z])["”']?(?=[\s:–—-]|$))?[\s:–—-]*(?:de\s+)?(.*)$/i,
      );
      if (!m) return { ok: false, text: t };
      return {
        ok: true,
        name: `${+m[1]!}°${m[2] ? ` ${+m[2]}ª` : m[3] ? ` ${m[3].toUpperCase()}` : ''}`,
        subject: m[4] ? m[4][0]!.toUpperCase() + m[4].slice(1) : '',
      };
    });
  const subjectOf = (c?: ParsedCourse) => (c?.ok ? c.subject : '');
  return out.map((c, i) =>
    !c.ok || c.subject
      ? c
      : { ...c, subject: subject || subjectOf(out.slice(i).find(subjectOf)) || subjectOf(out.slice(0, i).reverse().find(subjectOf)) },
  );
}

// Whole words only: a loose prefix silently drops real surnames (Navarro, Núñez, Ordóñez)
const HEADER =
  /^(n|nro|numero|orden|dni|documento|apellidos?|nombres?|alumn[oa]s?|estudiantes?|cursos?|division|escuela|instituto|colegio|institucion|docente|profesora?|materias?|asignatura|espacio|preceptora?|listado|lista|ciclo|turno|ano lectivo|fecha|asistencia|firma|observaciones|observacion)(?![a-z])/;
const PARTICLE = /^(de|del|la|las|los|di|da|van|von|san|santa)$/i;
export function splitName(t: unknown, firstNameFirst = false): Name | null {
  const s = String(t)
    .replace(/^\s*\d+\s*[.)\-–°º]*\s*/, '')
    .replace(/[\d_|*•]+/g, ' ')
    .replace(/[^\p{L}\p{M}\s,.'’-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.'’-]+|[\s,.'’-]+$/g, '');
  if (!s) return null;
  if (s.includes(',')) {
    const [a, ...n] = s.split(',');
    return { last: title(a), first: title(n.join(' ')) };
  }
  const w = s.split(' ');
  if (w.length === 1) return { last: title(w[0]), first: '' };
  if (firstNameFirst) {
    let i = w.length - 1;
    while (i > 1 && PARTICLE.test(w[i - 1]!)) i--;
    return { last: title(w.slice(i).join(' ')), first: title(w.slice(0, i).join(' ')) };
  }
  let i = 1;
  while (i < w.length - 1 && PARTICLE.test(w[i - 1]!)) i++;
  return { last: title(w.slice(0, i).join(' ')), first: title(w.slice(i).join(' ')) };
}
const isName = (t: unknown) => /\p{L}{2,}/u.test(String(t)) && !HEADER.test(norm(String(t).replace(/^\s*\d+\s*[.)\-]*\s*/, '')));

export interface FullRow extends Name {
  school: string;
  course: string;
  subject: string;
}
export type RosterFile = { all: true; rows: FullRow[] } | { all: false; rows: Name[] };
/** Rows of a sheet, or pasted text, in any usual shape. */
export function readRoster(src: string | Cell[][], firstNameFirst = false): RosterFile {
  const raw: Cell[][] =
    typeof src === 'string'
      ? src
          .replace(/\r/g, '')
          .split('\n')
          .map(l => l.split(/\t|;/))
      : src;
  const R = raw.map(r => r.map(c => String(c ?? '').trim()));
  const h = R.findIndex(
    r => r.filter(c => c && HEADER.test(norm(c))).length >= 2 || r.some(c => /apellido.*nombre|nombre.*apellido/.test(norm(c))),
  );
  if (h >= 0) {
    const col = (re: RegExp) => R[h]!.findIndex(c => re.test(norm(c)));
    const cS = col(/^(escuela|instituto|colegio|institucion)/),
      cC = col(/^curso/),
      cM = col(/^(materia|asignatura|espacio)/),
      cJ = col(/apellido.*nombre|nombre.*apellido/),
      cL = col(/^apellidos?$/),
      cF = col(/^nombres?$/),
      cU = cJ >= 0 ? cJ : col(/^(alumn|estudiante|nombre)/);
    const flip = (cJ >= 0 && /^nombre/.test(norm(R[h]![cJ]))) || firstNameFirst;
    const one = (r: string[]): Name | null =>
      cL >= 0 && cF >= 0
        ? r[cL] || r[cF]
          ? { last: title(r[cL]), first: title(r[cF]) }
          : null
        : cU >= 0 && isName(r[cU] || '')
          ? splitName(r[cU], flip)
          : null;
    const body = R.slice(h + 1);
    if (cS >= 0 && cC >= 0) {
      const rows = body.flatMap(r => {
        const n = one(r);
        return n && r[cS] && r[cC] ? [{ school: r[cS]!, course: r[cC]!, subject: cM >= 0 ? (r[cM] ?? '') : '', ...n }] : [];
      });
      if (rows.length) return { all: true, rows };
    } else {
      const rows = body.flatMap(r => one(r) ?? []);
      if (rows.length) return { all: false, rows };
    }
  }
  return {
    all: false,
    rows: R.flatMap(r => {
      const c = r.filter(isName);
      if (!c.length) return [];
      return c.length > 1 && !c[0]!.includes(',')
        ? { last: title(c[firstNameFirst ? 1 : 0]), first: title(c[firstNameFirst ? 0 : 1]) }
        : (splitName(c[0], firstNameFirst) ?? []);
    }),
  };
}

export const hash = (...n: number[]) => {
  let h = 2166136261;
  for (const x of n) {
    h ^= Math.round(x * 7) + 101;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  return ((h >>> 0) % 10000) / 10000;
};
