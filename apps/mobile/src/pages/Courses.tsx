import type { C, E, Hit } from '@recreo/core';
import {
  casualName,
  closed,
  courseName,
  coursesOf,
  currentTerm,
  fmt,
  groupName,
  pendingWork,
  schools,
  searchAll,
  shortDate,
  students,
  weekdayShort,
} from '@recreo/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { toRoom, useApp, useDb } from '../lib/app.tsx';
import { AddCourses, CourseForm } from '../forms/CourseForm.tsx';
import { FullImport } from '../forms/RosterForm.tsx';
import { SchoolForm } from '../forms/SchoolForm.tsx';
import { Big, Screen } from '../ui/Frame.tsx';
import {
  Block,
  Btn,
  CourseTile,
  FirstStep,
  GUTTER,
  IconBtn,
  Input,
  Line,
  Link,
  RADIUS,
  s as kit,
  SIDE,
  Small,
  T,
  Tools,
} from '../ui/kit.tsx';
import { Face, SchoolDrawing } from '../ui/Maps.tsx';
import { Press } from '../ui/motion.tsx';
import { THEME } from '../ui/theme.ts';

/** Where is that student, or that course: typed, or found by the school it belongs to. */
export function Courses() {
  const db = useDb(),
    { show } = useApp(),
    [query, setQuery] = useState(''),
    list = schools(db),
    add = () => show(<SchoolForm id={null} />),
    excel = () => show(<FullImport />);
  if (!list.length)
    return (
      <Screen field={<Big sub="Empezá por una escuela.">Cursos</Big>}>
        <FirstStep
          title="Todavía no hay nada cargado"
          text="Agregá una escuela a mano, o traé escuelas, cursos y estudiantes juntos en un Excel."
        >
          <Btn kind="pri" icon="plus" text="Escuela" onPress={add} />
          <Btn icon="upload" text="Todo por Excel" onPress={excel} />
        </FirstStep>
      </Screen>
    );
  return (
    <Screen
      field={
        <>
          <Big>Cursos</Big>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Input
              style={{ flex: 1 }}
              value={query}
              onChangeText={setQuery}
              returnKeyType="search"
              accessibilityLabel="Buscar estudiante o curso"
              placeholder="Buscar estudiante o curso"
            />
            {!!query && <IconBtn icon="close" label="Borrar la búsqueda" color={THEME.paper} onPress={() => setQuery('')} />}
          </View>
        </>
      }
    >
      <Link
        icon="search"
        text="Buscar en lo registrado"
        onPress={() => router.navigate({ pathname: '/buscar', params: { q: query.trim() } })}
      />
      {query.trim() ? (
        <Results query={query} />
      ) : (
        <>
          {list.map(x => (
            <School key={x.id} school={x} list={list} />
          ))}
          <Tools>
            <Btn icon="plus" text="Escuela" onPress={add} style={{ flexGrow: 1 }} />
            <Btn icon="upload" text="Todo por Excel" onPress={excel} style={{ flexGrow: 1 }} />
          </Tools>
        </>
      )}
    </Screen>
  );
}
function Results({ query }: { query: string }) {
  const db = useDb(),
    { act } = useApp(),
    L: Hit[] = searchAll(db, query);
  if (!L.length) return <T color={THEME.ink2}>No hay estudiantes ni cursos con «{query.trim()}».</T>;
  return (
    <Block title="Resultados">
      {L.map(({ course: c, student: p }, i) =>
        p ? (
          <Line
            key={`${p.id}/${c.id}`}
            top={i > 0}
            label={`${casualName(p)}, ${courseName(c)}`}
            onPress={() => act({ do: 'student', student: p.id, course: c.id })}
          >
            <Face id={p.id} size={40} />
            <View style={{ flex: 1 }}>
              <T w="600">{casualName(p)}</T>
              <Small>{courseName(c)}</Small>
            </View>
          </Line>
        ) : (
          <Line key={c.id} top={i > 0} label={`Curso ${courseName(c)}`} onPress={() => router.navigate(toRoom(c.id))}>
            <CourseTile name={c.name} color={c.color} size={40} />
            <View style={{ flex: 1 }}>
              <T w="600">{groupName(c)}</T>
              <Small>{c.subject}</Small>
            </View>
          </Line>
        ),
      )}
    </Block>
  );
}
/** One school: its courses as cards of the pack, or as a list to change them. */
function School({ school: x, list }: { school: E; list: E[] }) {
  const db = useDb(),
    { show, now } = useApp(),
    [editing, setEditing] = useState(false),
    { width, fontScale } = useWindowDimensions(),
    per = fontScale < (width < 400 ? 1.15 : 1.4) ? 3 : 2,
    // From one line of the page to the other
    size = Math.min(per === 2 ? 160 : 112, Math.floor((width - GUTTER - SIDE - GAP * (per - 1)) / per)),
    L = coursesOf(db, x.id);
  let k = 0;
  x.terms.forEach((t, i) => {
    if (t.from <= now.today) k = i;
  });
  const term = x.terms[k]!;
  return (
    <View style={s.school}>
      <View style={s.head}>
        <SchoolDrawing list={list} id={x.id} width={72} />
        <View style={{ flex: 1 }}>
          <T w="700" accessibilityRole="header">
            {x.name}
          </T>
          {!!x.place && <Small>{x.place}</Small>}
        </View>
        <IconBtn icon="pencil" label={`Editar ${x.name}`} onPress={() => show(<SchoolForm id={x.id} />)} />
      </View>
      {editing ? (
        <>
          <Small>
            Escala {x.min} a {x.max}, aprueba con {fmt(x.pass)}. El {term.name} {term.to < now.today ? 'cerró' : 'cierra'} el{' '}
            {shortDate(term.to)}.
          </Small>
          <View style={kit.list}>
            {L.map((c, i) => (
              <EditLine key={c.id} course={c} top={i > 0} />
            ))}
          </View>
        </>
      ) : (
        !!L.length && (
          <View style={s.grid}>
            {L.map(c => (
              <Tile key={c.id} course={c} size={size} />
            ))}
          </View>
        )
      )}
      <View style={s.foot}>
        {(editing || !L.length) && <Link icon="plus" text="Agregar cursos" onPress={() => show(<AddCourses school={x} />)} />}
        {!!L.length && (
          <Link
            text={editing ? 'Listo' : 'Editar cursos'}
            accessibilityLabel={editing ? `Terminar de editar ${x.name}` : `Editar cursos de ${x.name}`}
            onPress={() => setEditing(!editing)}
          />
        )}
      </View>
    </View>
  );
}
function Tile({ course: c, size }: { course: C; size: number }) {
  const db = useDb(),
    { now } = useApp(),
    empty = !students(db, c).length,
    todo = closed(db, c.id, currentTerm(db, c, now)) ? 0 : pendingWork(db, c, now),
    word = empty ? 'Sin lista' : todo > 0 ? `${todo} por revisar` : '';
  return (
    <Press
      accessibilityLabel={`${courseName(c)}${word ? `, ${word.toLowerCase()}` : ''}`}
      onPress={() => router.navigate(toRoom(c.id))}
      give={0.94}
      tilt={(c.id.charCodeAt(c.id.length - 1) % 5) * 0.6 - 1.2}
      style={{ width: size, gap: 8, borderRadius: RADIUS }}
      down={{ opacity: 0.7 }}
    >
      <CourseTile name={c.name} color={c.color} size={size} />
      <View>
        <T narrow size={14} w="600" numberOfLines={2} maxFontSizeMultiplier={1.3}>
          {c.subject}
        </T>
        {!!word && (
          <Small numberOfLines={2} maxFontSizeMultiplier={1.3}>
            {word}
          </Small>
        )}
      </View>
    </Press>
  );
}
function EditLine({ course: c, top }: { course: C; top: boolean }) {
  const db = useDb(),
    { show, now } = useApp(),
    when = c.slots.map(x => `${weekdayShort(x.day).toLowerCase()} ${x.from.replace(/^0/, '')}`).join(', '),
    state = [
      when || 'Sin horario',
      !students(db, c).length && 'sin estudiantes',
      closed(db, c.id, currentTerm(db, c, now)) && 'notas confirmadas',
    ]
      .filter(Boolean)
      .join(', ');
  return (
    <Line top={top} label={`Editar ${courseName(c)}. ${state}`} onPress={() => show(<CourseForm id={c.id} />)}>
      <CourseTile name={c.name} color={c.color} size={36} />
      <View style={{ flex: 1 }}>
        <T w="600">{c.subject}</T>
        <Small>{state}</Small>
      </View>
    </Line>
  );
}
const GAP = 16;
const s = StyleSheet.create({
  school: { gap: 16 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 16, marginRight: -11 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 20 },
  foot: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 16 },
});
