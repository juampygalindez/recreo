/** Everything a teacher stores is a flat row. A row is the unit of storage, undo, sync and conflict. */
export interface Slot {
  day: number;
  from: string;
  to: string;
  room: string;
}
export interface Term {
  name: string;
  from: string;
  to: string;
  remind: number;
}
export interface School {
  name: string;
  place: string;
  min: number;
  max: number;
  pass: number;
  terms: Term[];
  /** Minutes a class module lasts. */
  module?: number;
  n: number;
}
export interface Course {
  school: string;
  group: string;
  name: string;
  subject: string;
  color: Color;
  slots: Slot[];
  /** Whether attendance is taken here. Without an answer, a course that already has rolls takes it. */
  roll?: boolean;
  n: number;
}
export interface Student {
  group: string;
  last: string;
  first: string;
  absences: number;
  pending: string[];
  history: { t: string; n: number }[];
  left?: string;
}
export interface Assessment {
  course: string;
  term: number;
  name: string;
  date: string;
  /** Without it, the name tells: see `kindOf`. */
  kind?: AssessmentKind;
  /** The teacher's own word for it: "Oral", "Recuperatorio". Without it, "Prueba" or "TP": see `typeName`. */
  type?: string;
  n: number;
}
export type AssessmentKind = 'eval' | 'tp';
/** `of` is an assessment id, or `closeKey()` for the final mark of a term. */
export interface Mark {
  course: string;
  of: string;
  student: string;
  v: string;
}
export interface Closure {
  course: string;
  term: number;
  on: string;
}
/** `turn` is which class of the day it was, when a course has more than one. The first one goes without it. */
export interface Attendance {
  course: string;
  date: string;
  turn?: number;
  student: string;
  v: AttendanceMark;
}
/** Absent, late, and absent with a justification. */
export type AttendanceMark = 'A' | 'T' | 'J';
export interface Roll {
  course: string;
  date: string;
  turn?: number;
}
export interface Topic {
  course: string;
  date: string;
  text: string;
}
export interface Note {
  student: string;
  date: string;
  text: string;
  /** What happened, when it was noted with one touch or the words make it clear. Without it, a plain observation. */
  kind?: NoteKind;
}
export const NOTE_KINDS = ['good', 'extra', 'missing', 'conduct', 'help'] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];
/** How a student worked in one class: one sign a day, never a mark. `v` is a category id. */
export interface Work {
  course: string;
  date: string;
  student: string;
  v: string;
}
export type Sign = 'plus' | 'minus' | 'part' | 'none';
/** A sign of the daily record. The three first ones come with the app (`CATEGORIES`); a row with the same id changes one. */
export interface Category {
  name: string;
  sign: Sign;
  /** What is written in the sheet: "+", "P". */
  mark: string;
  /** Every `per` of these are worth `points`. Only information: it never changes a mark. */
  per?: number;
  points?: number;
  /** Only in the courses of this subject. */
  subject?: string;
  /** Not offered any more. What was recorded with it stays. */
  off?: boolean;
  n: number;
}
export const CONTENT_KINDS = ['content', 'indicator', 'aspect'] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];
/** Something the students of a course have to reach. */
export interface Content {
  course: string;
  name: string;
  kind: ContentKind;
  /** Part of the EFI follow-up. */
  efi?: boolean;
  n: number;
}
export const REACHED = ['done', 'part', 'todo'] as const;
export type Reached = (typeof REACHED)[number];
/** Where a student was with a content on a date. Another date is another row, so the earlier state stays. */
export interface Progress {
  content: string;
  course: string;
  student: string;
  date: string;
  state: Reached;
  /** What still needs work. */
  text?: string;
}
export interface Goal {
  id: string;
  text: string;
  /** Content ids. */
  contents: string[];
  /** The day it was reached. */
  done?: string;
}
/** Individual pedagogical project (PPI), by student id. Restricted: it is only shown behind the lock of the phone. */
export interface Ppi {
  student: string;
  from: string;
  goals: Goal[];
  /** Prioritized contents, by id. */
  focus: string[];
  adaptations: string;
  /** Closed on this day. The history stays. */
  ended?: string;
}
export const PLAN_NOTE_KINDS = ['advance', 'difficulty', 'note'] as const;
export type PlanNoteKind = (typeof PLAN_NOTE_KINDS)[number];
export interface PlanNote {
  student: string;
  date: string;
  kind: PlanNoteKind;
  text: string;
  goal?: string;
}
/** What a row said before it was corrected or deleted. The store writes it: see `AUDITED`. */
export interface Change {
  c: string;
  row: string;
  /** The earlier value, readable. Empty when it is restricted. */
  was: string;
  at: number;
  student?: string;
  course?: string;
  /** The assessment of a mark, the content of a progress, the date of a daily record. */
  of?: string;
}
export const REMINDER_KINDS = ['meeting', 'handin', 'retake', 'closing', 'personal'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];
export interface Reminder {
  date: string;
  title: string;
  remind: number;
  kind?: ReminderKind;
  school?: string;
  course?: string;
  done?: boolean;
}

