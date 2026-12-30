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
  v: 'A' | 'T';
}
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
export interface Reminder {
  date: string;
  title: string;
  remind: number;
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
] as const satisfies readonly Table[];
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

let last = 0;
/** Sortable and unique inside one account, which is the only scope ids live in. */
export function newId(): string {
  last = Math.max(last + 1, Date.now());
  return last.toString(36) + Math.random().toString(36).slice(2, 10).padEnd(8, '0');
}
