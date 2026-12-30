/**
 * A spoken or typed note turned into things to save. Speech recognizers give lowercase words with little or no
 * punctuation, so the text is cut by student names and keywords. Nothing is written until `saveVoice`.
 */
import type { AssessmentKind, Content, Reached, With } from './model.ts';
import { attendanceId, dayId, markId, newId, progressId, rollId } from './model.ts';
import { contents, reached, REACHED_WORDS } from './contents.ts';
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
import { clean, fmt, norm, parseMark, plural } from './text.ts';
import { putNote } from './events.ts';
import { previousClassDate } from './watch.ts';
import type { Cat } from './work.ts';
import { categories, category, CATEGORIES, dailyOf, putDaily, turnOf as dayTurn, unsigned } from './work.ts';

export type VoiceKind = 'mark' | 'topic' | 'note' | 'work' | 'absent' | 'late' | 'present' | 'content' | 'assessment' | 'reminder';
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
  /** The day it is written to, when it is not today. */
  date?: string;
  /** What it could be, as id and name, when the words fit more than one content. `choiceKey` is what `picks` answers to. */
  choices?: [string, string][];
  choiceKey?: string;
  /** How it is drawn: the sign of a category, or the state of a content. */
  sign?: Cat['sign'] | Reached;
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
  /** The same in pieces. A pick with the key of one says what it is: 'topic', 'reminder' or the id of a student. */
  loose: { key: string; text: string }[];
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
  'y e a al el la los las de del un una que para en eh em este bueno ah ok dale entonces despues tambien ademas luego listo hoy por ultimo anota anotale anotame anotar observacion nota notas alumno alumna hay le les tuvimos tomamos correccion corregi corregile corregir cambia cambiale cambiar modifica pone poneme marca con che ver mira fijate',
);
/** Everyday words that sound like a name. They only are one when something about the student follows. */
const COMMON = set(
  `hoy ayer manana pasado para tema nota notas curso prueba tp trabajo examen parcial evaluacion ausente ausentes tarde vino falto falta faltaron trajo tiene saco mate semana que viene bien bueno mal muy vimos dimos recordame avisame acordate medio media coma con sol paz mar luz mas pero como todo todos clase carpeta tarea ${WEEKDAYS.join(' ')} ${MONTHS.join(' ')} ${UNITS.join(' ')}`,
);
const PARTICLES = set('de del la las los y di da van von san santa');
const DETERMINERS = set('el la los las un una su sus del de al en este ese esa esta mi mis');
const OBJECT_OF = set('a con de del contra que sobre para desde san santa');
/** After a name inside a topic or a reminder, clear enough to be about the student. */
const ABOUT = set('no trajo participo aprobo desaprobo debe entrego molesto copio estuvo');
/** What a class did. The first ones only introduce the topic, the others are part of what is written down. */
const TAUGHT = set('vimos dimos estudiamos explicamos explique ensene'),
  DID = set(
    'trabajamos repasamos leimos hicimos empezamos arrancamos comenzamos seguimos continuamos terminamos corregimos practicamos analizamos hablamos charlamos comentamos debatimos escribimos resolvimos miramos',
  );
/** At the start of a phrase, something the teacher has to do. */
const TO_DO = set(
  'hablar llamar citar avisar avisarle mandar pedir llevar traer imprimir fotocopiar preparar corregir entregar comprar firmar revisar buscar felicitar devolver pasar completar planificar armar reunirme reunion',
);
/** After a mark or an absence, these go on about the same student: "un uno porque se copió". */
const GOES_ON = set(
  'porque pero aunque muy tiene debe puede necesita felicitado felicitada excelente bien mal en falta le no por mucho mucha otra se sin mejoro bajo estuvo hizo participo gran buen buena por sigue viene',
);
const LEADS = /^(en|durante|desde|la|el|los|las|muy|hable|llame|cite|felicite|rete|vino|vinieron|menos|solo|despues|antes)$/;
/** Left alone, these say nothing. */
const EMPTY = set('pero porque entonces despues tambien aunque si no ya ah mm aja listo dale gracias perdon digo');
const EVENTS = set('reunion reuniones acto jornada plenaria consejo mesa mesas salida excursion entrega capacitacion paro');
const ABOUT_THEM = set(
  'mama papa madre padre madres padres familia tutor tutora abuela abuelo bien mal excelente bravo felicitaciones genial flojo ojo atencion',
);
const NICKNAMES: Record<string, string> = {
  juampi: 'juan',
  juampa: 'juan',
  juanchi: 'juan',
  nacho: 'ignacio',
  pancho: 'francisco',
  fran: 'francisco',
  paco: 'francisco',
  pepe: 'jose',
  majo: 'maria',
  lucho: 'luis',
  quique: 'enrique',
  joaco: 'joaquin',
  beto: 'alberto',
  tincho: 'martin',
  coco: 'jorge',
  lola: 'dolores',
  euge: 'eugenia',
  charo: 'rosario',
};
/** After a name, these say that something about that student starts. */
const NOTE_SIGNS = set(
  'no se estuvo trajo participo aprobo desaprobo debe entrego molesto trabajo hablo copio tiene saco llego vino falto ausente tarde esta',
);
const NOT_A_MARK = set(
  'cuadras alumnos chicos horas unidad capitulo faltas veces materias trabajos tps pruebas dias minutos amonestaciones inasistencias ejercicios actividades hojas llegadas anos',
);

