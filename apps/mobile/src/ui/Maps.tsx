import type { AttendanceMark, C, E, S } from '@recreo/core';
import { attendance, badge, courseName, coursesOf, fmt1, fullName, hash, students, studentState } from '@recreo/core';
import { classroom, PERSON, person, school, SCHOOL, seats, type PersonSpec } from '@recreo/drawings';
import { memo, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { Icon, T } from './kit.tsx';
import { Drawing, Stage } from './Stage.tsx';
import { INKS, THEME } from './theme.ts';

export const Building = memo(function Building({
  kind,
  people,
  colors,
  width,
}: {
  kind: number;
  people: boolean;
  colors: string;
  width: number;
}) {
  const of = useMemo(() => school({ colors: colors.split(' ').filter(Boolean), people }, kind), [kind, people, colors]);
  return <Drawing of={of} {...SCHOOL} width={width} />;
});
/** The drawing of one school, the same everywhere it appears. */
export function SchoolDrawing({ list, id, width }: { list: E[]; id: string; width: number }) {
  const db = useDb(),
    L = coursesOf(db, id);
  return (
    <Building
      kind={Math.max(
        0,
        list.findIndex(x => x.id === id),
      )}
      people={L.some(c => students(db, c).length > 0)}
      colors={[...new Set(L.map(c => INKS[c.color]))].join(' ')}
      width={width}
    />
  );
}
const Pupil = memo(function Pupil({ id, shirt, state, size }: PersonSpec & { size: number }) {
  const of = useMemo(() => person({ id, shirt, state }), [id, shirt, state]),
    fade = useRef(new Animated.Value(1)).current,
    before = useRef(state);
  useEffect(() => {
    if (before.current === state) return;
    before.current = state;
    fade.setValue(0.35);
    Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }).start();
  }, [state, fade]);
  return (
    <Animated.View style={{ opacity: fade }}>
      <Drawing of={of} {...PERSON} width={size} />
    </Animated.View>
  );
});
const CLOTHES = ['#6d8fa3', '#8fa88a', '#b98a7a', '#f1efe9', '#5f7286', '#c2a56f', '#8d7fa6', '#a9bcc4'];
const clothes = (id: string) => CLOTHES[Math.floor(hash([...id].reduce((n, c) => n + c.charCodeAt(0), 3)) * CLOTHES.length)]!;
/** The face of a student in a circle, for lists and cards. */
export const Face = memo(function Face({ id, size, shirt }: { id: string; size: number; shirt?: string }) {
  const of = useMemo(() => person({ id, shirt: shirt ?? clothes(id), state: '' }), [id, shirt]);
  return (
    <View style={{ width: size, height: size, borderRadius: size, overflow: 'hidden', backgroundColor: THEME.ground2 }}>
      <Drawing of={of} x={24} y={7} w={52} h={52} width={size} />
    </View>
  );
});

const STATE = { A: 'ausente', T: 'tarde', J: 'justif.' } as const;
export const LEVEL = {
  n1: THEME.redMid,
  n2: THEME.redSoftDown,
  n3: THEME.greenSoftDown,
  n4: THEME.greenMid,
  none: THEME.paper,
  bad: THEME.paper,
};
interface Sign {
  /** Short text under the name. */
  text: string;
  /** What a screen reader says. */
  said: string;
  bg: string;
  fg: string;
  alert?: boolean;
}
/**
 * The class at their desks. `show` is what the sign under each name says:
 * 'state' how they are doing, 'roll' who is here, 'avg' or an assessment id for marks.
 */
