/**
 * A spoken or typed note turned into things to save. Speech recognizers give lowercase words with little or no
 * punctuation, so the text is cut by student names and keywords. Nothing is written until `saveVoice`.
 */
import type { AssessmentKind } from './model.ts';
import { attendanceId, dayId, markId, newId } from './model.ts';
import { addDays, monthDays, shortDate, weekday } from './dates.ts';
import type { A, C, Now, S } from './queries.ts';
import {
  assessments,
  casualName,
  closed,
  courseName,
  courses,
  currentTerm,
  focus,
  fullName,
  groupName,
  kindOf,
  rawMark,
  schoolOf,
  students,
  topicOf,
  turnAt,
  usesRoll,
} from './queries.ts';
import type { Store, Writer } from './store.ts';
import { clean, fmt, norm, parseMark } from './text.ts';

export type VoiceKind = 'mark' | 'topic' | 'note' | 'absent' | 'late' | 'assessment' | 'reminder';
export interface VoiceItem {
  /** Stable while the text does not change. It is what `picks` answers to. */
  key: string;
  kind: VoiceKind;
  student?: S;
  /** Who it could be, when the name fits more than one. */
  options?: S[];
  /** The words this came from. */
  said: string;
  title: string;
  detail: string;
  problem?: string;
  /** Missing while there is a problem. */
  write?: (w: Writer) => void;
}
export interface VoiceDraft {
  course: C | null;
  /** The assessment the marks go to. */
  of: A | null;
  items: VoiceItem[];
  /** What was not understood. */
  rest: string;
}

