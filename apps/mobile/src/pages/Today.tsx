import type { C, S } from '@recreo/core';
import {
  groupName,
  classesOn,
  closed,
  closesOn,
  courseName,
  coursesOf,
  currentTerm,
  cycleAttendance,
  focus,
  issues,
  lastTopic,
  minutes,
  plural,
  relative,
  reopenRoll,
  rollButton,
  rollCount,
  rollTaken,
  saveRoll,
  schoolOf,
  schools,
  setTopic,
  students,
  tasks,
  THEME,
  topicOf,
  turnAt,
  turnsOn,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { NoStudents } from '../forms/RosterForm.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Btn, Chips, H2, Head, Icon, Input, Link, Row, Segmented, Small, Swatch, T, tone } from '../ui/kit.tsx';
import { ClassMap, Legend, SchoolMap } from '../ui/Maps.tsx';
import type { StageHandle } from '../ui/Stage.tsx';

export const toRoom = (id: string, ver?: string, clase = '') => ({
  pathname: '/aula/[id]' as const,
  params: { id, clase, ...(ver ? { ver } : {}) },
});
export function Today() {
  const db = useDb(),
    { now, act } = useApp(),
    stage = useRef<StageHandle>(null),
    f = focus(db, now),
    day = classesOn(db, now.today),
    t = minutes(now.time),
    list = schools(db);
  const enter = async (c: C, turn?: number) => {
    if (!students(db, c).length) return act({ do: 'roster', course: c.id });
    await stage.current?.enter(c.school);
    router.navigate(toRoom(c.id, undefined, turn == null ? '' : String(turn)));
  };
  const sub = !list.length
    ? 'Agregá una escuela y sus cursos para empezar.'
    : !f
      ? 'Hoy no te queda ninguna clase. Tocá una escuela para entrar.'
      : f.when === 'work'
        ? `Lo que cierra primero: ${courseName(f.course)}, ${relative(closesOn(db, f.course, now), now.today)}.`
        : `${f.when === 'now' ? 'Ahora' : 'Hoy'} ${courseName(f.course)} en ${schoolOf(db, f.course).name}, de ${f.slot!.from} a ${f.slot!.to}.`;
  return (
    <Screen sea style={{ paddingBottom: 0 }}>
      <Head title="Tus escuelas" sub={sub}>
        {!list.length ? (
          <Btn kind="pri" big text="Ir a mis cursos" onPress={() => router.navigate('/cursos')} />
        ) : (
          f && <Btn kind="pri" big text={`Entrar a ${groupName(f.course)}`} onPress={() => void enter(f.course)} />
        )}
      </Head>
      <SchoolMap
        list={list}
        handle={stage}
        onCourse={c => void enter(c)}
        bubble={
          f && {
            school: f.course.school,
            text: `${f.when === 'now' ? 'Ahora' : f.when === 'next' ? 'Hoy' : 'Lo próximo'}: ${groupName(f.course)}`,
          }
        }
        onSchool={id => {
          const L = coursesOf(db, id),
            c =
              L.find(x => x.id === f?.course.id) ??
              L.find(x => day.some(k => k.course.id === x.id)) ??
              L.find(x => students(db, x).length) ??
              L[0];
          if (c) void enter(c);
        }}
      />
      {day.length > 0 && (
        <Strip label="Clases de hoy">
          {day.map(k => {
            const done = rollTaken(db, k.course.id, now.today, k.turn);
            return (
              <Pressable
                key={k.course.id + k.from}
                accessibilityRole="button"
                accessibilityLabel={`${k.from}, ${courseName(k.course)}${done ? ', lista tomada' : ''}`}
                onPress={() => void enter(k.course, k.turn)}
                style={[s.door, { backgroundColor: tone(k.course.color).fill, borderColor: tone(k.course.color).edge }]}
              >
                <T w="700">{k.from}</T>
                <T>{groupName(k.course)}</T>
                {done ? (
                  <Icon name="check" size={18} />
                ) : (
                  minutes(k.to) < t && (
                    <T size={14} w="600">
                      sin lista
                    </T>
                  )
                )}
              </Pressable>
            );
          })}
        </Strip>
      )}
      <Tasks />
    </Screen>
  );
}
const Strip = ({ children, label }: { children: ReactNode; label: string }) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    accessibilityLabel={label}
    style={{ marginHorizontal: -16, flexGrow: 0 }}
    contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
  >
    {children}
  </ScrollView>
);
function Tasks() {
  const db = useDb(),
    { now, act } = useApp(),
    [all, setAll] = useState(false),
    L = tasks(db, now);
  return (
    <View style={s.tasks}>
      <H2>Para hoy</H2>
      {L.slice(0, all ? undefined : 6).map(x => (
        <Row key={x.id} style={s.task}>
          <Swatch color={x.course?.color} />
          <View style={{ flex: 1 }}>
            <T w="600">{x.title}</T>
            <Small>{x.detail}</Small>
          </View>
          <Btn
            text={x.button}
            accessibilityLabel={`${x.button}: ${x.title}`}
            onPress={() => act(x.action)}
            style={{ paddingHorizontal: 12, maxWidth: 130 }}
          />
        </Row>
      ))}
      {!L.length && <T>No queda nada pendiente. A disfrutar el recreo.</T>}
      {L.length > 6 && !all && <Link text={`Ver ${L.length - 6} más`} onPress={() => setAll(true)} />}
    </View>
  );
}
/** The class being looked at: the one asked for, or the one of the moment. */
export function useTurn(c: C, asked?: string) {
  const db = useDb(),
    { now } = useApp();
  return asked && turnsOn(db, c.id, now.today)[+asked] ? +asked : turnAt(db, c.id, now);
}
/** Only for a course with several classes today: each one has its own roll. */
export function Turns({ course: c, turn }: { course: C; turn: number }) {
  const db = useDb(),
    { now } = useApp(),
    L = turnsOn(db, c.id, now.today);
  if (L.length < 2) return null;
  return (
    <Chips
      label="Qué clase de hoy"
      value={String(turn)}
      items={L.map(k => ({ id: String(k.turn), text: `Clase de ${k.from}${rollTaken(db, c.id, now.today, k.turn) ? ' ✓' : ''}` }))}
      onPick={clase => router.setParams({ clase })}
    />
  );
}
export function RollAction({ course: c, turn }: { course: C; turn: number }) {
  const db = useDb(),
    { now, toast } = useApp(),
    n = rollCount(db, c, now.today, turn);
  if (!n.total) return null;
  return rollTaken(db, c.id, now.today, turn) ? (
    <View style={s.done}>
      <Icon name="check" color={THEME.green} />
      <T w="600" style={{ flex: 1 }}>
        Lista tomada: {plural(n.present, 'presente', 'presentes')}
      </T>
      <Link text="Cambiar" onPress={() => reopenRoll(db, c.id, now.today, turn)} />
    </View>
  ) : (
    <Btn
      kind="pri"
      big
      text={rollButton(n)}
      onPress={() => {
        saveRoll(db, c.id, now.today, turn);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        toast(`Lista de ${groupName(c)} guardada.`, true);
      }}
    />
  );
}
/** One touch: absent. Another: late. Touching after saving opens the list again. */
export function useRollTap(c: C, turn: number) {
  const db = useDb(),
    { now } = useApp();
  return (p: S) => {
    void Haptics.selectionAsync();
    if (rollTaken(db, c.id, now.today, turn)) reopenRoll(db, c.id, now.today, turn);
    cycleAttendance(db, c.id, now.today, p.id, turn);
  };
}
export function Room({ course: c, ver, clase }: { course: C; ver: string | undefined; clase: string | undefined }) {
  const db = useDb(),
    { now, act } = useApp(),
    id = c.id,
    f = focus(db, now),
    marks = ver ? ver === 'notas' : f?.when === 'work' && f.course.id === id,
    turn = useTurn(c, clase),
    tap = useRollTap(c, turn);
  const school = schoolOf(db, c),
    n = students(db, c).length,
    term = currentTerm(db, c, now),
    missing = issues(db, c, term, now).find(i => i.kind === 'missing'),
    shown = missing?.of ?? 'avg',
    closes = `${school.name} cierra ${relative(closesOn(db, c, now), now.today)}.`;
  const slot = turnsOn(db, id, now.today)[turn],
    t = minutes(now.time),
    when = !slot
      ? ''
      : t < minutes(slot.from)
        ? `Empieza a las ${slot.from}. `
        : t < minutes(slot.to)
          ? `Ahora, hasta las ${slot.to}. `
          : `Fue de ${slot.from} a ${slot.to}. `;
  return (
    <Screen sea back>
      <Head
        title={courseName(c)}
        swatch={c.color}
        sub={marks ? (missing ? `${missing.text} ${closes}` : closes) : `${when}${slot?.room ? `${slot.room}, ` : ''}${school.name}.`}
      >
        {marks ? (
          <Btn
            kind="pri"
            big
            text={missing ? `Cargar ${plural(missing.count!, 'nota', 'notas')}` : 'Revisar notas'}
            onPress={() => act(missing ? missing.action : { do: 'course', course: id, tab: 'notas' })}
          />
        ) : (
          <RollAction course={c} turn={turn} />
        )}
      </Head>
      {!n ? (
        <NoStudents course={c} />
      ) : (
        <>
          <Row>
            <Segmented
              label="Qué ver en el aula"
              value={marks ? 'notas' : 'lista'}
              options={[
                ['lista', 'Asistencia'],
                ['notas', 'Notas'],
              ]}
              onPick={v => router.setParams({ ver: v })}
            />
          </Row>
          {!marks && <Turns course={c} turn={turn} />}
          <T size={16}>
            {marks
              ? missing
                ? 'Quien está de blanco no tiene nota. Tocalo para cargarla.'
                : 'El color de la ropa muestra el promedio.'
              : rollTaken(db, id, now.today, turn)
                ? 'La lista quedó guardada.'
                : 'Tocá solo a quien falta. Otro toque: llegó tarde.'}
          </T>
          {marks ? (
            <>
              <ClassMap
                course={c}
                date={now.today}
                marks={shown}
                onPick={p =>
                  act(
                    missing && !closed(db, id, term) && !db.get('mark', `${shown}:${p.id}`)
                      ? { do: 'mark', course: id, of: shown, student: p.id }
                      : { do: 'student', student: p.id, course: id },
                  )
                }
              />
              <Legend course={c} marks={shown} />
            </>
          ) : (
            <>
              <ClassMap course={c} date={now.today} turn={turn} onPick={tap} />
              <Topic key={id + now.today} course={c} />
            </>
          )}
        </>
      )}
      <Strip label="Cambiar de aula">
        {coursesOf(db, c.school).map(x => {
          const on = x.id === id;
          return (
            <Pressable
              key={x.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => router.setParams({ id: x.id, ver: ver ?? '', clase: '' })}
              style={[
                s.door,
                { backgroundColor: tone(x.color).fill, borderColor: on ? THEME.ink : tone(x.color).edge, borderWidth: on ? 3 : 1.5 },
              ]}
            >
              <T w="700">{groupName(x)}</T>
              <T>{x.subject}</T>
            </Pressable>
          );
        })}
      </Strip>
    </Screen>
  );
}
function Topic({ course: c }: { course: C }) {
  const db = useDb(),
    { now, toast } = useApp(),
    saved = topicOf(db, c.id, now.today),
    last = lastTopic(db, c.id, now.today),
    [text, set] = useState(saved);
  useEffect(() => set(saved), [saved]);
  const save = () => {
    if (text.trim() === saved) return;
    setTopic(db, c.id, now.today, text);
    toast('Tema anotado en el libro.', true);
  };
  return (
    <View style={{ gap: 5 }}>
      <T w="600" size={16}>
        Tema de hoy
      </T>
      <Input
        value={text}
        onChangeText={set}
        onBlur={save}
        maxLength={200}
        returnKeyType="done"
        autoCapitalize="sentences"
        accessibilityLabel="Tema de hoy"
        placeholder={last ? `La clase pasada: ${last}` : 'Qué dieron en esta clase'}
      />
    </View>
  );
}
const s = StyleSheet.create({
  door: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1.5 },
  tasks: {
    backgroundColor: '#fff',
    marginHorizontal: -16,
    padding: 16,
    paddingBottom: 26,
    gap: 10,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    flexGrow: 1,
  },
  task: { borderBottomWidth: 1, borderColor: THEME.line, paddingBottom: 10 },
  done: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 14,
  },
});
