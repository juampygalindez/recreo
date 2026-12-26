import {
  assessments,
  average,
  casualName,
  closed,
  closeKey,
  fmt,
  fmt1,
  fullName,
  issues,
  markValue,
  plural,
  rawMark,
  schoolOf,
  setMark,
  students,
  useAverages as fillAverages,
} from '@recreo/core';
import { useEffect, useRef, useState } from 'react';
import { useApp, useDb } from '../lib/app.tsx';
import { go, to, useRoute } from '../lib/router.tsx';
import { AssessmentForm } from '../forms/AssessmentForm.tsx';
import { Icon } from '../ui/kit.tsx';
import { markClass, Review, Terms, type MarksProps } from './Marks.tsx';

/** Marks on a phone: one column at a time and a keypad that walks to the next student by itself. */
export function Pad({ course: c, term }: MarksProps) {
  const db = useDb(),
    { now, show, toast } = useApp(),
    { query } = useRoute(),
    school = schoolOf(db, c),
    st = students(db, c),
    evs = assessments(db, c.id, term),
    last = closeKey(c.id, term),
    cols = [...evs.map(e => ({ id: e.id, name: e.name })), { id: last, name: 'Cierre' }],
    L = issues(db, c, term, now),
    lock = !!closed(db, c.id, term);
  const [pick, setPick] = useState({ of: '', who: '' }),
    typed = useRef(''),
    of = cols.some(x => x.id === pick.of) ? pick.of : (L.find(i => i.kind === 'missing')?.of ?? cols[0]!.id),
    blank = (id: string) => !rawMark(db, of, id),
    who = st.find(s => s.id === pick.who) ?? st.find(s => blank(s.id)) ?? st[0]!,
    row = useRef<HTMLButtonElement>(null);
  const asked = query.get('nota');
  useEffect(() => {
    if (asked) {
      setPick({ of: asked, who: query.get('de') ?? '' });
      go(to.course(c.id, 'notas', { periodo: term + 1 }), true);
    }
  }, [asked]);
  useEffect(() => {
    row.current?.scrollIntoView({ block: 'nearest' });
  }, [who.id, of]);
  const next = (said: boolean) => {
    const i = st.indexOf(who),
      n = [...st.slice(i + 1), ...st.slice(0, i)].find(s => blank(s.id)) ?? st[i + 1];
    if (said && !st.some(s => s !== who && blank(s.id)))
      toast(`${cols.find(x => x.id === of)!.name}: ${st.length} de ${st.length}. Completa.`);
    setPick({ of, who: (n ?? who).id });
  };
  const put = (v: string) => {
    setMark(db, c.id, of, who.id, v);
    if (v) {
      typed.current = who.id;
      next(true);
    } else setPick({ of, who: who.id });
  };
  const half = () => {
    const s = st.find(x => x.id === typed.current) ?? who,
      n = markValue(db, c, of, s.id);
    if (n == null || n + 0.5 > school.max || n % 1) return toast('Primero tocá la nota y después + ½.');
    setMark(db, c.id, of, s.id, fmt(n + 0.5));
    toast(`${casualName(s)}: ${fmt(n + 0.5)}`, true);
  };
  // Schools that mark up to 100 get a plain field instead of ten keys
  const keys = school.max <= 10 && school.min >= 0 ? Array.from({ length: 10 }, (_, i) => i + 1) : null;
  return (
    <>
      <div className="term-row">
        <Terms course={c} term={term} />
        <button
          type="button"
          className={`btn ${L.length ? 'warn' : ''}`}
          onClick={() =>
            show(
              <div className="review">
                <Review course={c} term={term} />
              </div>,
            )
          }
        >
          {lock ? 'Confirmadas' : L.length ? plural(L.length, 'aviso', 'avisos') : 'Confirmar'}
        </button>
      </div>
      <div className="chips" role="group" aria-label="Evaluación">
        {cols.map(x => (
          <button key={x.id} type="button" className="chip" aria-pressed={x.id === of} onClick={() => setPick({ of: x.id, who: '' })}>
            {x.name}
          </button>
        ))}
        {!lock && (
          <button
            type="button"
            className="chip"
            aria-label="Agregar evaluación"
            onClick={() => show(<AssessmentForm course={c.id} id={null} />)}
          >
            <Icon name="plus" />
          </button>
        )}
        {!lock && of !== last && (
          <button
            type="button"
            className="chip"
            aria-label="Editar esta evaluación"
            onClick={() => show(<AssessmentForm course={c.id} id={of} />)}
          >
            <Icon name="pencil" />
          </button>
        )}
      </div>
      <div className="pad-list">
        {of === last && !lock && (
          <button
            type="button"
            className="btn full"
            onClick={() => {
              fillAverages(db, c, term);
              toast('Cierre completado con los promedios redondeados. Podés cambiar cualquiera.', true);
            }}
          >
            Completar con los promedios
          </button>
        )}
        {st.map(s => {
          const v = rawMark(db, of, s.id),
            on = s === who && !lock;
          return (
            <button
              key={s.id}
              ref={on ? row : null}
              type="button"
              className={`pad-row ${on ? 'on' : ''}`}
              aria-pressed={on}
              onClick={() => setPick({ of, who: s.id })}
            >
              <span>{fullName(s)}</span>
              <b className={markClass(v, school)}>
                {v || (
                  <i>
                    <span className="sr">sin nota</span>
                  </i>
                )}
              </b>
            </button>
          );
        })}
      </div>
      {!lock && (
        <div className="keypad">
          <p aria-live="polite">
            <b>{casualName(who)}</b>
            <span>
              {cols.find(x => x.id === of)!.name}
              {of === last && `, promedio ${fmt1(average(db, c, term, who.id)) || 'sin notas'}`}
            </span>
          </p>
          {keys ? (
            <div>
              {keys.map(n => (
                <button key={n} type="button" disabled={n < school.min || n > school.max} onClick={() => put(String(n))}>
                  {n}
                </button>
              ))}
            </div>
          ) : (
            <form
              key={who.id + of}
              onSubmit={e => {
                e.preventDefault();
                put(String(new FormData(e.currentTarget).get('v')));
              }}
            >
              <input
                name="v"
                inputMode="decimal"
                autoFocus
                autoComplete="off"
                maxLength={6}
                aria-label="Nota"
                defaultValue={rawMark(db, of, who.id)}
              />
              <button>Guardar</button>
            </form>
          )}
          <div className="pad-more">
            {keys && (
              <button type="button" onClick={half}>
                + ½
              </button>
            )}
            <button type="button" onClick={() => put('A')}>
              Ausente
            </button>
            <button type="button" onClick={() => put('')}>
              Borrar
            </button>
            <button type="button" onClick={() => next(false)}>
              Saltear
            </button>
          </div>
        </div>
      )}
    </>
  );
}
