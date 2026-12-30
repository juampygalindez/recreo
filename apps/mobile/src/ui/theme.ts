import type { Color } from '@recreo/core';

/**
 * A school diary written with two pens. Blue is the ink: the cover, what is touched and what is chosen.
 * Red is the correcting pen: the margin and what needs a look. Everything else is paper and grey.
 * The phone has its own colours: the web keeps the ones in core.
 */
export const THEME = {
  paper: '#ffffff',
  rule: '#d5dff4',
  /** The faint lines the page is ruled with. */
  line: '#e9eefa',
  margin: '#ec9a90',
  /** Something soft to touch, and the same while the finger is on it. */
  ground: '#f1f4fc',
  ground2: '#e2e7f4',
  blue: '#2342a6',
  blueDown: '#1a338a',
  blueSoft: '#e5ebfb',
  blueSoftDown: '#cdd7f7',
  /** Quiet text over `blue`. */
  onBlue: '#d3dcfa',
  red: '#c93623',
  redDown: '#a32a1a',
  redSoft: '#fbe8e4',
  redSoftDown: '#f6cdc5',
  ink: '#171a2c',
  ink2: '#545a73',
  /** The four steps of the scale: below the passing mark in red, from it on in blue. */
  n1: '#e58a7c',
  n2: '#f3bdb3',
  n3: '#b4c4f2',
  n4: '#7f98e3',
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