// ---- words ----
interface Tok {
  raw: string;
  /** Lowercase, without accents or punctuation. */
  n: string;
  comma: boolean;
}
function split(text: string): Tok[] {
  return text
    .replace(/\bt\.\s?p\b\.?/gi, 'TP')
    .replace(/½/g, ' 1/2')
    .replace(/([°º])(?=\p{L})/gu, '$1 ')
    .replace(/([,;:!?])(?!\d)/g, '$1 ')
    .split(/\s+/)
    .flatMap(word => {
      const raw = word.replace(/^[¿¡"'«(]+|[.,;:!?"'»)…]+$/g, '');
      if (!raw) return [];
      const n = raw === '1/2' ? raw : norm(raw).replace(/^[.,]+|[.,]+$/g, '');
      return [{ raw, n, comma: /[,;]$/.test(word) }];
    });
}
const set = (s: string) => new Set(s.split(' '));
const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MONTHS = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const UNITS =
  'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve'.split(
    ' ',
  );
const TENS: Record<string, number> = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
/** Dropped when nothing else was left around them. */
const FILLERS = set(
  'y e a al el la los las de del un una que para en eh em este bueno ah ok dale entonces despues tambien ademas luego listo hoy por ultimo anota anotale anotame anotar observacion nota notas alumno alumna hay le les tuvimos tomamos',
);
/** Everyday words that sound like a name. They only are one when something about the student follows. */
const COMMON = set(
  `hoy ayer manana pasado para tema nota notas curso prueba tp trabajo examen parcial evaluacion ausente ausentes tarde vino falto falta faltaron trajo tiene saco semana que viene bien bueno mal muy vimos dimos recordame avisame acordate medio media coma con sol paz mar luz mas pero como todo todos clase carpeta tarea ${WEEKDAYS.join(' ')} ${MONTHS.join(' ')} ${UNITS.join(' ')}`,
);
const PARTICLES = set('de del la las los y di da van von san santa');
const DETERMINERS = set('el la los las un una su sus del de al en este ese esa esta mi mis');
const OBJECT_OF = set('a con de del contra que sobre para desde san santa');
/** After a name inside a topic or a reminder, clear enough to be about the student. */
const ABOUT = set('no trajo participo aprobo desaprobo debe entrego molesto copio estuvo');
/** After a name, these say that something about that student starts. */
const NOTE_SIGNS = set(
  'no se estuvo trajo participo aprobo desaprobo debe entrego molesto trabajo hablo copio tiene saco llego vino falto ausente tarde esta',
);
const NOT_A_MARK = set(
  'faltas veces materias trabajos tps pruebas dias minutos amonestaciones inasistencias ejercicios actividades hojas llegadas anos',
);

/** How a name sounds in Argentina: b and v, s c and z, ll and y, a silent h, and so on. */
const sound = (w: string) =>
  w
    .replace(/ph/g, 'f')
    .replace(/ch/g, 'C')
    .replace(/h/g, '')
    .replace(/ll/g, 'y')
    .replace(/qu(?=[ei])|q/g, 'k')
    .replace(/gu(?=[ei])/g, 'G')
    .replace(/g(?=[ei])/g, 'j')
    .replace(/G/g, 'g')
    .replace(/c(?=[ei])/g, 's')
    .replace(/c/g, 'k')
    .replace(/z/g, 's')
    .replace(/v/g, 'b')
    .replace(/w/g, 'u')
    .replace(/^x/, 'j')
    .replace(/x/g, 'ks')
    .replace(/y(?![aeiou])/g, 'i')
    .replace(/(.)\1+/g, '$1');
/** Edits between two words, a swap counting as one. */
function distance(a: string, b: string) {
  const d = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    d[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + +(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  }
  return d[a.length]![b.length]!;
}
/** 0 the same word, 1 sounds the same, 3 or 4 a recognition slip, null someone else. */
function likeness(said: string, name: string): number | null {
  if (said === name) return 0;
  if (COMMON.has(said) || PARTICLES.has(said) || said.length < 2) return null;
  const a = sound(said),
    b = sound(name);
  if (a === b) return 1;
  if (said.length < 5 || name.length < 5) return null;
  const d = distance(a, b);
  return d === 1 ? 3 : d === 2 && said.length >= 8 ? 4 : null;
}

interface Who {
  s: S;
  words: string[];
}
const roster = (list: S[]): Who[] =>
  list.map(s => {
    const words = norm(`${s.first} ${s.last}`)
      .split(/[\s.,]+/)
      .filter(Boolean);
    // "Di Marco" is often heard as one word
    const joined = words.slice(1).flatMap((w, i) => (PARTICLES.has(words[i]!) ? [words[i] + w] : []));
    return { s, words: [...words, ...joined] };
  });
interface Name {
  len: number;
  who: S[];
}
/** The longest run of words from `i` that names somebody; everyone who fits equally well. */
function nameAt(T: Tok[], i: number, R: Who[]): Name | null {
  for (let k = Math.min(4, T.length - i); k > 0; k--) {
    const said = T.slice(i, i + k);
    if (said.every(t => PARTICLES.has(t.n))) continue;
    let best = Infinity,
      who: S[] = [];
    for (const { s, words } of R) {
      const free = [...words];
      let score = 0;
      for (const t of said) {
        let at = -1,
          d = Infinity;
        free.forEach((w, j) => {
          const l = likeness(t.n, w) ?? (PARTICLES.has(t.n) && t.n === w ? 0 : null);
          if (l != null && l < d) [at, d] = [j, l];
        });
        if (at < 0) {
          score = Infinity;
          break;
        }
        free.splice(at, 1);
        score += d;
      }
      if (score < best) [best, who] = [score, [s]];
      else if (score === best && score < Infinity) who.push(s);
    }
    if (who.length) return { len: k, who };
  }
  return null;
}

// ---- numbers and dates ----
function integer(T: Tok[], j: number): { v: number; end: number } | null {
  const n = T[j]?.n ?? '';
  if (/^\d{1,3}$/.test(n)) return { v: +n, end: j + 1 };
  const u = UNITS.indexOf(n);
  if (u >= 0) return { v: u, end: j + 1 };
  if (!(n in TENS)) return null;
  const more = T[j + 1]?.n === 'y' ? UNITS.indexOf(T[j + 2]?.n ?? '') : -1;
  return more > 0 && more < 10 ? { v: TENS[n]! + more, end: j + 3 } : { v: TENS[n]!, end: j + 1 };
}
/** "8", "8,50", "siete y medio", "siete con cincuenta", "7 1/2". */
function quantity(T: Tok[], j: number): { v: number; end: number } | null {
  const n = T[j]?.n ?? '';
  if (/^\d+[.,]\d{1,2}$/.test(n)) return { v: +n.replace(',', '.'), end: j + 1 };
  const whole = integer(T, j);
  if (!whole) return null;
  let { v, end } = whole;
  const a = T[end]?.n,
    b = T[end + 1]?.n;
  if (a === 'y' && (b === 'medio' || b === 'media')) return { v: v + 0.5, end: end + 2 };
  if (a === 'y' && b === 'cuarto') return { v: v + 0.25, end: end + 2 };
  if (a === '1/2') return { v: v + 0.5, end: end + 1 };
  if (a === 'coma' || a === 'con' || a === 'punto') {
    const zero = b === 'cero' || b === '0',
      dec = integer(T, end + (zero ? 2 : 1));
    if (dec && dec.v < 100) return { v: v + Number(`0.${zero ? '0' : ''}${dec.v}`), end: dec.end };
  }
  return { v, end };
}
const BEFORE_MARK = set('se saco sacaron tiene tienen le puse puso pone poner ponele un una de con nota es y hoy la el');
function markAt(T: Tok[], j: number): { v: string; end: number } | null {
  for (let k = j; k < T.length && k <= j + 5; k++) {
    // "un" and "una" only introduce the number
    const q = quantity(T, k);
    if (q) {
      if (NOT_A_MARK.has(T[q.end]?.n ?? '')) return null;
      let end = q.end;
      if ((T[end]?.n === 'de' || T[end]?.n === 'sobre') && ['10', 'diez', '100', 'cien'].includes(T[end + 1]?.n ?? '')) end += 2;
      return { v: fmt(q.v), end };
    }
    if (!BEFORE_MARK.has(T[k]!.n)) return null;
  }
  return null;
}

const nextWeekday = (today: string, day: number) => addDays(today, (day - weekday(today) + 7) % 7 || 7);
/** The next day with that number, or that number and month. Null for a day that does not exist. */
function nextDay(today: string, day: number, month?: number): string | null {
  let [y, m] = today.split('-').map(Number) as [number, number];
  if (month) m = month;
  for (let k = 0; k < 3; k++) {
    const ym = `${y}-${String(m).padStart(2, '0')}`,
      iso = `${ym}-${String(day).padStart(2, '0')}`;
    if (day >= 1 && day <= monthDays(ym) && iso >= today) return iso;
    if (month) y++;
    else if (++m > 12) [y, m] = [y + 1, 1];
  }
  return null;
}
interface When {
  date: string;
  end: number;
}
/** A date said at `j`, with whatever introduces it ("para el", "el proximo"). */
function dateAt(T: Tok[], j: number, today: string): When | null {
  const n = (k: number) => T[k]?.n ?? '';
  let k = j;
  while (['para', 'el', 'este', 'esta', 'proximo', 'proxima', 'dia', 'la'].includes(n(k))) k++;
  const lead = T.slice(j, k).map(t => t.n);
  if (n(k) === 'pasado' && n(k + 1) === 'manana') return { date: addDays(today, 2), end: k + 2 };
  if (n(k) === 'manana' && !lead.includes('la')) return { date: addDays(today, 1), end: k + 1 };
  if (n(k) === 'hoy') return { date: today, end: k + 1 };
  if (n(k) === 'semana') {
    if (n(k + 1) === 'que' && n(k + 2) === 'viene') return { date: addDays(today, 7), end: k + 3 };
    if (lead.includes('proxima')) return { date: addDays(today, 7), end: k + 1 };
    if (n(k + 1) === 'proxima') return { date: addDays(today, 7), end: k + 2 };
    return null;
  }
  const day = WEEKDAYS.indexOf(n(k));
  if (day >= 0) {
    const end = n(k + 1) === 'que' && n(k + 2) === 'viene' ? k + 3 : k + 1,
      // "el jueves 12": the number wins
      num = integer(T, end);
    if (!num) return { date: nextWeekday(today, day), end };
    k = end;
    if (!lead.includes('el')) lead.push('el');
  }
  const slash = /^(\d{1,2})[/-](\d{1,2})$/.exec(T[k]?.raw ?? '');
  if (slash && +slash[2]! <= 12) {
    const date = nextDay(today, +slash[1]!, +slash[2]!);
    return date ? { date, end: k + 1 } : null;
  }
  const num = integer(T, k) ?? (n(k) === 'primero' ? { v: 1, end: k + 1 } : null);
  if (!num) return null;
  const month = n(num.end) === 'de' ? MONTHS.indexOf(n(num.end + 1) === 'setiembre' ? 'septiembre' : n(num.end + 1)) : -1;
  if (month < 0 && !lead.includes('el') && !lead.includes('dia')) return null;
  const date = nextDay(today, num.v, month < 0 ? undefined : month + 1);
  return date ? { date, end: month < 0 ? num.end : num.end + 2 } : null;
}

// ---- keywords ----
const KINDS: Record<string, [AssessmentKind, string]> = {
  prueba: ['eval', 'Prueba'],
  evaluacion: ['eval', 'Evaluación'],
  examen: ['eval', 'Examen'],
  parcial: ['eval', 'Parcial'],
  tp: ['tp', 'TP'],
};
function kindAt(T: Tok[], j: number): { kind: AssessmentKind; label: string; end: number } | null {
  if (T[j]?.n === 'trabajo' && T[j + 1]?.n === 'practico') return { kind: 'tp', label: 'TP', end: j + 2 };
  const k = KINDS[T[j]?.n ?? ''];
  return k ? { kind: k[0], label: k[1], end: j + 1 } : null;
}
/** Where the topic itself starts, after "el tema de hoy fue", "hoy vimos"... */
function topicAt(T: Tok[], i: number): { body: number; yesterday: boolean; strong: boolean } | null {
  const n = (k: number) => T[k]?.n ?? '';
  let k = i;
  const day = n(k) === 'hoy' || n(k) === 'ayer' ? n(k++) : '';
  const article = n(k) === 'el' && n(k + 1) === 'tema';
  if (article) k++;
  let strong = !!day;
  if (n(k) === 'tema') {
    k++;
    if (n(k) === 'de' && n(k + 1) === 'hoy') [k, strong] = [k + 2, true];
    else if (n(k) === 'de' && n(k + 1) === 'la' && n(k + 2) === 'clase') [k, strong] = [k + 3, true];
    if (n(k) === 'fue' || n(k) === 'es') {
      k++;
      strong ||= article;
    }
    strong ||= !article && !DETERMINERS.has(n(i - 1)) && n(i - 1) !== 'sobre' && n(i - 1) !== 'con';
  } else {
    if (['vimos', 'dimos', 'estudiamos', 'explicamos', 'trabajamos', 'repasamos'].includes(n(k))) k++;
    else if (n(k) === 'estuvimos' && (n(k + 1) === 'viendo' || n(k + 1) === 'con')) k += 2;
    else return null;
    if (n(k) === 'hoy') k++;
    if (n(k) === 'el' && n(k + 1) === 'tema') k += 2;
    strong = n(i - 1) !== 'no' && n(i - 1) !== 'que';
  }
  return { body: k, yesterday: day === 'ayer', strong };
}
function reminderAt(T: Tok[], i: number): number | null {
  const n = T[i]?.n ?? '';
  let k = i + 1;
  if (n === 'no' && /^(olvidar|olvidarme|olvidarte)$/.test(T[k]?.n ?? '')) k++;
  else if (!/^(recordame|recordarme|recordar|recordatorio|acordate|acordarme|acordar|avisame|avisarme)$/.test(n)) return null;
  while (['de', 'que'].includes(T[k]?.n ?? '')) k++;
  return k;
}

type Status = 'absent' | 'late';
/** "ausente", "no vino", "faltó", "llegó tarde" starting at `j`. */
function statusAt(T: Tok[], j: number, R: Who[]): { kind: Status; end: number } | null {
  const n = (k: number) => T[k]?.n ?? '';
  let k = j;
  while (['estuvo', 'estuvieron', 'esta', 'estan', 'hoy', 'tambien'].includes(n(k))) k++;
  const tail = (end: number) => {
    if (n(end) === 'hoy') return end + 1;
    if (n(end) === 'a' && n(end + 1) === 'clase') return end + 2;
    if (n(end) === 'a' && n(end + 1) === 'la' && n(end + 2) === 'clase') return end + 3;
    return end;
  };
  let end = 0;
  if (/^ausentes?$/.test(n(k))) end = k + 1;
  else if (n(k) === 'no' && /^(vino|vinieron|estuvo|estuvieron|asistio|asistieron)$/.test(n(k + 1))) end = k + 2;
  else if (/^(falto|faltaron|falta)$/.test(n(k))) end = k + 1;
  if (end) {
    // "faltó entregar el TP" and "no vino con la carpeta" are about something else
    const next = n(end);
    const about = next === 'con' || DETERMINERS.has(next) || (/[aei]r(se|lo|la)?$/.test(next) && !nameAt(T, end, R));
    return about && !(next === 'al' && n(end + 1) === 'colegio') ? null : { kind: 'absent', end: tail(end) };
  }
  if (/^(llego|llegaron|vino|vinieron)$/.test(n(k)) && n(k + 1) === 'tarde') return { kind: 'late', end: tail(k + 2) };
  return n(k) === 'tarde' ? { kind: 'late', end: tail(k + 1) } : null;
}

// ---- courses and assessments ----
const ORDINALS: Record<string, number> = {
  primero: 1,
  primer: 1,
  segundo: 2,
  tercero: 3,
  tercer: 3,
  cuarto: 4,
  quinto: 5,
  sexto: 6,
  septimo: 7,
};
const SECTIONS: Record<string, string> = { be: 'b', ve: 'b', ce: 'c', de: 'd', primera: '1', segunda: '2', tercera: '3' };
/** "en 3° A", "tercero a", "curso segundo b" at the start of the note. */
function courseAt(T: Tok[], L: C[], near: C | null): { course: C; end: number } | null {
  let k = 0,
    led = false;
  for (; ['en', 'curso', 'para', 'el', 'de'].includes(T[k]?.n ?? ''); k++) led ||= T[k]!.n === 'en' || T[k]!.n === 'curso';
  const m = /^(\d{1,2})(?:ro|do|to|er|ero|mo|vo|no)?([a-z])?$/.exec(T[k]?.n ?? '');
  const grade = m ? +m[1]! : ORDINALS[T[k]?.n ?? ''];
  if (!grade) return null;
  k++;
  let section = m?.[2] ?? '';
  if (T[k]?.n === 'ano') k++;
  if (!section) {
    const t = T[k]?.n ?? '',
      s = SECTIONS[t] ?? (/^[a-h]$/.test(t) ? t : /^\d$/.test(t) && led ? t : '');
    if (s) [section, k] = [s, k + 1];
  }
  const found = L.filter(c => {
    const x = /^(\d{1,2})\D*?(\d|[a-z](?![a-z]))?\W*$/.exec(norm(c.name).replace(/ ano /, ' '));
    return !!x && +x[1]! === grade && (!section || (x[2] ?? '') === section);
  });
  const course = found.find(c => c.id === near?.id) ?? found.find(c => c.group === near?.group) ?? found[0];
  if (!course || (!section && (!led || new Set(found.map(c => c.group)).size > 1))) return null;
  return { course, end: k };
}

const canon = (w: string) => (w === 'trabajo' || w === 'practico' ? 'tp' : UNITS.indexOf(w) >= 0 ? String(UNITS.indexOf(w)) : w);
const SMALL = set('de del la el los las sobre');
const nameWords = (name: string) =>
  new Set(
    norm(name)
      .split(/[\s.,]+/)
      .filter(w => w && !SMALL.has(w))
      .map(canon),
  );
/** The existing assessment named from `j` on. `full` when every word of its name was said. */
function namedAt(T: Tok[], j: number, L: A[], current: number): { a: A; end: number; full: boolean } | null {
  let best: { a: A; end: number; full: boolean; score: number } | null = null;
  for (const a of L) {
    const words = nameWords(a.name),
      hit = new Set<string>();
    let k = j,
      end = j;
    for (; k < T.length; k++) {
      const w = canon(T[k]!.n);
      if (words.has(w)) {
        hit.add(w);
        end = k + 1;
      } else if (!SMALL.has(w) && !(k === j && KINDS[w])) break;
    }
    if (![...hit].some(w => !KINDS[w])) continue;
    const full = [...words].every(w => hit.has(w) || !!KINDS[w]),
      score = hit.size * 4 + (full ? 2 : 0) + (a.term === current ? 1 : 0);
    if (!best || score >= best.score) best = { a, end, full, score };
  }
  return best;
}
const latestOf = (L: A[], kind: AssessmentKind, current: number, today: string) => {
  const same = L.filter(a => kindOf(a) === kind),
    now = same.filter(a => a.term === current);
  return now.findLast(a => a.date && a.date <= today) ?? now.at(-1) ?? same.at(-1);
};

// ---- the parser ----
const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

interface Found {
  kind: 'mark' | 'note' | Status;
  at: number;
  who: S[];
  said: string;
  value: string;
  ref: A | null;
}

/**
 * `course` is the course in view (null: the class of the moment), `of` an assessment the teacher chose for the marks,
 * `picks` says which student an ambiguous item meant, by item key; `picks.course` keeps the given course over a spoken one.
 */
export function parseVoice(
  db: Store,
  text: string,
  course: string | null,
  now: Now,
  of?: string | null,
  picks: Readonly<Record<string, string>> = {},
): VoiceDraft {
  const T = split(text),
    used = T.map(() => false),
    all = courses(db);
  const near = (course ? all.find(c => c.id === course) : undefined) ?? focus(db, now)?.course ?? all[0] ?? null;
  const take = (from: number, to: number) => used.fill(true, from, Math.min(to, T.length));
  const words = (from: number, to: number) =>
    T.slice(from, to)
      .map(t => t.raw + (t.comma ? ',' : ''))
      .join(' ')
      .replace(/,$/, '');

  let i = 0,
    here = near;
  const switched = courseAt(T, all, near);
  if (switched) {
    // A course chosen on the screen wins over the one that was said
    if (!picks['course']) here = switched.course;
    i = switched.end;
    take(0, i);
  }
  const c = here,
    R = roster(c ? students(db, c) : []),
    evs = c ? assessments(db, c.id) : [],
    current = c ? currentTerm(db, c, now) : 0,
    today = now.today;

  const found: Found[] = [],
    others: { at: number; item: VoiceItem }[] = [];
  let named: A | null = null;

  /** A name that is a common word only counts when something about the student follows. */
  const person = (j: number): Name | null => {
    const p = nameAt(T, j, R);
    if (!p || p.len > 1 || !COMMON.has(T[j]!.n)) return p;
    return markAt(T, j + 1) || statusAt(T, j + 1, R) || T[j - 1]?.n === 'y' ? p : null;
  };
  const list = (j: number, loose: boolean) => {
    const L: { name: Name; at: number }[] = [];
    let end = j;
    for (;;) {
      let k = end;
      if (L.length) {
        if (T[k]?.n === 'y' || T[k]?.n === 'e') k++;
        else if (!loose && !T[end - 1]?.comma) break;
      }
      const name = person(k);
      if (!name) break;
      L.push({ name, at: k });
      end = k + name.len;
    }
    return { L, end };
  };
  /** "faltaron Bruno y Sofía", "llegó tarde Bruno". */
  const callOut = (j: number) => {
    const s = statusAt(T, j, R);
    if (!s || !/^(no|falto|faltaron|falta|ausentes?|llego|llegaron|tarde|vino|vinieron)$/.test(T[j]!.n)) return null;
    const names = list(s.end, true);
    // "faltó Bruno, Sofía llegó tarde": the last name begins what comes next
    if (names.L.length > 1 && (statusAt(T, names.end, R) || markAt(T, names.end))) names.end = names.L.pop()!.at;
    return names.L.length ? { kind: s.kind, names } : null;
  };
  /** "en la prueba 2", "notas del TP fábulas". */
  const reference = (j: number): { a: A; end: number } | null => {
    let k = j;
    const notes = T[k]?.n === 'nota' || T[k]?.n === 'notas';
    if (notes) k++;
    const prep = ['en', 'de', 'del', 'para'].includes(T[k]?.n ?? '');
    if (prep) k++;
    if (!notes && !prep) return null;
    while (['la', 'el', 'las', 'los'].includes(T[k]?.n ?? '')) k++;
    const kind = kindAt(T, k),
      hit = namedAt(T, k, evs, current);
    if (hit) return dateAt(T, hit.end, today) ? null : hit;
    if (!kind || integer(T, kind.end)) return null;
    // "para la prueba del jueves" says when, not which one
    if ((!notes && T[j]!.n !== 'en') || dateAt(T, kind.end, today)) return null;
    const a = latestOf(evs, kind.kind, current, today);
    return a ? { a, end: kind.end } : null;
  };

  /** Whether free text (a topic, a reminder, a note) has to stop at `j`. */
  const stops = (j: number, within: 'topic' | 'reminder' | 'note') => {
    const prev = T[j - 1]?.n ?? '';
    const t = topicAt(T, j);
    if (t?.strong) return true;
    if (reminderAt(T, j) != null && prev !== 'que') return true;
    if (callOut(j)) return true;
    const k = kindAt(T, j);
    if (within !== 'reminder' && k && !DETERMINERS.has(prev) && prev !== 'para') {
      for (let x = k.end; x < Math.min(T.length, k.end + 6); x++) if (dateAt(T, x, today)) return true;
    }
    if (within === 'note') {
      // "le falta el trabajo de fábulas" is still the note; "en la prueba 2, Sofía ocho" starts the marks
      const ref = reference(j);
      if (ref && (T[j]!.n.startsWith('nota') || person(ref.end))) return true;
    }
    const names = list(j, false);
    if (!names.L.length) return false;
    const signal = !!(markAt(T, names.end) || statusAt(T, names.end, R));
    if (within !== 'note') return (signal || ABOUT.has(T[names.end]?.n ?? '')) && !OBJECT_OF.has(prev);
    return signal || NOTE_SIGNS.has(T[names.end]?.n ?? '') || (!OBJECT_OF.has(prev) && !COMMON.has(T[j]!.n));
  };
  const free = (j: number, within: 'topic' | 'reminder' | 'note') => {
    let k = j;
    while (k < T.length && !(k > j && stops(k, within))) k++;
    let end = k;
    while (end > j && /^(y|e|a|tambien|despues|ademas|luego|anota|anotale|anotame)$/.test(T[end - 1]!.n)) end--;
    return { body: end, next: k };
  };
  const other = (at: number, item: Omit<VoiceItem, 'key'>) => others.push({ at, item: { key: `x${at}`, ...item } });
  /** Words that introduce a keyword ("hay", "tomo una") go with it. */
  const lead = (j: number, re: RegExp) => {
    for (let k = j - 1; k >= 0 && !used[k] && re.test(T[k]!.n); k--) used[k] = true;
  };
  const noCourse = 'Primero cargá un curso.';

  const assessment = (at: number, from: number, k: NonNullable<ReturnType<typeof kindAt>>, before: When | null) => {
    let when = before,
      x = k.end;
    const name: string[] = [];
    while (x < T.length) {
      const d = dateAt(T, x, today);
      if (d && !when) {
        when = d;
        x = d.end;
        // "el jueves de fracciones"
        if (T[x]?.n !== 'de' && T[x]?.n !== 'sobre') break;
        continue;
      }
      if (d || (x > k.end && stops(x, 'topic')) || person(x)?.len === 4) break;
      if (person(x) && markAt(T, x + person(x)!.len)) break;
      name.push(T[x]!.raw);
      x++;
    }
    while (name.length && /^(y|e|para|el|la|de|del)$/.test(norm(name.at(-1)!))) name.pop();
    const full = [k.label, ...name].join(' '),
      date = when?.date ?? '';
    const term =
      c && date
        ? Math.max(
            0,
            schoolOf(db, c).terms.findLastIndex(t => t.from <= date),
          )
        : current;
    const P = c ? schoolOf(db, c).terms[term] : undefined;
    const problem = !c
      ? noCourse
      : closed(db, c.id, term)
        ? 'Ese período ya está cerrado.'
        : full.length > 40
          ? 'El nombre pasa de 40 letras: acortalo.'
          : undefined;
    const what = k.kind === 'tp' ? 'Trabajo práctico nuevo' : 'Evaluación nueva';
    const outside = date && P && (date < P.from || date > P.to) ? `, fuera del ${P.name}` : '';
    other(at, {
      kind: 'assessment',
      said: words(from, x),
      title: full,
      detail: `${what}, ${date ? shortDate(date) + outside : 'sin fecha'}`,
      ...(problem
        ? { problem }
        : {
            write: (w: Writer) =>
              w.put('assessment', newId(), {
                course: c!.id,
                term,
                name: clean(full, 40),
                date,
                kind: k.kind,
                n: Math.max(0, ...db.by('assessment', 'course', c!.id).map(a => a.n)) + 1,
              }),
          }),
    });
    take(from, x);
    lead(from, /^(hay|tomo|tomamos|tomar|voy|vamos|a|les|va|haber|una|un|la|el|nueva|nuevo|agrega|agregar|anota)$/);
    return x;
  };

  const students_ = (kind: Found['kind'], L: { name: Name; at: number }[], said: string, value: string) => {
    for (const x of L) found.push({ kind, at: x.at, who: x.name.who, said, value, ref: named });
  };

  while (i < T.length) {
    const ref = reference(i);
    if (ref) {
      named = ref.a;
      take(i, ref.end);
      i = ref.end;
      continue;
    }
    const rem = reminderAt(T, i);
    if (rem != null) {
      let { body, next } = free(rem, 'reminder');
      body = Math.max(body, rem);
      let date = '',
        cut: [number, number] = [0, 0];
      for (let x = rem; x < body && !date; x++) {
        const d = dateAt(T, x, today);
        if (d) [date, cut] = [d.date, [x, d.end]];
      }
      // "el lunes recordame..."
      for (let x = i - 1; x >= Math.max(0, i - 6) && !date; x--) {
        const d = dateAt(T, x, today);
        if (d && d.end === i && !used[x]) {
          date = d.date;
          take(x, i);
        }
      }
      const kept = T.slice(rem, body).filter((_, k) => rem + k < cut[0] || rem + k >= cut[1]);
      const title = cap(
        kept
          .map(t => t.raw)
          .join(' ')
          .replace(/^(de|que) | (de|para|el)$/gi, ''),
      );
      if (title) {
        date ||= addDays(today, 1);
        const remind = date > addDays(today, 1) ? 1 : 0;
        other(i, {
          kind: 'reminder',
          said: words(i, body),
          title,
          detail: `Aviso para ${date === today ? 'hoy' : date === addDays(today, 1) ? 'mañana' : `el ${shortDate(date)}`}`,
          ...(title.length > 120
            ? { problem: 'El aviso pasa de 120 letras: acortalo.' }
            : { write: (w: Writer) => w.put('reminder', newId(), { date, title: clean(title, 120), remind }) }),
        });
        take(i, body);
      }
      i = Math.max(next, rem);
      continue;
    }
    const topic = topicAt(T, i);
    if (topic) {
      let { body, next } = free(topic.body, 'topic');
      body = Math.max(body, topic.body);
      const said = cap(words(topic.body, body));
      if (said) {
        const date = topic.yesterday ? addDays(today, -1) : today,
          id = c ? dayId(c.id, date) : '';
        const add = (old: string) => (old ? `${old.replace(/[. ]+$/, '')}. ${said}` : said);
        const before = others.filter(o => o.item.kind === 'topic' && o.item.title.endsWith(topic.yesterday ? 'ayer' : 'hoy'));
        const old = [c ? topicOf(db, c.id, date) : '', ...before.map(o => o.item.said)]
          .filter(Boolean)
          .reduce((a, b) => `${a.replace(/[. ]+$/, '')}. ${b}`, '');
        const problem = !c ? noCourse : add(old).length > 200 ? 'El tema del día pasa de 200 letras: acortalo.' : undefined;
        other(i, {
          kind: 'topic',
          said,
          title: topic.yesterday ? 'Tema de ayer' : 'Tema de hoy',
          detail: old ? `${said}. Se agrega a lo que ya estaba anotado` : said,
          ...(problem
            ? { problem }
            : {
                write: (w: Writer) => w.put('topic', id, { course: c!.id, date, text: clean(add(db.get('topic', id)?.text ?? ''), 200) }),
              }),
        });
        take(i, body);
      }
      i = Math.max(next, topic.body);
      continue;
    }
    const kind = kindAt(T, i);
    if (kind) {
      const hit = namedAt(T, i, evs, current);
      if (hit?.full && !dateAt(T, hit.end, today)) {
        named = hit.a;
        take(i, hit.end);
        i = hit.end;
        continue;
      }
      const bare = kind.end >= T.length || !!person(kind.end);
      const latest = bare ? latestOf(evs, kind.kind, current, today) : undefined;
      if (latest) {
        named = latest;
        take(i, kind.end);
        i = kind.end;
        continue;
      }
      i = assessment(i, i, kind, null);
      continue;
    }
    const date = dateAt(T, i, today);
    if (date) {
      let k = date.end;
      while (/^(hay|tomo|tomamos|una|un|la|el|les|va|a|haber|tomar)$/.test(T[k]?.n ?? '')) k++;
      const then = kindAt(T, k);
      if (then) {
        i = assessment(k, i, then, date);
        continue;
      }
    }
    const call = callOut(i);
    if (call) {
      students_(call.kind, call.names.L, words(i, call.names.end), '');
      take(i, call.names.end);
      i = call.names.end;
      continue;
    }
    // "ponele un siete a Bruno", "un ocho para Sofía"
    if (/^(ponele|pone|poner|puse|pongo|un|una)$/.test(T[i]!.n)) {
      const q = quantity(T, i + 1) ?? (/^una?$/.test(T[i + 1]?.n ?? '') ? quantity(T, i + 2) : null);
      const names = q && ['a', 'para'].includes(T[q.end]?.n ?? '') ? list(q.end + 1, false) : null;
      if (q && names?.L.length) {
        students_('mark', names.L, words(i, names.end), fmt(q.v));
        take(i, names.end);
        i = names.end;
        continue;
      }
    }
    const names = list(i, false);
    if (names.L.length) {
      let j = names.end;
      const inline = reference(j);
      if (inline) {
        named = inline.a;
        take(j, inline.end);
        j = inline.end;
      }
      const status = statusAt(T, j, R),
        mark = status ? null : markAt(T, j);
      if (status || mark) {
        const end = (status ?? mark)!.end;
        students_(status ? status.kind : 'mark', names.L, words(i, end), mark?.v ?? '');
        take(i, end);
        i = end;
        continue;
      }
      if (T[j]?.n === 'que') take(j, ++j);
      const { body, next } = free(j, 'note');
      const said = body > j ? words(j, body) : '';
      if (said && !T.slice(j, body).every(t => FILLERS.has(t.n))) {
        students_('note', names.L, words(i, body), cap(said));
        take(i, body);
        i = next;
      } else i = names.end;
      continue;
    }
    i++;
  }

  // ---- marks need an assessment ----
  const picked = (f: Found) => f.who.find(s => s.id === picks[`s${f.at}`]) ?? (f.who.length === 1 ? f.who[0] : undefined);
  const marks = found.filter(f => f.kind === 'mark');
  const chosen = of ? (evs.find(a => a.id === of) ?? null) : null;
  let auto: A | null = null;
  if (c && marks.length && !chosen) {
    const now_ = evs.filter(a => a.term === current);
    auto =
      now_.find(a => a.date && a.date <= today && marks.every(f => f.who.every(s => !rawMark(db, a.id, s.id)))) ??
      now_.at(-1) ??
      evs.at(-1) ??
      null;
  }
  const first = marks.find(f => f.ref)?.ref ?? named;
  const assessmentOf = (f: Found) => chosen ?? f.ref ?? first ?? auto;

  const given = new Map<string, string>();
  const items = found.map((f): { at: number; item: VoiceItem } => {
    const s = picked(f),
      key = `s${f.at}`;
    const heard = T[f.at]!.raw;
    const name = s ? fullName(s) : cap(heard);
    const ambiguous = f.who.length > 1 ? { options: f.who } : {};
    const who = s ? {} : { problem: `¿Quién es? «${heard}» puede ser ${f.who.map(casualName).join(' o ')}.` };
    const base = { key, said: f.said, ...(s ? { student: s } : {}), ...ambiguous };
    if (f.kind === 'note') {
      const long = f.value.length > 600 ? { problem: 'La observación pasa de 600 letras: acortala.' } : {};
      const problem = { ...long, ...who };
      return {
        at: f.at,
        item: {
          ...base,
          kind: 'note',
          title: name,
          detail: f.value,
          ...problem,
          ...(!s || 'problem' in problem
            ? {}
            : { write: (w: Writer) => w.put('note', newId(), { student: s.id, date: today, text: clean(f.value, 600) }) }),
        },
      };
    }
    if (f.kind === 'absent' || f.kind === 'late') {
      const v = f.kind === 'absent' ? 'A' : 'T';
      // Without a roll nobody would see it again: it stays with the student as a note
      if (!usesRoll(db, c!)) {
        const text = v === 'A' ? 'Faltó a clase' : 'Llegó tarde';
        return {
          at: f.at,
          item: {
            ...base,
            kind: 'note',
            title: name,
            detail: text,
            ...who,
            ...(s ? { write: (w: Writer) => w.put('note', newId(), { student: s.id, date: today, text }) } : {}),
          },
        };
      }
      const turn = c ? turnAt(db, c.id, now) : 0;
      return {
        at: f.at,
        item: {
          ...base,
          kind: f.kind,
          title: `${name}: ${v === 'A' ? 'ausente' : 'tarde'}`,
          detail: 'Asistencia de hoy',
          ...who,
          ...(s
            ? {
                write: (w: Writer) =>
                  w.put('attendance', attendanceId(c!.id, today, s.id, turn), {
                    course: c!.id,
                    date: today,
                    ...(turn ? { turn } : {}),
                    student: s.id,
                    v,
                  }),
              }
            : {}),
        },
      };
    }
    const e = assessmentOf(f),
      school = schoolOf(db, c!),
      v = f.value,
      parsed = parseMark(v, school.min, school.max),
      id = e && s ? markId(e.id, s.id) : '',
      old = id ? (given.get(id) ?? rawMark(db, e!.id, s!.id)) : '';
    const problem =
      who.problem ??
      (parsed.kind === 'error'
        ? parsed.message + (parsed.suggestion ? `. ¿Era ${fmt(parsed.suggestion)}?` : '')
        : !e
          ? `Primero agregá una evaluación en ${courseName(c!)}.`
          : closed(db, c!.id, e.term)
            ? `Las notas de ${groupName(c!)} ya están confirmadas.`
            : undefined);
    if (!problem) given.set(id, v);
    return {
      at: f.at,
      item: {
        ...base,
        kind: 'mark',
        title: `${name}: ${v}`,
        detail: e ? e.name + (old && old !== v ? `, en lugar de ${old}` : '') : 'Sin evaluación',
        ...(problem ? { problem } : { write: (w: Writer) => w.put('mark', id, { course: c!.id, of: e!.id, student: s!.id, v }) }),
      },
    };
  });

  const rest: string[] = [];
  for (let k = 0; k < T.length; k++) {
    if (used[k]) continue;
    let end = k;
    while (end < T.length && !used[end]) end++;
    if (!T.slice(k, end).every(t => FILLERS.has(t.n) || !t.n)) rest.push(words(k, end));
    k = end;
  }
  return {
    course: c,
    of: marks.length ? assessmentOf(marks[0]!) : chosen,
    items: [...items, ...others].sort((a, b) => a.at - b.at).map(x => x.item),
    rest: rest.join(' · '),
  };
}

/** Writes everything that has no problem as one change, so one undo takes the whole note back. */
export function saveVoice(db: Store, items: VoiceItem[]): number {
  return db.tx(w => {
    let n = 0;
    for (const x of items)
      if (x.write) {
        x.write(w);
        n++;
      }
    return n;
  });
}

/** Words the recognizer should expect: the class list and the keywords. */
export function voiceHints(db: Store, c: C | null): string[] {
  const list = c ? students(db, c) : [];
  return [...new Set(['tema', 'ausente', 'TP', ...list.map(s => s.last), ...list.map(s => s.first)])].filter(Boolean).slice(0, 100);
}
