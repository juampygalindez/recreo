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
import { Pressable, View } from 'react-native';
import { courseUrl, useApp, useDb } from '../lib/app.tsx';
import { AddCourses, CourseForm } from '../forms/CourseForm.tsx';
import { FullImport } from '../forms/RosterForm.tsx';
import { SchoolForm } from '../forms/SchoolForm.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Btn, FirstStep, H2, Head, Icon, IconBtn, Link, Row, Small, T, tone, Tools } from '../ui/kit.tsx';

export function Courses() {
  const db = useDb(),
    { show } = useApp(),
    list = schools(db);
  return (
    <Screen>
      <Head
        title="Mis cursos"
        sub={
          list.length
            ? `${plural(list.length, 'escuela', 'escuelas')}, ${plural(courses(db).length, 'curso', 'cursos')}. Acá agregás, editás y das de baja.`
            : 'Empezá por una escuela.'
        }
      >
        <Tools>
          <Btn icon="upload" text="Todo por Excel" onPress={() => show(<FullImport />)} style={{ flexGrow: 1 }} />
          <Btn kind="pri" icon="plus" text="Escuela" onPress={() => show(<SchoolForm id={null} />)} style={{ flexGrow: 1 }} />
        </Tools>
      </Head>
      {list.map(s => (
        <School key={s.id} school={s} />
      ))}
      {!list.length && (
        <FirstStep
          title="Todavía no hay nada cargado"
          text="Agregá una escuela a mano, o traé escuelas, cursos y estudiantes juntos en un Excel."
        />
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
    <View style={{ gap: 10, borderTopWidth: 1, borderColor: THEME.line, paddingTop: 16 }}>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <H2>{s.name}</H2>
          <Small>
            {s.place && `${s.place}. `}Escala {s.min} a {s.max}, aprueba con {fmt(s.pass)}. El {P.name}{' '}
            {P.to < now.today ? 'cerró' : 'cierra'} el {shortDate(P.to)}.
          </Small>
        </View>
        <IconBtn icon="pencil" label={`Editar ${s.name}`} onPress={() => show(<SchoolForm id={s.id} />)} />
      </Row>
      {coursesOf(db, s.id).map(c => (
        <CourseRow key={c.id} course={c} />
      ))}
      <Btn kind="soft" icon="plus" text="Agregar cursos" onPress={() => show(<AddCourses school={s} />)} />
    </View>
  );
}
function CourseRow({ course: c }: { course: C }) {
  const db = useDb(),
    { show, act, now } = useApp(),
    n = students(db, c).length,
    todo = pendingWork(db, c, now),
    done = closed(db, c.id, currentTerm(db, c, now)),
    k = tone(c.color),
    edit = () => show(<CourseForm id={c.id} />);
  return (
    <View>
      <Row style={{ gap: 4 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${courseName(c)}${done ? ', notas confirmadas' : todo ? `, ${todo} por completar` : ''}`}
          onPress={() => router.navigate(courseUrl(c.id))}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: 58,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            paddingHorizontal: 14,
            borderRadius: 8,
            backgroundColor: k.fill,
            borderWidth: pressed ? 3 : 1.5,
            borderColor: k.edge,
          })}
        >
          <T size={19} w="700">
            {groupName(c)}
          </T>
          <T style={{ flex: 1 }} numberOfLines={2}>
            {c.subject}
          </T>
          {done ? (
            <Icon name="check" />
          ) : (
            todo > 0 && (
              <T
                size={14}
                w="700"
                color="#fff"
                style={{ backgroundColor: THEME.ink, borderRadius: 11, minWidth: 22, paddingHorizontal: 6, overflow: 'hidden' }}
                center
              >
                {todo}
              </T>
            )
          )}
        </Pressable>
        <IconBtn icon="pencil" label={`Editar ${courseName(c)}`} onPress={edit} />
      </Row>
      <Row style={{ gap: 16, flexWrap: 'wrap', rowGap: 0 }}>
        {n ? (
          <Link text={plural(n, 'estudiante', 'estudiantes')} onPress={() => router.navigate(courseUrl(c.id, 'gente'))} />
        ) : (
          <Btn kind="warn" text="Cargar lista" onPress={() => act({ do: 'roster', course: c.id })} style={{ marginTop: 6 }} />
        )}
        {c.slots.length ? (
          <Small>{c.slots.map(x => `${weekdayShort(x.day)} ${x.from}`).join(', ')}</Small>
        ) : (
          <Link text="Poner horario" onPress={edit} />
        )}
      </Row>
    </View>
  );
}
