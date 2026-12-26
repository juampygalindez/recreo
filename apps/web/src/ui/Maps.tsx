import type { C, E, S } from '@recreo/core';
import { attendance, badge, courseName, coursesOf, fullName, hash, legend, PALETTE, students, THEME } from '@recreo/core';
import type { Ref } from 'react';
import { useApp, useDb } from '../lib/app.tsx';
import { Icon, tone } from './kit.tsx';
import { Stage, type StageHandle } from './Stage.tsx';

interface SchoolsProps {
  list: E[];
  handle?: Ref<StageHandle>;
  bubble?: { school: string; text: string } | null;
  onSchool?: ((id: string) => void) | undefined;
  onCourse(c: C): void;
}
export function SchoolMap({ list, handle, bubble, onSchool, onCourse }: SchoolsProps) {
  const db = useDb(),
    specs = list.map(s => {
      const L = coursesOf(db, s.id);
      return { id: s.id, colors: [...new Set(L.map(c => PALETTE[c.color].edge))], people: L.some(c => students(db, c).length > 0) };
    });
  return (
    <Stage
      kind="schools"
      items={list}
      signature={JSON.stringify(specs)}
      paint={w => w.showSchools(specs)}
      label="Tus escuelas"
      handle={handle}
      style={{ '--extra': Math.max(0, Math.ceil(list.length / 2) - 2) } as object}
      empty={<p className="here">Acá va tu primera escuela</p>}
    >
      {(s, at) => {
        const L = coursesOf(db, s.id);
        return (
          <div key={s.id} className="school-label" style={at}>
            {bubble?.school === s.id && <span className="bubble">{bubble.text}</span>}
            {onSchool && L.length ? (
              <button type="button" className="building" onClick={() => onSchool(s.id)}>
                <span className="sr">Entrar a {s.name}</span>
              </button>
            ) : (
              <span className="building" />
            )}
            <b className="sign">{s.name}</b>
            <div className="rooms">
              {L.map(c => {
                const empty = !students(db, c).length,
                  twin = L.some(x => x !== c && x.name === c.name);
                return (
                  <button
                    key={c.id}
                    type="button"
                    style={tone(c.color)}
                    onClick={() => onCourse(c)}
                    aria-label={courseName(c) + (empty ? ', cargar lista' : '')}
                  >
                    {c.name}
                    {twin && ` ${c.subject.slice(0, 3)}.`}
                    {empty && <Icon name="plus" />}
                  </button>
                );
              })}
              {!L.length && <small>sin cursos</small>}
            </div>
          </div>
        );
      }}
    </Stage>
  );
}

const STATE = { A: 'ausente', T: 'tarde' } as const,
  LEVEL = { n1: THEME.n1, n2: THEME.n2, n3: THEME.n3, n4: THEME.n4, none: '#ffffff', bad: '#ffffff' };
/** The class as little people. `marks` is an assessment id or 'avg'; without it, the stage shows attendance. */
export function ClassMap({
  course: c,
  date,
  marks,
  onPick,
  still,
}: {
  course: C;
  date: string;
  marks?: string;
  onPick(s: S): void;
  still?: boolean;
}) {
  const db = useDb(),
    { now } = useApp(),
    st = students(db, c),
    { fill, edge } = PALETTE[c.color],
    card = marks ? 50 : 34;
  const people = st.map((s, i) => {
    const b = marks ? badge(db, c, s.id, marks, now) : null,
      state = marks ? '' : (attendance(db, c.id, date, s.id) ?? '');
    return {
      id: s.id,
      state,
      badge: b,
      shirt: b ? LEVEL[b.level] : [edge, fill, '#ffffff', edge, fill][Math.floor(hash(i, s.last.length) * 5)]!,
    } as const;
  });
  const specs = people.map(({ id, shirt, state }) => ({ id, shirt, state }));
  return (
    <Stage
      kind="class"
      items={st}
      signature={c.id + JSON.stringify(specs)}
      paint={w => w.showClass(`${c.id}-${marks ? 'm' : 'a'}`, specs, [fill, edge], card)}
      label={`Aula de ${courseName(c)}`}
      style={{ ...tone(c.color), '--rows': Math.ceil(st.length / 4) } as object}
    >
      {(s, at, small) => {
        const p = people.find(x => x.id === s.id)!,
          b = p.badge,
          cls = b ? (b.level === 'bad' ? 'bad' : b.level) : p.state === 'A' ? 'is-absent' : p.state === 'T' ? 'is-late' : '';
        const body = (
          <span className="card">
            {b?.text && <i>{b.text}</i>}
            <b>{s.first || s.last}</b>
            <small>{p.state ? STATE[p.state] : s.first ? s.last : ''}</small>
          </span>
        );
        const props = {
          className: `pupil ${cls} ${small ? 'mini' : ''}`,
          style: 'left' in at ? { ...at, height: `calc(var(--tall) + ${card}px)` } : at,
        };
        return still ? (
          <div key={s.id} {...props}>
            {body}
          </div>
        ) : (
          <button
            key={s.id}
            type="button"
            {...props}
            onClick={() => onPick(s)}
            aria-pressed={marks ? undefined : p.state !== ''}
            aria-label={`${fullName(s)}, ${b ? b.text || 'sin nota' : p.state ? STATE[p.state] : 'presente'}`}
          >
            {body}
          </button>
        );
      }}
    </Stage>
  );
}
export function Legend({ course, marks }: { course: C; marks: string }) {
  const db = useDb(),
    { now } = useApp();
  return (
    <ul className="legend">
      {legend(db, course, marks, now).map(r => (
        <li key={r.level}>
          <i className={r.level} />
          {r.text}: <b>{r.count}</b>
        </li>
      ))}
    </ul>
  );
}
