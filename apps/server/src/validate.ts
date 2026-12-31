import { COLORS, CONTENT_KINDS, MOST, NOTE_KINDS, PLAN_NOTE_KINDS, REACHED, REMINDER_KINDS, TABLES, type Table } from '@recreo/core';
import { z } from 'zod';

// Postgres jsonb cannot store U+0000 or half an emoji, and one such character would block the whole outbox
const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine(s => !/\u0000|\p{Surrogate}/u.test(s), 'not storable');
const id = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[\w.:-]+$/);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  hour = z.string().regex(/^(\d{2}:\d{2})?$/);
const int = z.number().int().min(0).max(1_000_000),
  grade = z.number().min(-1000).max(1000),
  turn = z.number().int().min(1).max(30).optional();

/** Unknown fields are kept out, so an old or modified client cannot use the account as free storage. */
const SHAPES: { [T in Table]: z.ZodType } = {
  school: z.object({
    name: text(80),
    place: text(80),
    min: grade,
    max: grade,
    pass: grade,
    module: z.number().int().min(1).max(600).optional(),
    n: int,
    terms: z.array(z.object({ name: text(40), from: day, to: day, remind: z.number().int().min(-1).max(60) })).max(6),
  }),
  course: z.object({
    school: id,
    group: id,
    name: text(40),
    subject: text(80),
    color: z.enum(COLORS),
    n: int,
    slots: z.array(z.object({ day: z.number().int().min(0).max(7), from: hour, to: hour, room: text(40) })).max(30),
    roll: z.boolean().optional(),
  }),
  student: z.object({
    group: id,
    last: text(80),
    first: text(80),
    absences: int,
    pending: z.array(text(120)).max(40),
    history: z.array(z.object({ t: text(60), n: grade })).max(40),
    left: text(20).optional(),
  }),
  assessment: z.object({
    course: id,
    term: z.number().int().min(0).max(6),
    name: text(120),
    date: z.union([day, z.literal('')]),
    kind: z.enum(['eval', 'tp']).optional(),
    type: text(60).optional(),
    n: int,
  }),
  mark: z.object({ course: id, of: id, student: id, v: text(20) }),
  closure: z.object({ course: id, term: z.number().int().min(0).max(6), on: text(20) }),
  attendance: z.object({ course: id, date: day, turn, student: id, v: z.enum(['A', 'T', 'J']) }),
  roll: z.object({ course: id, date: day, turn }),
  topic: z.object({ course: id, date: day, text: text(400) }),
  note: z.object({ student: id, date: day, text: text(1200), kind: z.enum(NOTE_KINDS).optional() }),
  reminder: z.object({
    date: day,
    title: text(200),
    remind: z.number().int().min(-1).max(60),
    kind: z.enum(REMINDER_KINDS).optional(),
    school: id.optional(),
    course: id.optional(),
    done: z.boolean().optional(),
  }),
  category: z.object({
    name: text(60),
    sign: z.enum(['plus', 'minus', 'part', 'none']),
    mark: text(6),
    per: z.number().int().min(1).max(1000).optional(),
    points: z.number().min(0).max(MOST.points).optional(),
    subject: text(80).optional(),
    off: z.boolean().optional(),
    n: int,
  }),
  work: z.object({ course: id, date: day, student: id, v: id }),
  content: z.object({ course: id, name: text(240), kind: z.enum(CONTENT_KINDS), efi: z.boolean().optional(), n: int }),
  progress: z.object({ content: id, course: id, student: id, date: day, state: z.enum(REACHED), text: text(1200).optional() }),
  plan: z.object({
    student: id,
    from: day,
    goals: z.array(z.object({ id, text: text(800), contents: z.array(id).max(100), done: day.optional() })).max(MOST.goals),
    focus: z.array(id).max(200),
    adaptations: text(6000),
    ended: day.optional(),
  }),
  planNote: z.object({ student: id, date: day, kind: z.enum(PLAN_NOTE_KINDS), text: text(2400), goal: id.optional() }),
  change: z.object({
    c: text(20),
    row: id,
    was: text(1200),
    at: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    student: id.optional(),
    course: id.optional(),
    of: id.optional(),
  }),
};
const envelope = z.object({ c: z.enum(TABLES), id, d: z.unknown(), at: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) });

export interface CleanRow {
  c: Table;
  id: string;
  d: object | null;
  at: number;
}
export function checkRow(raw: unknown): CleanRow | null {
  const e = envelope.safeParse(raw);
  if (!e.success) return null;
  const { c, id, d, at } = e.data;
  if (d === null) return { c, id, d: null, at };
  const body = SHAPES[c].safeParse(d);
  return body.success ? { c, id, d: body.data as object, at } : null;
}
