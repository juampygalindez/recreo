import type { C, Level, S, Week } from '@recreo/core';
import {
  courseName,
  courseNotes,
  courses,
  currentTerm,
  fmt,
  fmt1,
  focus,
  fullName,
  level,
  levelParts,
  notLately,
  plural,
  schoolOf,
  shortDate,
  stats,
  students,
  studentState,
  weeks,
} from '@recreo/core';
import { router } from 'expo-router';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { LogSheet } from '../forms/LogSheet.tsx';
import { NoStudents } from '../forms/RosterForm.tsx';
import { courseUrl, useApp, useDb } from '../lib/app.tsx';
import { Big, Screen } from '../ui/Frame.tsx';
import { Block, Btn, Card, FirstStep, Line, Link, More, s as kit, Segmented, Small, T } from '../ui/kit.tsx';
import { KindMark } from '../ui/kinds.tsx';
import { Face } from '../ui/Maps.tsx';
import { go, isCalm, Press } from '../ui/motion.tsx';
import { THEME, tone } from '../ui/theme.ts';

/** How one course is doing. Each block says its conclusion first; the chart is the proof. */
export function Statistics({ q }: { q: { curso?: string } }) {
  const db = useDb(),
    { now } = useApp(),
    all = courses(db),
    c = all.find(x => x.id === q.curso) ?? focus(db, now)?.course ?? all[0],
    // Here and not in the chart: the bars grow once, when the page is first seen
    grow = useRef(new Animated.Value(isCalm() ? 1 : 0)).current;
  useEffect(() => {
    go(grow, 1, 320, { delay: 90 }).start();
  }, [grow]);
  if (!c)
    return (
      <Screen field={<Big>Estadísticas</Big>}>
        <FirstStep title="Todavía no hay cursos" text="Agregá una escuela y sus cursos para ver cómo vienen.">
          <Btn kind="pri" text="Ir a mis cursos" onPress={() => router.navigate('/cursos')} />
        </FirstStep>
      </Screen>
    );
  const k = tone(c.color);
  return (
    <Screen ink={k} title={schoolOf(db, c).name} field={<Big ink={k}>Estadísticas</Big>} tabs={<Courses list={all} chosen={c} />}>
      {students(db, c).length ? <Report key={c.id} course={c} grow={grow} /> : <NoStudents course={c} />}
    </Screen>
  );
}

/** A divider for each course. They are many and long, so they scroll. */
function Courses({ list, chosen }: { list: C[]; chosen: C }) {
  const row = useRef<ScrollViewInstance>(null),
    places = useRef<Record<string, number>>({}),
    k = tone(chosen.color),
    reveal = () => row.current?.scrollTo({ x: Math.max(0, (places.current[chosen.id] ?? 0) - 16), animated: false });
  useEffect(() => {
    reveal();
  }, [chosen.id]);
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel="Curso"
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 3, paddingHorizontal: 12 }}
    >
      {list.map(x => {
        const on = x.id === chosen.id;
        return (
          <Press
            key={x.id}
            accessibilityState={{ selected: on }}
            accessibilityLabel={courseName(x)}
            onPress={() => router.setParams({ curso: x.id })}
            onLayout={e => {
              places.current[x.id] = e.nativeEvent.layout.x;
              if (on) reveal();
            }}
            style={[s.course, on ? s.chosen : { backgroundColor: k.on === '#ffffff' ? '#ffffff24' : '#171a2c17' }]}
          >
            <T size={15} w={on ? '700' : '500'} color={on ? THEME.ink : k.on}>
              {courseName(x)}
            </T>
          </Press>
        );
      })}
    </ScrollView>
  );
}

function Report({ course: c, grow }: { course: C; grow: Animated.Value }) {
  const db = useDb(),
    { now } = useApp(),
    { terms } = schoolOf(db, c),
    current = currentTerm(db, c, now),
    [term, setTerm] = useState(current),
    x = stats(db, c, term),
    marks = x.list.length > 0,
    // The marks page opens on the current term unless it is told another one
    open = (q: Record<string, string> = {}) =>
      router.navigate(courseUrl(c.id, 'notas', { ...q, ...(term !== current ? { periodo: String(term + 1) } : {}) }));
  return (
    <>
      <View style={{ gap: 10 }}>
        {terms.length > 1 && (
          <Segmented label="Período" value={term} options={terms.map((t, i) => [i, t.name] as const)} onPick={v => setTerm(v)} />
        )}
        {marks ? (
          <Passing course={c} term={term} />
        ) : (
          <FirstStep title={`Todavía no hay notas en el ${terms[term]!.name}`} text="Cargá una y acá vas a ver quiénes aprueban.">
            <Btn kind="pri" text="Poner notas" onPress={() => open()} />
          </FirstStep>
        )}
      </View>
      <Weekly course={c} grow={grow} />
      {marks && (
        <>
          <Spread course={c} term={term} />
          <Hardest course={c} term={term} onOpen={nota => open({ nota })} />
        </>
      )}
      <Look course={c} />
      <Btn
        text="Redactar informe del curso"
        onPress={() => router.navigate({ pathname: '/informes', params: { curso: c.id, estudiante: '' } })}
      />
    </>
  );
}

