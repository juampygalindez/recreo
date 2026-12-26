import type { C, S } from '@recreo/core';
import {
  classesOn,
  closed,
  closesOn,
  courseName,
  coursesOf,
  currentTerm,
  cycleAttendance,
  focus,
  issues,
  lastTopic,
  minutes,
  plural,
  relative,
  reopenRoll,
  rollButton,
  rollCount,
  rollTaken,
  saveRoll,
  schoolOf,
  schools,
  setTopic,
  students,
  tasks,
  topicOf,
} from '@recreo/core';
import { useRef, useState } from 'react';
import { useApp, useDb } from '../lib/app.tsx';
import { A, go, to, useRoute } from '../lib/router.tsx';
import { NoStudents } from '../forms/RosterForm.tsx';
import { Head, Icon, Segmented, Swatch, tone } from '../ui/kit.tsx';
import { ClassMap, Legend, SchoolMap } from '../ui/Maps.tsx';
import type { StageHandle } from '../ui/Stage.tsx';

export function Today() {
  const db = useDb(),
    { now, act } = useApp(),
    stage = useRef<StageHandle>(null),
    f = focus(db, now),
    day = classesOn(db, now.today),
    t = minutes(now.time),
    list = schools(db);
  const enter = async (c: C) => {
    if (!students(db, c).length) return act({ do: 'roster', course: c.id });
    await stage.current?.enter(c.school);
    go(to.room(c.id));
  };
  const sub = !list.length
    ? 'Agregá una escuela y sus cursos para empezar.'
    : !f
      ? 'Hoy no te queda ninguna clase. Tocá una escuela para entrar.'
      : f.when === 'work'
        ? `Lo que cierra primero: ${courseName(f.course)}, ${relative(closesOn(db, f.course, now), now.today)}.`
        : `${f.when === 'now' ? 'Ahora' : 'Hoy'} ${courseName(f.course)} en ${schoolOf(db, f.course).name}, de ${f.slot!.from} a ${f.slot!.to}.`;
  return (
    <div className="today">
      <section className="sea">
        <Head title="Tus escuelas" sub={sub}>
          {!list.length ? (
            <A className="btn pri" href="/cursos">
              Ir a mis cursos
            </A>
          ) : (
            f && (
              <button type="button" className="btn pri" onClick={() => void enter(f.course)}>
                Entrar a {f.course.name}
              </button>
            )
          )}
        </Head>
        <SchoolMap
          list={list}
          handle={stage}
          onCourse={c => void enter(c)}
          bubble={
            f && {
              school: f.course.school,
              text: `${f.when === 'now' ? 'Ahora' : f.when === 'next' ? 'Hoy' : 'Lo próximo'}: ${f.course.name}`,
            }
          }
          onSchool={id => {
            const L = coursesOf(db, id),
              c =
                L.find(x => x.id === f?.course.id) ??
                L.find(x => day.some(k => k.course.id === x.id)) ??
                L.find(x => students(db, x).length) ??
                L[0];
            if (c) void enter(c);
          }}
        />
        {day.length > 0 && (
          <nav className="day" aria-label="Clases de hoy">
            {day.map(k => (
              <button key={k.course.id + k.from} type="button" style={tone(k.course.color)} onClick={() => void enter(k.course)}>
                <b>{k.from}</b>
                <span>{k.course.name}</span>
                {rollTaken(db, k.course.id, now.today) ? <Icon name="check" /> : minutes(k.to) < t && <em>sin lista</em>}
              </button>
            ))}
          </nav>
        )}
      </section>
      <Tasks />
    </div>
  );
}