/** How a name sounds in Argentina: b and v, s c and z, ll and y, a silent h, and so on. */
const sounds = new Map<string, string>();
const sound = (w: string) => {
  let s = sounds.get(w);
  if (s === undefined) {
    if (sounds.size > 5000) sounds.clear();
    sounds.set(w, (s = soundOf(w)));
  }
  return s;
};
const soundOf = (w: string) =>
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
const SHORT = 5;
/** 0 the same word, 1 sounds the same, 3 or 4 a recognition slip, 5 a short form, null someone else. */
function likeness(said: string, name: string): number | null {
  if (said === name) return 0;
  if (COMMON.has(said) || PARTICLES.has(said) || said.length < 2) return null;
  const a = sound(said),
    b = sound(name);
  if (a === b) return 1;
  // "Sofi", "Tomi", "Nacho": enough only when something about the student follows
  if (NICKNAMES[said] === name) return SHORT;
  const stem = said.replace(/(i|y|ito|ita)$/, '');
  if (name.length > said.length && ((said.length >= 3 && name.startsWith(said)) || (stem.length >= 3 && name.startsWith(stem))))
    return SHORT;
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
  /** Only a short form was said. */
  short: boolean;
}
/** The longest run of words from `i` that names somebody; everyone who fits equally well. */
function nameAt(T: Tok[], i: number, R: Who[]): Name | null {
  // Asked many times for each word while the text is cut
  let known = named_.get(T);
  if (!known) named_.set(T, (known = new Map()));
  let name = known.get(i);
  if (name === undefined) known.set(i, (name = findName(T, i, R)));
  return name;
}
const named_ = new WeakMap<Tok[], Map<number, Name | null>>();
function findName(T: Tok[], i: number, R: Who[]): Name | null {
  // "Uma" is almost always written down as "una"
  const worked_ = T[i + 1]?.n === 'trabajo' && /ó/i.test(T[i + 1]!.raw);
  if (
    T[i]?.n === 'una' &&
    (worked_ || T[i + 1]?.n === 'no' || (quantity(T, i + 1) && !['a', 'para'].includes(T[quantity(T, i + 1)!.end]?.n ?? '')))
  ) {
    const as = [...T];
    as[i] = { ...T[i]!, n: 'uma' };
    return findName(as, i, R);
  }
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
    if (who.length) return { len: k, who, short: best >= SHORT && k === 1 };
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
  // "siete cincuenta"
  const cents = v <= 10 ? integer(T, end) : null;
  if (cents && [25, 50, 75].includes(cents.v)) return { v: v + cents.v / 100, end: cents.end };
  return { v, end };
}
const BEFORE_MARK = set(
  'se saco sacaron saca tiene tienen tuvo tuvieron obtuvo merece llevo llevaron aprobo aprobaron desaprobo desaprobaron le les puse pongo puso pone poner ponele un una de con nota es y hoy la el a por ambos',
);
function markAt(T: Tok[], j: number): { v: string; end: number } | null {
  for (let k = j; k < T.length && k <= j + 5; k++) {
    // "un" and "una" only introduce the number
    if (/^l[oa]s$/.test(T[k]!.n) && T[k + 1]?.n === 'dos') {
      k++;
      continue;
    }
    const q = quantity(T, k);
    if (q) {
      if (NOT_A_MARK.has(T[q.end]?.n ?? '')) return null;
      let end = q.end;
      if ((T[end]?.n === 'de' || T[end]?.n === 'sobre') && ['10', 'diez', '100', 'cien'].includes(T[end + 1]?.n ?? '')) end += 2;
      if (/^puntos?$/.test(T[end]?.n ?? '')) end++;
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
  recuperatorio: ['eval', 'Recuperatorio'],
  tp: ['tp', 'TP'],
};
function kindAt(T: Tok[], j: number): { kind: AssessmentKind; label: string; end: number } | null {
  if (T[j]?.n === 'trabajo' && T[j + 1]?.n === 'practico') return { kind: 'tp', label: 'TP', end: j + 2 };
  const k = KINDS[T[j]?.n ?? ''];
  return k ? { kind: k[0], label: k[1], end: j + 1 } : null;
}
const BEFORE_KIND = /^(hay|tomo|tomamos|una|un|la|el|les|va|a|haber|tomar|entregan|entregamos|entrega|tienen|tenemos|es|sera|para)$/;
/** Where the topic itself starts, after "el tema de hoy fue", "hoy vimos"... */
function topicAt(T: Tok[], i: number): { body: number; yesterday: boolean; strong: boolean } | null {
  const n = (k: number) => T[k]?.n ?? '';
  // About the class as a whole, which is what the day's entry is for
  if (i === 0 || T[i - 1]!.comma || ['bueno', 'que'].includes(n(i - 1))) {
    const at = n(i) === 'hoy' ? i + 1 : i,
      line = T.slice(at, at + 4)
        .map(t => t.n)
        .join(' ');
    if (
      /^(no (di|dimos|tuve|tuvimos|hubo) clases?|no (llegamos|terminamos|pudimos)|hubo (paro|acto|jornada)|quedo pendiente|quedamos en|vinieron pocos|vinieron pocas|(faltaron|faltaban) (muchos|varios|casi)|paro docente|el (curso|grupo) (estuvo|trabajo|participo|se)|(todos|los chicos) (trabajaron|participaron|estuvieron|se portaron))\b/.test(
        line,
      )
    )
      return { body: at, yesterday: false, strong: true };
  }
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
    const opens = k > i || i === 0 || T[i - 1]!.comma;
    if (DID.has(n(k))) return { body: k, yesterday: day === 'ayer', strong: n(i - 1) !== 'no' && n(i - 1) !== 'que' };
    if (TAUGHT.has(n(k)) || (opens && (n(k) === 'di' || n(k) === 'vi'))) k++;
    else if (n(k) === 'se' && (n(k + 1) === 'vio' || n(k + 1) === 'dio')) k += 2;
    else if (n(k) === 'estuvimos' && (n(k + 1) === 'viendo' || n(k + 1) === 'con')) k += 2;
    else if (
      n(k) === 'la' &&
      n(k + 1) === 'clase' &&
      (n(k + 2) === 'fue' || (n(k + 2) === 'de' && n(k + 3) === 'hoy' && n(k + 4) === 'fue'))
    ) {
      k += n(k + 2) === 'fue' ? 3 : 5;
      if (n(k) === 'sobre' || n(k) === 'de') k++;
    } else return null;
    if (n(k) === 'hoy') k++;
    if (n(k) === 'el' && n(k + 1) === 'tema') k += 2;
    strong = n(i - 1) !== 'no' && n(i - 1) !== 'que';
  }
  return { body: k, yesterday: day === 'ayer', strong };
}
/** `soft`: only opens a reminder at the start of a phrase, never in the middle of a note. */
function reminderAt(T: Tok[], i: number): { body: number; soft: boolean } | null {
  const n = (x: number) => T[x]?.n ?? '';
  let k = i + 1;
  if (n(i) === 'no' && /^(olvidar|olvidarme|olvidarte)$/.test(n(k))) k++;
  else if (/^(hay|tengo|tenemos|tendria)$/.test(n(i))) {
    if (n(k) === 'que') return { body: k + 1, soft: true };
    if (/^una?$/.test(n(k))) k++;
    return EVENTS.has(n(k)) ? { body: k, soft: true } : null;
  } else if (
    TO_DO.has(n(i)) ||
    (!i && /^[a-z]{2,}(ar|er|ir)(l[aeo]s?)?$/.test(n(i)) && !/^(ayer|tomar|poner)$/.test(n(i)) && !kindAt(T, i + 1))
  )
    return { body: i, soft: true };
  else if (!/^(recordame|recordarme|recordar|recordatorio|acordate|acordarme|acordar|avisame|avisarme)$/.test(n(i))) return null;
  while (['de', 'que'].includes(n(k))) k++;
  return { body: k, soft: false };
}
/** "tarea leer el capítulo 3", "les dejé de tarea...": where the homework itself starts. */
function homeworkAt(T: Tok[], i: number): number | null {
  const n = (x: number) => T[x]?.n ?? '';
  let k = i;
  if (n(k) === 'les' || n(k) === 'de') k++;
  if (/^(deje|dejamos|mande|mandamos|di|dimos)$/.test(n(k))) k++;
  while (k > i && ['les', 'de', 'como', 'la'].includes(n(k))) k++;
  if (n(i) === 'para' && n(i + 1) === 'la' && n(i + 2) === 'proxima' && (n(i + 3) === 'clase' || n(i + 3) === 'vez')) return i;
  return n(k) === 'tarea' ? k + 1 : null;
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
    const about = next === 'con' || next === 'que' || DETERMINERS.has(next) || (/[aei]r(se|lo|la)?$/.test(next) && !nameAt(T, end, R));
    return about && !(next === 'al' && n(end + 1) === 'colegio') ? null : { kind: 'absent', end: tail(end) };
  }
  if (/^(llego|llegaron|vino|vinieron)$/.test(n(k)) && n(k + 1) === 'tarde') return { kind: 'late', end: tail(k + 2) };
  return n(k) === 'tarde' ? { kind: 'late', end: tail(k + 1) } : null;
}
/** Was not there for the assessment: "no rindió", "ausente en la prueba". `end` is before the name of the assessment, if it was said. */
function missedAt(T: Tok[], j: number): number | null {
  const n = (k: number) => T[k]?.n ?? '';
  const evalAt = (k: number) => {
    if (n(k) === 'a' || n(k) === 'en' || n(k) === 'para') k++;
    if (n(k) === 'el' && n(k + 1) === 'dia') k += 2;
    if (n(k) === 'del' || n(k) === 'al') k++;
    if (n(k) === 'la' || n(k) === 'el') k++;
    return kindAt(T, k)?.kind === 'eval';
  };
  let k = j;
  if (n(k) === 'estuvo' || n(k) === 'estuvieron') k++;
  if (/^ausentes?$/.test(n(k)) && evalAt(k + 1)) return k + 1;
  if (/^(falto|faltaron)$/.test(n(k)) && evalAt(k + 1)) return k + 1;
  if (n(k) !== 'no') return null;
  k++;
  if (n(k) === 'se') k++;
  if (
    /^(rindio|rindieron|presento|presentaron)$/.test(n(k)) &&
    (!/^(el|la|los|las)$/.test(n(k + 1)) || n(k + 2) === 'resto' || n(k + 2) === 'demas')
  )
    return k + 1;
  return /^(vino|vinieron|estuvo|hizo|hicieron|rindio|rindieron)$/.test(n(k)) && evalAt(k + 1) ? k + 1 : null;
}

// ---- the daily record ----
/** "bruno faltó con justificación": where the words end when the absence is a justified one. */
function justifiedAt(T: Tok[], j: number): number | null {
  const m =
    /^((hoy|tambien|estuvo|estuvieron|esta) )*(((ausentes?|falto|faltaron|falta|no vino|no vinieron|no estuvo|no asistio)( hoy| a clase)?( pero| y)? (justificad[oa]s?|con (la |una )?falta justificada|(con|trajo|trajeron) (el |un |la )?(certificado|justificativo|justificacion)( medico)?))|((tiene|tienen|con) )?(la |una )?(falta|ausencia|inasistencia) justificada|justifico (la|su) (falta|inasistencia))(?= |$)/.exec(
      T.slice(j, j + 12)
        .map(t => t.n)
        .join(' '),
    );
  return m ? j + m[0].split(' ').length : null;
}
/** A day that already was, said for what was done in it: "ayer", "el lunes", "la clase pasada". */
function pastAt(T: Tok[], j: number, today: string, last: () => string | null): When | null {
  const n = (k: number) => T[k]?.n ?? '';
  if (n(j) === 'ayer') return { date: addDays(today, -1), end: j + 1 };
  if (n(j) === 'anteayer') return { date: addDays(today, -2), end: j + 1 };
  const k = j + +(n(j) === 'en');
  if (n(k) === 'la' && n(k + 1) === 'clase' && /^(pasada|anterior)$/.test(n(k + 2))) {
    const date = last();
    return date ? { date, end: k + 3 } : null;
  }
  const day = n(j) === 'el' ? WEEKDAYS.indexOf(n(j + 1)) : -1;
  if (day < 0 || integer(T, j + 2) || n(j + 2) === 'que') return null;
  return { date: addDays(today, -((weekday(today) - day + 7) % 7 || 7)), end: j + (n(j + 2) === 'pasado' ? 3 : 2) };
}
const PART =
    /^(a medias|medias|a media maquina|muy poco|muy poquito|un poco|un poquito|poco|poquito|mas o menos|parcialmente|a ratos)(?= |$)/,
  PRAISE = /^(muy muy bien|muy bien|re bien|excelente|barbaro|un monton|genial|perfecto|espectacular|impecable)(?= |$)/,
  PLAIN =
    /^(bien|mucho|bastante|joya|(en )?(toda la (clase|hora)|todo el (modulo|rato|tiempo))|en la clase|en clase|los dos|ambos|todos|todas)(?= |$)/,
  /** Said after the verb, these leave no sign to put. */
  UNSURE = /^(mal|muy mal|menos|mas|casi|tanto|demasiado|lo suficiente)(?= |$)/;
