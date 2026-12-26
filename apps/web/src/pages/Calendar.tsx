import type { CalendarItem } from '@recreo/core';
import { addMonths, calendar, monthDays, monthName, relative, setReminderDone, shortDate, weekday, weekdayShort } from '@recreo/core';
import { useState } from 'react';
import { useApp, useDb } from '../lib/app.tsx';
import { REMIND, ReminderForm } from '../forms/ReminderForm.tsx';
import { SchoolForm } from '../forms/SchoolForm.tsx';
import { Head, Icon, tone } from '../ui/kit.tsx';

export function Calendar() {
  const db = useDb(),
    { now, show } = useApp(),
    [month, setMonth] = useState(now.today.slice(0, 7)),
    all = calendar(db),
    days = new Map<string, CalendarItem[]>();
  for (const i of all) if (i.date.startsWith(month)) days.set(i.date, [...(days.get(i.date) ?? []), i]);
  const start = (weekday(`${month}-01`) + 6) % 7,
    n = monthDays(month),
    next = all.filter(i => i.kind !== 'assessment' && i.date >= now.today).slice(0, 40),
    add = (date: string) => show(<ReminderForm id={null} date={date} />);
  return (
    <div className="page calendar">
      <Head title="Calendario" sub="Cierres, evaluaciones y recordatorios de todas tus escuelas.">
        <button type="button" className="btn pri" onClick={() => add(now.today)}>
          <Icon name="plus" />
          Recordatorio
        </button>
      </Head>
      <div className="two">
        <section aria-label="Mes">
          <div className="month-nav">
            <button type="button" className="icon-btn" aria-label="Mes anterior" onClick={() => setMonth(addMonths(month, -1))}>
              <Icon name="left" />
            </button>
            <h2 aria-live="polite">{monthName(month)}</h2>
            <button type="button" className="icon-btn" aria-label="Mes siguiente" onClick={() => setMonth(addMonths(month, 1))}>
              <Icon name="right" />
            </button>
          </div>
          <div className="month">
            {['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map(d => (
              <span key={d} className="dn">
                {d}
              </span>
            ))}
            {Array.from({ length: start }, (_, i) => (
              <span key={`a${i}`} />
            ))}
            {Array.from({ length: n }, (_, i) => {
              const date = `${month}-${String(i + 1).padStart(2, '0')}`,
                L = days.get(date) ?? [];
              return (
                <button
                  key={date}
                  type="button"
                  className={`${date === now.today ? 'is-today' : ''} ${(start + i) % 7 > 4 ? 'weekend' : ''}`}
                  onClick={() => add(date)}
                  aria-label={`${shortDate(date)}: ${L.map(x => x.title).join(', ') || 'sin nada'}. Agregar recordatorio`}
                >
                  <b>{i + 1}</b>
                  {L.map(x => (
                    <span
                      key={x.id}
                      className={`event ${x.kind === 'close' ? 'closing' : ''} ${x.done ? 'is-done' : ''}`}
                      style={x.course ? tone(db.get('course', x.course)?.color) : undefined}
                    >
                      {x.kind === 'close' ? `Cierre ${db.get('school', x.school!)?.name}` : x.title}
                    </span>
                  ))}
                </button>
              );
            })}
            {Array.from({ length: (7 - ((start + n) % 7)) % 7 }, (_, i) => (
              <span key={`z${i}`} />
            ))}
          </div>
        </section>
        <aside>
          <h2>Lo que viene</h2>
          {next.length ? (
            <ul className="upcoming">
              {next.map(i => (
                <Upcoming key={i.id} item={i} />
              ))}
            </ul>
          ) : (
            <p className="empty">No hay nada agendado. Tocá un día para agregar un recordatorio.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
function Upcoming({ item: i }: { item: CalendarItem }) {
  const { db, now, show, toast } = useApp(),
    place = i.school ? db.get('school', i.school)?.name : i.course ? db.get('course', i.course)?.name : '',
    close = i.kind === 'close';
  const remind = (n: number) => {
    db.tx(w => {
      if (close) {
        const s = db.get('school', i.school!)!,
          k = +i.id.split('.').at(-1)!;
        w.patch('school', s.id, { terms: s.terms.map((t, x) => (x === k ? { ...t, remind: n } : t)) });
      } else w.patch('reminder', i.id, { remind: n });
    });
    toast('Aviso actualizado.', true);
  };
  return (
    <li className={i.done ? 'is-done' : ''}>
      {close ? (
        <span className="flag">
          <Icon name="calendar" />
        </span>
      ) : (
        <button
          type="button"
          className="tick"
          role="checkbox"
          aria-checked={!!i.done}
          aria-label={`Hecho: ${i.title}`}
          onClick={() => setReminderDone(db, i.id, !i.done)}
        >
          {i.done && <Icon name="check" />}
        </button>
      )}
      <div>
        <button
          type="button"
          className="edit-link"
          onClick={() => show(close ? <SchoolForm id={i.school!} /> : <ReminderForm id={i.id} date={i.date} />)}
          aria-label={`Editar: ${i.title}`}
        >
          <b>{i.title}</b>
        </button>
        <small>
          {weekdayShort(weekday(i.date))} {shortDate(i.date)}, {relative(i.date, now.today)}
          {place && `. ${place}`}
        </small>
      </div>
      <select value={i.remind} aria-label={`Cuándo avisar: ${i.title}`} onChange={e => remind(+e.target.value)}>
        {REMIND.map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </li>
  );
}
