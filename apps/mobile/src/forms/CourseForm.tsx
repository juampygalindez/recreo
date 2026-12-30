import type { E } from '@recreo/core';
import {
  addCourses,
  addSlot,
  changeSlot,
  clean,
  COLORS,
  courseName,
  deleteCourse,
  groupName,
  moduleOf,
  modulesOf,
  onlySubject,
  removeSlot,
  weekdayLong,
  markCount,
  overlap,
  parseCourses,
  plural,
  saveCourse,
  schoolOf,
  setModule,
  setRoll,
  slotError,
  students,
  toggleDay,
  usesRoll,
  weekdayShort,
} from '@recreo/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import {
  Bad,
  Btn,
  Confirm,
  CourseTile,
  Field,
  H2,
  Icon,
  IconBtn,
  Input,
  Link,
  Row,
  Segmented,
  Small,
  T,
  Tag,
  TimeField,
  Title,
} from '../ui/kit.tsx';
import { Press } from '../ui/motion.tsx';
import { THEME } from '../ui/theme.ts';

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
      <View accessibilityRole="radiogroup" accessibilityLabel="Color" style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 }}>
        {COLORS.map(k => {
          const on = k === f.color;
          return (
            // Four to a row, so no colour is left alone on the second one
            <View key={k} style={{ width: '25%', alignItems: 'center' }}>
              <Press
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={k}
                onPress={() => set({ ...f, color: k })}
                style={{ padding: 3, borderRadius: 19, borderWidth: 3, borderColor: on ? THEME.ink : 'transparent' }}
              >
                <CourseTile name={f.name || c.name} color={k} size={52} />
                {on && (
                  <View style={{ position: 'absolute', right: -6, top: -6, borderRadius: 11, padding: 3, backgroundColor: THEME.ink }}>
                    <Icon name="check" size={14} color="#fff" />
                  </View>
                )}
              </Press>
            </View>
          );
        })}
      </View>
      <H2 style={{ marginTop: 6 }}>Horario</H2>
      <ModuleField school={schoolOf(db, c)} />
      <Slots course={id} />
      <AttendanceSwitch
        title="Tomar asistencia en este curso"
        help="Si lo apagás, no aparece en la clase ni en los informes. Lo que ya cargaste no se borra."
        value={usesRoll(db, c)}
        onChange={on => setRoll(db, c.id, on)}
      />
      <Link icon="upload" text="Cargar estudiantes" onPress={() => act({ do: 'roster', course: id })} />
      {!!error && <Bad>{error}</Bad>}
      <Btn kind="pri" big text="Guardar curso" onPress={save} />
      <Btn kind="danger-line" text="Eliminar curso" onPress={remove} style={{ alignSelf: 'center', marginTop: 8 }} />
    </>
  );
}
/** A yes or no about taking the roll: the whole line says what it does. */
export function AttendanceSwitch({
  title,
  help,
  value,
  onChange,
}: {
  title: string;
  help: string;
  value: boolean;
  onChange(on: boolean): void;
}) {
  return (
    <Row style={{ gap: 14, minHeight: 48 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T w="600">{title}</T>
        <Small>{help}</Small>
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#b9c8c4', true: THEME.blue }}
        thumbColor="#fff"
      />
    </Row>
  );
}
/** Saves as it changes: there is no button to forget. */
export function Slots({ course }: { course: string }) {
  const db = useDb(),
    c = db.get('course', course);
  if (!c) return null;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 4, marginHorizontal: -4 }} accessibilityLabel={`Días de ${courseName(c)}`}>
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
                minHeight: 48,
                borderRadius: 12,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: on ? THEME.blue : THEME.ground2,
              }}
            >
              <T size={15} w={on ? '700' : '500'} color={on ? '#fff' : THEME.ink2} maxFontSizeMultiplier={1.2}>
                {weekdayShort(d)}
              </T>
            </Pressable>
          );
        })}
      </View>
      {c.slots.map((s, i) => {
        const other = overlap(db, course, s),
          bad = slotError(s),
          n = modulesOf(db, c, s),
          day = weekdayLong(s.day),
          at = `${day} ${s.from}`,
          lastOfDay = c.slots[i + 1]?.day !== s.day;
        return (
          // The room is typed in an uncontrolled field, so a slot that changes place needs a new one
          <View key={`${s.day} ${i} ${s.room}`} style={{ gap: 6, borderTopWidth: 1, borderColor: THEME.line, paddingTop: 6 }}>
            <Row>
              <T w="700" style={{ flex: 1, textTransform: 'capitalize' }}>
                {day}
              </T>
              <IconBtn icon="close" label={`Quitar ${at}`} onPress={() => removeSlot(db, course, i)} />
            </Row>
            <Row style={{ gap: 8 }}>
              <TimeField label={`${day}, entrada`} value={s.from} onChange={from => changeSlot(db, course, i, { from })} />
              <T color={THEME.ink2}>a {s.to}</T>
              <Input
                style={{ flex: 1, minWidth: 0, minHeight: 44 }}
                defaultValue={s.room}
                placeholder="Aula"
                maxLength={30}
                accessibilityLabel={`${at}, aula`}
                onEndEditing={e => {
                  const room = clean(e.nativeEvent.text, 30);
                  if (room !== s.room) changeSlot(db, course, i, { room });
                }}
              />
            </Row>
            <View style={{ width: '100%', maxWidth: 240, flexDirection: 'row' }}>
              <Stepper
                text={plural(n, 'módulo', 'módulos')}
                less={`${at}, un módulo menos`}
                more={`${at}, un módulo más`}
                onLess={n > 1 && (() => changeSlot(db, course, i, { modules: n - 1 }))}
                onMore={n < 12 && (() => changeSlot(db, course, i, { modules: n + 1 }))}
              />
            </View>
            {bad ? (
              <Bad>{bad}</Bad>
            ) : (
              other && <Bad>Se pisa con {other.id === course ? 'otro horario de este curso' : courseName(other)}</Bad>
            )}
            {lastOfDay && <Link icon="plus" text={`Otro horario el ${day}`} onPress={() => addSlot(db, course, s.day)} />}
          </View>
        );
      })}
    </View>
  );
}
const Stepper = ({
  text,
  less,
  more,
  onLess,
  onMore,
}: {
  text: string;
  less: string;
  more: string;
  onLess: false | (() => void);
  onMore: false | (() => void);
}) => (
  <Row style={{ flex: 1, gap: 0 }}>
    <IconBtn icon="minus" label={less} disabled={!onLess} color={onLess ? THEME.ink : THEME.line} onPress={onLess || undefined} />
    <T size={15} w="600" center style={{ flex: 1 }} accessibilityLiveRegion="polite">
      {text}
    </T>
    <IconBtn icon="plus" label={more} disabled={!onMore} color={onMore ? THEME.ink : THEME.line} onPress={onMore || undefined} />
  </Row>
);
/** How long a module lasts in a school: with it, a class is a start time and a number of modules. */
export function ModuleField({ school }: { school: E }) {
  const { db } = useApp(),
    m = moduleOf(school);
  return (
    <Row>
      <T w="600">Cada módulo dura</T>
      <Stepper
        text={`${m} min`}
        less={`Módulos de ${m - 5} minutos`}
        more={`Módulos de ${m + 5} minutos`}
        onLess={m > 10 && (() => setModule(db, school.id, m - 5))}
        onMore={m < 240 && (() => setModule(db, school.id, m + 5))}
      />
    </Row>
  );
}
/** `value` is the only subject the teacher teaches, or null when there are several. */
export function SubjectChoice({ value, onChange }: { value: string | null; onChange(v: string | null): void }) {
  return (
    <View style={{ gap: 10 }}>
      <Segmented
        label="Cuántas materias das"
        value={value === null ? 'many' : 'one'}
        options={[
          ['one', 'Doy una materia'],
          ['many', 'Doy varias'],
        ]}
        onPick={k => onChange(k === 'many' ? null : (value ?? ''))}
      />
      {value !== null && <Field label="Materia" value={value} onChangeText={onChange} maxLength={50} placeholder="Matemática" />}
    </View>
  );
}
/** "3B Lengua, 5A Literatura", or "3B, 5A" with one subject, and a preview of what was understood. */
export function CourseLine({
  school,
  subject,
  text,
  onText,
  onAdded,
  focus,
}: {
  school: E;
  subject: string | null;
  text: string;
  onText(t: string): void;
  onAdded?(n: number): void;
  focus?: boolean;
}) {
  const { db } = useApp(),
    L = parseCourses(text, subject ?? ''),
    add = () => {
      const r = addCourses(db, school.id, text, subject ?? '');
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
          placeholder={subject === null ? '3B Lengua, 5A Literatura' : '3B, 3C, 4A'}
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
              <Tag key={i} mood="good" icon="check" text={courseName(c)} />
            ) : (
              <Bad key={i}>{groupName(c)}: falta la materia</Bad>
            ),
          )}
        </View>
      )}
    </View>
  );
}
export function AddCourses({ school }: { school: E }) {
  const { db, toast, close } = useApp(),
    [text, setText] = useState(''),
    [subject, setSubject] = useState(() => onlySubject(db));
  return (
    <>
      <Title>Agregar cursos</Title>
      <T>{school.name}. Escribilos de corrido, separados por coma.</T>
      <SubjectChoice value={subject} onChange={setSubject} />
      <CourseLine
        school={school}
        subject={subject}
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
