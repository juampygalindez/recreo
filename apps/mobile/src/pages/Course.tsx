import type { C, S, StudentState } from '@recreo/core';
import {
  casualName,
  closed,
  closesOn,
  courseName,
  currentTerm,
  fmt1,
  fullName,
  longDate,
  minutes,
  norm,
  relative,
  schoolOf,
  setRoll,
  shortDate,
  students,
  studentState,
  turnAt,
  turnsOn,
  usesRoll,
} from '@recreo/core';
import { router } from 'expo-router';
import { useDeferredValue, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NoStudents } from '../forms/RosterForm.tsx';
import { LeftList, StudentForm } from '../forms/StudentCard.tsx';
import { useApp, useDb } from '../lib/app.tsx';
import { Dividers, Screen } from '../ui/Frame.tsx';
import { Btn, Chips, IconBtn, Input, Link, s as kit, Segmented, Small, T, Tools } from '../ui/kit.tsx';
import { ClassMap, Face, LEVEL, StateLegend } from '../ui/Maps.tsx';
import { Press } from '../ui/motion.tsx';
import { THEME, tone } from '../ui/theme.ts';
import { Marks } from './Marks.tsx';
import { Room, RollAction, Turns, useRollTap, useTurn } from './Room.tsx';

type Shown = 'clase' | 'gente' | 'notas' | 'lista';
/** `room` is the share of the row each word needs, so that the longest one is not cut. */
const TABS: { id: Shown; label: string; room: number }[] = [
  { id: 'clase', label: 'Clase', room: 8 },
  { id: 'gente', label: 'Alumnos', room: 10 },
  { id: 'notas', label: 'Notas', room: 8 },
  { id: 'lista', label: 'Asistencia', room: 13 },
];
export interface Query {
  tab?: string;
  periodo?: string;
  nota?: string;
  de?: string;
  clase?: string;
  ver?: string;
}
/** Everything about one course in one place. */
export function Course({ course: c, q }: { course: C; q: Query }) {
  const db = useDb(),
    { now, act } = useApp(),
    roll = usesRoll(db, c),
    // Links to the class can ask for its roll
    asked = q.tab === 'clase' && q.ver === 'lista' ? 'lista' : q.tab,
    tab = TABS.find(t => t.id === asked && (t.id !== 'lista' || roll))?.id ?? 'clase',
    school = schoolOf(db, c),
    given = Number(q.periodo),
    term = given >= 1 && given <= school.terms.length ? given - 1 : currentTerm(db, c, now),
    n = students(db, c).length,
    ink = tone(c.color),
    field = <CourseHead course={c} />,
    tabs = <Sections course={c} tab={tab} />,
    tools = <IconBtn icon="pencil" label="Editar el curso" color={ink.on} onPress={() => act({ do: 'editCourse', course: c.id })} />;
  if (tab === 'notas' && n)
    return <Marks key={c.id + term} course={c} term={term} field={field} tabs={tabs} title={courseName(c)} tools={tools} q={q} />;
  if (tab === 'lista' && n) return <Roll course={c} clase={q.clase} field={field} tabs={tabs} tools={tools} />;
  return (
    <Screen back late ink={ink} title={courseName(c)} tools={tools} field={field} tabs={tabs}>
      {tab === 'gente' ? <People course={c} /> : tab === 'clase' ? <Room course={c} /> : <NoStudents course={c} />}
    </Screen>
  );
}
/** Course names go from "5° A" to "4° 2ª Turno tarde": the short ones can be larger. */
const nameSize = (n: string) => (n.length < 5 ? 52 : n.length < 7 ? 42 : n.length < 11 ? 34 : 28);
/** The name of the course, what is going on with it, and its sections. */
export function CourseHead({ course: c }: { course: C }) {
  const db = useDb(),
    { now } = useApp(),
    ink = tone(c.color),
    slot = turnsOn(db, c.id, now.today)[turnAt(db, c.id, now)],
    t = minutes(now.time),
    ends = closesOn(db, c, now);
  const state = slot
    ? [
        t < minutes(slot.from)
          ? `Hoy a las ${slot.from}`
          : t < minutes(slot.to)
            ? `Ahora, hasta las ${slot.to}`
            : `Hoy fue de ${slot.from} a ${slot.to}`,
        slot.room,
      ]
        .filter(Boolean)
        .join(', ')
    : closed(db, c.id, currentTerm(db, c, now))
      ? 'Notas confirmadas'
      : `${ends < now.today ? 'Cerró' : 'Cierra'} ${relative(ends, now.today)}, el ${shortDate(ends)}`;
  return (
    <View style={{ gap: 12 }}>
      <View>
        <T wide size={nameSize(c.name)} color={ink.on} accessibilityRole="header" maxFontSizeMultiplier={1.1}>
          {c.name}
        </T>
        <T size={18} w="700" color={ink.on}>
          {c.subject}, {schoolOf(db, c).name}
        </T>
        <T color={ink.on2}>{state}</T>
      </View>
    </View>
  );
}
function Sections({ course: c, tab }: { course: C; tab: Shown }) {
  const db = useDb(),
    ink = tone(c.color);
  return (
    <Dividers
      label="Partes del curso"
      ink={ink}
      items={TABS.filter(x => x.id !== 'lista' || usesRoll(db, c))}
      value={tab}
      onPick={id => router.setParams({ tab: id, ver: '' })}
    >
      {(x, on) => (
        <T
          size={15}
          w={on ? '700' : '500'}
          color={on ? THEME.ink : ink.on}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          maxFontSizeMultiplier={1.3}
          style={{ paddingTop: 4, paddingHorizontal: 3 }}
        >
          {x.label}
        </T>
      )}
    </Dividers>
  );
}
/** The roll of today, with its button always under the thumb. */
function Roll({
  course: c,
  clase,
  field,
  tabs,
  tools,
}: {
  course: C;
  clase: string | undefined;
  field: ReactNode;
  tabs: ReactNode;
  tools: ReactNode;
}) {
  const { now } = useApp(),
    insets = useSafeAreaInsets(),
    turn = useTurn(c, clase),
    tap = useRollTap(c, turn);
  return (
    <Screen
      back
      late
      title={courseName(c)}
      ink={tone(c.color)}
      tools={tools}
      field={field}
      tabs={tabs}
      foot={
        <View style={[s.foot, { paddingBottom: insets.bottom + 12 }]}>
          <RollAction course={c} turn={turn} />
        </View>
      }
    >
      <T>{longDate(now.today).replace(/^./, x => x.toUpperCase())}. Tocá solo a quien falta. Otro toque: llegó tarde.</T>
      <Turns course={c} turn={turn} />
      <ClassMap course={c} date={now.today} turn={turn} show="roll" onPick={tap} />
    </Screen>
  );
}
const ORDER: Record<StudentState['flag'], number> = { risk: 0, watch: 1, ok: 2, new: 3 };
const lacking = (x: StudentState) => x.missing.length + x.absentAt.length > 0;
/** One student: a reason only when there is something to say, and the average. */
function Person({ student: p, state: x, course, top }: { student: S; state: StudentState; course: string; top: boolean }) {
  const { act } = useApp(),
    risk = x.flag === 'risk',
    why = risk ? `En riesgo. ${x.why}` : x.flag === 'watch' ? x.why : '';
  return (
    <Press
      accessibilityLabel={[casualName(p), `promedio ${fmt1(x.average) || 'sin notas'}`, why].filter(Boolean).join(', ')}
      onPress={() => act({ do: 'student', student: p.id, course })}
      give={0.985}
      style={kit.line}
      down={{ backgroundColor: '#f3f5fb' }}
    >
      {top && <View style={kit.hair} />}
      <Face id={p.id} size={42} />
      <View style={{ flex: 1 }}>
        <T w="600">{fullName(p)}</T>
        {!!why && (
          <Small>
            {risk && (
              <T size={14} w="600" color={THEME.red}>
                En riesgo.{' '}
              </T>
            )}
            {x.why}
          </Small>
        )}
      </View>
      <View style={[s.average, { backgroundColor: x.average == null ? THEME.ground2 : LEVEL[x.level] }]}>
        <T wide size={16} maxFontSizeMultiplier={1.2}>
          {fmt1(x.average) || '–'}
        </T>
      </View>
    </Press>
  );
}
function People({ course: c }: { course: C }) {
  const db = useDb(),
    { now, show, act } = useApp(),
    [view, setView] = useState<'lista' | 'aula'>('lista'),
    [text, setText] = useState(''),
    [only, setOnly] = useState('all'),
    q = norm(useDeferredValue(text)),
    all = students(db, c).map(p => ({ p, x: studentState(db, c, p, now) })),
    risk = all.filter(a => a.x.flag === 'risk'),
    lack = all.filter(a => lacking(a.x)),
    L = (only === 'risk' ? risk : only === 'lack' ? lack : all)
      .filter(({ p }) => norm(fullName(p)).includes(q) || norm(casualName(p)).includes(q))
      .sort((a, b) => ORDER[a.x.flag] - ORDER[b.x.flag]);
  return (
    <>
      {!all.length ? (
        <NoStudents course={c} />
      ) : (
        <>
          <Segmented
            label="Cómo ver a los alumnos"
            value={view}
            options={
              [
                ['lista', 'Lista'],
                ['aula', 'Aula'],
              ] as const
            }
            onPick={v => setView(v)}
          />
          {view === 'aula' ? (
            <>
              <StateLegend course={c} />
              <ClassMap course={c} date={now.today} show="state" onPick={p => act({ do: 'student', student: p.id, course: c.id })} />
            </>
          ) : (
            <>
              <Input
                value={text}
                onChangeText={setText}
                placeholder="Buscar estudiante"
                accessibilityLabel="Buscar estudiante"
                returnKeyType="search"
              />
              <Chips
                label="Qué estudiantes ver"
                value={only}
                onPick={setOnly}
                items={[
                  { id: 'all', text: `Todos ${all.length}` },
                  { id: 'risk', text: `En riesgo ${risk.length}` },
                  { id: 'lack', text: `Les falta algo ${lack.length}` },
                ]}
              />
              {L.length ? (
                <View style={kit.list}>
                  {L.map((a, i) => (
                    <Person key={a.p.id} student={a.p} state={a.x} course={c.id} top={i > 0} />
                  ))}
                </View>
              ) : (
                <T>{text ? `Nadie coincide con «${text}».` : only === 'risk' ? 'Nadie está en riesgo.' : 'A nadie le falta una nota.'}</T>
              )}
            </>
          )}
        </>
      )}
      <Tools>
        <Btn icon="plus" text="Estudiante" onPress={() => show(<StudentForm student={null} course={c.id} />)} style={{ flexGrow: 1 }} />
        <Btn kind="soft" icon="upload" text="Cargar lista" onPress={() => act({ do: 'roster', course: c.id })} style={{ flexGrow: 1 }} />
      </Tools>
      <LeftList course={c} />
      {!!all.length && !usesRoll(db, c) && (
        <Link
          icon="plus"
          text="Tomar asistencia en este curso"
          onPress={() => {
            setRoll(db, c.id, true);
            router.setParams({ tab: 'lista' });
          }}
        />
      )}
    </>
  );
}
const s = StyleSheet.create({
  average: { minWidth: 46, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 5, alignItems: 'center' },
  foot: { paddingHorizontal: 16, paddingTop: 8, backgroundColor: THEME.paper, borderTopWidth: 1, borderColor: THEME.rule },
});
