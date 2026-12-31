import type { ChangeLine, Store, Table } from '@recreo/core';
import { changes, courseName, courses, coursesFor, fullName, hhmm, isoDay, longDate, RESTRICTED } from '@recreo/core';
import { useState } from 'react';
import { View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { unlock, useUnlocked } from '../lib/lock.ts';
import { Big, Screen } from '../ui/Frame.tsx';
import { Block, Btn, Chips, FirstStep, Line, Link, Small, T, s as kit } from '../ui/kit.tsx';

const PAGE = 30;
/** Of a PPI only that it changed is said, and nobody is named. */
const sealed = (db: Store, l: ChangeLine) => RESTRICTED.includes(db.get('change', l.id)?.c as Table);

export function Changes() {
  const unlocked = useUnlocked();
  const db = useDb(),
    { now, demo, act } = useApp(),
    // The example is invented: there is nothing to protect
    open = demo || unlocked,
    [course, setCourse] = useState(''),
    [shown, setShown] = useState(PAGE),
    [said, setSaid] = useState(''),
    all = changes(db, open),
    list = courses(db),
    chosen = list.find(c => c.id === course);
  // An observation belongs to no course: it goes with every course of its student
  const found = chosen
      ? all.filter(l => (l.course ? l.course.id === chosen.id : l.student?.group === chosen.group && !sealed(db, l)))
      : all,
    days = new Map<string, ChangeLine[]>();
  for (const l of found.slice(0, shown)) {
    const day = isoDay(new Date(l.at));
    days.set(day, [...(days.get(day) ?? []), l]);
  }
  const rest = found.length - shown;
  return (
    <Screen back field={<Big sub="Lo que corregiste o borraste, y lo que decía antes.">Cambios</Big>}>
      {!all.length ? (
        <FirstStep
          title="Todavía no hay cambios"
          text="Cuando corrijas o borres una nota, una asistencia o una observación que ya estaba guardada, acá vas a ver qué decía, qué dice ahora y cuándo la cambiaste. Lo que corregís en los primeros diez minutos no se anota."
        />
      ) : (
        <>
          {list.length > 1 && (
            <Chips
              label="Filtrar por curso"
              items={[{ id: '', text: 'Todos' }, ...list.map(c => ({ id: c.id, text: courseName(c), color: c.color }))]}
              value={chosen?.id ?? ''}
              onPick={id => {
                setCourse(id);
                setShown(PAGE);
              }}
            />
          )}
          {!found.length && <T>En este curso no hay cambios.</T>}
          {[...days].map(([day, lines]) => (
            <Block key={day} title={day.slice(0, 4) === now.today.slice(0, 4) ? longDate(day) : `${longDate(day)} de ${day.slice(0, 4)}`}>
              {lines.map((l, i) => {
                const time = hhmm(new Date(l.at));
                if (sealed(db, l)) {
                  const what = l.what === 'PPI' ? 'Se cambió un PPI' : 'Se cambió el seguimiento de un PPI';
                  return (
                    <View key={l.id} accessible accessibilityLabel={`${what}, a las ${time}`} style={kit.line}>
                      {i > 0 && <View style={kit.hair} />}
                      <View style={{ flex: 1 }}>
                        <T w="600">{what}</T>
                        <Small>{time}</Small>
                      </View>
                    </View>
                  );
                }
                const who = l.student ? fullName(l.student) : l.course ? courseName(l.course) : 'Ya no está en tus cursos',
                  where = l.student && l.course ? ` · ${courseName(l.course)}` : '',
                  values = l.is ? `Decía ${l.was || 'nada'} y ahora dice ${l.is}` : `Se borró. Decía ${l.was || 'nada'}`,
                  body = (
                    <View style={{ flex: 1, gap: 2 }}>
                      <T w="600">{who}</T>
                      <Small>
                        {l.what}
                        {where} · {time}
                      </Small>
                      <T>{values}</T>
                    </View>
                  ),
                  label = `${who}. ${l.what}${where}. ${values}. A las ${time}`;
                return l.student ? (
                  <Line
                    key={l.id}
                    top={i > 0}
                    label={`${label}. Abrir la ficha`}
                    onPress={() => {
                      const s = l.student!,
                        c = l.course?.id ?? coursesFor(db, s)[0]?.id;
                      if (c) act({ do: 'student', student: s.id, course: c });
                    }}
                  >
                    {body}
                  </Line>
                ) : (
                  <View key={l.id} accessible accessibilityLabel={label} style={kit.line}>
                    {i > 0 && <View style={kit.hair} />}
                    {body}
                  </View>
                );
              })}
            </Block>
          ))}
          {rest > 0 && <Btn kind="soft" text={`Ver ${Math.min(PAGE, rest)} cambios más`} onPress={() => setShown(shown + PAGE)} />}
        </>
      )}
      {/* The same for everyone, whether or not there is a PPI */}
      {!open && (
        <View>
          <Link
            icon="lock"
            text="Ver también los cambios en PPI"
            onPress={() => {
              setSaid('');
              void unlock().then(r => {
                if (r === 'no-lock') setSaid('Para verlo, poné un bloqueo de pantalla en el teléfono: huella, cara o PIN.');
                if (r === 'refused') setSaid('No se abrió. Probá de nuevo.');
              });
            }}
          />
          {!!said && <Small accessibilityLiveRegion="polite">{said}</Small>}
        </View>
      )}
    </Screen>
  );
}
