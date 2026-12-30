import type { Action, Now, Store } from '@recreo/core';
import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react';
import type { Session } from './session.ts';

export interface App extends Session {
  now: Now;
  /** `bare` leaves the scrolling to the sheet itself. */
  show(node: ReactNode, bare?: boolean): void;
  close(): void;
  /** `undo` offers to take the last change back. */
  toast(text: string, undo?: boolean): void;
  undo(): void;
  act(a: Action): void;
}
export const Context = createContext<App | null>(null);
export const useApp = () => useContext(Context)!;
/** Re-renders on every change of the data. */
export function useDb(): Store {
  const { db } = useApp();
  useSyncExternalStore(db.subscribe, () => db.rev);
  return db;
}
/** Re-renders only when the answer changes. The answer has to be a plain value. */
export function useAnswer<T extends string | number | boolean | null | undefined>(ask: (db: Store) => T): T {
  const { db } = useApp();
  return useSyncExternalStore(db.subscribe, () => ask(db));
}

export const courseUrl = (course: string, tab = 'notas', q: Record<string, string> = {}) => ({
  pathname: '/curso/[id]' as const,
  params: { id: course, tab, ...q },
});
export const contentsUrl = (course: string) => ({ pathname: '/contenidos/[id]' as const, params: { id: course } });
/** The class itself: what was seen, what is noted today, the roll. */
export const toRoom = (course: string, ver = '', clase = '') =>
  courseUrl(course, 'clase', { ...(ver ? { ver } : {}), ...(clase ? { clase } : {}) });
