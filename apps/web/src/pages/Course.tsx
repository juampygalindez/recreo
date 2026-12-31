import type { C, S, Tab } from '@recreo/core';
import {
  absences,
  assessments,
  average,
  closed,
  closesOn,
  currentTerm,
  fmt1,
  fullName,
  followsPlan,
  level,
  longDate,
  norm,
  notesOf,
  plural,
  relative,
  schoolOf,
  shortDate,
  stats,
  students,
} from '@recreo/core';
import { useDeferredValue, useState } from 'react';
import { useApp, useDb } from '../lib/app.tsx';
import { A, go, to, useRoute } from '../lib/router.tsx';
import { NoStudents } from '../forms/RosterForm.tsx';
import { LeftList, StudentForm } from '../forms/StudentCard.tsx';
import { Head, Icon, Swatch } from '../ui/kit.tsx';
import { ClassMap, Legend } from '../ui/Maps.tsx';
import { Marks } from './Marks.tsx';
import { RollAction, useRollTap } from './Today.tsx';

const TABS: [Tab, string][] = [
  ['notas', 'Notas'],
  ['lista', 'Asistencia'],
  ['gente', 'Estudiantes'],
  ['resumen', 'Resumen'],
];
export const isTab = (t: string | undefined): t is Tab => TABS.some(([k]) => k === t);
export function Course({ id, tab }: { id: string; tab: Tab }) {
  const db = useDb(),
    { now } = useApp(),
    { query } = useRoute(),
    c = db.get('course', id)!,
    school = schoolOf(db, c),
    current = currentTerm(db, c, now),
    asked = Number(query.get('periodo')),
    term = asked >= 1 && asked <= school.terms.length ? asked - 1 : current,
    n = students(db, c).length,
    ends = closesOn(db, c, now);
  return (
    <div className="page">
      <Head
        title={
          <>
            <Swatch color={c.color} />
            {c.name}, {c.subject}
          </>
        }
        sub={`${school.name}. ${plural(n, 'estudiante', 'estudiantes')}. ${closed(db, id, current) ? 'Notas confirmadas.' : `${ends < now.today ? 'Cerró' : 'Cierra'} ${relative(ends, now.today)}, el ${shortDate(ends)}.`}`}
      />
      <nav className="tabs" aria-label="Secciones del curso">
        {TABS.map(([k, t]) => (
          <A key={k} href={to.course(id, k)} aria-current={k === tab ? 'page' : undefined}>
            {t}
          </A>
        ))}
      </nav>
      {!n && tab !== 'gente' ? (
        <NoStudents course={c} />
      ) : tab === 'notas' ? (
        <Marks key={id + term} course={c} term={term} />
      ) : tab === 'lista' ? (
        <Roll course={c} />
      ) : tab === 'gente' ? (
        <People course={c} />
      ) : (
        <Summary course={c} term={term} />
      )}
    </div>
  );
}
function Roll({ course: c }: { course: C }) {
  const { now } = useApp(),
    tap = useRollTap(c);
  return (
    <div className="sea small">
      <div className="tools">
        <p className="hint">{longDate(now.today).replace(/^./, x => x.toUpperCase())}. Tocá solo a quien falta.</p>
        <span className="spacer" />
        <RollAction course={c} />
      </div>
      <ClassMap course={c} date={now.today} onPick={tap} />
    </div>
  );
}
function Person({ student: s, course: c, term, detail }: { student: S; course: C; term: number; detail: string }) {
  const { db, act } = useApp(),
    a = average(db, c, term, s.id);
  return (
    <button type="button" className="person" onClick={() => act({ do: 'student', student: s.id, course: c.id })}>
      <b>{fullName(s)}</b>
      <span className={`score ${followsPlan(db, s.id) ? 'none' : level(db, c, a)}`}>{fmt1(a) || '–'}</span>
      <small>{detail}</small>
      <Icon name="right" />
    </button>
  );
}
function People({ course: c }: { course: C }) {
  const db = useDb(),
    { now, show, act } = useApp(),
    [text, setText] = useState(''),
    q = norm(useDeferredValue(text)),
    all = students(db, c),
    L = all.filter(s => norm(fullName(s)).includes(q) || norm(`${s.first} ${s.last}`).includes(q)),
    term = currentTerm(db, c, now);
  return (
    <>
      <div className="tools">
        {all.length > 0 && (
          <label className="search">
            <Icon name="search" />
            <input
              type="search"
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder="Buscar estudiante"
              aria-label="Buscar estudiante"
            />
          </label>
        )}
        <span className="spacer" />
        <button type="button" className="btn" onClick={() => show(<StudentForm student={null} course={c.id} />)}>
          <Icon name="plus" />
          Estudiante
        </button>
        <button type="button" className="btn" onClick={() => act({ do: 'roster', course: c.id })}>
          <Icon name="upload" />
          Cargar lista
        </button>
      </div>
      {!all.length ? (
        <NoStudents course={c} />
      ) : L.length ? (
        <div className="people">
          {L.map(s => {
            const notes = notesOf(db, s.id).length;
            return (
              <Person
                key={s.id}
                student={s}
                course={c}
                term={term}
                detail={[
                  plural(absences(db, s), 'falta', 'faltas'),
                  s.pending.length > 0 && `debe ${s.pending.join(' y ')}`,
                  notes > 0 && plural(notes, 'observación', 'observaciones'),
                ]
                  .filter(Boolean)
                  .join(', ')}
              />
            );
          })}
        </div>
      ) : (
        <p className="empty" role="status">
          Nadie coincide con «{text}».
        </p>
      )}
      <LeftList course={c} />
    </>
  );
}
function Summary({ course: c, term }: { course: C; term: number }) {
  const db = useDb(),
    { now, act } = useApp(),
    x = stats(db, c, term),
    evs = assessments(db, c.id, term),
    [picked, setPicked] = useState('avg'),
    of = evs.some(e => e.id === picked) ? picked : 'avg',
    most = Math.max(1, ...x.histogram);
  if (!x.list.length || !x.hardest) return <p className="empty">Cuando cargues la primera nota vas a ver acá cómo viene el curso.</p>;
  const pct = (a: number, b: number) => Math.round((a / b) * 100);
  return (
    <div className="summary">
      <section className="sea small">
        <h2>
          Aprueban {x.passing} de {x.list.length} ({pct(x.passing, x.list.length)}%). El promedio del curso es {fmt1(x.mean)}.
        </h2>
        <div className="chips" role="group" aria-label="Qué muestra el aula">
          {[{ id: 'avg', name: 'Promedio' }, ...evs].map(e => (
            <button key={e.id} type="button" className="chip" aria-pressed={e.id === of} onClick={() => setPicked(e.id)}>
              {e.name}
            </button>
          ))}
        </div>
        <ClassMap course={c} date={now.today} marks={of} onPick={s => act({ do: 'student', student: s.id, course: c.id })} />
        <Legend course={c} marks={of} />
      </section>
      <div className="col">
        <section>
          <h2>{x.hardest.low ? `Lo que más costó: ${x.hardest.e.name}` : 'Nadie quedó por debajo en ninguna evaluación'}</h2>
          {x.hardest.low > 0 && (
            <p>
              {x.hardest.low} de {x.hardest.n} no llegaron a {fmt1(x.pass)}.
            </p>
          )}
          <div className="bars">
            {x.evs.map(v => (
              <div key={v.e.id} title={`${v.e.name}: promedio ${fmt1(v.mean)}, ${v.low} de ${v.n} por debajo de ${fmt1(x.pass)}`}>
                <span>{v.e.name}</span>
                <i>
                  <u style={{ width: `${(v.low / v.n) * 100}%` }} />
                </i>
                <b>{pct(v.low, v.n)}%</b>
              </div>
            ))}
          </div>
          <small>Porcentaje por debajo de {fmt1(x.pass)} en cada evaluación.</small>
        </section>
        <section>
          <h2>Cómo se reparten los promedios</h2>
          <div className="histogram">
            {x.histogram.map((n, i) => (
              <div key={i} title={`Promedio ${i + 1}: ${plural(n, 'estudiante', 'estudiantes')}`}>
                <b>{n || ''}</b>
                <i className={i + 1 < x.pass ? 'n2' : 'n3'} style={{ height: (n / most) * 84 }} />
                <span>{i + 1}</span>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h2>Para acompañar de cerca</h2>
          {x.below.length ? (
            x.below
              .slice(0, 5)
              .map(b => <Person key={b.s.id} student={b.s} course={c} term={term} detail={plural(absences(db, b.s), 'falta', 'faltas')} />)
          ) : (
            <p>Todo el curso está aprobando.</p>
          )}
          <button type="button" className="btn" onClick={() => go(to.report(c.id))}>
            Redactar informe del curso
          </button>
        </section>
      </div>
    </div>
  );
}
