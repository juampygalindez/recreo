import type { C } from '@recreo/core';
import {
  assessments,
  average,
  closed,
  closeKey,
  confirmTerm,
  fmt1,
  fullName,
  issues,
  parseClip,
  parseMark,
  pasteMarks,
  plural,
  rawMark,
  reopenTerm,
  schoolOf,
  setMark,
  shortDate,
  stats,
  students,
} from '@recreo/core';
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ClipboardEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { useAnswer, useApp, useCalmDb, useDb, usePhone } from '../lib/app.tsx';
import { go, to, useRoute } from '../lib/router.tsx';
import { AssessmentForm } from '../forms/AssessmentForm.tsx';
import { ImportMarks } from '../forms/ImportMarks.tsx';
import { Icon, Segmented } from '../ui/kit.tsx';
import { ClassMap } from '../ui/Maps.tsx';
import { DocButtons, DocView } from './Reports.tsx';
import { Pad } from './Pad.tsx';

export interface MarksProps {
  course: C;
  term: number;
}
export function Marks({ course: c, term }: MarksProps) {
  const { db, show } = useApp(),
    phone = usePhone(),
    any = useAnswer(d => assessments(d, c.id, term).length > 0),
    lock = useAnswer(d => !!closed(d, c.id, term));
  const add = () => show(<AssessmentForm course={c.id} id={null} />),
    bring = () => show(<ImportMarks course={c.id} term={term} />);
  if (!any && !lock)
    return (
      <>
        <Terms course={c} term={term} />
        <div className="first-step">
          <h2>Agregá la primera evaluación</h2>
          <p>Una prueba, un trabajo práctico, un oral. O traé las notas que ya tenés en Excel.</p>
          <div className="tools">
            <button type="button" className="btn pri" onClick={add}>
              <Icon name="plus" />
              Evaluación
            </button>
            <button type="button" className="btn" onClick={bring}>
              <Icon name="upload" />
              Importar Excel
            </button>
          </div>
        </div>
      </>
    );
  if (phone) return <Pad course={c} term={term} />;
  return (
    <>
      <div className="tools">
        <Terms course={c} term={term} />
        <span className="spacer" />
        {!lock && (
          <>
            <button type="button" className="btn" onClick={bring}>
              <Icon name="upload" />
              Importar Excel
            </button>
            <button type="button" className="btn" onClick={add}>
              <Icon name="plus" />
              Evaluación
            </button>
          </>
        )}
        <button type="button" className="btn" onClick={() => show(<DocView kind="planilla" course={c.id} term={term} />, 'wide')}>
          <Icon name="download" />
          Descargar
        </button>
      </div>
      <div className="two">
        <Grid course={db.get('course', c.id)!} term={term} lock={lock} />
        <aside className="review" aria-label="Revisión">
          <Review course={c} term={term} />
          <p className="note keys-hint">
            Escribí y seguí con <kbd>Enter</kbd> o <kbd>Tab</kbd>. Podés pegar una columna entera de Excel. <kbd>A</kbd> es ausente,{' '}
            <kbd>Ctrl Z</kbd> deshace.
          </p>
        </aside>
      </div>
    </>
  );
}
export function Terms({ course: c, term }: MarksProps) {
  const { db } = useApp(),
    { parts } = useRoute();
  return (
    <Segmented
      label="Período"
      value={term}
      options={schoolOf(db, c).terms.map((t, i) => [i, t.name] as const)}
      onPick={i => go(to.course(c.id, parts[2], { periodo: i + 1 }))}
    />
  );
}

