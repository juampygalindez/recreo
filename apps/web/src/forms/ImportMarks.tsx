import type { S, SheetMatch } from '@recreo/core';
import { assessments, closeKey, importMarks, norm, parseMark, plural, readSheet, schoolOf, students } from '@recreo/core';
import { useState } from 'react';
import { useApp } from '../lib/app.tsx';
import { readSheetFile, SHEETS } from '../lib/files.ts';
import { Icon, Warn } from '../ui/kit.tsx';

export function ImportMarks({ course, term }: { course: string; term: number }) {
  const { db, now, close, toast } = useApp(),
    c = db.get('course', course)!,
    [found, setFound] = useState<(SheetMatch<S> & { file: string }) | null>(null),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const read = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setError('');
    try {
      const r = readSheet(await readSheetFile(f), students(db, c));
      if (r?.cols.length) setFound({ ...r, file: f.name });
      else setError('No encontramos nombres de este curso con notas al lado. Revisá que sea la planilla correcta.');
    } catch {
      setError('No pudimos leer ese archivo. Probá guardarlo como .xlsx o .csv.');
    }
    setBusy(false);
  };
  if (!found)
    return (
      <>
        <h2 className="title">Importar notas</h2>
        <p>Elegí tu planilla como la tengas. Buscamos solos la columna de nombres y las de notas.</p>
        {error && (
          <div role="alert">
            <Warn>{error}</Warn>
          </div>
        )}
        <label
          className="drop"
          aria-busy={busy}
          onDragOver={e => e.preventDefault()}
          onDrop={e => {
            e.preventDefault();
            void read(e.dataTransfer.files[0]);
          }}
        >
          <Icon name="upload" />
          <b>{busy ? 'Leyendo…' : 'Elegir archivo'}</b>
          <span>Excel o CSV. También podés arrastrarlo acá.</span>
          <input
            type="file"
            accept={SHEETS}
            onChange={e => {
              const f = e.target.files?.[0];
              e.target.value = '';
              void read(f);
            }}
          />
        </label>
      </>
    );
  const ok = found.rows.filter(r => r.student),
    no = found.rows.filter(r => !r.student),
    { min, max } = schoolOf(db, c),
    bad = found.cols.reduce((n, k) => n + ok.filter(r => parseMark(r.cells[k.c], min, max).kind === 'error').length, 0);
  const targets = [...assessments(db, course, term).map(a => ({ id: a.id, name: a.name })), { id: closeKey(course, term), name: 'Cierre' }];
  return (
    <>
      <h2 className="title">
        Reconocimos {ok.length} de {plural(found.rows.length, 'estudiante', 'estudiantes')}
      </h2>
      <p>{found.file}</p>
      {no.length > 0 && (
        <Warn>
          No {no.length === 1 ? 'está' : 'están'} en {c.name}:{' '}
          {no
            .slice(0, 4)
            .map(r => r.label)
            .join('; ')}
          {no.length > 4 && ` y ${no.length - 4} más`}. Se saltean.
        </Warn>
      )}
      {bad > 0 && <Warn>{plural(bad, 'nota está', 'notas están')} fuera de la escala. Se importan marcadas para que las corrijas.</Warn>}
      <form
        onSubmit={e => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            n = importMarks(
              db,
              c,
              term,
              found,
              found.cols.map((_, i) => String(f.get(`to${i}`))),
              now,
            );
          close();
          toast(`${plural(n, 'nota importada', 'notas importadas')}.`, true);
        }}
      >
        {found.cols.map((k, i) => (
          <label key={k.c}>
            «{k.name}» va en
            <select
              name={`to${i}`}
              defaultValue={targets.find(t => norm(t.name) === norm(k.name))?.id ?? (/^promedio/.test(norm(k.name)) ? 'skip' : 'new')}
            >
              <option value="new">Nueva evaluación: {k.name}</option>
              {targets.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
              <option value="skip">No importar</option>
            </select>
          </label>
        ))}
        <div className="tools">
          <button className="btn pri" autoFocus>
            Importar notas
          </button>
        </div>
      </form>
    </>
  );
}
