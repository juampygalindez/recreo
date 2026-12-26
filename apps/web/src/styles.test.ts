import { THEME } from '@recreo/core';
import { expect, test } from 'vitest';
import css from './styles.css?raw';

test('the web uses the same colours as the phone and the 3D', () => {
  const names: Record<string, string> = { grid: 'grid-line', redSoft: 'red-soft' };
  for (const [k, v] of Object.entries(THEME)) {
    const found = css.match(new RegExp(`--${names[k] ?? k}: (#[0-9a-f]+);`))?.[1];
    if (k === 'warn') continue;
    expect(found?.length === 4 ? '#' + [...found.slice(1)].map(c => c + c).join('') : found, k).toBe(v);
  }
});
