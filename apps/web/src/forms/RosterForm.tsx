import type { C, Name, Plan, Review, RosterFile } from '@recreo/core';
import {
  addStudents,
  clean,
  courseName,
  courses,
  norm,
  planImport,
  plural,
  readRoster,
  reviewNames,
  runImport,
  students,
} from '@recreo/core';
import { useEffect, useState } from 'react';
import { useApp, useDb } from '../lib/app.tsx';
import { readSheetFile, SHEETS, shrinkPhoto, template } from '../lib/files.ts';
import { api } from '../lib/session.ts';
import { Icon, Warn } from '../ui/kit.tsx';
import { ClassMap } from '../ui/Maps.tsx';

const FILE_ERROR = 'No pudimos leer ese archivo. Probá guardarlo como .xlsx o .csv.';
function FileWay({
  icon,
  title,
  text,
  accept,
  onFile,
}: {
  icon: 'upload' | 'camera';
  title: string;
  text: string;
  accept: string;
  onFile(f: File): void;
}) {
  return (
    <label className="way">
      <Icon name={icon} />
      <b>{title}</b>
      <small>{text}</small>
      <input
        type="file"
        accept={accept}
        onChange={e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
    </label>
  );
}
const Template = ({ all = false }: { all?: boolean }) => {
  const { toast } = useApp();
  return (
    <button
      type="button"
      className="link"
      onClick={() =>
        template(all).then(
          n => toast(`Descargaste ${n}.`),
          () => toast('No se descargó la plantilla. Probá de nuevo.'),
        )
      }
    >
      Bajar la plantilla
    </button>
  );
};

type Step =
  | { at: 'start' }
  | { at: 'reading'; photo: string | null }
  | { at: 'review'; list: Review[]; known: number; photo: string | null }
  | { at: 'plan'; plan: Plan[] };
/** Loads the students of a course from a sheet, a photo or pasted text. Nothing is saved before the teacher has looked at it. */
export function RosterForm({ course }: { course: string }) {
  const { db, show, close, toast, photos } = useApp(),
    c = db.get('course', course)!,
    [step, setStep] = useState<Step>({ at: 'start' }),
    [error, setError] = useState(''),
    photo = step.at === 'review' || step.at === 'reading' ? step.photo : null;
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo);
    },
    [photo],
  );
  const review = (names: Name[], from: string | null = null) => {
    const r = reviewNames(db, c.group, names);
    if (!r.list.length) {
      setStep({ at: 'start' });
      return setError(
        r.known ? `Todos esos estudiantes ya están en ${c.name}.` : 'No encontramos nombres ahí. Probá con otro archivo, o pegá la lista.',
      );
    }
    setError('');
    setStep({ at: 'review', ...r, photo: from });
  };
  const got = (r: RosterFile) => (r.all ? setStep({ at: 'plan', plan: planImport(r.rows) }) : review(r.rows));
  const sheet = async (f: File) => {
    setStep({ at: 'reading', photo: null });
    try {
      got(readRoster(await readSheetFile(f)));
    } catch {
      setStep({ at: 'start' });
      setError(FILE_ERROR);
    }
  };
  const picture = async (f: File) => {
    const url = URL.createObjectURL(f);
    setStep({ at: 'reading', photo: url });
    try {
      const small = await shrinkPhoto(f);
      review(await api.readPhoto(small, 'image/jpeg'), url);
    } catch (e) {
      setStep({ at: 'start' });
      setError(e instanceof Error && e.message.length > 12 ? e.message : 'No pudimos abrir esa foto. Probá con otra.');
    }
  };
  if (step.at === 'plan') return <PlanReview plan={step.plan} />;
  if (step.at === 'reading')
    return (
      <>
        <h2 className="title" role="status">
          {step.photo ? 'Leyendo la foto…' : 'Leyendo el archivo…'}
        </h2>
        <p>Buscamos los nombres.{step.photo && ' Puede tardar unos segundos.'}</p>
        <div className="reading">{step.photo && <img src={step.photo} alt="La foto que elegiste" />}</div>
      </>
    );
  if (step.at === 'review')
    return (
      <ReviewList
        course={c}
        step={step}
        onBack={() => setStep({ at: 'start' })}
        onSave={L => {
          const n = addStudents(db, c.group, L);
          if (!n) return close();
          show(<Welcome course={course} />, 'wide');
          toast(`${plural(n, 'estudiante guardado', 'estudiantes guardados')}.`, true);
        }}
      />
    );
  return (
    <>
      <h2 className="title">Cargar estudiantes de {c.name}</h2>
      {error && (
        <div role="alert">
          <Warn>{error}</Warn>
        </div>
      )}
      <div className={`ways ${photos ? '' : 'single'}`}>
        {photos && (
          <FileWay
            icon="camera"
            title="Foto de la lista"
            text="Del registro, del parte o de la pantalla"
            accept="image/*"
            onFile={f => void picture(f)}
          />
        )}
        <FileWay
          icon="upload"
          title="Excel o plantilla"
          text="Como la tengas, reconocemos los nombres"
          accept={SHEETS}
          onFile={f => void sheet(f)}
        />
      </div>
      <form
        onSubmit={e => {
          e.preventDefault();
          got(readRoster(String(new FormData(e.currentTarget).get('list'))));
        }}
      >
        <label>
          O pegá la lista, un nombre por renglón
          <textarea id="paste" name="list" rows={5} placeholder={'Acosta, Lucía\nBenítez, Ana\nCabrera, Tomás'} />
        </label>
        <div className="tools">
          <button className="btn pri">Revisar lista</button>
          <span className="spacer" />
          <Template />
        </div>
      </form>
    </>
  );
}

