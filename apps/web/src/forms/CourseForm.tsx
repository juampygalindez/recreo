import type { E, Slot } from '@recreo/core';
import {
  addCourses,
  clean,
  COLORS,
  courseName,
  deleteCourse,
  markCount,
  overlap,
  parseCourses,
  plural,
  saveCourse,
  setSlots,
  slotError,
  students,
  toggleDay,
  weekdayShort,
} from '@recreo/core';
import { useId, useState } from 'react';
import { useApp, useDb } from '../lib/app.tsx';
import { go } from '../lib/router.tsx';
import { Confirm, tone } from '../ui/kit.tsx';

export function CourseForm({ id }: { id: string }) {
  const db = useDb(),
    { show, close, toast, act } = useApp(),
    form = useId(),
    c = db.get('course', id);
  if (!c) return null;
  const alone = db.by('course', 'group', c.group).length === 1;
  const remove = () =>
    show(
      <Confirm
        title={`¿Eliminar ${courseName(c)}?`}
        button="Eliminar curso"
        text={`Se eliminan ${plural(markCount(db, id), 'nota', 'notas')}${alone ? ` y ${plural(students(db, c).length, 'estudiante', 'estudiantes')}` : '. Los estudiantes quedan, porque tenés otra materia en el curso'}. Podés deshacerlo enseguida.`}
        onYes={() => {
          if (location.pathname.includes(id)) go('/cursos', true);
          deleteCourse(db, id);
          toast('Curso eliminado.', true);
        }}
      />,
    );
  return (
    <>
      <h2 className="title">Editar curso</h2>
      <form
        id={form}
        onSubmit={e => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (
            saveCourse(db, id, {
              name: String(f.get('name')),
              subject: String(f.get('subject')),
              color: f.get('color') as (typeof COLORS)[number],
            })
          ) {
            close();
            toast('Curso guardado.', true);
          }
        }}
      >
        <div className="thirds one-two">
          <label>
            Curso
            <input name="name" required maxLength={20} autoComplete="off" defaultValue={c.name} />
          </label>
          <label>
            Materia
            <input name="subject" required maxLength={50} autoComplete="off" defaultValue={c.subject} />
          </label>
        </div>
        <fieldset className="swatches">
          <legend>Color</legend>
          {COLORS.map(k => (
            <label key={k} style={tone(k)}>
              <input type="radio" name="color" value={k} defaultChecked={k === c.color} />
              <span className="sr">{k}</span>
            </label>
          ))}
        </fieldset>
      </form>
      <h3>Horario</h3>
      <Slots course={id} />
      <div className="tools">
        <button className="btn pri" form={form}>
          Guardar curso
        </button>
        <button type="button" className="btn" onClick={() => act({ do: 'roster', course: id })}>
          Cargar estudiantes
        </button>
        <span className="spacer" />
        <button type="button" className="btn danger-line" onClick={remove}>
          Eliminar
        </button>
      </div>
    </>
  );
}

/** Saves as it changes: there is no button to forget. */
export function Slots({ course }: { course: string }) {
  const db = useDb(),
    c = db.get('course', course);
  if (!c) return null;
  const change = (day: number, d: Partial<Slot>) =>
    setSlots(
      db,
      course,
      c.slots.map(s => (s.day === day ? { ...s, ...d } : s)),
    );
  return (
    <div className="slots">
      <div className="days" role="group" aria-label={`Días de ${courseName(c)}`}>
        {[1, 2, 3, 4, 5, 6].map(d => (
          <button key={d} type="button" aria-pressed={c.slots.some(s => s.day === d)} onClick={() => toggleDay(db, course, d)}>
            {weekdayShort(d)}
          </button>
        ))}
      </div>
      {c.slots.map(s => {
        const other = overlap(db, course, s),
          bad = slotError(s),
          day = weekdayShort(s.day);
        return (
          <div key={s.day} className="slot">
            <b>{day}</b>
            <input
              type="time"
              value={s.from}
              aria-label={`${day}, desde`}
              onChange={e => e.target.value && change(s.day, { from: e.target.value })}
            />
            <span>a</span>
            <input
              type="time"
              value={s.to}
              aria-label={`${day}, hasta`}
              onChange={e => e.target.value && change(s.day, { to: e.target.value })}
            />
            <input
              type="text"
              defaultValue={s.room}
              placeholder="Aula"
              maxLength={30}
              aria-label={`${day}, aula`}
              onBlur={e => clean(e.target.value, 30) !== s.room && change(s.day, { room: clean(e.target.value, 30) })}
            />
            {bad ? <small className="bad">{bad}</small> : other && <small className="bad">Se pisa con {courseName(other)}</small>}
          </div>
        );
      })}
    </div>
  );
}

/** "3B Lengua, 5A Literatura", with a preview of what was understood. */
export function CourseLine({ school: s, onAdded }: { school: E; onAdded?(n: number): void }) {
  const { db } = useApp(),
    [text, setText] = useState(''),
    L = parseCourses(text);
  return (
    <>
      <form
        className="inline-form"
        autoComplete="off"
        onSubmit={e => {
          e.preventDefault();
          const r = addCourses(db, s.id, text);
          setText(r.rest);
          if (r.added) onAdded?.(r.added);
        }}
      >
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          aria-label={`Cursos de ${s.name}`}
          placeholder="3B Lengua, 5A Literatura"
          autoFocus={!!onAdded}
        />
        <button className="btn">Agregar</button>
      </form>
      {text.trim() && (
        <p className="note preview" aria-live="polite">
          {L.map((c, i) =>
            !c.ok ? (
              <span key={i} className="bad">
                «{c.text}»: empezá con el año, como 3B
              </span>
            ) : c.subject ? (
              <span key={i} className="tag">
                {c.name} {c.subject}
              </span>
            ) : (
              <span key={i} className="bad">
                {c.name}: falta la materia
              </span>
            ),
          )}
        </p>
      )}
    </>
  );
}
export function AddCourses({ school }: { school: E }) {
  const { toast, close } = useApp();
  return (
    <>
      <h2 className="title">Agregar cursos</h2>
      <p>{school.name}. Escribilos de corrido, separados por coma.</p>
      <CourseLine
        school={school}
        onAdded={n => {
          close();
          toast(`${plural(n, 'curso agregado', 'cursos agregados')}.`, true);
        }}
      />
    </>
  );
}
