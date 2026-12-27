import type { C, S } from '@recreo/core';
import {
  groupName,
  absences,
  addNote,
  addStudents,
  average,
  casualName,
  clean,
  courses,
  currentTerm,
  deleteNote,
  deleteStudent,
  everyone,
  fmt,
  fmt1,
  fullName,
  leaveCourse,
  notesOf,
  rejoin,
  saveStudent,
  schoolOf,
  shortDate,
  THEME,
  trajectory,
} from '@recreo/core';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { useApp, useDb } from '../lib/app.tsx';
import { Bad, Btn, Confirm, Field, H2, IconBtn, Input, Labeled, Link, Row, Select, Small, T, Title, Tools } from '../ui/kit.tsx';

function Trend({ course: c, student: s }: { course: C; student: S }) {
  const db = useDb(),
    school = schoolOf(db, c),
    all = trajectory(db, c, s);
  if (!all.length) return <T>Todavía no tiene notas.</T>;
  const pts = all.slice(-8),
    w = 340,
    h = 164,
    span = school.max - school.min || 1,
    X = (i: number) => (pts.length === 1 ? w / 2 : 26 + (i * (w - 52)) / (pts.length - 1)),
    Y = (n: number) => 26 + ((school.max - Math.max(school.min, Math.min(school.max, n))) / span) * 98;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Evolución: ${pts.map(p => `${p.t} ${fmt(p.n)}`).join(', ')}`}>
      <Svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`}>
        <Line x1={0} x2={w} y1={Y(school.pass)} y2={Y(school.pass)} stroke={THEME.ink2} strokeWidth={1.5} strokeDasharray="5 5" />
        <Path d={`M${pts.map((p, i) => `${X(i)} ${Y(p.n)}`).join('L')}`} stroke={THEME.water} strokeWidth={2.5} fill="none" />
        {pts.map((p, i) => (
          <Circle
            key={`c${i}`}
            cx={X(i)}
            cy={Y(p.n)}
            r={5.5}
            fill={p.n < school.pass ? THEME.n1 : THEME.n4}
            stroke={THEME.ink}
            strokeWidth={1.5}
          />
        ))}
        {pts.map((p, i) => (
          <SvgText
            key={`n${i}`}
            x={X(i)}
            y={Y(p.n) - 11}
            fontSize={14}
            fontFamily="Asap"
            fontWeight="700"
            fill={THEME.ink}
            textAnchor="middle"
          >
            {fmt(p.n)}
          </SvgText>
        ))}
        {pts.map((p, i) => (
          <SvgText
            key={`t${i}`}
            x={X(i)}
            y={h - (i % 2 ? 3 : 19)}
            fontSize={12.5}
            fontFamily="Asap"
            fill={THEME.ink2}
            textAnchor={i === 0 && pts.length > 1 ? 'start' : i === pts.length - 1 && i ? 'end' : 'middle'}
          >
            {p.t.length > 12 ? `${p.t.slice(0, 11)}…` : p.t}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
}
const Fact = ({ label, value }: { label: string; value: string | number }) => (
  <View style={{ flexShrink: 1 }}>
    <Small>{label}</Small>
    <T size={typeof value === 'string' && value.length > 5 ? 17 : 26} w="700">
      {value}
    </T>
  </View>
);
export function StudentCard({ student, course }: { student: string; course: string }) {
  const db = useDb(),
    { now, show, close, toast } = useApp(),
    [text, setText] = useState(''),
    s = db.get('student', student),
    c = db.get('course', course);
  if (!s || !c) return null;
  const notes = notesOf(db, s.id),
    school = schoolOf(db, c),
    add = () => {
      if (!text.trim()) return;
      addNote(db, s.id, text.trim(), now);
      setText('');
    };
  return (
    <>
      <Title swatch={c.color}>{casualName(s)}</Title>
      <T>
        {groupName(c)} {c.subject}, {school.name}
      </T>
      <Row style={{ gap: 26, alignItems: 'flex-start' }}>
        <Fact label="Promedio" value={fmt1(average(db, c, currentTerm(db, c, now), s.id)) || '–'} />
        <Fact label="Faltas" value={absences(db, s)} />
        <Fact label="Materias pendientes" value={s.pending.join(', ') || 'Ninguna'} />
      </Row>
      <View>
        <H2>Evolución</H2>
        <Small>La línea punteada marca el {fmt(school.pass)}, con el que aprueba.</Small>
      </View>
      <Trend course={c} student={s} />
      <H2>Observaciones</H2>
      <Row>
        <Input
          style={{ flex: 1 }}
          value={text}
          onChangeText={setText}
          maxLength={600}
          placeholder={`Anotá algo sobre ${s.first || s.last}`}
          accessibilityLabel="Nueva observación"
          onSubmitEditing={add}
          returnKeyType="done"
          autoCapitalize="sentences"
        />
        <Btn text="Guardar" onPress={add} />
      </Row>
      {notes.map(n => (
        <Row key={n.id} style={{ borderBottomWidth: 1, borderColor: THEME.line, paddingBottom: 6 }}>
          <View style={{ flex: 1 }}>
            <Small>{shortDate(n.date)}</Small>
            <T>{n.text}</T>
          </View>
          <IconBtn
            icon="close"
            label={`Borrar la observación del ${shortDate(n.date)}`}
            onPress={() => {
              deleteNote(db, n.id);
              toast('Observación borrada.', true);
            }}
          />
        </Row>
      ))}
      {!notes.length && <T color={THEME.ink2}>Todavía no hay observaciones.</T>}
      <Tools>
        <Btn
          kind="pri"
          text="Redactar su informe"
          style={{ flexGrow: 1 }}
          onPress={() => {
            close();
            router.navigate({ pathname: '/informes', params: { curso: c.id, estudiante: s.id } });
          }}
        />
        <Btn icon="pencil" text="Editar datos" style={{ flexGrow: 1 }} onPress={() => show(<StudentForm student={s.id} course={c.id} />)} />
      </Tools>
    </>
  );
}
export function StudentForm({ student, course }: { student: string | null; course: string }) {
  const { db, now, close, toast } = useApp(),
    c = db.get('course', course)!,
    s = student ? db.get('student', student) : undefined,
    groups = [...new Map(courses(db).map(x => [x.group, x])).values()],
    lastRef = useRef<TextInputInstance>(null);
  const [error, setError] = useState(''),
    [f, set] = useState({
      last: s?.last ?? '',
      first: s?.first ?? '',
      absences: String(s?.absences ?? 0),
      pending: s?.pending.join(', ') ?? '',
      group: s?.group ?? c.group,
    }),
    edit = (d: Partial<typeof f>) => set(o => ({ ...o, ...d }));
  const save = (more: boolean) => {
    if (!clean(f.last)) return setError('Escribí el apellido.');
    const name = { last: f.last, first: f.first };
    if (!s) {
      if (!addStudents(db, c.group, [name])) return setError('Ya hay alguien con ese nombre en el curso.');
      setError('');
      toast(`${casualName(name)} quedó en ${groupName(c)}.`, true);
      if (more) {
        edit({ last: '', first: '' });
        lastRef.current?.focus();
      } else close();
      return;
    }
    saveStudent(db, s.id, { ...name, absences: Number(f.absences) || 0, pending: f.pending.split(','), group: f.group });
    close();
    toast(
      f.group !== s.group
        ? `${s.first || s.last} pasó a ${groupName(groups.find(x => x.group === f.group)!)}. Las notas que tenía quedan en ${groupName(c)}.`
        : 'Datos guardados.',
      true,
    );
  };
  return (
    <>
      <Title>{s ? 'Editar estudiante' : `Nuevo estudiante de ${groupName(c)}`}</Title>
      <Field
        ref={lastRef}
        label="Apellido"
        value={f.last}
        onChangeText={last => edit({ last })}
        maxLength={50}
        autoFocus={!s}
        autoCapitalize="words"
      />
      <Field label="Nombre" value={f.first} onChangeText={first => edit({ first })} maxLength={50} autoCapitalize="words" />
      {s && (
        <>
          <Field
            label="Faltas antes de usar Recreo"
            value={f.absences}
            onChangeText={a => edit({ absences: a.replace(/\D/g, '') })}
            keyboardType="number-pad"
            maxLength={3}
          />
          <Field label="Materias que debe, separadas por coma" value={f.pending} onChangeText={pending => edit({ pending })} />
          <Labeled label="Curso">
            <Select
              label="Curso"
              value={f.group}
              options={groups.map(x => [x.group, `${groupName(x)}, ${schoolOf(db, x).name}`] as const)}
              onPick={group => edit({ group })}
            />
          </Labeled>
        </>
      )}
      {!!error && <Bad>{error}</Bad>}
      <Tools>
        <Btn kind="pri" text={s ? 'Guardar cambios' : 'Guardar'} onPress={() => save(false)} style={{ flexGrow: 1 }} />
        {s ? (
          <Btn
            kind="danger-line"
            text="Dar de baja"
            onPress={() => {
              leaveCourse(db, s.id, now);
              close();
              toast(`${casualName(s)} ya no aparece en el curso. Sus notas se conservan.`, true);
            }}
          />
        ) : (
          <Btn text="Guardar y agregar otro" onPress={() => save(true)} style={{ flexGrow: 1 }} />
        )}
      </Tools>
    </>
  );
}
export function LeftList({ course: c }: { course: C }) {
  const db = useDb(),
    { show, toast } = useApp(),
    [open, set] = useState(false),
    L = everyone(db, c.group).filter(s => s.left);
  if (!L.length) return null;
  return (
    <View>
      <Link
        text={`${L.length} ${L.length === 1 ? 'estudiante dado de baja' : 'estudiantes dados de baja'}`}
        accessibilityState={{ expanded: open }}
        onPress={() => set(!open)}
      />
      {open &&
        L.map(s => (
          <View key={s.id} style={{ borderTopWidth: 1, borderColor: THEME.line, paddingTop: 8 }}>
            <T w="600">{fullName(s)}</T>
            <Small>desde el {shortDate(s.left)}</Small>
            <Row style={{ gap: 22 }}>
              <Link
                text="Reincorporar"
                accessibilityLabel={`Reincorporar a ${casualName(s)}`}
                onPress={() => {
                  rejoin(db, s.id);
                  toast('Volvió al curso.', true);
                }}
              />
              <Link
                text="Eliminar"
                accessibilityLabel={`Eliminar a ${casualName(s)}`}
                onPress={() =>
                  show(
                    <Confirm
                      title={`¿Eliminar a ${casualName(s)}?`}
                      text="Se borran sus notas y observaciones. Podés deshacerlo enseguida."
                      button="Eliminar"
                      onYes={() => {
                        deleteStudent(db, s.id);
                        toast('Estudiante eliminado.', true);
                      }}
                    />,
                  )
                }
              />
            </Row>
          </View>
        ))}
    </View>
  );
}
