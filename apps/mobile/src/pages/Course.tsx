import type { C, S, StudentState, Tab } from '@recreo/core';
import {
  absences,
  assessments,
  closed,
  closesOn,
  courseName,
  currentTerm,
  fmt1,
  fullName,
  level,
  longDate,
  norm,
  notesOf,
  plural,
  previousClassDate,
  recentTopics,
  relative,
  schoolOf,
  setTopic,
  shortDate,
  stats,
  students,
  studentState,
  THEME,
  topicOf,
  usesRoll,
  weekday,
  weekdayLong,
} from '@recreo/core';
import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { NoStudents } from '../forms/RosterForm.tsx';
import { LeftList, StudentForm } from '../forms/StudentCard.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Btn, Card, Chips, Field, H2, Head, Icon, Input, Row, Small, T, Tag, Tools } from '../ui/kit.tsx';
import { ClassMap, Face, Legend } from '../ui/Maps.tsx';
import { Marks } from './Marks.tsx';
import { RollAction, Turns, useRollTap, useTurn } from './Today.tsx';

const TABS: [Tab, string][] = [
  ['notas', 'Notas'],
  ['lista', 'Asistencia'],
  ['gente', 'Alumnos'],
  ['resumen', 'Resumen'],
];
export interface Query {
  tab?: string;
  periodo?: string;
  nota?: string;
  de?: string;
  clase?: string;
}
export function Course({ course: c, q }: { course: C; q: Query }) {
  const db = useDb(),
    { now } = useApp(),
    id = c.id,
    roll = usesRoll(db, c),
    tabs = TABS.filter(([k]) => k !== 'lista' || roll),
    // A course that does not take attendance has no such tab: what a link wants from it is in the topics.
    tab = q.tab === 'lista' && !roll ? 'resumen' : (TABS.find(([k]) => k === q.tab)?.[0] ?? 'notas'),
    school = schoolOf(db, c),
    current = currentTerm(db, c, now),
    asked = Number(q.periodo),
    term = asked >= 1 && asked <= school.terms.length ? asked - 1 : current,
    n = students(db, c).length,
    ends = closesOn(db, c, now);
  const head = (
    <>
      <Head
        title={courseName(c)}
        swatch={c.color}
        sub={`${school.name}. ${plural(n, 'estudiante', 'estudiantes')}. ${closed(db, id, current) ? 'Notas confirmadas.' : `${ends < now.today ? 'Cerró' : 'Cierra'} ${relative(ends, now.today)}, el ${shortDate(ends)}.`}`}
      />
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: THEME.line }}>
        {tabs.map(([k, t]) => (
          <Pressable
            key={k}
            accessibilityRole="tab"
            accessibilityState={{ selected: k === tab }}
            onPress={() => router.setParams({ tab: k })}
            style={{
              flexGrow: 1,
              minHeight: 48,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 4,
              borderBottomWidth: 3,
              borderColor: k === tab ? THEME.water : 'transparent',
            }}
          >
            <T size={15} w={k === tab ? '700' : '500'} color={k === tab ? THEME.water : THEME.ink2} maxFontSizeMultiplier={1.15}>
              {t}
            </T>
          </Pressable>
        ))}
      </View>
    </>
  );
  if (tab === 'notas' && n) return <Marks key={id + term} course={c} term={term} head={head} q={q} />;
  return (
    <Screen back>
      {head}
      {!n && tab !== 'gente' ? (
        <NoStudents course={c} />
      ) : tab === 'lista' ? (
        <Roll course={c} clase={q.clase} />
      ) : tab === 'gente' ? (
        <People course={c} />
      ) : (
        <Summary course={c} term={term} />
      )}
    </Screen>
  );
}
function Roll({ course: c, clase }: { course: C; clase: string | undefined }) {
  const { now } = useApp(),
    turn = useTurn(c, clase),
    tap = useRollTap(c, turn);
  return (
    <>
      <T>{longDate(now.today).replace(/^./, x => x.toUpperCase())}. Tocá solo a quien falta.</T>
      <Turns course={c} turn={turn} />
      <ClassMap course={c} date={now.today} turn={turn} show="roll" onPick={tap} />
      <RollAction course={c} turn={turn} />
      <Seen course={c} />
    </>
  );
}
/** What was seen lately, and the field for the last class when nobody wrote it down. */
function Seen({ course: c }: { course: C }) {
  const db = useDb(),
    { now, toast } = useApp(),
    previous = previousClassDate(db, c, now),
    [due] = useState(() => (previous && !topicOf(db, c.id, previous) ? previous : null)),
    [text, set] = useState(''),
    L = recentTopics(db, c, now, 3);
  const save = () => {
    if (!due || text.trim() === topicOf(db, c.id, due)) return;
    setTopic(db, c.id, due, text);
    toast('Tema anotado en el libro.', true);
  };
  if (!due && !L.length) return null;
  return (
    <Card>
      <H2>Lo que vieron</H2>
      {due && (
        <Field
          label={`Qué diste el ${weekdayLong(weekday(due))} ${shortDate(due)}`}
          value={text}
          onChangeText={set}
          onBlur={save}
          maxLength={200}
          returnKeyType="done"
          autoCapitalize="sentences"
          placeholder="Tema de esa clase"
        />
      )}
      {L.length > 0 && (
        <View>
          {L.map((t, i) => (
            <View key={t.date} style={{ borderTopWidth: i ? 1 : 0, borderColor: THEME.line, paddingVertical: 8 }}>
              <Small>{shortDate(t.date)}</Small>
              <T>{t.text}</T>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}
const FILL: Record<string, string> = { n1: THEME.n1, n2: THEME.n2, n3: THEME.n3, n4: THEME.n4 };
const FLAG: Record<StudentState['flag'], { text: string; mood: 'bad' | 'warn' | 'good' | 'plain'; order: number }> = {
  risk: { text: 'En riesgo', mood: 'bad', order: 0 },
  watch: { text: 'Para mirar', mood: 'warn', order: 1 },
  ok: { text: 'Al día', mood: 'good', order: 2 },
  new: { text: 'Sin notas', mood: 'plain', order: 3 },
};
const lacking = (x: StudentState) => x.missing.length + x.absentAt.length > 0;
/** How one student is doing this term: a state in a word, the reason, and the average. */
function Person({ student: s, course: c, first }: { student: S; course: C; first: boolean }) {
  const { db, now, act } = useApp(),
    x = studentState(db, c, s, now),
    flag = FLAG[x.flag],
    notes = notesOf(db, s.id).length,
    extra = [
      usesRoll(db, c) && plural(absences(db, s), 'falta', 'faltas'),
      s.pending.length > 0 && `debe ${s.pending.join(' y ')}`,
      notes > 0 && plural(notes, 'observación', 'observaciones'),
    ]
      .filter(Boolean)
      .join(', ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[fullName(s), `promedio ${fmt1(x.average) || 'sin notas'}`, flag.text, x.why, extra].filter(Boolean).join(', ')}
      onPress={() => act({ do: 'student', student: s.id, course: c.id })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 72,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderTopWidth: first ? 0 : 1,
        borderColor: THEME.line,
        backgroundColor: pressed ? THEME.sea : '#fff',
      })}
    >
      <Face id={s.id} size={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <T w="700" numberOfLines={1}>
          {fullName(s)}
        </T>
        <Tag text={flag.text} mood={flag.mood} />
        <T size={14}>{x.why}</T>
        {!!extra && <Small size={13}>{extra}</Small>}
      </View>
      <T
        w="700"
        center
        maxFontSizeMultiplier={1.2}
        style={{
          minWidth: 46,
          borderRadius: 10,
          paddingVertical: 5,
          overflow: 'hidden',
          backgroundColor: FILL[level(db, c, x.average)] ?? THEME.sea2,
        }}
      >
        {fmt1(x.average) || '–'}
      </T>
      <Icon name="right" size={18} color={THEME.ink2} />
    </Pressable>
  );
}
const PersonList = ({ list, course }: { list: S[]; course: C }) => (
  <View style={{ backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden' }}>
    {list.map((s, i) => (
      <Person key={s.id} student={s} course={course} first={!i} />
    ))}
  </View>
);
function People({ course: c }: { course: C }) {
  const db = useDb(),
    { now, show, act } = useApp(),
    [text, setText] = useState(''),
    [only, setOnly] = useState('all'),
    q = norm(useDeferredValue(text)),
    all = students(db, c).map(s => ({ s, x: studentState(db, c, s, now) })),
    risk = all.filter(p => p.x.flag === 'risk'),
    lack = all.filter(p => lacking(p.x)),
    L = (only === 'risk' ? risk : only === 'lack' ? lack : all)
      .filter(({ s }) => norm(fullName(s)).includes(q) || norm(`${s.first} ${s.last}`).includes(q))
      .sort((a, b) => FLAG[a.x.flag].order - FLAG[b.x.flag].order);
  return (
    <>
      {all.length > 0 && (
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
        </>
      )}
      {!all.length ? (
        <NoStudents course={c} />
      ) : L.length ? (
        <PersonList course={c} list={L.map(p => p.s)} />
      ) : (
        <T>{text ? `Nadie coincide con «${text}».` : only === 'risk' ? 'Nadie está en riesgo.' : 'A nadie le falta una nota.'}</T>
      )}
      <Tools>
        <Btn icon="plus" text="Estudiante" onPress={() => show(<StudentForm student={null} course={c.id} />)} style={{ flexGrow: 1 }} />
        <Btn kind="soft" icon="upload" text="Cargar lista" onPress={() => act({ do: 'roster', course: c.id })} style={{ flexGrow: 1 }} />
      </Tools>
      <LeftList course={c} />
    </>
  );
}
function Summary({ course: c, term }: { course: C; term: number }) {
  const db = useDb(),
    { now, act } = useApp(),
    x = stats(db, c, term),
    evs = assessments(db, c.id, term),
    [picked, setPicked] = useState('avg'),
    of = evs.some(e => e.id === picked) ? picked : 'avg',
    most = Math.max(1, ...x.histogram),
    pct = (a: number, b: number) => Math.round((a / b) * 100);
  if (!x.list.length || !x.hardest)
    return (
      <>
        <Seen course={c} />
        <T>Cuando cargues la primera nota vas a ver acá cómo viene el curso.</T>
      </>
    );
  return (
    <>
      <Seen course={c} />
      <H2>
        Aprueban {x.passing} de {x.list.length} ({pct(x.passing, x.list.length)}%). El promedio del curso es {fmt1(x.mean)}.
      </H2>
      <Chips
        label="Qué muestra el aula"
        value={of}
        onPick={setPicked}
        items={[{ id: 'avg', text: 'Promedio' }, ...evs.map(e => ({ id: e.id, text: e.name }))]}
      />
      <ClassMap course={c} date={now.today} show={of} onPick={s => act({ do: 'student', student: s.id, course: c.id })} />
      <Legend course={c} marks={of} />
      <Card>
        <H2>{x.hardest.low ? `Lo que más costó: ${x.hardest.e.name}` : 'Nadie quedó por debajo en ninguna evaluación'}</H2>
        {x.hardest.low > 0 && (
          <T>
            {x.hardest.low} de {x.hardest.n} no llegaron a {fmt1(x.pass)}.
          </T>
        )}
        {x.evs.map(v => (
          <Row key={v.e.id}>
            <T size={15} style={{ width: '38%' }} numberOfLines={2}>
              {v.e.name}
            </T>
            <View style={{ flex: 1, height: 12, borderRadius: 6, backgroundColor: THEME.sea, overflow: 'hidden' }}>
              <View style={{ height: 12, borderRadius: 6, width: `${(v.low / v.n) * 100}%`, backgroundColor: THEME.n1 }} />
            </View>
            <T size={15} w="700" style={{ minWidth: 46, textAlign: 'right' }}>
              {pct(v.low, v.n)}%
            </T>
          </Row>
        ))}
        <Small>Porcentaje por debajo de {fmt1(x.pass)} en cada evaluación.</Small>
      </Card>
      <Card>
        <H2>Cómo se reparten los promedios</H2>
        <View
          style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}
          accessible
          accessibilityLabel={x.histogram
            .map((n, i) => (n ? `promedio ${i + 1}: ${n}` : ''))
            .filter(Boolean)
            .join(', ')}
        >
          {x.histogram.map((n, i) => (
            <View key={i} style={{ flex: 1, alignItems: 'center' }}>
              <T size={14} w="700" maxFontSizeMultiplier={1.2}>
                {n || ''}
              </T>
              <View
                style={{
                  alignSelf: 'stretch',
                  height: (n / most) * 84,
                  borderTopLeftRadius: 6,
                  borderTopRightRadius: 6,
                  backgroundColor: FILL[level(db, c, i + 1)] ?? THEME.sea2,
                }}
              />
              <View style={{ alignSelf: 'stretch', height: 1, backgroundColor: THEME.line }} />
              <T size={14} color={THEME.ink2} maxFontSizeMultiplier={1.2}>
                {i + 1}
              </T>
            </View>
          ))}
        </View>
      </Card>
      <H2 style={{ marginBottom: -6 }}>Para acompañar de cerca</H2>
      {x.below.length ? <PersonList course={c} list={x.below.slice(0, 5).map(b => b.s)} /> : <T>Todo el curso está aprobando.</T>}
      <Btn
        text="Redactar informe del curso"
        onPress={() => router.navigate({ pathname: '/informes', params: { curso: c.id, estudiante: '' } })}
      />
    </>
  );
}