/** What is missing or wrong, each with the way to fix it, and the button that closes the term. */
export function Review({ course: c, term }: MarksProps) {
  const db = useCalmDb(),
    { now, act, toast, show } = useApp(),
    on = closed(db, c.id, term),
    L = issues(db, c, term, now),
    stop = L.some(i => i.blocks);
  if (on)
    return (
      <>
        <h2>
          <Icon name="lock" /> Notas confirmadas
        </h2>
        <p>Quedaron cerradas el {shortDate(on)}. Para corregir algo, volvé a abrirlas.</p>
        <button
          type="button"
          className="btn"
          onClick={() => {
            reopenTerm(db, c.id, term);
            toast('Notas abiertas para corregir.', true);
          }}
        >
          Abrir para corregir
        </button>
        <button type="button" className="btn" onClick={() => show(<DocView kind="planilla" course={c.id} term={term} />, 'wide')}>
          Ver planilla
        </button>
      </>
    );
  return (
    <>
      <h2>{L.length ? 'Antes de confirmar' : 'Todo en orden'}</h2>
      {L.length ? (
        <ul className="issues">
          {L.map((i, k) => (
            <li key={k} className={i.kind === 'scale' ? 'is-scale' : ''}>
              <Icon name={i.kind === 'scale' ? 'alert' : i.kind === 'term' || i.kind === 'date' ? 'calendar' : 'pencil'} />
              <div>
                {i.text}
                <button type="button" className="link" onClick={() => act(i.action)}>
                  {i.button}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p>No falta ninguna nota y todas están dentro de la escala.</p>
      )}
      <button
        type="button"
        className="btn pri full"
        disabled={stop}
        onClick={() => {
          confirmTerm(db, c.id, term, now);
          show(<Closed course={c} term={term} />, 'wide');
        }}
      >
        Confirmar notas
      </button>
      <p className="note">
        {stop
          ? 'Se habilita cuando corrijas las notas fuera de escala y pongas el cierre.'
          : L.length
            ? 'Podés confirmar igual: lo que falta queda anotado.'
            : 'Hasta que confirmes, son un borrador que solo ves vos.'}
      </p>
    </>
  );
}
function Closed({ course: c, term }: MarksProps) {
  const db = useDb(),
    { now, undo } = useApp(),
    x = stats(db, c, term);
  return (
    <>
      <h2 className="title">{c.name} quedó confirmado</h2>
      <p>
        {c.subject}, {schoolOf(db, c).terms[term]!.name}. Aprueban {x.passing} de {x.list.length}. La planilla ya está lista.
      </p>
      <div className="sea small">
        <ClassMap course={c} date={now.today} marks="avg" still onPick={() => {}} />
      </div>
      <div className="tools">
        <DocButtons kind="planilla" course={c.id} term={term} main />
        <button type="button" className="btn" onClick={undo}>
          Deshacer
        </button>
      </div>
    </>
  );
}

interface Box {
  r0: number;
  r1: number;
  c0: number;
  c1: number;
}
const inputAt = (root: HTMLElement | null, r: number, k: number) =>
  root?.querySelector<HTMLInputElement>(`input[data-r="${r}"][data-k="${k}"]`) ?? null;
/** A spreadsheet: arrows, Enter, Tab, ranges, copy and paste. Each cell listens only to its own mark. */
function Grid({ course: c, term, lock }: MarksProps & { lock: boolean }) {
  const { db, show, act, toast, undo } = useApp(),
    { query, url } = useRoute(),
    root = useRef<HTMLDivElement>(null),
    range = useRef<Box | null>(null),
    anchor = useRef<{ r: number; k: number } | null>(null),
    drag = useRef(false);
  // Marks are not part of the shape, so typing never redraws the table
  useAnswer(d =>
    d.memo(`shape/${c.id}/${term}`, () => JSON.stringify([students(d, c).map(s => [s.id, s.last, s.first]), assessments(d, c.id, term)])),
  );
  const st = students(db, c),
    evs = assessments(db, c.id, term),
    cols = [...evs.map(e => e.id), closeKey(c.id, term)];
  const paint = (b: Box | null) => {
    range.current = b;
    root.current?.querySelectorAll<HTMLInputElement>('input[data-r]').forEach(i => {
      const r = +i.dataset.r!,
        k = +i.dataset.k!;
      i.toggleAttribute('data-sel', !!b && r >= b.r0 && r <= b.r1 && k >= b.c0 && k <= b.c1);
    });
  };
  const extend = (r: number, k: number) => {
    const a = (anchor.current ??= { r, k }),
      b = { r0: Math.min(r, a.r), r1: Math.max(r, a.r), c0: Math.min(k, a.k), c1: Math.max(k, a.k) };
    paint(b.r0 === b.r1 && b.c0 === b.c1 ? null : b);
  };
  const wanted = query.get('nota'),
    who = query.get('de');
  useEffect(() => {
    if (!wanted) return;
    const i = inputAt(
      root.current,
      Math.max(
        0,
        st.findIndex(s => s.id === who),
      ),
      cols.indexOf(wanted),
    );
    i?.focus({ preventScroll: true });
    i?.scrollIntoView({ block: 'center', inline: 'nearest' });
    go(to.course(c.id, 'notas', { periodo: term + 1 }), true);
  }, [url]);
  useEffect(() => {
    const box = root.current!,
      fit = new ResizeObserver(() => box.classList.toggle('wide', box.firstElementChild!.scrollWidth > box.clientWidth + 1)),
      keep = () => {
        const a = document.activeElement;
        if (a instanceof HTMLInputElement && box.contains(a)) a.blur();
      },
      up = () => {
        drag.current = false;
      };
    fit.observe(box);
    addEventListener('pagehide', keep);
    addEventListener('pointerup', up);
    return () => {
      fit.disconnect();
      removeEventListener('pagehide', keep);
      removeEventListener('pointerup', up);
    };
  }, []);
  const spot = (e: { target: EventTarget }) => {
    const i = e.target;
    return i instanceof HTMLInputElement && i.dataset.r ? { i, r: +i.dataset.r, k: +i.dataset.k! } : null;
  };
  const key = (e: KeyboardEvent) => {
    const at = spot(e);
    if (!at) return;
    const { i, r, k } = at;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (i.value === rawMark(db, cols[k]!, st[r]!.id)) {
        e.preventDefault();
        e.stopPropagation();
        undo();
      }
      return;
    }
    const move = (a: number, b: number) => {
      const x = inputAt(root.current, a, b);
      if (!x) return false;
      e.preventDefault();
      if (e.shiftKey && e.key !== 'Enter') {
        const keep = anchor.current ?? { r, k };
        x.focus();
        anchor.current = keep;
        extend(a, b);
      } else x.focus();
      x.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      return true;
    };
    const whole = i.selectionEnd! - i.selectionStart! === i.value.length;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) move(r - 1, k);
      else if (!move(r + 1, k) && !move(0, k + 1)) i.blur();
    } else if (e.key === 'ArrowDown') move(r + 1, k);
    else if (e.key === 'ArrowUp') move(r - 1, k);
    else if (e.key === 'ArrowRight' && (whole || i.selectionStart === i.value.length)) move(r, k + 1);
    else if (e.key === 'ArrowLeft' && (whole || i.selectionEnd === 0)) move(r, k - 1);
    else if ((e.key === 'Delete' || e.key === 'Backspace') && range.current && !lock) {
      e.preventDefault();
      const b = range.current;
      pasteMarks(
        db,
        c,
        cols,
        { row: b.r0, col: b.c0 },
        Array.from({ length: b.r1 - b.r0 + 1 }, () => Array<string>(b.c1 - b.c0 + 1).fill('')),
      );
    }
  };
  const copy = (e: ClipboardEvent) => {
    const b = range.current;
    if (!b) return;
    e.preventDefault();
    const L: string[] = [];
    for (let r = b.r0; r <= b.r1; r++)
      L.push(
        cols
          .slice(b.c0, b.c1 + 1)
          .map(of => rawMark(db, of, st[r]!.id))
          .join('\t'),
      );
    e.clipboardData.setData('text/plain', L.join('\n'));
    toast(`${plural(L.length * (b.c1 - b.c0 + 1), 'celda copiada', 'celdas copiadas')}.`);
  };
  const paste = (e: ClipboardEvent) => {
    const at = spot(e);
    if (!at || lock) return;
    const cells = parseClip(e.clipboardData.getData('text/plain')),
      total = cells.reduce((n, r) => n + r.length, 0);
    if (total < 2) return;
    e.preventDefault();
    const n = pasteMarks(db, c, cols, { row: range.current?.r0 ?? at.r, col: range.current?.c0 ?? at.k }, cells);
    toast(`${plural(n, 'celda pegada', 'celdas pegadas')}${total > n ? `. ${total - n} no entraron en la planilla` : ''}.`, true);
  };
  const down = (e: PointerEvent) => {
    const at = spot(e);
    if (!at || e.pointerType !== 'mouse') return;
    if (e.shiftKey && anchor.current) {
      e.preventDefault();
      extend(at.r, at.k);
    } else drag.current = true;
  };
  const over = (e: PointerEvent) => {
    const at = spot(e),
      a = anchor.current;
    if (at && drag.current && a && (range.current || at.r !== a.r || at.k !== a.k)) {
      getSelection()?.removeAllRanges();
      extend(at.r, at.k);
    }
  };
  return (
    <div
      className="table-box"
      ref={root}
      onKeyDown={key}
      onCopy={copy}
      onPaste={paste}
      onPointerDown={down}
      onPointerOver={over}
      onFocus={e => {
        const at = spot(e);
        if (at) {
          anchor.current = { r: at.r, k: at.k };
          paint(null);
          at.i.select();
        }
      }}
    >
      <table className="grid">
        <thead>
          <tr>
            <th scope="col" className="name">
              Estudiante
            </th>
            {evs.map(e => (
              <th key={e.id} scope="col">
                <button
                  type="button"
                  disabled={lock}
                  title="Editar evaluación"
                  onClick={() => show(<AssessmentForm course={c.id} id={e.id} />)}
                >
                  {e.name}
                  <small className={e.date ? '' : 'bad'}>{shortDate(e.date)}</small>
                </button>
              </th>
            ))}
            <th scope="col" className="average">
              Promedio
            </th>
            <th scope="col" className="closing">
              Cierre
            </th>
          </tr>
        </thead>
        <tbody>
          {st.map((s, r) => (
            <tr key={s.id}>
              <th scope="row" className="name">
                <button type="button" tabIndex={-1} onClick={() => act({ do: 'student', student: s.id, course: c.id })}>
                  {fullName(s)}
                </button>
              </th>
              {cols.map((of, k) => {
                const last = k === evs.length,
                  cell = (
                    <td key={of} className={last ? 'closing' : ''}>
                      <Cell
                        course={c}
                        of={of}
                        student={s.id}
                        r={r}
                        k={k}
                        lock={lock}
                        label={`${fullName(s)}, ${last ? 'cierre' : evs[k]!.name}`}
                      />
                    </td>
                  );
                return last ? [<Average key="avg" course={c} term={term} student={s.id} />, cell] : cell;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const Average = memo(({ course: c, term, student }: MarksProps & { student: string }) => (
  <td className="average">{useAnswer(d => fmt1(average(d, c, term, student)))}</td>
));
export function markClass(v: string, s: { min: number; max: number; pass: number }) {
  const m = parseMark(v, s.min, s.max);
  return m.kind === 'error' ? 'bad' : m.kind === 'absent' ? 'absent' : m.kind === 'mark' && m.n < s.pass ? 'low' : '';
}
const Cell = memo(
  ({
    course: c,
    of,
    student,
    r,
    k,
    lock,
    label,
  }: {
    course: C;
    of: string;
    student: string;
    r: number;
    k: number;
    lock: boolean;
    label: string;
  }) => {
    const { db } = useApp(),
      [draft, setDraft] = useState<string | null>(null),
      id = `${of}:${student}`;
    const saved = useSyncExternalStore(
        useCallback(fn => db.subscribeRow('mark', id, fn), [db, id]),
        () => rawMark(db, of, student),
      ),
      v = draft ?? saved,
      cls = markClass(v, schoolOf(db, c));
    return (
      <input
        data-r={r}
        data-k={k}
        className={cls}
        value={v}
        readOnly={lock}
        inputMode="decimal"
        autoComplete="off"
        maxLength={12}
        aria-label={label}
        aria-invalid={cls === 'bad' || undefined}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Escape') setDraft(null);
        }}
        onBlur={() => {
          if (draft !== null && draft.trim() !== saved) setMark(db, c.id, of, student, draft);
          setDraft(null);
        }}
      />
    );
  },
  (a, b) =>
    a.course.id === b.course.id &&
    a.of === b.of &&
    a.student === b.student &&
    a.r === b.r &&
    a.k === b.k &&
    a.lock === b.lock &&
    a.label === b.label,
);