/** Said before the verb or the name, nothing was affirmed. */
const DOUBT = /(^| )(creo|capaz|quizas?|tal vez|parece|ojala|no se si|casi)( |$)/;
interface Done {
  v: string;
  end: number;
  /** The words say more than the sign: they stay as a note as well. */
  praise: boolean;
  doubt: boolean;
}
/** "no trabajó", "trabajaron a medias", "trajo material": how somebody worked, told from `j`. */
function workAt(T: Tok[], j: number, cats: Cat[], team = false): Done | null {
  const n = (k: number) => T[k]?.n ?? '',
    from = (k: number) =>
      T.slice(k, k + 5)
        .map(t => t.n)
        .join(' ');
  let k = j,
    neg = false,
    doubt = false;
  for (;;) {
    const unsure = /^(creo que|me parece que|parece que|no se si|capaz que|capaz|quizas?|tal vez|casi)(?= |$)/.exec(from(k));
    if (unsure) {
      doubt = true;
      k += unsure[0].split(' ').length;
    } else if (/^(hoy|tambien|ya|si|ayer|anteayer|estuvo|estuvieron)$/.test(n(k))) k++;
    else break;
  }
  // The teacher's own words first: one may begin with "no"
  for (const c of cats) {
    if (CATEGORIES[c.id as keyof typeof CATEGORIES]?.name === c.name) continue;
    const words = norm(c.name).split(/\s+/),
      said = words.every((w, i) => {
        const t = n(k + i);
        return t === w || (!i && (w === 'trajo' ? t === 'trajeron' : w.endsWith('o') && t === `${w.slice(0, -1)}aron`));
      });
    if (said) return { v: c.id, end: k + words.length, praise: false, doubt };
  }
  while (/^(no|tampoco|nunca)$/.test(n(k))) [neg, k] = [true, k + 1];
  while (/^(estuvo|estuvieron|hoy)$/.test(n(k))) k++;
  if (!/^(trabajo|trabajaron|trabajando)$/.test(n(k))) return null;
  // "el trabajo", "trabajo práctico", "trabajo de fábulas" are things
  const noun =
    n(k) === 'trabajo' && (n(k + 1) === 'practico' || (!/ó/i.test(T[k]!.raw) && (DETERMINERS.has(n(k - 1)) || n(k + 1) === 'de')));
  if (noun) return null;
  k++;
  let v: keyof typeof CATEGORIES = 'yes',
    praise = false;
  for (;;) {
    const rest = from(k);
    const part = PART.exec(rest),
      good = PRAISE.exec(rest),
      plain = PLAIN.exec(rest),
      nothing = /^(para )?nada(?= |$)/.exec(rest),
      m = part ?? good ?? plain ?? nothing;
    // "todos trabajaron menos Tomás" leaves somebody out; "trabajó menos que ayer" compares
    if (!part && UNSURE.test(rest) && !(team && /^menos (?!que)/.test(rest))) return null;
    if (!m) break;
    // "no trabajó mucho" is neither a yes nor a no
    if (neg && (part || good || (plain && !/clase|hora|dos|ambos|tod/.test(m[0])))) return null;
    if (part) v = 'part';
    if (good) praise = true;
    if (nothing) neg = true;
    k += m[0].split(' ').length;
  }
  if (neg) v = 'no';
  return cats.some(c => c.id === v) ? { v, end: k, praise, doubt } : null;
}
type Said = { hits: With<Content>[]; end: number };
/** The content of the course named at `j`. Every word said has to be in its name; a name said whole wins. */
function contentNamed(T: Tok[], j: number, L: With<Content>[]): Said | null {
  if (!L.length) return null;
  const names = L.map(c => [c, nameWords(c.name)] as const);
  let k = j;
  while (/^(a|resolver|el|la|los|las|con|de|en|tema|contenido)$/.test(T[k]?.n ?? '')) k++;
  let found = names,
    end = k;
  const said = new Set<string>();
  for (; k < T.length; k++) {
    const w = canon(T[k]!.n),
      more = found.filter(([, words]) => words.has(w));
    if (more.length) {
      found = more;
      said.add(w);
      end = k + 1;
    } else if (!SMALL.has(w)) break;
  }
  // "ecuaciones de segundo grado" is not "Ecuaciones"
  if (!said.size || (T[end]?.n === 'de' && !/^(ayer|hoy)$/.test(T[end + 1]?.n ?? ''))) return null;
  const whole = found.filter(([, words]) => words.size === said.size);
  return { hits: (whole.length ? whole : found).map(x => x[0]), end };
}
/** "todavía no logró ecuaciones", after the name. */
function contentAt(T: Tok[], j: number, L: With<Content>[]): (Said & { state: Reached }) | null {
  const m =
    /^((hoy|tambien|ya|ayer|anteayer|todavia|aun) )*((no (pudo )?)?(logro|lograron|alcanzo|alcanzaron)|(tiene|tienen|le queda|les queda|quedo con) pendientes?|(esta|estan|sigue|siguen) en proceso)(?= |$)/.exec(
      T.slice(j, j + 8)
        .map(t => t.n)
        .join(' '),
    );
  if (!m) return null;
  const hit = contentNamed(T, j + m[0].split(' ').length, L);
  const state: Reached = /proceso/.test(m[3]!) ? 'part' : /pendiente|^no /.test(m[3]!) ? 'todo' : 'done';
  return hit ? { ...hit, state } : null;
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
  kind: 'mark' | 'note' | 'work' | 'content' | Status;
  at: number;
  who: S[];
  said: string;
  /** A mark, the text of a note, a category id, 'J', or the state of a content. */
  value: string;
  ref: A | null;
  /** The day it happened, when another one was said. */
  date?: string;
  contents?: With<Content>[];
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
  const cats = c ? categories(db, c.subject) : [],
    topics = c ? contents(db, c.id) : [];
  const lastClass = () => (c ? previousClassDate(db, c, now) : null);
  /** The day the daily record is about, when it is not today. */
  let day = '';

  /** A name that is a common word only counts when something about the student follows. */
  const person = (j: number): Name | null => {
    const p = nameAt(T, j, R);
    if (!p || p.len > 1 || (!p.short && !COMMON.has(T[j]!.n))) return p;
    if (p.short && T[j + 1]?.n === 'y' && nameAt(T, j + 2, R)) return p;
    if (p.short && (NOTE_SIGNS.has(T[j + 1]?.n ?? '') || /^(a|para|faltaron|vinieron)$/.test(T[j - 1]?.n ?? ''))) return p;
    return markAt(T, j + 1) || statusAt(T, j + 1, R) || missedAt(T, j + 1) || recorded(j + 1) || T[j - 1]?.n === 'y' ? p : null;
  };
  /** Something of the daily record or a content is told from `j` on. */
  const recorded = (j: number) => justifiedAt(T, j) != null || !!workAt(T, j, cats) || !!contentAt(T, j, topics);
  /** "todos trabajaron", "el resto no trabajó", "trabajaron todos". */
  const everyWork = (j: number): (Done & { start: number }) | null => {
    const m = /^((todos|todas)( (los|las) (demas|otros|otras))?|el resto|(los|las) (demas|otros|otras))(?= |$)/.exec(
      T.slice(j, j + 3)
        .map(t => t.n)
        .join(' '),
    );
    if (m) {
      const w = workAt(T, j + m[0].split(' ').length, cats, true);
      return w && { ...w, start: j };
    }
    const w = /^(no )?trabajaron$/.test(T[j]?.n === 'no' ? `no ${T[j + 1]?.n}` : (T[j]?.n ?? '')) ? workAt(T, j, cats, true) : null;
    return w && /^tod[oa]s$/.test(T[w.end - 1]!.n) && !nameAt(T, w.end, R) ? { ...w, start: j } : null;
  };
  const list = (j: number, loose: boolean) => {
    const L: { name: Name; at: number }[] = [];
    let end = j;
    for (;;) {
      let k = end;
      if (L.length) {
        if (/^(y|e|ni)$/.test(T[k]?.n ?? '')) k += T[k + 1]?.n === 'a' && nameAt(T, k + 2, R) ? 2 : 1;
        else if (!loose && !T[end - 1]?.comma) break;
      }
      const name = person(k);
      if (!name) break;
      L.push({ name, at: k });
      end = k + name.len;
    }
    return { L, end };
  };
  /** "menos Tomás María estuvo ausente": the last name begins what comes next, unless an "y" ties it. */
  const popNext = (names: { L: { name: Name; at: number }[]; end: number }) => {
    const last = names.L.at(-1);
    if (names.L.length > 1 && T[last!.at - 1]?.n !== 'y' && (recorded(names.end) || statusAt(T, names.end, R) || markAt(T, names.end)))
      names.end = names.L.pop()!.at;
  };
  /** "faltaron Bruno y Sofía", "llegó tarde Bruno". */
  const callOut = (start: number) => {
    // "ponele ausente a Bruno"
    const j =
      start +
      +(
        /^(ponele|poneles|pone|marca|marcale|marcar|anota)$/.test(T[start]?.n ?? '') &&
        /^(ausentes?|tarde|falta)$/.test(T[start + 1]?.n ?? '')
      );
    const just = T[j - 1]?.n === 'no' || T[j - 1]?.n === 'tiene' ? null : justifiedAt(T, j);
    const s = just != null ? { kind: 'absent' as const, end: just } : statusAt(T, j, R);
    if (!s || !/^(no|falto|faltaron|falta|ausentes?|ausencia|inasistencia|llego|llegaron|tarde|vino|vinieron)$/.test(T[j]!.n)) return null;
    // "faltaron tres: Sofía...", "no vinieron ni Sofía ni Bruno"
    let from = s.end;
    while (/^(ni|a|hoy|fueron|los|alumnos|chicos|estudiantes)$/.test(T[from]?.n ?? '') || integer(T, from)) from++;
    if (just != null && /^(de|para)$/.test(T[from]?.n ?? '')) from++;
    const names = list(from, true);
    // "faltó Bruno, Sofía llegó tarde": the last name begins what comes next
    if (names.L.length > 1 && (statusAt(T, names.end, R) || markAt(T, names.end))) names.end = names.L.pop()!.at;
    return names.L.length ? { kind: s.kind, names, justified: just != null } : null;
  };
  /** "un ocho para Sofía", "ponele siete a Bruno" and, when the whole list goes that way, "ocho Sofía siete Bruno". */
  const numberFirst = (j: number, plain: boolean) => {
    let k = j;
    if (/^(ponele|ponle|pone|poner|puse|pongo)$/.test(T[k]?.n ?? '')) k++;
    if (T[k]?.n === 'una' && T[k + 1]?.n === 'nota') k += T[k + 2]?.n === 'de' ? 3 : 2;
    else if (/^una?$/.test(T[k]?.n ?? '') && quantity(T, k + 1)) k++;
    const q = quantity(T, k);
    if (!q) return null;
    const at = q.end + +/^puntos?$/.test(T[q.end]?.n ?? ''),
      said = ['a', 'para'].includes(T[at]?.n ?? ''),
      names = list(said ? at + 1 : at, false);
    if (!names.L.length) return null;
    if (!said) {
      if (!plain) return null;
      let x = names.end,
        n = 1;
      for (;;) {
        if (T[x]?.n === 'y') x++;
        const next = quantity(T, x);
        if (!next) break;
        const who = list(next.end, false);
        if (!who.L.length) return null;
        n++;
        x = who.end;
      }
      if (x < T.length && (n < 2 || markAt(T, x))) return null;
    }
    return { v: fmt(q.v), names };
  };
  /** "todos siete", "el resto un seis". */
  const everyone = (j: number) => {
    const n = (x: number) => T[x]?.n ?? '';
    let k = j;
    if (/^tod[oa]s$/.test(n(k))) k++;
    else if (n(k) === 'el' && n(k + 1) === 'resto') k += 2;
    else if (/^l[oa]s$/.test(n(k)) && /^(demas|otros|otras)$/.test(n(k + 1))) k += 2;
    else return null;
    if (/^l[oa]s$/.test(n(k)) && /^(demas|otros|otras)$/.test(n(k + 1))) k += 2;
    const mark = markAt(T, k);
    return mark && !(T[mark.end]?.n === 'que') ? mark : null;
  };
  /** "ocho, no, perdón, nueve": the last one counts. */
  const settled = (mark: { v: string; end: number }) => {
    for (;;) {
      let k = mark.end;
      while (/^(no|perdon|digo|mejor|corrijo|mentira|quise|decir|eh)$/.test(T[k]?.n ?? '')) k++;
      if (/^una?$/.test(T[k]?.n ?? '') && quantity(T, k + 1)) k++;
      const q = k > mark.end ? quantity(T, k) : null;
      if (!q || NOT_A_MARK.has(T[q.end]?.n ?? '') || ['a', 'para'].includes(T[q.end]?.n ?? '')) return mark;
      mark = { v: fmt(q.v), end: q.end };
    }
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
    if (!kind || kind.label === 'Recuperatorio' || integer(T, kind.end)) return null;
    // "para la prueba del jueves" says when, not which one
    if ((!notes && T[j]!.n !== 'en') || dateAt(T, kind.end, today)) return null;
    const a = latestOf(evs, kind.kind, current, today);
    return a ? { a, end: kind.end } : null;
  };

  /** "...le puse nueve", about the student of the moment. */
  const putAt = (j: number) => {
    if (T[j]?.n !== 'le' || !/^(puse|pongo|puso|corresponde|doy|di)$/.test(T[j + 1]?.n ?? '')) return null;
    const mark = markAt(T, j + 2);
    return mark && !['a', 'para'].includes(T[mark.end]?.n ?? '') ? mark : null;
  };
  /** Whether free text (a topic, a reminder, a note) has to stop at `j`. */
  const stops = (j: number, within: 'topic' | 'reminder' | 'note') => {
    const prev = T[j - 1]?.n ?? '';
    const t = topicAt(T, j);
    if (t?.strong) return true;
    if (within !== 'reminder') {
      if (everyWork(j)) return true;
      const past = pastAt(T, j, today, lastClass);
      if (past && (justifiedAt(T, past.end) != null || statusAt(T, past.end, R) || (person(past.end) && recorded(past.end + 1))))
        return true;
    }
    const rem = reminderAt(T, j);
    if (rem && prev !== 'que' && (!rem.soft || (within === 'topic' && T[j + 1]?.n === 'que'))) return true;
    if (within !== 'reminder' && (numberFirst(j, false) || everyone(j))) return true;
    if (
      homeworkAt(T, j) != null &&
      (T[j - 1]?.comma ||
        /^(deje|dejamos|mande|mandamos|para)$/.test(T[j]!.n) ||
        /^(para|pagina|paginas|ejercicios?|[a-z]{2,}[aei]r)$/.test(T[j + 1]?.n ?? ''))
    )
      return true;
    // "...el viernes tomo prueba"
    const day = within !== 'reminder' ? dateAt(T, j, today) : null;
    if (day) {
      let x = day.end;
      while (BEFORE_KIND.test(T[x]?.n ?? '')) x++;
      if ((x > day.end && kindAt(T, x)) || topicAt(T, day.end)) return true;
    }
    if (callOut(j)) return true;
    const k = kindAt(T, j);
    if (within !== 'reminder' && k && !DETERMINERS.has(prev) && prev !== 'para') {
      for (let x = k.end; x < Math.min(T.length, k.end + 6); x++) if (dateAt(T, x, today)) return true;
    }
    // "...le pegó a otro hay que llamar a la mamá"
    if (rem?.soft && within === 'note' && T[j + 1]?.n === 'que' && TO_DO.has(T[j + 2]?.n ?? '') && !nameAt(T, j - 1, R)) return true;
    if (within === 'note' && putAt(j)) return true;
    if (within === 'note') {
      // "le falta el trabajo de fábulas" is still the note; "en la prueba 2, Sofía ocho" starts the marks
      const ref = reference(j);
      if (ref && (T[j]!.n.startsWith('nota') || person(ref.end))) return true;
    }
    const names = list(j, false);
    if (!names.L.length) return false;
    const signal = !!(markAt(T, names.end) || statusAt(T, names.end, R) || missedAt(T, names.end)) || recorded(names.end);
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
    const full = [k.label, ...name].join(' ').replace(/ (es|será|sera|se entrega|se toma|va a ser)$/i, ''),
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
    lead(
      from,
      /^(entregan|entregamos|entrega|hay|tomo|tomamos|tomar|voy|vamos|a|les|va|haber|una|un|la|el|nueva|nuevo|agrega|agregar|anota)$/,
    );
    return x;
  };

  const students_ = (kind: Found['kind'], L: { name: Name; at: number }[], said: string, value: string, date = day) => {
    for (const x of L) found.push({ kind, at: x.at, who: x.name.who, said, value, ref: named, ...(date ? { date } : {}) });
  };
  /** "ayer" said after the name or after what was done. */
  const trailing = (end: number) =>
    T[end]?.n === 'ayer' && !nameAt(T, end + 1, R) ? { date: addDays(today, -1), end: end + 1 } : { date: day, end };
  /** A sign for these, and whatever the words add to it as a note. Returns where it ends. */
  const worked = (L: { name: Name; at: number }[], j: number, w: Done) => {
    const said = T.slice(j, w.end).some(t => t.n === 'ayer') ? addDays(today, -1) : '';
    let { date, end } = trailing(w.end);
    date = said || date;
    students_('work', L, words(L[0]!.at, end), w.v, date);
    take(L[0]!.at, end);
    const next = T[end]?.n ?? '',
      why = /^(porque|pero|aunque)$/.test(next),
      more =
        (why || GOES_ON.has(next) || /^(en|con|sin|de|sobre|haciendo|explicando|ayudando|solo|sola)$/.test(next)) &&
        !quantity(T, end) &&
        !stops(end, 'note') &&
        !reference(end);
    const body = more ? free(end, 'note').body : end;
    if (more || w.praise) {
      const text = why ? words(end, body).replace(/^(porque|pero|aunque) (?=.)/i, '') : words(j, body);
      students_('note', L, words(j, body), cap(text), date);
      take(end, body);
    }
    const after = trailing(body);
    take(body, after.end);
    return after.end;
  };

  /** What goes on about the student after a mark or an absence. Returns where it ends. */
  const goesOn = (L: { name: Name; at: number }[], from: number, status = '', date = day) => {
    if (L.length !== 1 || !GOES_ON.has(T[from]?.n ?? '') || quantity(T, from) || stops(from, 'note') || reference(from)) return from;
    const { body } = free(from, 'note'),
      text = words(from, body);
    students_('note', L, text, cap(status ? `${status} ${text}` : text.replace(/^(porque|pero|aunque) (?=.)/i, '')), date);
    take(from, body);
    return body;
  };
  const addTopic = (at: number, said: string, date: string) => {
    const id = c ? dayId(c.id, date) : '',
      title = date === today ? 'Tema de hoy' : date === addDays(today, -1) ? 'Tema de ayer' : `Tema del ${shortDate(date)}`;
    const add = (old: string) => (old ? `${old.replace(/[. ]+$/, '')}. ${said}` : said);
    const before = others.filter(o => o.item.kind === 'topic' && o.item.title === title);
    const old = [c ? topicOf(db, c.id, date) : '', ...before.map(o => o.item.said)]
      .filter(Boolean)
      .reduce((a, b) => (a ? `${a.replace(/[. ]+$/, '')}. ${b}` : b), '');
    const problem = !c ? noCourse : add(old).length > 200 ? 'El tema del día pasa de 200 letras: acortalo.' : undefined;
    other(at, {
      kind: 'topic',
      said,
      title,
      detail: old ? `${said}. Se agrega a lo que ya estaba anotado` : said,
      ...(problem
        ? { problem }
        : {
            write: (w: Writer) => w.put('topic', id, { course: c!.id, date, text: clean(add(db.get('topic', id)?.text ?? ''), 200) }),
          }),
    });
  };
  const addReminder = (at: number, said: string, title: string, date: string) => {
    const tomorrow = addDays(today, 1);
    other(at, {
      kind: 'reminder',
      said,
      title,
      detail: `Aviso para ${date === today ? 'hoy' : date === tomorrow ? 'mañana' : `el ${shortDate(date)}`}`,
      ...(title.length > 120
        ? { problem: 'El aviso pasa de 120 letras: acortalo.' }
        : { write: (w: Writer) => w.put('reminder', newId(), { date, title: clean(title, 120), remind: date > tomorrow ? 1 : 0 }) }),
    });
  };
  /** The words from `from` to `to` without the date said among them. */
  const dated = (from: number, to: number) => {
    let date = '',
      cut: [number, number] = [0, 0];
    for (let x = from; x < to && !date; x++) {
      const d = dateAt(T, x, today);
      if (d) [date, cut] = [d.date, [x, d.end]];
    }
    const title = cap(
      T.slice(from, to)
        .filter((_, k) => from + k < cut[0] || from + k >= cut[1])
        .map(t => t.raw)
        .join(' ')
        .replace(/^(de|que) /i, '')
        .replace(/( (antes|hasta|de|del|para|el))+$/i, ''),
    );
    return { date, title };
  };
  /** A date said right before `j`. */
  const dateBefore = (j: number) => {
    for (let x = Math.max(0, j - 6); x < j; x++) {
      const d = dateAt(T, x, today);
      if (d && d.end === j && !used[x]) return { from: x, date: d.date };
    }
    return null;
  };
  const opens = (j: number) => !j || used[j - 1] || T[j - 1]!.comma || FILLERS.has(T[j - 1]!.n) || !!dateBefore(j);
  /** When the topic was seen, if it was not today. */
  let seen = '';
  const everyones: { at: number; said: string; v: string; ref: A | null; except: Set<string> }[] = [];
  const allWorked: { at: number; said: string; v: string; date: string; except: Set<string> }[] = [];

  while (i < T.length) {
    if (T[i]!.n === 'hoy') day = '';
    const past = pastAt(T, i, today, lastClass);
    if (past) {
      const e = past.end;
      if (
        everyWork(e) ||
        workAt(T, e, cats) ||
        callOut(e) ||
        (person(e) && (recorded(e + person(e)!.len) || statusAt(T, e + person(e)!.len, R) || T[e + person(e)!.len]?.n === 'y'))
      ) {
        day = past.date;
        take(i, e);
        i = e;
        continue;
      }
    }
    const team = everyWork(i);
    if (team && !team.doubt) {
      const except = new Set<string>();
      let { date, end } = trailing(team.end);
      if (/^(menos|salvo|excepto)$/.test(T[end]?.n ?? '')) {
        const names = list(end + 1, true);
        // "menos Tomás, Juan no trabajó": the last one begins what comes next
        popNext(names);
        if (names.L.length) {
          for (const x of names.L) for (const s of x.name.who) except.add(s.id);
          // What is said of the ones left out is read next
          const next = names.end + +(T[names.end]?.n === 'que'),
            more = recorded(next) || !!statusAt(T, next, R) || !!markAt(T, next);
          end = more ? end + 1 : names.end;
          if (more) take(team.end, end);
        }
      }
      allWorked.push({ at: i, said: words(i, end), v: team.v, date, except });
      take(i, end);
      // "todos trabajaron en grupo": what they did is about the class
      if (/^(en|con|sobre|haciendo)$/.test(T[end]?.n ?? '')) {
        const { body } = free(end, 'topic');
        if (body > end) {
          addTopic(i, cap(words(i, body)), date || today);
          take(end, body);
          end = body;
        }
      }
      i = end;
      continue;
    }
    const all_ = everyone(i);
    if (all_) {
      const mark = settled(all_),
        except = new Set<string>();
      let end = mark.end;
      const at = i;
      if (/^(menos|salvo|excepto)$/.test(T[end]?.n ?? '')) {
        const names = list(end + 1, true);
        if (names.L.length) {
          for (const x of names.L) for (const s of x.name.who) except.add(s.id);
          end = names.end;
          const own = markAt(T, end + +(T[end]?.n === 'que'));
          if (own) {
            students_('mark', names.L, words(names.L[0]!.at, own.end), own.v);
            end = own.end;
          }
        }
      }
      everyones.push({ at, said: words(at, end), v: mark.v, ref: named, except });
      take(at, end);
      i = end;
      continue;
    }
    if (c && usesRoll(db, c)) {
      const full = /^((vinieron|estan|estuvieron) todos( presentes)?|todos presentes|no falto nadie|no falta nadie)/.exec(
        T.slice(i, i + 3)
          .map(t => t.n)
          .join(' '),
      );
      if (full) {
        const end = i + full[0].split(' ').length,
          turn = turnAt(db, c.id, now);
        other(i, {
          kind: 'present',
          said: words(i, end),
          title: 'Están todos',
          detail: 'Asistencia de hoy',
          write: (w: Writer) => w.put('roll', rollId(c.id, today, turn), { course: c.id, date: today, ...(turn ? { turn } : {}) }),
        });
        take(i, end);
        i = end;
        continue;
      }
    }
    if (/^(borr|elimin|quit|sac)(a|ar|ale|arle)$/.test(T[i]!.n)) {
      let k = i + 1;
      while (/^(la|las|el|nota|notas|de|a|del)$/.test(T[k]?.n ?? '')) k++;
      const names = T.slice(i, k).some(t => /^notas?$/.test(t.n)) ? list(k, false) : null;
      if (names?.L.length) {
        students_('mark', names.L, words(i, names.end), '');
        take(i, names.end);
        i = names.end;
        continue;
      }
    }
    const work = opens(i) ? homeworkAt(T, i) : null;
    if (work != null) {
      const { body, next } = free(work, 'topic');
      if (body > work) {
        addTopic(i, `Tarea: ${words(work, body)}`, today);
        take(i, body);
        i = next;
        continue;
      }
    }
    const ref = reference(i);
    if (ref) {
      named = ref.a;
      take(i, ref.end);
      i = ref.end;
      continue;
    }
    // "ecuaciones pendiente para Ana y Bruno"
    const about = opens(i) && !person(i) ? contentNamed(T, i, topics) : null,
      is = about && /^(pendientes?|logrado|logrados|en)$/.test(T[about.end]?.n ?? '') ? T[about.end]!.n : '';
    if (about && is && (is !== 'en' || T[about.end + 1]?.n === 'proceso')) {
      let k = about.end + (is === 'en' ? 2 : 1);
      if (/^(para|de|por|a)$/.test(T[k]?.n ?? '')) k++;
      const names = list(k, true);
      if (names.L.length) {
        const state: Reached = is === 'en' ? 'part' : is.startsWith('pendiente') ? 'todo' : 'done';
        for (const x of names.L)
          found.push({
            kind: 'content',
            at: x.at,
            who: x.name.who,
            said: words(i, names.end),
            value: state,
            ref: named,
            contents: about.hits,
          });
        take(i, names.end);
        i = names.end;
        continue;
      }
    }
    const rem = reminderAt(T, i);
    if (rem && (!rem.soft || opens(i))) {
      const { body, next } = free(rem.body, 'reminder');
      const { date, title } = dated(rem.body, Math.max(body, rem.body));
      if (title) {
        // "el lunes recordame..."
        const before = date ? null : dateBefore(i);
        if (before) take(before.from, i);
        addReminder(i, words(i, body), title, date || before?.date || addDays(today, 1));
        take(i, body);
      }
      i = Math.max(next, rem.body, i + 1);
      continue;
    }
    const topic = topicAt(T, i);
    if (topic && (topic.strong || !DID.has(T[topic.body]?.n ?? ''))) {
      let { body, next } = free(topic.body, 'topic');
      body = Math.max(body, topic.body);
      const said = cap(words(topic.body, body));
      if (said) {
        addTopic(i, said, topic.yesterday ? addDays(today, -1) : seen || today);
        take(i, body);
        // "hoy en clase vimos", "en la clase de hoy"
        lead(i, /^(hoy|en|clase|la|de|con|los|chicos|esta|curso)$/);
      }
      seen = '';
      i = Math.max(next, topic.body, i + 1);
      continue;
    }
    const lastTime = /^((en )?la clase (pasada|anterior))/.exec(
      T.slice(i, i + 5)
        .map(t => t.n)
        .join(' '),
    );
    if (lastTime && c) {
      const end = i + lastTime[0].split(' ').length,
        date = previousClassDate(db, c, now);
      if (date && topicAt(T, end)) {
        seen = date;
        take(i, end);
        i = end;
        continue;
      }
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
      // "la prueba de Sofía estuvo muy bien" is about Sofía
      const whose = T[kind.end]?.n === 'de' ? person(kind.end + 1) : null;
      if (whose && !dateAt(T, kind.end + 1 + whose.len, today)) {
        i = kind.end;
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
      while (BEFORE_KIND.test(T[k]?.n ?? '')) k++;
      const then = kindAt(T, k);
      if (then) {
        i = assessment(k, i, then, date);
        continue;
      }
      // "el lunes vimos": a day that already was
      const day =
        T.slice(i, date.end).some(t => WEEKDAYS.includes(t.n)) && !T.slice(i, date.end).some(t => /^(viene|proxim[oa])$/.test(t.n));
      if (day && topicAt(T, date.end)) {
        seen = addDays(date.date, date.date > addDays(today, 7) ? -14 : -7);
        take(i, date.end);
        i = date.end;
        continue;
      }
      // "la semana que viene empezamos poesía"
      if (date.date > today && topicAt(T, date.end)) {
        const { body, next } = free(date.end, 'topic');
        addReminder(i, words(i, body), cap(words(date.end, body)), date.date);
        take(i, body);
        i = next;
        continue;
      }
    }
    const call = callOut(i);
    if (call) {
      const at = found.length,
        { date, end } = trailing(call.names.end);
      students_(call.kind, call.names.L, words(i, end), call.justified ? 'J' : '', date);
      take(i, end);
      i = goesOn(call.names.L, end, call.kind === 'late' ? 'llegó tarde' : 'faltó', date);
      if (!call.justified && found.length > at + 1 && found.at(-1)!.kind === 'note' && c && !usesRoll(db, c)) found.splice(at, 1);
      continue;
    }
    // "trabajó Sofía", "no trabajaron Bruno ni Uma"
    const did = opens(i) || T[i - 1]?.n === 'hoy' ? workAt(T, i, cats) : null;
    if (did && !did.doubt) {
      const names = list(did.end, true);
      popNext(names);
      if (names.L.length && !recorded(names.end) && !statusAt(T, names.end, R) && !markAt(T, names.end)) {
        students_('work', names.L, words(i, names.end), did.v);
        if (did.praise) students_('note', names.L, words(i, did.end), cap(words(i, did.end)));
        take(i, names.end);
        i = names.end;
        continue;
      }
    }
    const put = putAt(i),
      whom = found.at(-1);
    if (put && whom?.who.length) {
      found.push({ kind: 'mark', at: whom.at, who: whom.who, said: words(i, put.end), value: put.v, ref: named });
      take(i, put.end);
      i = put.end;
      continue;
    }
    const first_ = numberFirst(i, true);
    if (first_) {
      students_('mark', first_.names.L, words(i, first_.names.end), first_.v);
      take(i, first_.names.end);
      i = first_.names.end;
      continue;
    }
    let names = list(i, false);
    // "no entregaron el trabajo Bruno, Sofía y Ximena"
    if (names.L.length && i && !used[i - 1]) {
      let b = i;
      while (b > 0 && !used[b - 1] && i - b < 8) b--;
      while (b < i && FILLERS.has(T[b]!.n)) b++;
      let e = i;
      while (e > b && /^(a|de|con|para|y)$/.test(T[e - 1]!.n)) e--;
      const all = list(i, true),
        verb = T.slice(b, e).some(t => /^(falta|deben|\w{2,}(aron|ieron|eron|yeron|an))$/.test(t.n));
      if (verb && (all.end >= T.length || stops(all.end, 'topic') || T[all.end - 1]!.comma)) {
        students_('note', all.L, words(b, all.end), cap(words(b, e)));
        take(b, all.end);
        i = all.end;
        continue;
      }
      if (!names.L.length) names = all;
    }
    if (names.L.length) {
      let j = names.end;
      const inline = reference(j);
      if (inline) {
        named = inline.a;
        take(j, inline.end);
        j = inline.end;
      }
      // "menos Tomás que no trabajó"
      if (T[j]?.n === 'que' && (recorded(j + 1) || statusAt(T, j + 1, R))) take(j, ++j);
      // "creo que Juan trabajó": nothing is affirmed, so it stays as it was said
      let doubted = i;
      while (doubted > 0 && !used[doubted - 1] && i - doubted < 4) doubted--;
      while (
        doubted < i &&
        !DOUBT.test(
          `${T[doubted]!.raw.toLowerCase() === 'si' ? 'no se si' : T[doubted]!.n} ${doubted + 1 < i ? T[doubted + 1]!.n : ''} ${
            doubted + 2 < i ? T[doubted + 2]!.n : ''
          }`,
        )
      )
        doubted++;
      // "Juan, Uma y Sofía no trabajaron" said without the comma: a plural verb is about all of them
      const all = list(i, true),
        theirs = all.end > names.end ? workAt(T, all.end, cats) : null;
      if (theirs && !theirs.doubt && T.slice(all.end, theirs.end).some(t => /^(trabajaron|trajeron)$/.test(t.n))) {
        i = worked(all.L, all.end, theirs);
        continue;
      }
      const w = workAt(T, j, cats),
        cont = contentAt(T, j, topics);
      if (w?.doubt || (doubted < i && (w || cont))) {
        const { body, next } = free(j, 'note'),
          end = Math.max(body, w?.end ?? cont!.end);
        const text = cap([words(doubted, i), words(j, end)].filter(Boolean).join(' '));
        students_('note', names.L, words(doubted, end), text);
        take(doubted, end);
        i = Math.max(next, end);
        continue;
      }
      const just = justifiedAt(T, j);
      if (just != null) {
        const { date, end } = trailing(just);
        students_('absent', names.L, words(i, end), 'J', date);
        take(i, end);
        i = goesOn(names.L, end, 'faltó', date);
        continue;
      }
      if (w) {
        i = worked(names.L, j, w);
        continue;
      }
      if (cont) {
        const date = T.slice(j, cont.end).some(t => t.n === 'ayer') ? addDays(today, -1) : day;
        let more: Said | null = cont,
          end = cont.end;
        // "logró ecuaciones y funciones"
        while (more) {
          for (const x of names.L)
            found.push({
              kind: 'content',
              at: x.at,
              who: x.name.who,
              said: words(i, more.end),
              value: cont.state,
              ref: named,
              contents: more.hits,
              ...(date ? { date } : {}),
            });
          end = more.end;
          more = T[end]?.n === 'y' && !person(end + 1) ? contentNamed(T, end + 1, topics) : null;
        }
        take(i, end);
        i = goesOn(names.L, end);
        continue;
      }
      const missed = missedAt(T, j);
      if (missed != null) {
        const which = reference(missed);
        if (which) named = which.a;
        const end = which?.end ?? missed;
        students_('mark', names.L, words(i, end), 'A');
        take(i, end);
        i = end;
        continue;
      }
      // "Bruno también": the same as the one before
      const same = /^(tambien|tampoco|igual|idem)$/.test(T[j]?.n ?? '') ? j + 1 : T[j]?.n === 'lo' && T[j + 1]?.n === 'mismo' ? j + 2 : 0,
        prior = found.at(-1);
      if (same && prior && (same >= T.length || T[same - 1]!.comma || T[same]!.n === 'y' || person(same))) {
        students_(prior.kind, names.L, words(i, same), prior.value, prior.date);
        if (prior.contents) for (const x of found.slice(-names.L.length)) x.contents = prior.contents;
        take(i, same);
        i = same;
        continue;
      }
      // "Juan no trabajó, Sofía sí": the opposite of the one before
      const turned = prior?.kind === 'work' && (T[j]?.n === 'si' ? prior.value === 'no' : T[j]?.n === 'no' && prior.value !== 'no');
      if (turned && (j + 1 >= T.length || T[j]!.comma || T[j + 1]!.n === 'y' || person(j + 1))) {
        students_('work', names.L, words(i, j + 1), T[j]!.n === 'si' ? 'yes' : 'no', prior.date);
        take(i, j + 1);
        i = j + 1;
        continue;
      }
      const status = statusAt(T, j, R),
        plain = status ? null : markAt(T, j),
        mark = plain && settled(plain);
      if (status || mark) {
        let end = (status ?? mark)!.end;
        // "sin justificar" is the plain A
        if (status && T[end]?.n === 'sin' && /^justific/.test(T[end + 1]?.n ?? '')) end += 2;
        else if (status && /^injustificad/.test(T[end]?.n ?? '')) end++;
        // "llegó tarde diez minutos"
        const late = status ? integer(T, end) : null;
        if (late && T[late.end]?.n === 'minutos') end = late.end + 1;
        // "faltó mucho este mes" is not about today
        const often = status?.kind === 'absent' && /^(mucho|muchas|varias|bastante|seguido|tres|dos)$/.test(T[end]?.n ?? ''),
          at = found.length;
        if (often) {
          i = free(end, 'note').body;
          students_('note', names.L, words(names.L[0]!.at, i), cap(words(j, i)));
          take(names.L[0]!.at, i);
          continue;
        }
        const where = mark ? reference(end) : null;
        if (where) {
          named = where.a;
          end = where.end;
        }
        const then = status ? trailing(end) : { date: '', end };
        end = then.end;
        students_(status ? status.kind : 'mark', names.L, words(i, end), mark?.v ?? '', then.date);
        take(i, end);
        // "ocho en el TP y siete en la prueba"
        while (where) {
          const k = end + +(T[end]?.n === 'y'),
            more = markAt(T, k),
            there = more && reference(more.end);
          if (!more || !there) break;
          named = there.a;
          for (const x of names.L)
            found.push({ kind: 'mark', at: x.at, who: x.name.who, said: words(k, there.end), value: more.v, ref: named });
          take(end, there.end);
          end = there.end;
        }
        i = goesOn(names.L, end, status ? (status.kind === 'late' ? 'llegó tarde' : 'faltó') : '', then.date);
        // Without a roll both would be notes: the longer one says it all
        if (status && i > end && c && !usesRoll(db, c)) found.splice(at, 1);
        continue;
      }
      if (T[j]?.n === 'que') take(j, ++j);
      // "Sofía Bruno siete": nobody knows what was said about the first one
      if (person(j) && markAt(T, j + person(j)!.len)) {
        i = j;
        continue;
      }
      // What was said before the name belongs to the note: "en el recreo Bruno le pegó a otro"
      let b = i;
      while (b > 0 && !used[b - 1] && i - b < 7) b--;
      if (b > 0 && !used[b - 1]) b = i;
      while (b < i && FILLERS.has(T[b]!.n) && !/^(en|el|la|los|las)$/.test(T[b]!.n)) b++;
      let e = i;
      while (e > b && /^(a|de|con|para|y)$/.test(T[e - 1]!.n)) e--;
      // Only what clearly leads to a name: the rest could be about somebody else
      while (b < e && !LEADS.test(T[b]!.n) && !ABOUT_THEM.has(T[b]!.n)) b++;
      const intro = T.slice(b, e).some(t => !FILLERS.has(t.n)) ? words(b, e) : '';
      const { body, next } = free(j, 'note');
      const after = body > j ? words(j, body) : '',
        full = !!after && !T.slice(j, body).every(t => FILLERS.has(t.n));
      const said = full ? [intro, after].filter(Boolean).join(' ') : T.slice(b, e).some(t => ABOUT_THEM.has(t.n)) ? intro : '';
      if (said && T[j]?.n !== 'presente') {
        if (intro) take(b, i);
        students_('note', names.L, words(intro ? b : i, body), cap(said));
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

  const given = new Map<string, string>(),
    /** What this same note already said of a student's day. */
    daily = new Map<string, string>();
  const turnOf = (date: string) => (c ? dayTurn(db, c.id, date, now) : 0);
  const dayWords = (date: string) => (date === today ? 'de hoy' : date === addDays(today, -1) ? 'de ayer' : `del ${shortDate(date)}`);
  const signOf = (v: string) => (v === 'A' || v === 'J' ? v : (category(db, v)?.mark ?? ''));
  /** The sign of the day, with what it takes the place of. */
  const sheet = (s: S, date: string, v: string) => {
    const turn = turnOf(date),
      id = `${date}:${s.id}`,
      old = daily.get(id) ?? dailyOf(db, c!.id, date, s.id, turn);
    daily.set(id, v);
    return {
      instead: old && old !== v ? `, en lugar de ${signOf(old)}` : '',
      write: (w: Writer) => putDaily(db, w, c!.id, date, s.id, v, turn),
    };
  };
  const items = found.map((f): { at: number; item: VoiceItem } => {
    const s = picked(f),
      key = `s${f.at}`;
    const heard = T[f.at]!.raw;
    const name = s ? fullName(s) : cap(heard);
    const ambiguous = f.who.length > 1 ? { options: f.who } : {};
    const who = s ? {} : { problem: `¿Quién es? «${heard}» puede ser ${f.who.map(casualName).join(' o ')}.` };
    const date = f.date ?? today;
    const base = { key, said: f.said, ...(s ? { student: s } : {}), ...ambiguous, ...(date === today ? {} : { date }) };
    if (f.kind === 'work') {
      const cat = category(db, f.value)!,
        row = s && sheet(s, date, f.value);
      return {
        at: f.at,
        item: {
          ...base,
          kind: 'work',
          sign: cat.sign,
          title: `${name}: ${cat.name[0]!.toLowerCase()}${cat.name.slice(1)}`,
          detail: `Trabajo ${dayWords(date)}${row?.instead ?? ''}`,
          ...who,
          ...(row ? { write: row.write } : {}),
        },
      };
    }
    if (f.kind === 'content') {
      const state = f.value as Reached,
        choiceKey = `c${f.at}`,
        hit = f.contents!.length === 1 ? f.contents![0] : f.contents!.find(x => x.id === picks[choiceKey]),
        old = s && hit ? reached(db, hit.id, s.id) : null,
        problem = who.problem ?? (hit ? undefined : '¿Cuál de estos contenidos es?'),
        id = s && hit ? progressId(hit.id, date, s.id) : '';
      return {
        at: f.at,
        item: {
          ...base,
          kind: 'content',
          sign: state,
          title: `${name}: ${REACHED_WORDS[state].toLowerCase()}`,
          detail: hit
            ? hit.name + (old && old.date === date && old.state !== state ? `, en lugar de ${REACHED_WORDS[old.state]}` : '')
            : f.said,
          ...(f.contents!.length > 1 ? { choices: f.contents!.map((x): [string, string] => [x.id, x.name]), choiceKey } : {}),
          ...(problem
            ? { problem }
            : { write: (w: Writer) => w.put('progress', id, { content: hit!.id, course: c!.id, student: s!.id, date, state }) }),
        },
      };
    }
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
          ...(!s || 'problem' in problem ? {} : { write: (w: Writer) => putNote(w, s.id, date, f.value) }),
        },
      };
    }
    if (f.kind === 'absent' || f.kind === 'late') {
      const v = f.kind === 'late' ? 'T' : f.value === 'J' ? 'J' : 'A';
      // Without a roll nobody would see it again: it stays with the student as a note. A justified absence goes to the daily record
      if (v !== 'J' && !usesRoll(db, c!)) {
        const text = v === 'A' ? 'Faltó a clase' : 'Llegó tarde';
        return {
          at: f.at,
          item: {
            ...base,
            kind: 'note',
            title: name,
            detail: text,
            ...who,
            ...(s ? { write: (w: Writer) => putNote(w, s.id, date, text) } : {}),
          },
        };
      }
      const turn = turnOf(date),
        row = s && v !== 'T' ? sheet(s, date, v) : null;
      return {
        at: f.at,
        item: {
          ...base,
          kind: f.kind,
          title: `${name}: ${v === 'A' ? 'ausente' : v === 'J' ? 'ausente justificada' : 'tarde'}`,
          detail: `Asistencia ${dayWords(date)}${row?.instead ?? ''}`,
          ...who,
          ...(row
            ? { write: row.write }
            : s
              ? {
                  write: (w: Writer) =>
                    w.put('attendance', attendanceId(c!.id, date, s.id, turn), {
                      course: c!.id,
                      date,
                      ...(turn ? { turn } : {}),
                      student: s.id,
                      v: 'T',
                    }),
                }
              : {}),
        },
      };
    }
    const e =
        !f.value && s && !chosen && !f.ref
          ? (evs.findLast(a => a.term === current && rawMark(db, a.id, s.id)) ?? assessmentOf(f))
          : assessmentOf(f),
      school = schoolOf(db, c!),
      v = f.value,
      parsed = parseMark(v, school.min, school.max),
      id = e && s ? markId(e.id, s.id) : '',
      old = id ? (given.get(id) ?? rawMark(db, e!.id, s!.id)) : '';
    const problem =
      who.problem ??
      (!v && !old
        ? 'No tiene una nota para borrar.'
        : parsed.kind === 'error'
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
        title: `${name}: ${v === 'A' ? 'ausente' : v || 'borrar la nota'}`,
        detail: e ? e.name + (old && old !== v ? (v ? `, en lugar de ${old}` : `, tiene ${old}`) : '') : 'Sin evaluación',
        ...(problem
          ? { problem }
          : { write: (w: Writer) => (v ? w.put('mark', id, { course: c!.id, of: e!.id, student: s!.id, v }) : w.del('mark', id)) }),
      },
    };
  });

  // ---- a mark for the whole class ----
  // Only to who has none: one sentence never replaces thirty marks
  const latest =
    evs.findLast(a => a.term === current && a.date && a.date <= today) ?? evs.findLast(a => a.term === current) ?? evs.at(-1) ?? null;
  for (const x of everyones) {
    const e = chosen ?? x.ref ?? first ?? auto ?? latest,
      school = c ? schoolOf(db, c) : null,
      parsed = school ? parseMark(x.v, school.min, school.max) : null,
      who = c && e ? students(db, c).filter(s => !x.except.has(s.id) && !given.has(markId(e.id, s.id)) && !rawMark(db, e.id, s.id)) : [];
    const problem = !c
      ? noCourse
      : parsed!.kind === 'error'
        ? parsed!.message
        : !e
          ? `Primero agregá una evaluación en ${courseName(c)}.`
          : closed(db, c.id, e.term)
            ? `Las notas de ${groupName(c)} ya están confirmadas.`
            : !who.length
              ? 'No queda nadie sin nota.'
              : undefined;
    other(x.at, {
      kind: 'mark',
      said: x.said,
      title: `Todos los que faltan: ${x.v}`,
      detail: e ? `${e.name}, ${plural(who.length, 'estudiante', 'estudiantes')} sin nota` : 'Sin evaluación',
      ...(problem
        ? { problem }
        : {
            write: (w: Writer) => {
              for (const s of who) w.put('mark', markId(e!.id, s.id), { course: c!.id, of: e!.id, student: s.id, v: x.v });
            },
          }),
    });
  }

  // ---- everybody worked ----
  // Only who has nothing that day and was not spoken of: one sentence never replaces what was recorded
  for (const x of allWorked) {
    const date = x.date || today,
      turn = turnOf(date),
      cat = category(db, x.v)!,
      spoken = new Set(found.flatMap(f => (f.kind === 'work' || f.kind === 'absent' ? f.who.map(s => s.id) : []))),
      who = c ? unsigned(db, c, date, turn).filter(s => !x.except.has(s.id) && !spoken.has(s.id)) : [],
      problem = !c ? noCourse : !who.length ? 'No queda nadie sin registro.' : undefined;
    other(x.at, {
      kind: 'work',
      sign: cat.sign,
      said: x.said,
      title: `Todos: ${cat.name[0]!.toLowerCase()}${cat.name.slice(1)}`,
      detail: `Trabajo ${dayWords(date)}, ${plural(who.length, 'estudiante', 'estudiantes')} sin registro`,
      ...(date === today ? {} : { date }),
      ...(problem
        ? { problem }
        : {
            write: (w: Writer) => {
              for (const s of who) putDaily(db, w, c!.id, date, s.id, x.v, turn);
            },
          }),
    });
  }

  // ---- what is left ----
  const loose: VoiceDraft['loose'] = [];
  for (let k = 0; k < T.length; k++) {
    if (used[k]) continue;
    let end = k;
    while (end < T.length && !used[end]) end++;
    const from = k,
      text = words(from, end),
      key = `r${from} ${text}`,
      pick = picks[key];
    k = end;
    if (T.slice(from, end).every(t => FILLERS.has(t.n) || EMPTY.has(t.n) || !t.n)) continue;
    const { date, title } = dated(from, end),
      // Something with a day ahead is something to remember
      ahead = date > today && title.length > 3 && !T.slice(from, end).some((_, x) => kindAt(T, from + x));
    if (pick === 'topic') addTopic(from, cap(text), today);
    else if (title && (pick === 'reminder' || (ahead && !pick))) addReminder(from, text, title, date || addDays(today, 1));
    else {
      const s = pick && c ? students(db, c).find(x => x.id === pick) : undefined;
      // "Pérez ocho": a name that was heard wrong, and its mark
      let q: ReturnType<typeof quantity> = null;
      for (let x = from + 1; x < end && !q; x++) q = quantity(T, x)?.end === end ? quantity(T, x) : null;
      const e = chosen ?? first ?? auto ?? latest,
        v = q ? fmt(q.v) : '';
      if (s && c && e && q && !closed(db, c.id, e.term) && parseMark(v, schoolOf(db, c).min, schoolOf(db, c).max).kind === 'mark') {
        const old = rawMark(db, e.id, s.id);
        items.push({
          at: from,
          item: {
            key,
            kind: 'mark',
            student: s,
            said: text,
            title: `${fullName(s)}: ${v}`,
            detail: e.name + (old && old !== v ? `, en lugar de ${old}` : ''),
            write: (w: Writer) => w.put('mark', markId(e.id, s.id), { course: c.id, of: e.id, student: s.id, v }),
          },
        });
      } else if (s)
        items.push({
          at: from,
          item: {
            key,
            kind: 'note',
            student: s,
            said: text,
            title: fullName(s),
            detail: cap(text),
            write: (w: Writer) => putNote(w, s.id, today, cap(text)),
          },
        });
      else loose.push({ key, text });
    }
  }
  return {
    course: c,
    of: marks.length || everyones.length ? (marks[0] ? assessmentOf(marks[0]) : (chosen ?? everyones[0]!.ref ?? first ?? latest)) : chosen,
    items: [...items, ...others].sort((a, b) => a.at - b.at).map(x => x.item),
    rest: loose.map(x => x.text).join(' · '),
    loose,
  };
}

/** Of the ways the recognizer heard the same words, the one that makes the most sense after what was already said. */
export function bestHeard(db: Store, before: string, heard: string[], course: string | null, now: Now): string {
  let best = heard[0] ?? '',
    top = -Infinity;
  for (const text of new Set(heard.map(t => t.trim()).filter(Boolean))) {
    const d = parseVoice(db, before ? `${before} ${text}` : text, course, now);
    const score =
      d.items.reduce((n, x) => n + (!x.write ? -1 : x.kind === 'mark' ? 3 : x.kind === 'note' ? 1 : 2), 0) -
      d.rest.split(/\s+/).filter(w => w && w !== '·').length;
    // The recognizer's own order breaks a tie
    if (score > top) [best, top] = [text, score];
  }
  return best;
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
  const signs = ['trabajó', 'no trabajó', 'a medias', 'justificada', ...categories(db, c?.subject).map(x => x.name)];
  return [...new Set(['tema', 'ausente', 'TP', ...signs, ...list.map(s => s.last), ...list.map(s => s.first)])]
    .filter(Boolean)
    .slice(0, 100);
}
