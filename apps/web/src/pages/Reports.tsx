import type { DocKind } from '@recreo/core';
import {
  casualName,
  courseName,
  courses,
  currentTerm,
  DOCS,
  document as makeDoc,
  draftCourse,
  draftNotes,
  draftStudent,
  fmt,
  fullName,
  norm,
  students,
} from '@recreo/core';
import { useState } from 'react';
import { useApp, useDb } from '../lib/app.tsx';
import { docToExcel, docToPdf, textToPdf } from '../lib/files.ts';
import { go, useRoute } from '../lib/router.tsx';
import { NoStudents } from '../forms/RosterForm.tsx';
import { Head, Icon, Segmented, tone } from '../ui/kit.tsx';

export function DocButtons({ kind, course, term, main }: { kind: DocKind; course: string; term?: number; main?: boolean }) {
  const { db, now, toast } = useApp(),
    [busy, setBusy] = useState(false),
    title = DOCS.find(d => d.kind === kind)!.title;
  const save = async (as: 'xlsx' | 'pdf') => {
    const c = db.get('course', course)!,
      d = makeDoc(db, kind, c, term ?? currentTerm(db, c, now));
    setBusy(true);
    try {
      toast(`Descargaste ${await (as === 'pdf' ? docToPdf(d) : docToExcel(d))}.`);
    } catch {
      toast('No se descargó el archivo. Probá de nuevo.');
    }
    setBusy(false);
  };
  return (
    <>
      {(['xlsx', 'pdf'] as const).map(as => (
        <button
          key={as}
          type="button"
          className={`btn ${main ? 'pri' : ''}`}
          disabled={busy}
          onClick={() => void save(as)}
          aria-label={`${title} en ${as === 'pdf' ? 'PDF' : 'Excel'}`}
        >
          {main && <Icon name="download" />}
          {as === 'pdf' ? 'PDF' : 'Excel'}
        </button>
      ))}
    </>
  );
}
export function DocView({ kind, course, term }: { kind: DocKind; course: string; term?: number }) {
  const db = useDb(),
    { now } = useApp(),
    c = db.get('course', course);
  if (!c) return null;
  const d = makeDoc(db, kind, c, term ?? currentTerm(db, c, now));
  return (
    <>
      <h2 className="title">{d.title}</h2>
      <p>{d.subtitle}</p>
      <div className="tools">
        <DocButtons kind={kind} course={course} {...(term == null ? {} : { term })} main />
      </div>
      <div className="paper" tabIndex={0} role="region" aria-label={d.title}>
        <table>
          <thead>
            <tr>
              {d.head.map((h, i) => (
                <th key={i} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.rows.map((r, i) => (
              <tr key={i}>
                {r.map((x, k) => (
                  <td key={k}>{typeof x === 'number' ? fmt(x) : x}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function Reports() {
  const db = useDb(),
    { now, show, toast } = useApp(),
    { query } = useRoute(),
    all = courses(db),
    c = all.find(x => x.id === query.get('curso')) ?? all[0],
    st = c ? students(db, c) : [],
    student = st.find(s => s.id === query.get('estudiante')) ?? st[0],
    about = query.get('estudiante') ? 'student' : query.get('sobre') === 'notas' ? 'notes' : 'course';
  const [mine, setMine] = useState<{ of: string; text: string } | null>(null);
  if (!c)
    return (
      <div className="page">
        <Head title="Informes" />
        <p className="empty">Cuando agregues un curso vas a poder armar sus informes acá.</p>
      </div>
    );
  const of = `${c.id}/${about}/${about === 'student' ? student?.id : ''}`,
    text =
      mine?.of === of
        ? mine.text
        : about === 'notes'
          ? draftNotes(db, c)
          : about === 'student' && student
            ? draftStudent(db, c, student, now)
            : draftCourse(db, c, now),
    name = about === 'student' && student ? casualName(student) : courseName(c);
  const open = (course: string, a = about, s?: string) =>
    go(
      `/informes?curso=${course}${a === 'student' ? `&estudiante=${s ?? students(db, db.get('course', course)!)[0]?.id ?? ''}` : a === 'notes' ? '&sobre=notas' : ''}`,
      true,
    );
  return (
    <div className="page">
      <Head title="Informes" sub="Los datos ya están cargados: elegí el curso y salen armados." />
      <div className="chips course-chips" role="group" aria-label="Curso">
        {all.map(k => (
          <button key={k.id} type="button" className="chip" style={tone(k.color)} aria-pressed={k === c} onClick={() => open(k.id)}>
            {courseName(k)}
          </button>
        ))}
      </div>
      {!st.length ? (
        <NoStudents course={c} />
      ) : (
        <div className="two reports">
          <section>
            <h2>Redactar</h2>
            <div className="tools">
              <Segmented
                label="Tipo de texto"
                value={about}
                options={[
                  ['course', 'Del curso'],
                  ['student', 'De un estudiante'],
                  ['notes', 'Observaciones'],
                ]}
                onPick={a => open(c.id, a)}
              />
              {about === 'student' && (
                <select aria-label="Estudiante" value={student!.id} onChange={e => open(c.id, 'student', e.target.value)}>
                  {st.map(s => (
                    <option key={s.id} value={s.id}>
                      {fullName(s)}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <textarea id="draft" aria-label="Borrador del informe" value={text} onChange={e => setMine({ of, text: e.target.value })} />
            <div className="tools">
              <button
                type="button"
                className="btn pri"
                onClick={() =>
                  navigator.clipboard.writeText(text).then(
                    () => toast('Texto copiado.'),
                    () => toast('No se pudo copiar. Seleccioná el texto y copialo.'),
                  )
                }
              >
                Copiar texto
              </button>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  textToPdf(`informe-${norm(name).replace(/[^a-z0-9]+/g, '-')}`, 'Informe pedagógico', courseName(c), text).then(
                    n => toast(`Descargaste ${n}.`),
                    () => toast('No se descargó el archivo. Probá de nuevo.'),
                  )
                }
              >
                <Icon name="download" />
                PDF
              </button>
              {mine?.of === of && (
                <button type="button" className="link" onClick={() => setMine(null)}>
                  Volver al borrador original
                </button>
              )}
            </div>
            <p className="note">Es un borrador hecho con tus notas y observaciones. Leelo y ajustalo antes de entregarlo.</p>
          </section>
          <section className="docs">
            <h2>Descargar</h2>
            {DOCS.map(d => (
              <article key={d.kind}>
                <button type="button" className="doc" onClick={() => show(<DocView kind={d.kind} course={c.id} />, 'wide')}>
                  <b>{d.title}</b>
                  <small>{d.detail}</small>
                </button>
                <div>
                  <DocButtons kind={d.kind} course={c.id} />
                </div>
              </article>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
