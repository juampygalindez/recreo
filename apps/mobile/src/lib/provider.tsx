import type { Action, Now } from '@recreo/core';
import { hhmm, isoDay, setMark, setReminderDone, useAverages as fillAverages } from '@recreo/core';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { AssessmentForm } from '../forms/AssessmentForm.tsx';
import { CourseForm } from '../forms/CourseForm.tsx';
import { DailySheet } from '../forms/DailySheet.tsx';
import { RosterForm } from '../forms/RosterForm.tsx';
import { StudentCard } from '../forms/StudentCard.tsx';
import { VoiceSheet } from '../voice/VoiceSheet.tsx';
import { Sheet, Toast, type Notice } from '../ui/overlays.tsx';
import { contentsUrl, Context, courseUrl, toRoom, type App } from './app.tsx';
import { forgetSchedule, schedule } from './notify.ts';
import { leaveDemo, session, type Session } from './session.ts';

const read = (): Now => {
  const d = new Date();
  return { today: isoDay(d), time: hhmm(d) };
};
function useClock(): Now {
  const [now, set] = useState(read);
  useEffect(() => {
    const look = () =>
        set(o => {
          const n = read();
          return n.today === o.today && n.time === o.time ? o : n;
        }),
      t = setInterval(look, 10_000),
      s = AppState.addEventListener('change', look);
    return () => {
      clearInterval(t);
      s.remove();
    };
  }, []);
  return now;
}
/** Reminders and term closes become phone notices a moment after the calendar changes. */
function useNotices(s: Session, today: string) {
  useEffect(() => {
    // With the data unread, the notices already set stay: an empty year would cancel them
    if (s.demo || s.db.meta.storage === 'locked') return;
    let t: ReturnType<typeof setTimeout>;
    const later = () => {
      clearTimeout(t);
      t = setTimeout(() => void schedule(s.db).catch(e => console.warn('notices', e)), 1500);
    };
    forgetSchedule();
    later();
    const off = s.db.subscribe(later);
    return () => {
      off();
      clearTimeout(t);
    };
  }, [s.db, s.demo, today]);
}
export function AppProvider({ children }: { children: ReactNode }) {
  const s = useSyncExternalStore(session.subscribe, session.get),
    now = useClock(),
    count = useRef(0);
  const [sheet, setSheet] = useState<{ node: ReactNode; n: number; bare: boolean; closing?: boolean } | null>(null),
    [notice, setNotice] = useState<Notice | null>(null);
  useNotices(s, now.today);
  const show = useCallback((node: ReactNode, bare = false) => setSheet({ node, bare, n: ++count.current }), []),
    close = useCallback(() => setSheet(x => x && { ...x, closing: true }), []),
    { db } = s;
  const app = useMemo<App>(() => {
    const undo = () => {
      const ok = db.undo();
      setNotice({ n: ++count.current, text: ok ? 'Deshecho.' : 'No hay nada para deshacer.' });
    };
    const toast = (text: string, back = false) =>
      setNotice({ n: ++count.current, text, ...(back ? { label: 'Deshacer', run: undo } : {}) });
    const open = (course: string, tab?: string, q?: Record<string, string>) => {
      close();
      router.navigate(courseUrl(course, tab, q));
    };
    const act = (a: Action) => {
      switch (a.do) {
        case 'mark':
          return open(a.course, 'notas', {
            nota: a.of,
            de: a.student,
            periodo: String((db.get('assessment', a.of)?.term ?? Number(a.of.split('.')[1] ?? 0)) + 1),
          });
        case 'setMark':
          setMark(db, a.course, a.of, a.student, a.v);
          return toast(`Corregido: ${a.v}.`, true);
        case 'assessment':
          return show(<AssessmentForm course={a.course} id={a.id} />);
        case 'term':
          return open(a.course, 'notas', { periodo: String(a.term + 1) });
        case 'roster':
          return show(<RosterForm course={a.course} />);
        case 'averages':
          fillAverages(db, db.get('course', a.course)!, a.term);
          return toast('Cierre completado con los promedios redondeados. Podés cambiar cualquiera.', true);
        case 'course':
          // The topics and the roll live in the class screen
          if (a.tab === 'lista') {
            close();
            return router.navigate(toRoom(a.course, a.turn == null ? '' : 'lista', a.turn == null ? '' : String(a.turn)));
          }
          return open(a.course, a.tab, a.turn == null ? {} : { clase: String(a.turn) });
        case 'student':
          return show(<StudentCard student={a.student} course={a.course} />);
        case 'reminderDone':
          setReminderDone(db, a.id, true);
          return toast('Listo, uno menos.', true);
        case 'editCourse':
          return show(<CourseForm id={a.course} />);
        case 'voice':
          return show(<VoiceSheet course={a.course ?? null} />);
        case 'daily':
          return show(<DailySheet course={a.course} />, true);
        case 'contents':
          close();
          return router.navigate(contentsUrl(a.course));
        case 'exitDemo':
          setSheet(null);
          leaveDemo();
          return router.navigate('/');
      }
    };
    return { ...s, now, show, close, toast, undo, act };
  }, [s, db, now, show, close]);
  useEffect(() => {
    setSheet(null);
  }, [db]);
  const toast = <Toast notice={notice} onDone={() => setNotice(null)} />;
  return (
    <Context value={app}>
      {children}
      {sheet ? (
        <Sheet key={sheet.n} bare={sheet.bare} closing={!!sheet.closing} onClose={close} onGone={() => setSheet(null)} toast={toast}>
          {sheet.node}
        </Sheet>
      ) : (
        toast
      )}
    </Context>
  );
}