export function ClassMap({
  course: c,
  date,
  turn = 0,
  show,
  height,
  onPick,
  still,
}: {
  course: C;
  date: string;
  /** Which class of the day, when the course has several. */
  turn?: number;
  show: string;
  height?: number;
  onPick(s: S): void;
  still?: boolean;
}) {
  const db = useDb(),
    { now } = useApp(),
    st = students(db, c),
    card = 42;
  const sign = (p: S): Sign & { shirt: string; state: '' | AttendanceMark } => {
    if (show === 'roll') {
      const v = attendance(db, c.id, date, p.id, turn) ?? '';
      return {
        state: v,
        shirt: clothes(p.id),
        text: v ? STATE[v] : '',
        said: v === 'J' ? 'ausente con justificación' : v ? STATE[v] : 'presente',
        bg: v === 'A' ? THEME.ink2 : v ? THEME.greenSoft : 'transparent',
        fg: v === 'A' ? THEME.paper : THEME.green,
      };
    }
    if (show === 'state') {
      const x = studentState(db, c, p, now),
        risk = x.flag === 'risk',
        due = x.missing.length + x.absentAt.length > 0;
      return {
        state: '',
        shirt: clothes(p.id),
        text: fmt1(x.average) || '–',
        said: x.why,
        bg: risk ? THEME.redSoft : x.trend === 'down' ? THEME.greenSoft : THEME.paper,
        fg: risk ? THEME.red : x.trend === 'down' ? THEME.green : THEME.ink,
        alert: due,
      };
    }
    const b = badge(db, c, p.id, show, now);
    return {
      state: '',
      shirt: LEVEL[b.level],
      text: b.text || 'falta',
      said: b.text || 'sin nota',
      bg: b.level === 'bad' ? THEME.redSoft : b.text ? THEME.paper : THEME.greenSoft,
      fg: b.level === 'bad' ? THEME.red : b.text ? THEME.ink : THEME.green,
    };
  };
  return (
    <Stage
      items={st}
      height={height ?? Math.max(300, Math.min(960, Math.ceil(st.length / 4) * 100 + 56))}
      signature={String(st.length)}
      plan={(w, h) => {
        const s = seats(st.length, w, h, card);
        return { back: classroom(s, w, h, [THEME.greenSoft, THEME.green]), at: s.at };
      }}
      label={`Aula de ${courseName(c)}`}
    >
      {(p, at) => {
        const x = sign(p);
        return (
          <Pressable
            key={p.id}
            disabled={!!still}
            onPress={() => onPick(p)}
            accessibilityRole="button"
            accessibilityState={show === 'roll' ? { selected: x.state !== '' } : {}}
            accessibilityLabel={`${fullName(p)}, ${x.said}`}
            style={({ pressed }) => [s.pupil, { left: at.x, top: at.y, width: at.w, height: at.h + card }, pressed && { opacity: 0.65 }]}
          >
            <Pupil id={p.id} shirt={x.shirt} state={x.state} size={at.h} />
            {x.alert && (
              <View style={[s.alert, { right: (at.w - at.h) / 2 + at.h * 0.04, top: at.h * 0.05 }]}>
                <Icon name="alert" size={12} color={THEME.green} />
              </View>
            )}
            <View style={s.card}>
              <T size={14} narrow center numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ lineHeight: 21 }}>
                {p.first || p.last}
                {!!p.first && st.some(y => y !== p && y.first === p.first) && ` ${p.last[0]}.`}
              </T>
              {!!x.text && (
                <View style={[s.pill, { backgroundColor: x.bg }]}>
                  <T size={14} w="700" color={x.fg} center numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ lineHeight: 21 }}>
                    {x.text}
                  </T>
                </View>
              )}
            </View>
          </Pressable>
        );
      }}
    </Stage>
  );
}
/** What the signs of the 'state' view mean, only for those that are on screen. */
export function StateLegend({ course: c }: { course: C }) {
  const db = useDb(),
    { now } = useApp(),
    L = students(db, c).map(p => studentState(db, c, p, now)),
    risk = L.filter(x => x.flag === 'risk').length,
    down = L.filter(x => x.flag !== 'risk' && x.trend === 'down').length,
    due = L.filter(x => x.missing.length + x.absentAt.length).length;
  const sample = (bg: string, fg: string) => (
    <View style={{ width: 14, height: 14, borderRadius: 5, backgroundColor: bg, borderWidth: 1.5, borderColor: fg }} />
  );
  const rows: [number, string, ReactNode][] = [
    [risk, 'en riesgo', sample(THEME.redSoft, THEME.red)],
    [down, down === 1 ? 'bajó' : 'bajaron', sample(THEME.greenSoft, THEME.green)],
    [
      due,
      'con nota pendiente',
      <View key="due" style={[s.alert, { position: 'relative' }]}>
        <Icon name="alert" size={12} color={THEME.green} />
      </View>,
    ],
  ];
  return (
    <View style={s.legend}>
      {rows
        .filter(([n]) => n)
        .map(([n, text, mark]) => (
          <View key={text} style={s.key}>
            {mark}
            <T size={14} color={THEME.ink2}>
              {n} {text}
            </T>
          </View>
        ))}
    </View>
  );
}
const s = StyleSheet.create({
  pupil: { position: 'absolute', alignItems: 'center' },
  alert: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: THEME.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { maxWidth: '100%', alignItems: 'center', paddingTop: 2, gap: 1 },
  // Narrow enough for "justif." under the smallest desk of a class of forty
  pill: { borderRadius: 7, paddingHorizontal: 4, minHeight: 18 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 8 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
