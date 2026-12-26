import type { C, S } from '@recreo/core';
import {
  absences,
  addNote,
  addStudents,
  average,
  casualName,
  clean,
  courses,
  currentTerm,
  deleteNote,
  deleteStudent,
  everyone,
  fmt,
  fmt1,
  fullName,
  leaveCourse,
  notesOf,
  rejoin,
  saveStudent,
  schoolOf,
  shortDate,
  trajectory,
} from '@recreo/core';
import { useState } from 'react';
import { useApp, useDb } from '../lib/app.tsx';
import { go, to } from '../lib/router.tsx';
import { Confirm, Icon, Swatch } from '../ui/kit.tsx';

function Trend({ course: c, student: s }: { course: C; student: S }) {
  const db = useDb(),
    school = schoolOf(db, c),
    all = trajectory(db, c, s);
  if (!all.length) return <p>Todavía no tiene notas.</p>;
  const pts = all.slice(-12),
    w = 470,
    h = 168,
    span = school.max - school.min || 1,
    X = (i: number) => (pts.length === 1 ? w / 2 : 22 + (i * (w - 44)) / (pts.length - 1)),
    Y = (n: number) => 24 + ((school.max - Math.max(school.min, Math.min(school.max, n))) / span) * 104;
  return (
    <svg className="line" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Evolución: ${pts.map(p => `${p.t} ${fmt(p.n)}`).join(', ')}`}>
      <line x1={0} x2={w} y1={Y(school.pass)} y2={Y(school.pass)} className="pass-line" />
      <path d={`M${pts.map((p, i) => `${X(i)} ${Y(p.n)}`).join('L')}`} />
      {pts.map((p, i) => (
        <g key={i}>
          <title>{`${p.t}: ${fmt(p.n)}`}</title>
          <circle cx={X(i)} cy={Y(p.n)} r={5} className={p.n < school.pass ? 'low' : ''} />
          <text x={X(i)} y={Y(p.n) - 10}>
            {fmt(p.n)}
          </text>
          <text x={X(i)} y={h - (i % 2 ? 2 : 17)} className="e">
            {p.t.length > 11 ? `${p.t.slice(0, 10)}…` : p.t}
          </text>
        </g>
      ))}
    </svg>
  );
}
export function StudentCard({ student, course }: { student: string; course: string }) {
  const db = useDb(),
    { now, show, close, toast } = useApp(),
    s = db.get('student', student),
    c = db.get('course', course);
  if (!s || !c) return null;
  const notes = notesOf(db, s.id),
    school = schoolOf(db, c);
  return (
    <>
      <h2 className="title">
        <Swatch color={c.color} />
        {casualName(s)}
      </h2>
      <p>
        {c.name} {c.subject}, {school.name}
      </p>
      <dl className="facts">
        <div>
          <dt>Promedio</dt>
          <dd>{fmt1(average(db, c, currentTerm(db, c, now), s.id)) || '–'}</dd>
        </div>
        <div>
          <dt>Faltas</dt>
          <dd>{absences(db, s)}</dd>
        </div>
        <div>
          <dt>Materias pendientes</dt>
          <dd className="tx">{s.pending.join(', ') || 'Ninguna'}</dd>
        </div>
      </dl>
      <h3>
        Evolución <small>La línea punteada marca el {fmt(school.pass)}, con el que aprueba.</small>
      </h3>
      <Trend course={c} student={s} />
      <h3>Observaciones</h3>
      <form
        className="note-form"
        onSubmit={e => {
          e.preventDefault();
          const f = e.currentTarget,
            t = String(new FormData(f).get('note')).trim();
          if (!t) return;
          addNote(db, s.id, t, now);
          f.reset();
        }}
      >
        <input
          name="note"
          maxLength={600}
          autoComplete="off"
          placeholder={`Anotá algo sobre ${s.first || s.last}`}
          aria-label="Nueva observación"
        />
        <button className="btn">Guardar</button>
      </form>
      <ul className="notes">
        {notes.map(n => (
          <li key={n.id}>
            <div>
              <small>{shortDate(n.date)}</small>
              {n.text}
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Borrar la observación del ${shortDate(n.date)}`}
              onClick={() => {
                deleteNote(db, n.id);
                toast('Observación borrada.', true);
              }}
            >
              <Icon name="close" />
            </button>
          </li>
        ))}
        {!notes.length && <li>Todavía no hay observaciones.</li>}
      </ul>
      <div className="tools">
        <button
          type="button"
          className="btn pri"
          onClick={() => {
            close();
            go(to.report(c.id, s.id));
          }}
        >
          Redactar su informe
        </button>
        <button type="button" className="btn" onClick={() => show(<StudentForm student={s.id} course={c.id} />)}>
          <Icon name="pencil" />
          Editar datos
        </button>
      </div>
    </>
  );
}