const PARTS: Level[] = ['n1', 'n2', 'n3', 'n4', 'none'];
const FILL: Record<Level, string> = { n1: THEME.n1, n2: THEME.n2, n3: THEME.n3, n4: THEME.n4, none: THEME.ground2 };

function Passing({ course: c, term }: { course: C; term: number }) {
  const db = useDb(),
    x = stats(db, c, term),
    p = x.pass,
    n = levelParts(db, c, term),
    words: Record<Level, string> = {
      n1: `Menos de ${fmt(p - 3)}`,
      n2: `${fmt(p - 3)} a ${fmt(p - 0.01)}`,
      n3: `${fmt(p)} a 8,99`,
      n4: '9 a 10',
      none: 'Sin nota',
    },
    shown = PARTS.filter(k => n[k]),
    // Wider than between the other parts: here is the passing line
    line = shown.find(k => k === 'n3' || k === 'n4'),
    verb = x.passing === 1 ? 'Aprueba' : 'Aprueban',
    [open, setOpen] = useState(false),
    below = students(db, c).filter(st => x.below.some(b => b.s.id === st.id));
  return (
    <>
      <Card>
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={`${verb} ${x.passing} de ${x.list.length}. El promedio del curso es ${fmt1(x.mean)}. Se aprueba con ${fmt(p)}.`}
        >
          <T size={18} w="700">
            {verb}
          </T>
          <T wide size={48} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>
            {x.passing} de {x.list.length}
          </T>
          <T color={THEME.ink2}>
            El promedio del curso es {fmt1(x.mean)}. Se aprueba con&nbsp;{fmt(p)}.
          </T>
        </View>
        <View
          style={{ flexDirection: 'row', gap: 2, height: 16, borderRadius: 8, overflow: 'hidden' }}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Estudiantes por promedio. ${shown.map(k => `${words[k]}: ${n[k]}`).join('. ')}`}
        >
          {shown.map(k => (
            <View key={k} style={{ flex: n[k], backgroundColor: FILL[k], marginLeft: k === line && k !== shown[0] ? 6 : 0 }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 }}>
          {shown.map(k => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: FILL[k] }} />
              <T size={14} color={THEME.ink2}>
                {words[k]}
              </T>
              <T size={14} w="700">
                {n[k]}
              </T>
            </View>
          ))}
        </View>
        {below.length > 0 && <Link text={open ? 'Ocultar' : 'Ver quiénes no aprueban'} onPress={() => setOpen(!open)} />}
      </Card>
      {open && below.length > 0 && (
        <View style={kit.list}>
          {below.map((st, i) => (
            <Person key={st.id} of={st} course={c} top={i > 0} />
          ))}
        </View>
      )}
    </>
  );
}

const Person = ({ of: st, course: c, top }: { of: S; course: C; top: boolean }) => {
  const { act } = useApp();
  return (
    <Line top={top} label={`Abrir la ficha de ${fullName(st)}`} onPress={() => act({ do: 'student', student: st.id, course: c.id })}>
      <Face id={st.id} size={40} />
      <T w="600" style={{ flex: 1 }}>
        {fullName(st)}
      </T>
    </Line>
  );
};

const TALL = 72;
/** What went well: taking part and extra points. */
const well = (n: number) => `${n} a favor`;
const rest = (w: Pick<Week, 'conduct' | 'missing' | 'help'>) =>
  [
    ['conduct', plural(w.conduct, 'llamado de atención', 'llamados de atención')],
    ['missing', plural(w.missing, 'entrega que faltó', 'entregas que faltaron')],
    ['help', plural(w.help, 'dificultad', 'dificultades')],
  ] as const;

function Weekly({ course: c, grow }: { course: C; grow: Animated.Value }) {
  const db = useDb(),
    { now, show } = useApp(),
    [picked, setPicked] = useState<number | null>(null),
    log = () => show(<LogSheet course={c.id} kind="good" />, true);
  if (!courseNotes(db, c).length)
    return (
      <FirstStep
        title="Todavía no anotaste nada en este curso"
        text="Con la primera participación o el primer aviso empieza la cuenta por semana."
      >
        <Btn kind="pri" text="Anotar quién participó" onPress={log} />
      </FirstStep>
    );
  const L = weeks(db, c, now),
    last = L.length - 1,
    here = L[last]!.good,
    most = Math.max(1, ...L.map(w => w.good)),
    total = L.reduce(
      (t, w) => ({ good: t.good + w.good, conduct: t.conduct + w.conduct, missing: t.missing + w.missing, help: t.help + w.help }),
      {
        good: 0,
        conduct: 0,
        missing: 0,
        help: 0,
      },
    ),
    of = picked == null ? total : L[picked]!,
    others = rest(of).filter(([k]) => of[k]),
    title = !total.good
      ? `Nada a favor en las últimas ${L.length} semanas`
      : `${here ? `Esta semana, ${well(here)}` : 'Esta semana, nada a favor todavía'}. La pasada, ${L[last - 1]!.good}`;
  return (
    <Block title={title}>
      <View style={[s.inside, { gap: 12 }]}>
        <View style={{ flexDirection: 'row' }}>
          {L.map((w, i) => (
            <Pressable
              key={w.from}
              accessibilityRole="button"
              accessibilityState={{ selected: i === picked }}
              accessibilityLabel={`Semana del ${shortDate(w.from)} al ${shortDate(w.to)}${i === last ? ', esta semana' : ''}: ${[well(w.good), ...rest(w).map(r => r[1])].join(', ')}`}
              onPress={() => setPicked(i === picked ? null : i)}
              style={[s.week, i === picked && { backgroundColor: THEME.ground }]}
            >
              <T size={13} w="700" maxFontSizeMultiplier={1.15}>
                {w.good || ' '}
              </T>
              <View style={s.plot}>
                <Animated.View
                  style={[s.bar, { height: (w.good / most) * TALL, transformOrigin: 'bottom', transform: [{ scaleY: grow }] }]}
                />
              </View>
              <T
                size={13}
                w={i === last ? '700' : '400'}
                color={i === last ? THEME.ink : THEME.ink2}
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}
              >
                {i === last ? 'Esta' : +w.from.slice(8)}
              </T>
            </Pressable>
          ))}
        </View>
        <Small accessibilityLiveRegion="polite">
          {picked == null
            ? `Participaciones y puntos extra por semana. En las ${L.length}: ${total.good}. Tocá una para ver sus números.`
            : `Del ${shortDate(L[picked]!.from)} al ${shortDate(L[picked]!.to)}: ${well(L[picked]!.good)}.`}
        </Small>
        {others.length ? (
          <View style={{ gap: 8 }}>
            {others.map(([kind, text]) => (
              <View key={kind} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <KindMark kind={kind} size={28} />
                <T style={{ flex: 1 }}>{text}</T>
              </View>
            ))}
          </View>
        ) : (
          <T>Ningún llamado de atención ni entrega que falte.</T>
        )}
      </View>
    </Block>
  );
}

function Spread({ course: c, term }: { course: C; term: number }) {
  const db = useDb(),
    x = stats(db, c, term),
    p = x.pass,
    most = Math.max(1, ...x.histogram),
    near = x.list.filter(v => v.n >= p - 1 && v.n < p).length,
    common = x.histogram.flatMap((n, i) => (n === most ? [i + 1] : [])),
    title = near
      ? `${plural(near, 'estudiante está', 'estudiantes están')} a menos de un punto de aprobar`
      : common.length > 2
        ? 'Los promedios están muy repartidos'
        : `Lo más común es un promedio de ${common.join(' o ')}`;
  return (
    <Block title={title}>
      <View style={[s.inside, { gap: 10 }]}>
        <View
          style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2 }}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Promedios de 1 a 10. ${x.histogram.flatMap((n, i) => (n ? [`${plural(n, 'estudiante', 'estudiantes')} con ${i + 1}`] : [])).join(', ')}. Se aprueba con\u00a0${fmt(p)}.`}
        >
          {x.histogram.map((n, i) => (
            <Fragment key={i}>
              {i + 1 === Math.floor(p) && <View style={s.pass} />}
              <View style={{ flex: 1, alignItems: 'center' }}>
                <T size={13} w="700" maxFontSizeMultiplier={1.15}>
                  {n || ' '}
                </T>
                <View style={[s.bar, { height: (n / most) * TALL, backgroundColor: FILL[level(db, c, i + 1)] }]} />
                <View style={{ alignSelf: 'stretch', height: 1, backgroundColor: THEME.line }} />
                <T size={13} color={THEME.ink2} maxFontSizeMultiplier={1.15}>
                  {i + 1}
                </T>
              </View>
            </Fragment>
          ))}
        </View>
        <Small>Se aprueba con {fmt(p)}: desde la línea hacia la derecha. Cada barra junta un punto, la del 6 va de 6 a 6,99.</Small>
      </View>
    </Block>
  );
}

