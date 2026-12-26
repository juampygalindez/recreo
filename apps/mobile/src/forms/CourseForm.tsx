import type { E, Slot } from '@recreo/core';
import {
  addCourses,
  clean,
  COLORS,
  courseName,
  deleteCourse,
  markCount,
  overlap,
  parseCourses,
  plural,
  saveCourse,
  setSlots,
  slotError,
  students,
  toggleDay,
  weekdayShort,
} from '@recreo/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { Bad, Btn, Confirm, Field, H2, Icon, Input, Row, T, TimeField, Title, tone, Tools } from '../ui/kit.tsx';

export function CourseForm({ id }: { id: string }) {
  const db = useDb(),
    { show, close, toast, act } = useApp(),
    c = db.get('course', id),
    [f, set] = useState({ name: c?.name ?? '', subject: c?.subject ?? '', color: c?.color ?? COLORS[0]! }),
    [error, setError] = useState('');
  if (!c) return null;
  const alone = db.by('course', 'group', c.group).length === 1;
  const save = () => {
    if (!saveCourse(db, id, f)) return setError('Escribí el curso y la materia.');
    close();
    toast('Curso guardado.', true);
  };
  const remove = () =>
    show(
      <Confirm
        title={`¿Eliminar ${courseName(c)}?`}
        button="Eliminar curso"
        text={`Se eliminan ${plural(markCount(db, id), 'nota', 'notas')}${alone ? ` y ${plural(students(db, c).length, 'estudiante', 'estudiantes')}` : '. Los estudiantes quedan, porque tenés otra materia en el curso'}. Podés deshacerlo enseguida.`}
        onYes={() => {
          router.navigate('/cursos');
          deleteCourse(db, id);
          toast('Curso eliminado.', true);
        }}
      />,
    );
  return (
    <>
      <Title>Editar curso</Title>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field label="Curso" value={f.name} onChangeText={name => set({ ...f, name })} maxLength={20} autoCapitalize="characters" />
        </View>
        <View style={{ flex: 2 }}>
          <Field label="Materia" value={f.subject} onChangeText={subject => set({ ...f, subject })} maxLength={50} />
        </View>
      </Row>
      <View accessibilityRole="radiogroup" accessibilityLabel="Color" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {COLORS.map(k => {
          const { fill, edge } = tone(k),
            on = k === f.color;
          return (
            <Pressable
              key={k}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={k}
              onPress={() => set({ ...f, color: k })}
              style={{
                width: 44,
                height: 44,
                borderRadius: 10,
                borderWidth: 6,
                borderColor: edge,
                backgroundColor: fill,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {on && <Icon name="check" />}
            </Pressable>
          );
        })}
      </View>
      <H2>Horario</H2>
      <Slots course={id} />
      {!!error && <Bad>{error}</Bad>}
      <Tools>
        <Btn kind="pri" text="Guardar curso" onPress={save} style={{ flexGrow: 1 }} />
        <Btn text="Cargar estudiantes" onPress={() => act({ do: 'roster', course: id })} style={{ flexGrow: 1 }} />
        <Btn kind="danger-line" text="Eliminar" onPress={remove} style={{ flexGrow: 1 }} />
      </Tools>
    </>
  );
}
/** Saves as it changes: there is no button to forget. */
export function Slots({ course }: { course: string }) {
  const db = useDb(),
    c = db.get('course', course);
  if (!c) return null;
  const change = (day: number, d: Partial<Slot>) =>
    setSlots(
      db,
      course,
      c.slots.map(s => (s.day === day ? { ...s, ...d } : s)),
    );
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 6 }} accessibilityLabel={`Días de ${courseName(c)}`}>
        {[1, 2, 3, 4, 5, 6].map(d => {
          const on = c.slots.some(s => s.day === d);
          return (
            <Pressable
              key={d}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={weekdayShort(d)}
              onPress={() => toggleDay(db, course, d)}
              style={{
                flex: 1,
                minHeight: 46,
                borderRadius: 8,
                borderWidth: 1.5,
                borderColor: '#15233b',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: on ? '#15233b' : '#fff',
              }}
            >
              <T size={15} w="600" color={on ? '#fff' : '#15233b'}>
                {weekdayShort(d)}
              </T>
            </Pressable>
          );
        })}
      </View>
      {c.slots.map(s => {
        const other = overlap(db, course, s),
          bad = slotError(s),
          day = weekdayShort(s.day);
        return (
          <View key={s.day} style={{ gap: 4 }}>
            <Row style={{ gap: 6 }}>
              <T w="700" style={{ width: 34 }}>
                {day}
              </T>
              <TimeField label={`${day}, desde`} value={s.from} onChange={from => change(s.day, { from })} />
              <T>a</T>
              <TimeField label={`${day}, hasta`} value={s.to} onChange={to => change(s.day, { to })} />
              <Input
                style={{ flex: 1, minHeight: 44 }}
                defaultValue={s.room}
                placeholder="Aula"
                maxLength={30}
                accessibilityLabel={`${day}, aula`}
                onEndEditing={e => {
                  const room = clean(e.nativeEvent.text, 30);
                  if (room !== s.room) change(s.day, { room });
                }}
              />
            </Row>
            {bad ? <Bad>{bad}</Bad> : other && <Bad>Se pisa con {courseName(other)}</Bad>}
          </View>
        );
      })}
    </View>
  );
}
/** "3B Lengua, 5A Literatura", with a preview of what was understood. */
export function CourseLine({
  school,
  text,
  onText,
  onAdded,
  focus,
}: {
  school: E;
  text: string;
  onText(t: string): void;
  onAdded?(n: number): void;
  focus?: boolean;
}) {
  const { db } = useApp(),
    L = parseCourses(text),
    add = () => {
      const r = addCourses(db, school.id, text);
      onText(r.rest);
      if (r.added) onAdded?.(r.added);
    };
  return (
    <View style={{ gap: 8 }}>
      <Row>
        <Input
          style={{ flex: 1 }}
          value={text}
          onChangeText={onText}
          autoFocus={!!focus}
          accessibilityLabel={`Cursos de ${school.name}`}
          placeholder="3B Lengua, 5A Literatura"
          onSubmitEditing={add}
          submitBehavior="submit"
          returnKeyType="done"
        />
        <Btn text="Agregar" onPress={add} />
      </Row>
      {!!text.trim() && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }} accessibilityLiveRegion="polite">
          {L.map((c, i) =>
            !c.ok ? (
              <Bad key={i}>«{c.text}»: empezá con el año, como 3B</Bad>
            ) : c.subject ? (
              <T
                key={i}
                size={15}
                w="600"
                style={{ backgroundColor: '#d3e8a6', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 }}
              >
                {c.name} {c.subject}
              </T>
            ) : (
              <Bad key={i}>{c.name}: falta la materia</Bad>
            ),
          )}
        </View>
      )}
    </View>
  );
}
export function AddCourses({ school }: { school: E }) {
  const { toast, close } = useApp(),
    [text, setText] = useState('');
  return (
    <>
      <Title>Agregar cursos</Title>
      <T>{school.name}. Escribilos de corrido, separados por coma.</T>
      <CourseLine
        school={school}
        text={text}
        onText={setText}
        focus
        onAdded={n => {
          close();
          toast(`${plural(n, 'curso agregado', 'cursos agregados')}.`, true);
        }}
      />
    </>
  );
}