export function StudentForm({ student, course }: { student: string | null; course: string }) {
  const { db, now, close, toast } = useApp(),
    c = db.get('course', course)!,
    s = student ? db.get('student', student) : undefined,
    groups = [...new Map(courses(db).map(x => [x.group, x])).values()],
    [error, setError] = useState('');
  return (
    <>
      <h2 className="title">{s ? 'Editar estudiante' : `Nuevo estudiante de ${c.name}`}</h2>
      <form
        onSubmit={e => {
          e.preventDefault();
          const form = e.currentTarget,
            f = new FormData(form),
            v = (k: string) => String(f.get(k) ?? ''),
            more = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('name') === 'more',
            name = { last: v('last'), first: v('first') };
          if (!clean(name.last)) return setError('Escribí el apellido.');
          if (!s) {
            if (!addStudents(db, c.group, [name])) return setError('Ya hay alguien con ese nombre en el curso.');
            setError('');
            toast(`${casualName(name)} quedó en ${c.name}.`, true);
            if (more) {
              form.reset();
              (form.elements.namedItem('last') as HTMLInputElement).focus();
            } else close();
            return;
          }
          const group = v('group');
          saveStudent(db, s.id, { ...name, absences: +v('absences'), pending: v('pending').split(','), group });
          close();
          toast(
            group !== s.group
              ? `${s.first || s.last} pasó a ${groups.find(x => x.group === group)!.name}. Las notas que tenía quedan en ${c.name}.`
              : 'Datos guardados.',
            true,
          );
        }}
      >
        <label>
          Apellido
          <input name="last" required maxLength={50} autoComplete="off" autoFocus={!s} defaultValue={s?.last} />
        </label>
        <label>
          Nombre
          <input name="first" maxLength={50} autoComplete="off" defaultValue={s?.first} />
        </label>
        {s && (
          <>
            <label>
              Faltas antes de usar Recreo
              <input name="absences" type="number" min={0} defaultValue={s.absences} />
            </label>
            <label>
              Materias que debe, separadas por coma
              <input name="pending" autoComplete="off" defaultValue={s.pending.join(', ')} />
            </label>
            <label>
              Curso
              <select name="group" defaultValue={s.group}>
                {groups.map(x => (
                  <option key={x.group} value={x.group}>
                    {x.name}, {schoolOf(db, x).name}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {error && (
          <p className="note bad" role="alert">
            {error}
          </p>
        )}
        <div className="tools">
          <button className="btn pri">{s ? 'Guardar cambios' : 'Guardar'}</button>
          {s ? (
            <>
              <span className="spacer" />
              <button
                type="button"
                className="btn danger-line"
                onClick={() => {
                  leaveCourse(db, s.id, now);
                  close();
                  toast(`${casualName(s)} ya no aparece en el curso. Sus notas se conservan.`, true);
                }}
              >
                Dar de baja
              </button>
            </>
          ) : (
            <button className="btn" name="more">
              Guardar y agregar otro
            </button>
          )}
        </div>
      </form>
    </>
  );
}

export function LeftList({ course: c }: { course: C }) {
  const db = useDb(),
    { show, toast } = useApp(),
    L = everyone(db, c.group).filter(s => s.left);
  if (!L.length) return null;
  return (
    <details className="left-list">
      <summary>
        {L.length} {L.length === 1 ? 'estudiante dado de baja' : 'estudiantes dados de baja'}
      </summary>
      {L.map(s => (
        <div key={s.id}>
          <span>
            {fullName(s)}
            <small> desde el {shortDate(s.left)}</small>
          </span>
          <button
            type="button"
            className="link"
            aria-label={`Reincorporar a ${casualName(s)}`}
            onClick={() => {
              rejoin(db, s.id);
              toast('Volvió al curso.', true);
            }}
          >
            Reincorporar
          </button>
          <button
            type="button"
            className="link"
            aria-label={`Eliminar a ${casualName(s)}`}
            onClick={() =>
              show(
                <Confirm
                  title={`¿Eliminar a ${casualName(s)}?`}
                  text="Se borran sus notas y observaciones. Podés deshacerlo enseguida."
                  button="Eliminar"
                  onYes={() => {
                    deleteStudent(db, s.id);
                    toast('Estudiante eliminado.', true);
                  }}
                />,
              )
            }
          >
            Eliminar
          </button>
        </div>
      ))}
    </details>
  );
}
