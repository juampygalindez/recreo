import type { Action, Now, Store } from '@recreo/core';
import { currentTerm, hhmm, isoDay, setMark, setReminderDone, useAverages as fillAverages } from '@recreo/core';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AssessmentForm } from '../forms/AssessmentForm.tsx';
import { CourseForm } from '../forms/CourseForm.tsx';
import { RosterForm } from '../forms/RosterForm.tsx';
import { StudentCard } from '../forms/StudentCard.tsx';
import { Dialog, Toast, type Notice, type SheetKind } from '../ui/overlays.tsx';
import { go, to } from './router.tsx';
import { leaveDemo, session, type Session } from './session.ts';

export interface App extends Session {
  now: Now;
  show(node: ReactNode, kind?: SheetKind): void;
  close(): void;
  /** `undo` offers to take the last change back. */
  toast(text: string, undo?: boolean): void;
  offer(text: string, label: string, run: () => void): void;
  undo(): void;
  act(a: Action): void;
}
const Context = createContext<App | null>(null);
export const useApp = () => useContext(Context)!;

/** Re-renders on every change of the data. For whole pages. */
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
/** Follows the data at rest, so summaries beside a grid never slow the typing down. */
export function useCalmDb(ms = 250): Store {
  const { db } = useApp(),
    [, tick] = useState(0);
  useEffect(() => {
    let t = 0;
    const off = db.subscribe(() => {
      clearTimeout(t);
      t = window.setTimeout(() => tick(n => n + 1), ms);
    });
    return () => {
      off();
      clearTimeout(t);
    };
  }, [db, ms]);
  return db;
}
const phone = matchMedia('(max-width: 760px)');
export const usePhone = () =>
  useSyncExternalStore(
    fn => {
      phone.addEventListener('change', fn);
      return () => phone.removeEventListener('change', fn);
    },
    () => phone.matches,
  );

const read = (): Now => {
  const d = new Date();
  return { today: isoDay(d), time: hhmm(d) };
};
function useClock(): Now {
  const [now, set] = useState(read);
  useEffect(() => {
    const look = () =>
        set(old => {
          const n = read();
          return n.today === old.today && n.time === old.time ? old : n;
        }),
      t = setInterval(look, 10_000);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  return now;
}
export const termOf = (db: Store, of: string) => db.get('assessment', of)?.term ?? Number(of.split('.')[1] ?? 0);

export function AppProvider({ children }: { children: ReactNode }) {
  const s = useSyncExternalStore(session.subscribe, session.get),
    now = useClock();
  const [sheet, setSheet] = useState<{ node: ReactNode; kind: SheetKind; n: number } | null>(null),
    [notice, setNotice] = useState<Notice | null>(null),
    count = useRef(0);
  const show = useCallback((node: ReactNode, kind: SheetKind = 'plain') => setSheet({ node, kind, n: ++count.current }), []);
  const close = useCallback(() => setSheet(null), []);
  const { db } = s;
  const app = useMemo((): App => {
    const undo = () => {
      if (db.undo()) {
        setNotice(null);
        setSheet(null);
      } else setNotice({ n: ++count.current, text: 'No hay nada para deshacer.' });
    };
    const toast = (text: string, can = false) => setNotice({ n: ++count.current, text, ...(can ? { label: 'Deshacer', run: undo } : {}) });
    const act = (a: Action) => {
      switch (a.do) {
        case 'mark':
          close();
          return go(to.course(a.course, 'notas', { periodo: termOf(db, a.of) + 1, nota: a.of, de: a.student }));
        case 'setMark':
          setMark(db, a.course, a.of, a.student, a.v);
          return toast(`Corregido: ${a.v}.`, true);
        case 'assessment':
          return show(<AssessmentForm course={a.course} id={a.id} />);
        case 'term':
          close();
          return go(location.pathname + `?periodo=${a.term + 1}`);
        case 'roster':
          return show(<RosterForm course={a.course} />, 'firm');
        case 'averages': {
          const c = db.get('course', a.course)!,
            term = Number(new URLSearchParams(location.search).get('periodo') ?? currentTerm(db, c, now) + 1) - 1;
          fillAverages(db, c, term);
          return toast('Cierre completado con los promedios redondeados. Podés cambiar cualquiera.', true);
        }
        case 'course':
          close();
          return go(to.course(a.course, a.tab));
        case 'student':
          return show(<StudentCard student={a.student} course={a.course} />, 'side');
        case 'reminderDone':
          setReminderDone(db, a.id, true);
          return toast('Listo, uno menos.', true);
        case 'editCourse':
          return show(<CourseForm id={a.course} />);
        case 'exitDemo':
          close();
          leaveDemo();
          return go('/');
      }
    };
    return { ...s, now, show, close, toast, offer: (text, label, run) => setNotice({ n: ++count.current, text, label, run }), undo, act };
  }, [s, db, now, show, close]);
  const small = usePhone();
  useEffect(() => {
    setSheet(null);
    setNotice(null);
  }, [db]);
  useEffect(() => {
    addEventListener('popstate', close);
    return () => removeEventListener('popstate', close);
  }, [close]);
  return (
    <Context value={app}>
      <div className={small ? 'm' : 'w'}>
        {children}
        {sheet && (
          <Dialog key={sheet.n} kind={sheet.kind} onClose={close}>
            {sheet.node}
          </Dialog>
        )}
        <Toast notice={notice} onDone={() => setNotice(null)} />
      </div>
    </Context>
  );
}
