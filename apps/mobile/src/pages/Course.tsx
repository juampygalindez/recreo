import type { C, S, Tab } from '@recreo/core';
import {
  absences,
  assessments,
  average,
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
  relative,
  schoolOf,
  shortDate,
  stats,
  students,
  THEME,
} from '@recreo/core';
import { router } from 'expo-router';
import { useDeferredValue, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { NoStudents } from '../forms/RosterForm.tsx';
import { LeftList, StudentForm } from '../forms/StudentCard.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Btn, Chips, H2, Head, Icon, Input, Row, Small, T, Tools } from '../ui/kit.tsx';
import { ClassMap, Legend } from '../ui/Maps.tsx';
import { Marks } from './Marks.tsx';
import { RollAction, Turns, useRollTap, useTurn } from './Today.tsx';

const TABS: [Tab, string][] = [
  ['notas', 'Notas'],
  ['lista', 'Asistencia'],
  ['gente', 'Estudiantes'],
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
    tab = TABS.find(([k]) => k === q.tab)?.[0] ?? 'notas',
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
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: 'row', marginHorizontal: -16, paddingHorizontal: 8, borderBottomWidth: 1, borderColor: THEME.line }}
      >
        {TABS.map(([k, t]) => (
          <Pressable
            key={k}
            accessibilityRole="tab"
            accessibilityState={{ selected: k === tab }}
            onPress={() => router.setParams({ tab: k })}
            style={{
              flexGrow: 1,
              minHeight: 46,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 4,
              borderBottomWidth: 3,
              borderColor: k === tab ? THEME.ink : 'transparent',
            }}
          >
            <T size={15} w={k === tab ? '700' : '500'} maxFontSizeMultiplier={1.15}>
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
const Sea = ({ children }: { children: ReactNode }) => (
  <View style={{ backgroundColor: THEME.sea, marginHorizontal: -16, padding: 16, gap: 12 }}>{children}</View>
);
function Roll({ course: c, clase }: { course: C; clase: string | undefined }) {
  const { now } = useApp(),
    turn = useTurn(c, clase),
    tap = useRollTap(c, turn);
  return (
    <Sea>
      <T>{longDate(now.today).replace(/^./, x => x.toUpperCase())}. Tocá solo a quien falta.</T>
      <Turns course={c} turn={turn} />
      <ClassMap course={c} date={now.today} turn={turn} onPick={tap} />
      <RollAction course={c} turn={turn} />
    </Sea>
  );
}
const FILL: Record<string, string> = { n1: THEME.n1, n2: THEME.n2, n3: THEME.n3, n4: THEME.n4 };
function Person({ student: s, course: c, term, detail }: { student: S; course: C; term: number; detail: string }) {
  const { db, act } = useApp(),
    a = average(db, c, term, s.id);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${fullName(s)}, promedio ${fmt1(a) || 'sin notas'}, ${detail}`}
      onPress={() => act({ do: 'student', student: s.id, course: c.id })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 60,
        borderBottomWidth: 1,
        borderColor: THEME.line,
        backgroundColor: pressed ? THEME.paper : '#fff',
      })}
    >
      <View style={{ flex: 1 }}>
        <T w="600">{fullName(s)}</T>
        <Small>{detail}</Small>
      </View>
      <T
        w="700"
        center
        style={{ minWidth: 46, borderRadius: 6, paddingVertical: 3, overflow: 'hidden', backgroundColor: FILL[level(db, c, a)] ?? '#fff' }}
      >
        {fmt1(a) || '–'}
      </T>
      <Icon name="right" size={18} color={THEME.ink2} />
    </Pressable>
  );
}
function People({ course: c }: { course: C }) {
  const db = useDb(),
    { now, show, act } = useApp(),
    [text, setText] = useState(''),
    q = norm(useDeferredValue(text)),
    all = students(db, c),
    L = all.filter(s => norm(fullName(s)).includes(q) || norm(`${s.first} ${s.last}`).includes(q)),
    term = currentTerm(db, c, now);
  return (
    <>
      {all.length > 0 && (
        <Input
          value={text}
          onChangeText={setText}
          placeholder="Buscar estudiante"
          accessibilityLabel="Buscar estudiante"
          returnKeyType="search"
        />
      )}
      <Tools>
        <Btn icon="plus" text="Estudiante" onPress={() => show(<StudentForm student={null} course={c.id} />)} style={{ flexGrow: 1 }} />
        <Btn icon="upload" text="Cargar lista" onPress={() => act({ do: 'roster', course: c.id })} style={{ flexGrow: 1 }} />
      </Tools>
      {!all.length ? (
        <NoStudents course={c} />
      ) : L.length ? (
        <View>
          {L.map(s => {
            const notes = notesOf(db, s.id).length;
            return (
              <Person
                key={s.id}
                student={s}
                course={c}
                term={term}
                detail={[
                  plural(absences(db, s), 'falta', 'faltas'),
                  s.pending.length > 0 && `debe ${s.pending.join(' y ')}`,
                  notes > 0 && plural(notes, 'observación', 'observaciones'),
                ]
                  .filter(Boolean)
                  .join(', ')}
              />
            );
          })}
        </View>
      ) : (
        <T>Nadie coincide con «{text}».</T>
      )}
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
  if (!x.list.length || !x.hardest) return <T>Cuando cargues la primera nota vas a ver acá cómo viene el curso.</T>;
  return (
    <>
      <Sea>
        <H2>
          Aprueban {x.passing} de {x.list.length} ({pct(x.passing, x.list.length)}%). El promedio del curso es {fmt1(x.mean)}.
        </H2>
        <Chips
          label="Qué muestra el aula"
          value={of}
          onPick={setPicked}
          items={[{ id: 'avg', text: 'Promedio' }, ...evs.map(e => ({ id: e.id, text: e.name }))]}
        />
        <ClassMap course={c} date={now.today} marks={of} onPick={s => act({ do: 'student', student: s.id, course: c.id })} />
        <Legend course={c} marks={of} />
      </Sea>
      <H2>{x.hardest.low ? `Lo que más costó: ${x.hardest.e.name}` : 'Nadie quedó por debajo en ninguna evaluación'}</H2>
      {x.hardest.low > 0 && (
        <T>
          {x.hardest.low} de {x.hardest.n} no llegaron a {fmt1(x.pass)}.
        </T>
      )}
      {x.evs.map(v => (
        <Row key={v.e.id}>
          <T size={16} style={{ width: 104 }} numberOfLines={1}>
            {v.e.name}
          </T>
          <View style={{ flex: 1, height: 16, borderRadius: 4, backgroundColor: THEME.paper, overflow: 'hidden' }}>
            <View style={{ height: 16, borderRadius: 4, width: `${(v.low / v.n) * 100}%`, backgroundColor: THEME.n1 }} />
          </View>
          <T w="700" style={{ width: 46, textAlign: 'right' }}>
            {pct(v.low, v.n)}%
          </T>
        </Row>
      ))}
      <Small>Porcentaje por debajo de {fmt1(x.pass)} en cada evaluación.</Small>
      <H2 style={{ marginTop: 10 }}>Cómo se reparten los promedios</H2>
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
            <T size={14} w="700">
              {n || ''}
            </T>
            <View
              style={{
                alignSelf: 'stretch',
                height: (n / most) * 84,
                borderTopLeftRadius: 4,
                borderTopRightRadius: 4,
                backgroundColor: i + 1 < x.pass ? THEME.n2 : THEME.n3,
              }}
            />
            <View style={{ alignSelf: 'stretch', height: 1, backgroundColor: THEME.ink2 }} />
            <T size={14}>{i + 1}</T>
          </View>
        ))}
      </View>
      <H2 style={{ marginTop: 10 }}>Para acompañar de cerca</H2>
      {x.below.length ? (
        <View>
          {x.below.slice(0, 5).map(b => (
            <Person key={b.s.id} student={b.s} course={c} term={term} detail={plural(absences(db, b.s), 'falta', 'faltas')} />
          ))}
        </View>
      ) : (
        <T>Todo el curso está aprobando.</T>
      )}
      <Btn
        text="Redactar informe del curso"
        onPress={() => router.navigate({ pathname: '/informes', params: { curso: c.id, estudiante: '' } })}
      />
    </>
  );
}
