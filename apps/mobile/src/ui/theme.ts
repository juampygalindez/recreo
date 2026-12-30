import type { Color } from '@recreo/core';

/** A school diary: a cover of the course's ink, a white ruled sheet with its red margin, and pens and markers on it. The phone has its own colours: the web keeps the ones in core. */
export const THEME = {
  paper: '#ffffff',
  /** The ruled lines and the red margin of the sheet. */
  rule: '#cbd9f4',
  margin: '#ec9a90',
  ground: '#eef1fa',
  ground2: '#dfe3ef',
  /** The pen and the cover: the main action and what is chosen. */
  blue: '#2342a6',
  blueDown: '#1a338a',
  blueSoft: '#e2e8fb',
  /** Quiet text over `blue`. */
  onBlue: '#d3dcfa',
  /** The marker: what went well. */
  gold: '#f7b928',
  goldDown: '#e5a512',
  red: '#c93623',
  redDown: '#a32a1a',
  redSoft: '#fbe4df',
  green: '#1f7a4d',
  greenSoft: '#dcefe4',
  ink: '#171a2c',
  ink2: '#545a73',
  line: '#cbd9f4',
  warn: '#fdefc8',
  /** Text and icons over `warn`. */
  amber: '#744e00',
  n1: '#ef9f90',
  n2: '#f8dc93',
  n3: '#bfe0cb',
  n4: '#7dc29a',
} as const;

export interface Tone {
  /** The course's own colour, for a whole field or a small tile. */
  field: string;
  /** Text and icons over `field`. */
  on: string;
  /** Quiet text over `field`. */
  on2: string;
  /** A light tint for a chosen chip or a drawing. */
  fill: string;
  /** Dark enough to be read on white and on `fill`. */
  edge: string;
}
const dark = (field: string, on2: string, fill: string): Tone => ({ field, on: '#ffffff', on2, fill, edge: field });
/** One ink for each course colour. The names are the ones the account already stores. */
export const TONES: Record<Color, Tone> = {
  rosa: dark('#a8326a', '#f8dbe7', '#f8e0ea'),
  amarillo: { field: '#f7b928', on: '#171a2c', on2: '#4b3a08', fill: '#fdefc8', edge: '#744e00' },
  verde: dark('#1f7a4d', '#d9f0e3', '#dcefe4'),
  naranja: dark('#b04d12', '#fce3d3', '#fbe5d8'),
  lila: dark('#6546b0', '#e6ddfb', '#e9e2f9'),
  coral: dark('#c93623', '#fde0da', '#fbe4df'),
  menta: dark('#0c7480', '#d3eff2', '#d7eef0'),
  arena: dark('#76553a', '#f2e6dc', '#efe6de'),
};
/** Without a course, the cover of the diary. */
export const TABLE: Tone = { field: THEME.blue, on: '#ffffff', on2: THEME.onBlue, fill: THEME.blueSoft, edge: THEME.blue };
export const tone = (c?: Color): Tone => (c ? TONES[c] : TABLE);
