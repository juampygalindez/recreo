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
  n: number;
}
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
}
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
  rosa: { fill: '#fac3d2', edge: '#df6687' },
  amarillo: { fill: '#ffe68a', edge: '#dba61c' },
  verde: { fill: '#c5e6a3', edge: '#6fa83c' },
  naranja: { fill: '#ffcb99', edge: '#e58936' },
  lila: { fill: '#d9c9f2', edge: '#9470ca' },
  coral: { fill: '#ffb8a8', edge: '#dd5f45' },
  menta: { fill: '#b3e8d6', edge: '#3a9f80' },
  arena: { fill: '#e9dcc0', edge: '#a98c55' },
};
export const THEME = {
  sea: '#a6dbea',
  sea2: '#8fcfe2',
  water: '#0d5270',
  grid: '#79bfd6',
  land: '#ffffff',
  paper: '#f1f9fc',
  ink: '#15233b',
  ink2: '#475571',
  line: '#cfdde6',
  red: '#c02536',
  redSoft: '#ffe3e1',
  green: '#2c6e2f',
  warn: '#ffe68a',
  n1: '#ef8468',
  n2: '#fbc896',
  n3: '#d3e8a6',
  n4: '#8cc46c',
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
