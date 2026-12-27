import type { C, E } from '@recreo/core';
import {
  groupName,
  closed,
  courseName,
  courses,
  coursesOf,
  currentTerm,
  fmt,
  pendingWork,
  plural,
  schools,
  shortDate,
  students,
  THEME,
  weekdayShort,
} from '@recreo/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { courseUrl, useApp, useDb } from '../lib/app.tsx';
import { AddCourses, CourseForm } from '../forms/CourseForm.tsx';
import { FullImport } from '../forms/RosterForm.tsx';
import { SchoolForm } from '../forms/SchoolForm.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Btn, Card, FirstStep, H2, Head, IconBtn, Link, Row, Segmented, Small, Swatch, T, Tag, Tools } from '../ui/kit.tsx';
import { SchoolMap } from '../ui/Maps.tsx';
import { toRoom } from './Today.tsx';

export function Courses() {
  const db = useDb(),
    { show } = useApp(),
    [view, setView] = useState<'map' | 'list'>('map'),
    list = schools(db),
    add = () => show(<SchoolForm id={null} />),
    excel = () => show(<FullImport />);
  return (
    <Screen>
      <Head
        title="Mis cursos"
        sub={
          list.length
            ? `${plural(list.length, 'escuela', 'escuelas')}, ${plural(courses(db).length, 'curso', 'cursos')}.${view === 'list' ? ' Acá agregás, editás y das de baja.' : ''}`
            : 'Empezá por una escuela.'
        }
      />
      {!list.length ? (
        <FirstStep
          title="Todavía no hay nada cargado"
          text="Agregá una escuela a mano, o traé escuelas, cursos y estudiantes juntos en un Excel."
        >
          <Btn kind="pri" icon="plus" text="Escuela" onPress={add} />
          <Btn icon="upload" text="Todo por Excel" onPress={excel} />
        </FirstStep>
      ) : (
        <>
          <View style={{ flexDirection: 'row' }}>
            <Segmented<'map' | 'list'>
              label="Cómo ver tus cursos"
              value={view}
              options={[
                ['map', 'Mapa'],
                ['list', 'Lista'],
              ]}
              onPick={setView}
            />
          </View>
          {view === 'map' ? (
            <SchoolMap list={list} onSchool={id => show(<SchoolForm id={id} />)} onCourse={c => router.navigate(toRoom(c.id))} />
          ) : (
            <>
              {list.map(s => (
                <School key={s.id} school={s} />
              ))}
              <Tools>
                <Btn kind="pri" icon="plus" text="Escuela" onPress={add} style={{ flexGrow: 1 }} />
                <Btn icon="upload" text="Todo por Excel" onPress={excel} style={{ flexGrow: 1 }} />
              </Tools>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
function School({ school: s }: { school: E }) {
  const db = useDb(),
    { show, now } = useApp();
  let k = 0;
  s.terms.forEach((t, i) => {
    if (t.from <= now.today) k = i;
  });
  const P = s.terms[k]!;
  return (
    <Card>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <H2>{s.name}</H2>
          <Small>
            {s.place && `${s.place}. `}Escala {s.min} a {s.max}, aprueba con {fmt(s.pass)}. El {P.name}{' '}
            {P.to < now.today ? 'cerró' : 'cierra'} el {shortDate(P.to)}.
          </Small>
        </View>
        <IconBtn icon="pencil" label={`Editar ${s.name}`} onPress={() => show(<SchoolForm id={s.id} />)} />
      </Row>
      <View>
        {coursesOf(db, s.id).map(c => (
          <CourseRow key={c.id} course={c} />
        ))}
      </View>
      <Link icon="plus" text="Agregar cursos" onPress={() => show(<AddCourses school={s} />)} />
    </Card>
  );
}
function CourseRow({ course: c }: { course: C }) {
  const db = useDb(),
    { show, act, now } = useApp(),
    n = students(db, c).length,
    todo = pendingWork(db, c, now),
    done = closed(db, c.id, currentTerm(db, c, now)),
    when = c.slots.map(x => `${weekdayShort(x.day).toLowerCase()} ${x.from.replace(/^0/, '')}`).join(', '),
    edit = () => show(<CourseForm id={c.id} />);
  return (
    <View style={{ borderTopWidth: 1, borderColor: THEME.line, paddingTop: 10 }}>
      <Row style={{ gap: 4, alignItems: 'flex-start' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${courseName(c)}${done ? ', notas confirmadas' : todo ? `, ${todo} por completar` : ''}`}
          onPress={() => router.navigate(courseUrl(c.id))}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: 48,
            flexDirection: 'row',
            gap: 10,
            borderRadius: 8,
            backgroundColor: pressed ? THEME.sea2 : 'transparent',
          })}
        >
          <View style={{ height: 24, justifyContent: 'center' }}>
            <Swatch color={c.color} />
          </View>
          <View style={{ flex: 1 }}>
            <T size={17} w="700">
              {groupName(c)}
            </T>
            <T>{c.subject}</T>
            {!!when && <Small>{when}</Small>}
          </View>
        </Pressable>
        <IconBtn icon="pencil" label={`Editar ${courseName(c)}`} onPress={edit} />
      </Row>
      <Row style={{ paddingLeft: 22, flexWrap: 'wrap', columnGap: 16, rowGap: 0 }}>
        {n ? (
          <Link text={plural(n, 'estudiante', 'estudiantes')} onPress={() => router.navigate(courseUrl(c.id, 'gente'))} />
        ) : (
          <Btn kind="warn" text="Cargar lista" onPress={() => act({ do: 'roster', course: c.id })} style={{ marginTop: 6 }} />
        )}
        {!when && <Link text="Poner horario" onPress={edit} />}
        <View style={{ paddingVertical: 4, maxWidth: '100%' }}>
          {done ? (
            <Tag mood="good" icon="check" text="Notas confirmadas" />
          ) : (
            todo > 0 && <Tag mood="warn" icon="alert" text={`${todo} por completar`} />
          )}
        </View>
      </Row>
    </View>
  );
}
