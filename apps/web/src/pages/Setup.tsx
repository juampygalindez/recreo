import type { C } from '@recreo/core';
import {
  addSchool,
  courseName,
  courses,
  coursesOf,
  deleteCourse,
  deleteSchool,
  parseCourses,
  plural,
  schoolOf,
  schools,
  students,
} from '@recreo/core';
import { useEffect, useRef, useState } from 'react';
import { useApp, useDb } from '../lib/app.tsx';
import { A, go } from '../lib/router.tsx';
import { startDemo } from '../lib/session.ts';
import { CourseLine, Slots } from '../forms/CourseForm.tsx';
import { FullImport } from '../forms/RosterForm.tsx';
import { Icon, Swatch } from '../ui/kit.tsx';
import { SchoolMap } from '../ui/Maps.tsx';

const STEPS = ['Escuelas', 'Cursos', 'Listas', 'Horarios'];
const Token = ({ text, onRemove }: { text: string; onRemove(): void }) => (
  <span className="token">
    {text}
    <button type="button" onClick={onRemove} aria-label={`Quitar ${text}`}>
      <Icon name="close" />
    </button>
  </span>
);
/** The first day: four short steps, all of them skippable, beside the place that is being built. */
export function Setup() {
  const db = useDb(),
    { now, show, act, toast, user } = useApp(),
    step = Math.min(3, Number(db.meta.step ?? 0)),
    body = useRef<HTMLDivElement>(null),
    [name, setName] = useState(''),
    S = schools(db),
    L = courses(db),
    ready = L.filter(c => students(db, c).length).length;
  const move = (n: number) => {
    if (n > 3) {
      db.setMeta({ setup: 'done' });
      return go('/', true);
    }
    db.setMeta({ setup: 'open', step: String(n) });
  };
  /** Whatever was typed counts, even if "Agregar" was never touched. */
  const next = () => {
    const typed = [...(body.current?.querySelectorAll<HTMLInputElement>('.inline-form input') ?? [])],
      unclear = step === 1 && typed.some(i => parseCourses(i.value).some(c => !c.ok || !c.subject));
    if (step < 2) typed.forEach(i => i.form!.requestSubmit());
    if (unclear) return;
    if (step === 0 ? !schools(db).length : step === 1 && !courses(db).length) {
      typed[0]?.focus();
      return toast(step ? 'Agregá al menos un curso, como 3B Lengua.' : 'Escribí el nombre de una escuela para seguir.');
    }
    move(step + 1);
  };
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    body.current?.scrollTo(0, 0);
    (body.current?.querySelector<HTMLElement>('input') ?? body.current)?.focus();
  }, [step]);
  const later = (step === 2 && ready < L.length) || (step === 3 && !L.some(c => c.slots.length));
  return (
    <main className="setup">
      <section className="setup-panel">
        <header>
          <span className="brand">Recreo</span>
          <ol>
            {STEPS.map((t, i) => (
              <li key={t} className={i === step ? 'on' : i < step ? 'past' : ''} aria-current={i === step ? 'step' : undefined}>
                {t}
              </li>
            ))}
          </ol>
        </header>
        <div className="setup-body" ref={body} tabIndex={-1}>
          {step === 0 && (
            <>
              <h1>¿En qué escuelas das clases?</h1>
              <p>Vamos a armar tu lugar: escuelas, cursos y estudiantes. Se hace una sola vez y podés frenar cuando quieras.</p>
              <form
                className="inline-form"
                autoComplete="off"
                onSubmit={e => {
                  e.preventDefault();
                  if (addSchool(db, name, now)) {
                    if (db.meta.setup !== 'open') db.setMeta({ setup: 'open' });
                    setName('');
                  }
                }}
              >
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  maxLength={60}
                  aria-label="Nombre de la escuela"
                  placeholder="Nombre de la escuela"
                  autoFocus
                />
                <button className="btn">Agregar</button>
              </form>
              {S.length > 0 && (
                <div className="tokens">
                  {S.map(s => (
                    <Token
                      key={s.id}
                      text={s.name}
                      onRemove={() => {
                        deleteSchool(db, s.id);
                        toast('Escuela eliminada.', true);
                      }}
                    />
                  ))}
                </div>
              )}
              <div className="others">
                <p>
                  <b>¿Tenés todo en un Excel?</b> Traé escuelas, cursos y estudiantes juntos.
                </p>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    db.setMeta({ setup: 'open' });
                    show(<FullImport />);
                  }}
                >
                  <Icon name="upload" />
                  Cargar todo junto
                </button>
                {!S.length && (
                  <>
                    <p>
                      <b>¿Solo querés mirar?</b> Entrá a un ejemplo con datos inventados.
                    </p>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => {
                        startDemo();
                        go('/', true);
                      }}
                    >
                      Ver un ejemplo
                    </button>
                  </>
                )}
                {!user && (
                  <>
                    <p>
                      <b>¿Ya usás Recreo?</b> Entrá y traemos todo a este equipo.
                    </p>
                    <A className="btn" href="/cuenta">
                      Entrar
                    </A>
                  </>
                )}
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <h1>¿Qué cursos tenés?</h1>
              <p>Escribilos de corrido, como te salga. Si la materia es la misma, ponela una vez al final: «3B, 3C y 4A Matemática».</p>
              {S.map(s => (
                <section key={s.id} className="setup-list">
                  <h2>{s.name}</h2>
                  <CourseLine school={s} />
                  <div className="tokens">
                    {coursesOf(db, s.id).map(c => (
                      <Token
                        key={c.id}
                        text={courseName(c)}
                        onRemove={() => {
                          deleteCourse(db, c.id);
                          toast('Curso eliminado.', true);
                        }}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </>
          )}
          {step === 2 && (
            <>
              <h1>Cargá las listas</h1>
              <p>
                Subí un Excel o pegá los nombres. {ready ? `Van ${ready} de ${L.length}.` : 'Si ahora no las tenés a mano, seguí igual.'}
              </p>
              <div className="setup-list">
                {L.map(c => (
                  <ListRow key={c.id} course={c} onLoad={() => act({ do: 'roster', course: c.id })} />
                ))}
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <h1>¿Cuándo los tenés?</h1>
              <p>Con esto Recreo se abre directo en la clase que estás dando. Tocá los días y ajustá la hora.</p>
              {L.map(c => (
                <section key={c.id} className="setup-list">
                  <h2>
                    <Swatch color={c.color} />
                    {courseName(c)}
                  </h2>
                  <Slots course={c.id} />
                </section>
              ))}
            </>
          )}
        </div>
        <footer>
          {step > 0 && (
            <button type="button" className="btn" onClick={() => move(step - 1)}>
              Atrás
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn pri" onClick={next}>
            {step === 3 ? (later ? 'Entrar y hacerlo después' : 'Entrar a Recreo') : later ? 'Seguir, lo hago después' : 'Seguir'}
          </button>
        </footer>
      </section>
      <SchoolMap list={S} onCourse={c => act({ do: 'roster', course: c.id })} />
    </main>
  );
}
function ListRow({ course: c, onLoad }: { course: C; onLoad(): void }) {
  const db = useDb(),
    n = students(db, c).length;
  return (
    <div className="setup-row">
      <Swatch color={c.color} />
      <div>
        <b>{courseName(c)}</b>
        <small>{schoolOf(db, c).name}</small>
      </div>
      {n ? (
        <button type="button" className="link" onClick={onLoad}>
          <Icon name="check" />
          {plural(n, 'estudiante', 'estudiantes')}
        </button>
      ) : (
        <button type="button" className="btn" onClick={onLoad} aria-label={`Cargar lista de ${courseName(c)}`}>
          Cargar lista
        </button>
      )}
    </div>
  );
}
