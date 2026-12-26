import type { C, E } from '@recreo/core';
import {
  closed,
  courseName,
  courses,
  coursesOf,
  currentTerm,
  fmt,
  pendingWork,
  plural,
  schools,
  shortDate,
  students,
  weekdayShort,
} from '@recreo/core';
import { useApp, useDb } from '../lib/app.tsx';
import { A, to, useRoute } from '../lib/router.tsx';
import { AddCourses, CourseForm } from '../forms/CourseForm.tsx';
import { FullImport } from '../forms/RosterForm.tsx';
import { SchoolForm } from '../forms/SchoolForm.tsx';
import { Head, Icon, tone } from '../ui/kit.tsx';

export function CourseLink({ course: c }: { course: C }) {
  const { db, now } = useApp(),
    { parts } = useRoute(),
    n = pendingWork(db, c, now),
    done = closed(db, c.id, currentTerm(db, c, now)),
    on = parts[0] === 'curso' && parts[1] === c.id;
  return (
    <A className={`course ${on ? 'on' : ''}`} style={tone(c.color)} href={to.course(c.id)} aria-current={on ? 'page' : undefined}>
      <b>{c.name}</b>
      <span>{c.subject}</span>
      {done ? (
        <i title="Notas confirmadas">
          <Icon name="check" />
        </i>
      ) : (
        n > 0 && <i title={`${n} por completar`}>{n}</i>
      )}
    </A>
  );
}
const slotsText = (c: C) => c.slots.map(s => `${weekdayShort(s.day)} ${s.from}`).join(', ');

export function Courses() {
  const db = useDb(),
    { show } = useApp(),
    list = schools(db);
  return (
    <div className="page">
      <Head
        title="Mis cursos"
        sub={
          list.length
            ? `${plural(list.length, 'escuela', 'escuelas')}, ${plural(courses(db).length, 'curso', 'cursos')}. Acá agregás, editás y das de baja.`
            : 'Empezá por una escuela.'
        }
      >
        <div className="tools">
          <button type="button" className="btn" onClick={() => show(<FullImport />)}>
            <Icon name="upload" />
            Cargar todo por Excel
          </button>
          <button type="button" className="btn pri" onClick={() => show(<SchoolForm id={null} />)}>
            <Icon name="plus" />
            Escuela
          </button>
        </div>
      </Head>
      {list.map(s => (
        <School key={s.id} school={s} />
      ))}
      {!list.length && (
        <div className="first-step">
          <h2>Todavía no hay nada cargado</h2>
          <p>Agregá una escuela a mano, o traé escuelas, cursos y estudiantes juntos en un Excel.</p>
        </div>
      )}
    </div>
  );
}
function School({ school: s }: { school: E }) {
  const db = useDb(),
    { show, act, now } = useApp(),
    L = coursesOf(db, s.id),
    P =
      s.terms[
        Math.max(
          0,
          s.terms.findLastIndex(t => t.from <= now.today),
        )
      ]!;
  return (
    <section className="school">
      <header>
        <div>
          <h2>{s.name}</h2>
          <small>
            {s.place && `${s.place}. `}Escala {s.min} a {s.max}, aprueba con {fmt(s.pass)}. El {P.name}{' '}
            {P.to < now.today ? 'cerró' : 'cierra'} el {shortDate(P.to)}.
          </small>
        </div>
        <button type="button" className="btn" onClick={() => show(<SchoolForm id={s.id} />)} aria-label={`Editar ${s.name}`}>
          <Icon name="pencil" />
          Editar
        </button>
      </header>
      {L.map(c => {
        const n = students(db, c).length,
          edit = () => show(<CourseForm id={c.id} />);
        return (
          <div key={c.id} className="course-row">
            <CourseLink course={c} />
            <div className="course-facts">
              {n ? (
                <A className="link" href={to.course(c.id, 'gente')}>
                  {plural(n, 'estudiante', 'estudiantes')}
                </A>
              ) : (
                <button type="button" className="btn warn" onClick={() => act({ do: 'roster', course: c.id })}>
                  Cargar lista
                </button>
              )}
              {c.slots.length ? (
                <span>{slotsText(c)}</span>
              ) : (
                <button type="button" className="link" onClick={edit}>
                  Poner horario
                </button>
              )}
            </div>
            <button type="button" className="icon-btn" onClick={edit} aria-label={`Editar ${courseName(c)}`}>
              <Icon name="pencil" />
            </button>
          </div>
        );
      })}
      <button type="button" className="btn soft" onClick={() => show(<AddCourses school={s} />)}>
        <Icon name="plus" />
        Agregar cursos
      </button>
    </section>
  );
}
