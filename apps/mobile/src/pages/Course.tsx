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
  rememberCourse,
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
import { useDeferredValue, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NoStudents } from '../forms/RosterForm.tsx';
import { LeftList, StudentForm } from '../forms/StudentCard.tsx';
import { contentsUrl, useApp, useDb } from '../lib/app.tsx';
import { Dividers, Screen, type Leaf } from '../ui/Frame.tsx';
import {
  Btn,
  Chips,
  GUTTER,
  Icon,
  IconBtn,
  Input,
  Link,
  Row,
  s as kit,
  Segmented,
  SIDE,
  Small,
  STICKER,
  Swatch,
  T,
  Tools,
} from '../ui/kit.tsx';
import { ClassMap, Face, StateLegend } from '../ui/Maps.tsx';
import { Press, useWay } from '../ui/motion.tsx';
import { THEME } from '../ui/theme.ts';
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
    at = `${c.id}/${tab}/${term}`,
    way = useWay(TABS.findIndex(t => t.id === tab) * 10 + term),
    leaf = { on: at, way },
    field = <CourseHead course={c} />,
    tabs = <Sections course={c} tab={tab} />,
    tools = <IconBtn icon="pencil" label="Editar el curso" color={THEME.paper} onPress={() => act({ do: 'editCourse', course: c.id })} />;
  // Only where to start next time: nothing is written in the course
  useEffect(() => rememberCourse(db, c.id), [db, c.id]);
  if (tab === 'notas' && n)
    return (
      <Marks key={c.id + term} course={c} term={term} field={field} tabs={tabs} title={courseName(c)} tools={tools} leaf={leaf} q={q} />
    );
  if (tab === 'lista' && n) return <Roll course={c} clase={q.clase} field={field} tabs={tabs} tools={tools} leaf={leaf} />;
  return (
    <Screen back late title={courseName(c)} tools={tools} field={field} tabs={tabs} leaf={leaf}>
      {tab === 'gente' ? <People course={c} /> : tab === 'clase' ? <Room course={c} /> : <NoStudents course={c} />}
    </Screen>
  );
}
/** The name of the course, what is going on with it, and its sections. */
export function CourseHead({ course: c }: { course: C }) {
  const db = useDb(),
    { now } = useApp(),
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
    <View style={{ gap: 4 }}>
      <Row style={{ gap: 12 }}>
        {/* Course names go from "5° A" to "4° 2ª Turno tarde" */}
        <T
          wide
          size={c.name.length < 6 ? 56 : 30}
          color={THEME.paper}
          accessibilityRole="header"
          maxFontSizeMultiplier={1.1}
          style={{ flexShrink: 1, marginLeft: -2 }}
        >
          {c.name}
        </T>
        <View style={{ padding: 2, borderRadius: 10, backgroundColor: THEME.paper }}>
          <Swatch color={c.color} size={18} />
        </View>
      </Row>
      <T w="600" color={THEME.paper}>
        {c.subject}, {schoolOf(db, c).name}
      </T>
      <Row style={{ flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 12 }}>
        <T color={THEME.greenSoftDown} style={{ flexShrink: 1 }}>
          {state}
        </T>
        <Press
          accessibilityRole="button"
          accessibilityLabel={`Contenidos de ${courseName(c)}`}
          onPress={() => router.navigate(contentsUrl(c.id))}
          style={s.contents}
          down={{ backgroundColor: THEME.greenSoft }}
        >
          <Icon name="book" size={18} color={THEME.green} />
          <T w="600" color={THEME.green}>
            Contenidos
          </T>
        </Press>
      </Row>
    </View>
  );
}
function Sections({ course: c, tab }: { course: C; tab: Shown }) {
  const db = useDb();
  return (
    <Dividers
      label="Partes del curso"
      items={TABS.filter(x => x.id !== 'lista' || usesRoll(db, c))}
      value={tab}
      onPick={id => router.setParams({ tab: id, ver: '' })}
    >
      {(x, on) => (
        <T
          w={on ? '600' : '400'}
          color={on ? THEME.green : THEME.paper}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.1}
          style={{ paddingTop: 4, paddingHorizontal: 2 }}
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
  leaf,
}: {
  course: C;
  clase: string | undefined;
  field: ReactNode;
  tabs: ReactNode;
  tools: ReactNode;
  leaf: Leaf;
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
      tools={tools}
      field={field}
      tabs={tabs}
      leaf={leaf}
      foot={
        <View style={[s.foot, { paddingBottom: insets.bottom + 12 }]}>
          <RollAction course={c} turn={turn} />
        </View>
      }
    >
      <T>
        {longDate(now.today).replace(/^./, x => x.toUpperCase())}. Tocá a quien falta. Otro toque: llegó tarde. Otro más: falta justificada.
      </T>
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
      down={{ backgroundColor: THEME.ground }}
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
      <T wide size={20} color={x.level === 'n1' || x.level === 'n2' ? THEME.red : THEME.ink} maxFontSizeMultiplier={1.2}>
        {fmt1(x.average) || '–'}
      </T>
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
  contents: {
    ...STICKER,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: THEME.paper,
  },
  foot: {
    paddingLeft: GUTTER,
    paddingRight: SIDE,
    paddingTop: 12,
    backgroundColor: THEME.paper,
    borderTopWidth: 1,
    borderColor: THEME.ground2,
  },
});