function ReviewList({
  course: c,
  step,
  onBack,
  onSave,
}: {
  course: C;
  step: Extract<Step, { at: 'review' }>;
  onBack(): void;
  onSave(L: Name[]): void;
}) {
  const [list, setList] = useState(() => step.list.map((r, i) => ({ last: r.last, first: r.first, key: i }))),
    [next, setNext] = useState(step.list.length);
  const seen = new Set<string>(),
    odd = list.map(r => {
      const k = norm(`${r.last}, ${r.first}`),
        again = seen.has(k);
      seen.add(k);
      return again || !r.first.trim() || !r.last.trim();
    }),
    n = odd.filter(Boolean).length,
    real = list.filter(r => clean(r.last) || clean(r.first));
  const edit = (key: number, d: Partial<Name>) => setList(list.map(r => (r.key === key ? { ...r, ...d } : r)));
  return (
    <>
      <h2 className="title">Encontramos {plural(real.length, 'estudiante', 'estudiantes')}</h2>
      <p>
        Tocá un nombre para corregirlo.{step.known > 0 && ` ${plural(step.known, 'ya estaba y se saltea', 'ya estaban y se saltean')}.`}
      </p>
      {n > 0 && <Warn>{plural(n, 'renglón para revisar, marcado en amarillo', 'renglones para revisar, marcados en amarillo')}.</Warn>}
      <div className={`review-list ${step.photo ? 'with-photo' : ''}`}>
        {step.photo && <img src={step.photo} alt="La foto de la lista" />}
        <form
          id="review"
          onSubmit={e => {
            e.preventDefault();
            onSave(real);
          }}
        >
          <div className="review-row review-head">
            <span>Apellido</span>
            <span>Nombre</span>
            <button type="button" className="link" onClick={() => setList(list.map(r => ({ ...r, last: r.first, first: r.last })))}>
              Invertir
            </button>
          </div>
          {list.map((r, i) => (
            <div key={r.key} className={`review-row ${odd[i] ? 'odd' : ''}`}>
              <input
                value={r.last}
                maxLength={50}
                autoComplete="off"
                aria-label={`Apellido ${i + 1}`}
                onChange={e => edit(r.key, { last: e.target.value })}
              />
              <input
                value={r.first}
                maxLength={50}
                autoComplete="off"
                aria-label={`Nombre ${i + 1}`}
                placeholder="Falta el nombre"
                onChange={e => edit(r.key, { first: e.target.value })}
              />
              <button
                type="button"
                className="icon-btn"
                aria-label={`Quitar a ${r.last || 'este renglón'}`}
                onClick={() => setList(list.filter(x => x.key !== r.key))}
              >
                <Icon name="close" />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="link"
            onClick={() => {
              setList([...list, { last: '', first: '', key: next }]);
              setNext(next + 1);
            }}
          >
            Agregar un renglón
          </button>
        </form>
      </div>
      <div className="tools foot">
        <button className="btn pri" form="review" disabled={!real.length}>
          Guardar en {c.name}
        </button>
        <button type="button" className="btn" onClick={onBack}>
          Volver
        </button>
      </div>
    </>
  );
}

/** The course right after loading its list: there are its people. */
function Welcome({ course }: { course: string }) {
  const db = useDb(),
    { close, act, now } = useApp(),
    c = db.get('course', course);
  if (!c) return null;
  const next = courses(db).find(x => !students(db, x).length),
    twins = db.by('course', 'group', c.group).length > 1;
  return (
    <>
      <h2 className="title">{c.name} ya tiene a su gente</h2>
      <p>
        {plural(students(db, c).length, 'estudiante', 'estudiantes')}.{' '}
        {twins ? 'La lista sirve para todas tus materias en este curso.' : 'Desde acá tomás lista y cargás notas.'}
      </p>
      <div className="sea small">
        <ClassMap course={c} date={now.today} still onPick={() => {}} />
      </div>
      <div className="tools">
        {next && (
          <button type="button" className="btn pri" onClick={() => act({ do: 'roster', course: next.id })}>
            Cargar {courseName(next)}
          </button>
        )}
        <button type="button" className={`btn ${next ? '' : 'pri'}`} onClick={close}>
          Listo
        </button>
      </div>
    </>
  );
}
export function NoStudents({ course: c }: { course: C }) {
  const { act } = useApp();
  return (
    <div className="first-step">
      <h2>{c.name} todavía no tiene estudiantes</h2>
      <p>Cargá la lista una sola vez y sirve para la asistencia, las notas y los informes.</p>
      <button type="button" className="btn pri" onClick={() => act({ do: 'roster', course: c.id })}>
        <Icon name="upload" />
        Cargar la lista
      </button>
    </div>
  );
}

/** Schools, courses and students in one file. */
export function FullImport() {
  const [plan, setPlan] = useState<Plan[] | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  if (plan) return <PlanReview plan={plan} />;
  const read = async (f: File) => {
    setBusy(true);
    setError('');
    try {
      const r = readRoster(await readSheetFile(f));
      if (r.all) setPlan(planImport(r.rows));
      else setError('Faltan las columnas Escuela y Curso. Bajá la plantilla para ver cómo va.');
    } catch {
      setError(FILE_ERROR);
    }
    setBusy(false);
  };
  return (
    <>
      <h2 className="title">Cargar todo por Excel</h2>
      <p>Una fila por estudiante, con estas columnas: Escuela, Curso, Materia, Apellido, Nombre. Creamos lo que falte.</p>
      {error && (
        <div role="alert">
          <Warn>{error}</Warn>
        </div>
      )}
      <div className="ways single" aria-busy={busy}>
        <FileWay
          icon="upload"
          title={busy ? 'Leyendo…' : 'Elegir el Excel'}
          text="También sirve un .csv"
          accept={SHEETS}
          onFile={f => void read(f)}
        />
      </div>
      <div className="tools">
        <Template all />
      </div>
    </>
  );
}
function PlanReview({ plan }: { plan: Plan[] }) {
  const { db, now, close, toast } = useApp(),
    nc = plan.reduce((n, p) => n + p.courses.length, 0),
    ns = plan.reduce((n, p) => n + p.courses.reduce((m, c) => m + c.students.length, 0), 0);
  return (
    <>
      <h2 className="title">
        Encontramos {plural(plan.length, 'escuela', 'escuelas')}, {plural(nc, 'curso', 'cursos')} y{' '}
        {plural(ns, 'estudiante', 'estudiantes')}
      </h2>
      {plan.map(p => (
        <div key={p.name}>
          <h3>{p.name}</h3>
          <ul className="notes">
            {p.courses.map(c => (
              <li key={c.name + c.subject}>
                <span>
                  {c.name} {c.subject}
                </span>
                <b>{c.students.length}</b>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="tools">
        <button
          type="button"
          className="btn pri"
          autoFocus
          onClick={() => {
            const n = runImport(db, plan, now);
            close();
            toast(`Listo: ${plural(n, 'estudiante cargado', 'estudiantes cargados')}.`, true);
          }}
        >
          Cargar todo
        </button>
        <button type="button" className="btn" onClick={close}>
          Cancelar
        </button>
      </div>
    </>
  );
}