export interface Tables {
  school: School;
  course: Course;
  student: Student;
  assessment: Assessment;
  mark: Mark;
  closure: Closure;
  attendance: Attendance;
  roll: Roll;
  topic: Topic;
  note: Note;
  reminder: Reminder;
  category: Category;
  work: Work;
  content: Content;
  progress: Progress;
  plan: Ppi;
  planNote: PlanNote;
  change: Change;
}
export type Table = keyof Tables;
export const TABLES = [
  'school',
  'course',
  'student',
  'assessment',
  'mark',
  'closure',
  'attendance',
  'roll',
  'topic',
  'note',
  'reminder',
  'category',
  'work',
  'content',
  'progress',
  'plan',
  'planNote',
  'change',
] as const satisfies readonly Table[];
/** Sensitive student information. Never in a log, a copy, a document of the course or a notice. */
export const RESTRICTED: readonly Table[] = ['plan', 'planNote'];
/** Also the record that one was changed: it already says whose it is. */
export const isRestricted = (c: Table, d: object) =>
  RESTRICTED.includes(c) || (c === 'change' && RESTRICTED.includes((d as Partial<Change>).c as Table));
/** What the server takes, said to the teacher before it is refused there. */
export const MOST = { points: 100, goals: 40 } as const;
export type With<T> = T & { id: string };

export const COLORS = ['rosa', 'amarillo', 'verde', 'naranja', 'lila', 'coral', 'menta', 'arena'] as const;
export type Color = (typeof COLORS)[number];
/** Fill and border of each course colour. One source for web, native and the drawings. */
export const PALETTE: Record<Color, { fill: string; edge: string }> = {
  rosa: { fill: '#f6dde4', edge: '#b0506e' },
  amarillo: { fill: '#f7eac0', edge: '#8f6b12' },
  verde: { fill: '#dcebcd', edge: '#557c34' },
  naranja: { fill: '#f8e0c8', edge: '#a8622a' },
  lila: { fill: '#e5dff3', edge: '#6f5aa8' },
  coral: { fill: '#f8dad2', edge: '#b04e38' },
  menta: { fill: '#d0ebe3', edge: '#2b7a66' },
  arena: { fill: '#e8e4da', edge: '#756a50' },
};
export const THEME = {
  /** The ground of every screen. */
  sea: '#f1f5f4',
  sea2: '#e3ebe9',
  /** Blackboard green: actions, the current selection and nothing else. */
  water: '#17614f',
  waterSoft: '#dcece6',
  grid: '#d3dedb',
  land: '#ffffff',
  paper: '#f1f5f4',
  ink: '#1b2b2f',
  ink2: '#51646a',
  line: '#dde6e3',
  red: '#b3372f',
  redSoft: '#fbe6e2',
  green: '#1f6b45',
  warn: '#fbedc6',
  /** Text and icons over `warn`. */
  amber: '#7a5408',
  n1: '#e8917f',
  n2: '#f3cf9a',
  n3: '#cfe3b4',
  n4: '#93c39a',
} as const;

export const closeKey = (course: string, term: number) => `${course}.${term}.F`;
export const markId = (of: string, student: string) => `${of}:${student}`;
export const dayId = (course: string, date: string) => `${course}:${date}`;
const nth = (turn: number) => (turn ? `:${turn + 1}` : '');
export const rollId = (course: string, date: string, turn = 0) => dayId(course, date) + nth(turn);
export const attendanceId = (course: string, date: string, student: string, turn = 0) => `${course}:${date}:${student}${nth(turn)}`;
export const workId = attendanceId as (course: string, date: string, student: string) => string;
/** One state a day for each content: correcting it the same day replaces it. */
export const progressId = (content: string, date: string, student: string) => `${content}:${date}:${student}`;

let last = 0;
/** Sortable and unique inside one account, which is the only scope ids live in. */
export function newId(): string {
  last = Math.max(last + 1, Date.now());
  return last.toString(36) + Math.random().toString(36).slice(2, 10).padEnd(8, '0');
}
