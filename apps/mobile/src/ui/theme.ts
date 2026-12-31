import type { Color } from '@recreo/core';

/**
 * Five things from a classroom: paper, manila card, the green of the blackboard, the red pen that corrects, and ink.
 * Green is the cover, what is touched and what is chosen. Red is the margin and what needs a look.
 * Every other tone is one of the five, lighter or darker: do not add a sixth.
 * The phone has its own colours: the web keeps the ones in core.
 */
export const THEME = {
  paper: '#fffdf8',
  /** Manila: the finger on paper, and what is there but is not the main thing. */
  ground: '#f8f2e6',
  ground2: '#eee4d0',
  green: '#1f5a45',
  greenDown: '#164535',
  greenMid: '#7fb39c',
  greenSoft: '#e4f0e8',
  /** Also the quiet text over `green`. */
  greenSoftDown: '#c6dfd0',
  red: '#c93623',
  redDown: '#a32a1a',
  redMid: '#e58a7c',
  redSoft: '#fdeeea',
  redSoftDown: '#f6cdc5',
  ink: '#1c2420',
  ink2: '#535e58',
} as const;

/** The dot that tells one course from another. The names are the ones the account already stores. */
export const INKS: Record<Color, string> = {
  rosa: '#a8326a',
  amarillo: '#e0a100',
  verde: '#1f7a4d',
  naranja: '#b04d12',
  lila: '#6546b0',
  coral: '#c93623',
  menta: '#0c7480',
  arena: '#76553a',
};