const FEW = 3;
function Hardest({ course: c, term, onOpen }: { course: C; term: number; onOpen(nota: string): void }) {
  const db = useDb(),
    x = stats(db, c, term),
    [all, setAll] = useState(false),
    L = [...x.evs].sort((a, b) => b.low / b.n - a.low / a.n),
    top = L[0];
  if (!top) return null;
  return (
    <Block title={top.low ? `Lo que más costó: ${top.e.name}` : 'Nadie quedó abajo en ninguna evaluación'}>
      {L.slice(0, all ? undefined : FEW).map((v, i) => {
        const text = `${v.low} de ${v.n} no llegaron a ${fmt(x.pass)}`;
        return (
          <Line key={v.e.id} top={i > 0} label={`${v.e.name}: ${text}. Ver las notas`} onPress={() => onOpen(v.e.id)}>
            <View style={{ flex: 1, gap: 5 }}>
              <T w="600">{v.e.name}</T>
              <View style={s.track}>
                <View style={{ height: 8, borderRadius: 4, width: `${(v.low / v.n) * 100}%`, backgroundColor: THEME.n1 }} />
              </View>
              <Small>{text}</Small>
            </View>
          </Line>
        );
      })}
      {!all && L.length > FEW && <More n={L.length - FEW} onPress={() => setAll(true)} />}
    </Block>
  );
}

