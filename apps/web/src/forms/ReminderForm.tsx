import { courseName, courses, deleteReminder, saveReminder } from '@recreo/core';
import { useApp } from '../lib/app.tsx';

export const REMIND = [
  [0, 'Avisar ese día'],
  [1, '1 día antes'],
  [3, '3 días antes'],
  [7, '1 semana antes'],
] as const;
export function ReminderForm({ id, date }: { id: string | null; date: string }) {
  const { db, close, toast } = useApp(),
    r = id ? db.get('reminder', id) : undefined;
  return (
    <>
      <h2 className="title">{r ? 'Editar recordatorio' : 'Nuevo recordatorio'}</h2>
      <form
        onSubmit={e => {
          e.preventDefault();
          const f = new FormData(e.currentTarget),
            course = String(f.get('course')),
            { id: _, course: __, ...old } = r ?? { id: '', course: '' };
          if (
            saveReminder(db, id, {
              ...old,
              title: String(f.get('title')),
              date: String(f.get('date')),
              remind: Number(f.get('remind')),
              ...(course ? { course } : {}),
            })
          ) {
            close();
            toast('Recordatorio guardado.', true);
          }
        }}
      >
        <label>
          Qué
          <input
            name="title"
            required
            maxLength={120}
            autoFocus
            autoComplete="off"
            defaultValue={r?.title}
            placeholder="Por ejemplo, llevar fotocopias"
          />
        </label>
        <label>
          Cuándo
          <input name="date" type="date" required defaultValue={r?.date ?? date} />
        </label>
        <label>
          De qué curso
          <select name="course" defaultValue={r?.course ?? ''}>
            <option value="">De ninguno en particular</option>
            {courses(db).map(c => (
              <option key={c.id} value={c.id}>
                {courseName(c)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Avisarme
          <select name="remind" defaultValue={r?.remind ?? 1}>
            {REMIND.map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <div className="tools">
          <button className="btn pri">Guardar recordatorio</button>
          {r && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                deleteReminder(db, r.id);
                close();
                toast('Recordatorio borrado.', true);
              }}
            >
              Borrar
            </button>
          )}
        </div>
      </form>
    </>
  );
}
