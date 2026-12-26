import { currentTerm, deleteAssessment, saveAssessment, schoolOf, shortDate } from '@recreo/core';
import { useState } from 'react';
import { useApp } from '../lib/app.tsx';
import { useRoute } from '../lib/router.tsx';

export function AssessmentForm({ course, id }: { course: string; id: string | null }) {
  const { db, now, close, toast } = useApp(),
    { query } = useRoute(),
    c = db.get('course', course)!,
    old = id ? db.get('assessment', id) : undefined;
  const term =
      old?.term ?? (query.get('periodo') ? Math.min(schoolOf(db, c).terms.length, +query.get('periodo')!) - 1 : currentTerm(db, c, now)),
    P = schoolOf(db, c).terms[term]!,
    [date, setDate] = useState(old ? old.date : now.today),
    out = !!date && (date < P.from || date > P.to);
  return (
    <>
      <h2 className="title">{old ? 'Editar evaluación' : 'Nueva evaluación'}</h2>
      <form
        onSubmit={e => {
          e.preventDefault();
          if (saveAssessment(db, id, { course, term, name: String(new FormData(e.currentTarget).get('name')), date })) {
            close();
            toast('Evaluación guardada.', true);
          }
        }}
      >
        <label>
          Nombre
          <input
            name="name"
            required
            maxLength={40}
            autoComplete="off"
            autoFocus={!old || !!old.date}
            defaultValue={old?.name}
            placeholder="Por ejemplo, TP Cuento"
          />
        </label>
        <label>
          Fecha
          <input type="date" required value={date} autoFocus={!!old && !old.date} onChange={e => setDate(e.target.value)} />
        </label>
        <p className={`note ${out ? 'bad' : ''}`} role="status">
          {out
            ? `Ojo: esa fecha queda fuera del ${P.name} (${shortDate(P.from)} al ${shortDate(P.to)}).`
            : `El ${P.name} va del ${shortDate(P.from)} al ${shortDate(P.to)}.`}
        </p>
        <div className="tools">
          <button className="btn pri">Guardar</button>
          {old && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                deleteAssessment(db, old.id);
                close();
                toast('Evaluación borrada con sus notas.', true);
              }}
            >
              Borrar evaluación
            </button>
          )}
        </div>
      </form>
    </>
  );
}