/** Who changed and who has gone unnoticed, always in the order of the list: nobody is ranked. */
function Look({ course: c }: { course: C }) {
  const db = useDb(),
    { now } = useApp(),
    [open, setOpen] = useState<string[]>([]),
    list = students(db, c),
    trend = (t: 'up' | 'down') => list.filter(st => studentState(db, c, st, now).trend === t),
    // With nothing noted yet, everybody would be here and it would say nothing
    noted = courseNotes(db, c).length > 0,
    quiet = noted ? notLately(db, c, now) : [],
    groups = [
      {
        id: 'quiet',
        title: `Hace un mes que no anotás nada de ${quiet.length === 1 ? 'alguien' : `${quiet.length} estudiantes`}`,
        hint: 'Una mirada en la próxima clase alcanza.',
        list: quiet,
      },
      { id: 'up', title: 'Subieron sus notas', hint: '', list: trend('up') },
      { id: 'down', title: 'Bajaron sus notas', hint: '', list: trend('down') },
    ].filter(g => g.list.length);
  if (!groups.length) return null;
  return (
    <Block title="Para mirar">
      {groups.map((g, k) => {
        const all = open.includes(g.id);
        return (
          <View key={g.id} style={k > 0 && { borderTopWidth: 1, borderColor: THEME.rule }}>
            <View style={{ paddingHorizontal: 10, paddingTop: 14 }}>
              <T w="700" accessibilityRole="header">
                {g.title}
              </T>
              {!!g.hint && <Small>{g.hint}</Small>}
            </View>
            {g.list.slice(0, all ? undefined : FEW).map((st, i) => (
              <Person key={st.id} of={st} course={c} top={i > 0} />
            ))}
            {!all && g.list.length > FEW && <More n={g.list.length - FEW} onPress={() => setOpen([...open, g.id])} />}
          </View>
        );
      })}
    </Block>
  );
}

const s = StyleSheet.create({
  course: {
    minHeight: 44,
    marginTop: 5,
    justifyContent: 'center',
    paddingHorizontal: 15,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  chosen: { marginTop: 0, paddingTop: 5, backgroundColor: THEME.paper },
  inside: { paddingVertical: 14, paddingLeft: 10, paddingRight: 16 },
  week: { flex: 1, minHeight: 44, alignItems: 'center', gap: 3, paddingVertical: 4, borderRadius: 8 },
  plot: {
    height: TALL,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'flex-end',
    borderBottomWidth: 1,
    borderColor: THEME.line,
  },
  bar: { width: 14, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: THEME.gold },
  pass: { alignSelf: 'stretch', width: 1.5, marginHorizontal: 3, backgroundColor: THEME.ink2 },
  track: { height: 8, borderRadius: 4, backgroundColor: THEME.ground, overflow: 'hidden' },
});