function Tasks() {
  const db = useDb(),
    { now, act } = useApp(),
    [all, setAll] = useState(false),
    L = tasks(db, now);
  return (
    <aside className="tasks-panel" aria-label="Para hoy">
      <h2>Para hoy</h2>
      {L.length ? (
        <ul className="tasks">
          {L.slice(0, all ? undefined : 6).map(x => (
            <li key={x.id}>
              <Swatch color={x.course?.color} />
              <div>
                <b>{x.title}</b>
                <small>{x.detail}</small>
              </div>
              <button type="button" className="btn" onClick={() => act(x.action)} aria-label={`${x.button}: ${x.title}`}>
                {x.button}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">No queda nada pendiente. A disfrutar el recreo.</p>
      )}
      {L.length > 6 && !all && (
        <button type="button" className="link" onClick={() => setAll(true)}>
          Ver {L.length - 6} más
        </button>
      )}
    </aside>
  );
}

export function RollAction({ course: c }: { course: C }) {
  const db = useDb(),
    { now, toast } = useApp(),
    n = rollCount(db, c, now.today);
  if (!n.total) return null;
  return rollTaken(db, c.id, now.today) ? (
    <div className="done">
      <Icon name="check" />
      <span>Lista tomada: {plural(n.present, 'presente', 'presentes')}</span>
      <button type="button" className="link" onClick={() => reopenRoll(db, c.id, now.today)}>
        Cambiar
      </button>
    </div>
  ) : (
    <button
      type="button"
      className="btn pri"
      onClick={() => {
        saveRoll(db, c.id, now.today);
        toast(`Lista de ${c.name} guardada.`, true);
      }}
    >
      {rollButton(n)}
    </button>
  );
}
/** One touch: absent. Another: late. Touching after saving opens the list again. */
export function useRollTap(c: C) {
  const db = useDb(),
    { now } = useApp();
  return (s: S) => {
    if (rollTaken(db, c.id, now.today)) reopenRoll(db, c.id, now.today);
    cycleAttendance(db, c.id, now.today, s.id);
  };
}

export function Room({ id }: { id: string }) {
  const db = useDb(),
    { now, act } = useApp(),
    { query } = useRoute(),
    c = db.get('course', id)!,
    f = focus(db, now),
    marks = query.get('ver') ? query.get('ver') === 'notas' : f?.when === 'work' && f.course.id === id,
    tap = useRollTap(c);
  const school = schoolOf(db, c),
    n = students(db, c).length,
    term = currentTerm(db, c, now),
    L = issues(db, c, term, now),
    missing = L.find(i => i.kind === 'missing'),
    shown = missing?.of ?? 'avg',
    closes = `${school.name} cierra ${relative(closesOn(db, c, now), now.today)}.`;
  const slot = classesOn(db, now.today).find(k => k.course.id === id),
    t = minutes(now.time);
  const sub = marks
    ? missing
      ? `${missing.text} ${closes}`
      : closes
    : `${slot ? (t < minutes(slot.from) ? `Empieza a las ${slot.from}. ` : t < minutes(slot.to) ? `Ahora, hasta las ${slot.to}. ` : `Fue de ${slot.from} a ${slot.to}. `) : ''}${slot?.room ? `${slot.room}, ` : ''}${school.name}.`;
  return (
    <div className="today">
      <section className="sea">
        <Head
          title={
            <>
              <Swatch color={c.color} />
              {c.name}, {c.subject}
            </>
          }
          sub={sub}
        >
          {marks ? (
            <button
              type="button"
              className="btn pri"
              onClick={() => act(missing ? missing.action : { do: 'course', course: id, tab: 'notas' })}
            >
              {missing ? `Cargar ${plural(missing.count!, 'nota', 'notas')}` : 'Revisar notas'}
            </button>
          ) : (
            <RollAction course={c} />
          )}
        </Head>
        {n > 0 && (
          <div className="tools">
            <p className="hint">
              {marks
                ? missing
                  ? 'Quien está de blanco no tiene nota. Tocalo para cargarla.'
                  : 'El color de la ropa muestra el promedio.'
                : rollTaken(db, id, now.today)
                  ? 'La lista quedó guardada.'
                  : 'Tocá solo a quien falta. Otro toque: llegó tarde.'}
            </p>
            <span className="spacer" />
            <Segmented
              label="Qué ver en el aula"
              value={marks ? 'notas' : 'lista'}
              options={[
                ['lista', 'Asistencia'],
                ['notas', 'Notas'],
              ]}
              onPick={v => go(`/aula/${id}?ver=${v}`, true)}
            />
          </div>
        )}
        {!n ? (
          <NoStudents course={c} />
        ) : marks ? (
          <ClassMap
            course={c}
            date={now.today}
            marks={shown}
            onPick={s =>
              act(
                missing && !closed(db, id, term) && !db.get('mark', `${shown}:${s.id}`)
                  ? { do: 'mark', course: id, of: shown, student: s.id }
                  : { do: 'student', student: s.id, course: id },
              )
            }
          />
        ) : (
          <ClassMap course={c} date={now.today} onPick={tap} />
        )}
        {n > 0 && (marks ? <Legend course={c} marks={shown} /> : <Topic key={id + now.today} course={c} />)}
        <nav className="day hallway" aria-label="Cambiar de aula">
          <A className="back" href="/">
            <Icon name="map" />
            <span>Escuelas</span>
          </A>
          {coursesOf(db, c.school).map(x => (
            <A
              key={x.id}
              href={to.room(x.id)}
              style={tone(x.color)}
              className={x.id === id ? 'on' : ''}
              aria-current={x.id === id ? 'page' : undefined}
            >
              <b>{x.name}</b>
              <span>{x.subject}</span>
            </A>
          ))}
        </nav>
      </section>
      <Tasks />
    </div>
  );
}
function Topic({ course: c }: { course: C }) {
  const db = useDb(),
    { now, toast } = useApp(),
    saved = topicOf(db, c.id, now.today),
    last = lastTopic(db, c.id, now.today);
  return (
    <div className="topic">
      <label htmlFor="topic">Tema de hoy</label>
      <input
        id="topic"
        key={saved}
        defaultValue={saved}
        maxLength={200}
        autoComplete="off"
        placeholder={last ? `La clase pasada: ${last}` : 'Qué dieron en esta clase'}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        onBlur={e => {
          if (e.target.value.trim() !== saved) {
            setTopic(db, c.id, now.today, e.target.value);
            toast('Tema anotado en el libro.', true);
          }
        }}
      />
    </div>
  );
}
