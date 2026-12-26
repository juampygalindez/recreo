import { coursesOf, defaultTerms, deleteSchool, markCount, plural, saveSchool } from '@recreo/core';
import { useState } from 'react';
import { useApp } from '../lib/app.tsx';
import { Confirm } from '../ui/kit.tsx';

export function SchoolForm({ id }: { id: string | null }) {
  const { db, now, close, toast, show } = useApp(),
    old = id ? db.get('school', id) : undefined,
    [terms, setTerms] = useState(old?.terms ?? defaultTerms(2, now.today)),
    [error, setError] = useState('');
  const setTerm = (i: number, d: Partial<(typeof terms)[number]>) => setTerms(terms.map((t, k) => (k === i ? { ...t, ...d } : t)));
  const remove = () => {
    const L = coursesOf(db, id!),
      n = L.reduce((a, c) => a + markCount(db, c.id), 0);
    show(
      <Confirm
        title={`¿Eliminar ${old!.name}?`}
        button="Eliminar escuela"
        text={
          L.length
            ? `Se eliminan también ${plural(L.length, 'curso', 'cursos')}, sus estudiantes y ${plural(n, 'nota', 'notas')}. Podés deshacerlo enseguida.`
            : 'No tiene cursos cargados.'
        }
        onYes={() => {
          deleteSchool(db, id!);
          toast('Escuela eliminada.', true);
        }}
      />,
    );
  };
  return (
    <>
      <h2 className="title">{id ? 'Editar escuela' : 'Nueva escuela'}</h2>
      <form
        onSubmit={e => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            v = (k: string) => String(f.get(k) ?? ''),
            n = (k: string) => Number(v(k).replace(',', '.'));
          const bad = saveSchool(db, id, { name: v('name'), place: v('place'), min: n('min'), max: n('max'), pass: n('pass'), terms });
          if (bad) return setError(bad);
          close();
          toast('Escuela guardada.', true);
        }}
      >
        <label>
          Nombre
          <input name="name" required maxLength={60} autoFocus autoComplete="off" defaultValue={old?.name} />
        </label>
        <label>
          Barrio o localidad (opcional)
          <input name="place" maxLength={60} autoComplete="off" defaultValue={old?.place} />
        </label>
        <div className="thirds">
          <label>
            Nota mínima
            <input name="min" type="number" min={0} required defaultValue={old?.min ?? 1} />
          </label>
          <label>
            Nota máxima
            <input name="max" type="number" min={1} required defaultValue={old?.max ?? 10} />
          </label>
          <label>
            Aprueba con
            <input name="pass" type="number" step={0.5} min={0} required defaultValue={old?.pass ?? 7} />
          </label>
        </div>
        <label>
          El año se divide en
          <select
            value={terms.length}
            onChange={e => setTerms(+e.target.value === old?.terms.length ? old.terms : defaultTerms(+e.target.value, now.today))}
          >
            <option value={2}>2 cuatrimestres</option>
            <option value={3}>3 trimestres</option>
          </select>
        </label>
        <div className="terms">
          {terms.map((t, i) => (
            <fieldset key={i}>
              <legend>{t.name}</legend>
              <label>
                Empieza
                <input type="date" required value={t.from} onChange={e => setTerm(i, { from: e.target.value })} />
              </label>
              <label>
                Cierre de notas
                <input type="date" required value={t.to} onChange={e => setTerm(i, { to: e.target.value })} />
              </label>
            </fieldset>
          ))}
        </div>
        {error && (
          <p className="note bad" role="alert">
            {error}
          </p>
        )}
        <div className="tools">
          <button className="btn pri">Guardar escuela</button>
          {id && (
            <>
              <span className="spacer" />
              <button type="button" className="btn danger-line" onClick={remove}>
                Eliminar
              </button>
            </>
          )}
        </div>
      </form>
    </>
  );
}
