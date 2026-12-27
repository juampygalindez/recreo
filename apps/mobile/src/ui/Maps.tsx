import type { C, E, S } from '@recreo/core';
import { attendance, badge, courseName, coursesOf, fullName, groupName, hash, legend, PALETTE, students, THEME } from '@recreo/core';
import { classroom, countryside, meadow, PERSON, person, school, SCHOOL, seats, type PersonSpec, type SchoolSpec } from '@recreo/drawings';
import { memo, useEffect, useMemo, useRef, type Ref } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useApp, useDb } from '../lib/app.tsx';
import { Icon, T, tone } from './kit.tsx';
import { Drawing, Stage, type StageHandle } from './Stage.tsx';

const Building = memo(function Building({ kind, people, colors, width }: { kind: number; people: boolean; colors: string; width: number }) {
  const of = useMemo(() => school({ colors: colors.split(' ').filter(Boolean), people }, kind), [kind, people, colors]);
  return <Drawing of={of} w={SCHOOL.w} h={SCHOOL.h} width={width} />;
});
const Pupil = memo(function Pupil({ id, shirt, state, size }: PersonSpec & { size: number }) {
  const of = useMemo(() => person({ id, shirt, state }), [id, shirt, state]),
    hop = useRef(new Animated.Value(0)).current,
    before = useRef(state);
  useEffect(() => {
    if (before.current === state) return;
    before.current = state;
    Animated.sequence([
      Animated.timing(hop, { toValue: -7, duration: 100, useNativeDriver: true }),
      Animated.timing(hop, { toValue: 0, duration: 140, useNativeDriver: true }),
    ]).start();
  }, [state, hop]);
  return (
    <Animated.View style={{ transform: [{ translateY: hop }] }}>
      <Drawing of={of} w={PERSON.w} h={PERSON.h} width={size} />
    </Animated.View>
  );
});

interface SchoolsProps {
  list: E[];
  height?: number;
  handle?: Ref<StageHandle>;
  bubble?: { school: string; text: string } | null;
  onSchool?: (id: string) => void;
  onCourse(c: C): void;
}
export function SchoolMap({ list, height, handle, bubble, onSchool, onCourse }: SchoolsProps) {
  const db = useDb(),
    specs: SchoolSpec[] = list.map(s => {
      const L = coursesOf(db, s.id);
      return { colors: [...new Set(L.map(c => PALETTE[c.color].edge))], people: L.some(c => students(db, c).length > 0) };
    });
  return (
    <Stage
      items={list}
      height={height ?? 580 + Math.max(0, Math.ceil(list.length / 2) - 2) * 310}
      signature={String(list.length)}
      plan={(w, h) => {
        const g = meadow(list.length, w, h);
        return { back: countryside(g, w, h), at: g.at };
      }}
      label="Tus escuelas"
      handle={handle}
      empty={
        <View style={s.here}>
          <T w="700" size={18} center>
            Acá va tu primera escuela
          </T>
        </View>
      }
    >
      {(x, at) => {
        const L = coursesOf(db, x.id),
          i = list.indexOf(x),
          said = bubble?.school === x.id ? bubble.text : '',
          wide = Math.max(at.w, 150);
        return (
          <View
            key={x.id}
            pointerEvents="box-none"
            style={{ position: 'absolute', alignItems: 'center', top: at.y, left: at.x - (wide - at.w) / 2, width: wide }}
          >
            <Pressable
              disabled={!onSchool || !L.length}
              onPress={() => onSchool?.(x.id)}
              accessibilityRole="button"
              accessibilityLabel={`Entrar a ${x.name}`}
              style={({ pressed }) => pressed && { transform: [{ scale: 1.04 }] }}
            >
              <Building kind={i} people={specs[i]!.people} colors={specs[i]!.colors.join(' ')} width={at.w} />
            </Pressable>
            {!!said && (
              <View style={s.bubble} pointerEvents="none">
                <T size={15} w="800" numberOfLines={1}>
                  {said}
                </T>
                <Svg width={14} height={16} style={s.tail}>
                  <Path d="M1 0V14L12 0" fill="#fff" stroke={THEME.ink} strokeWidth={2.4} strokeLinejoin="round" />
                </Svg>
              </View>
            )}
            <View style={s.sign} pointerEvents="none">
              <T w="700" size={16} center numberOfLines={2}>
                {x.name}
              </T>
            </View>
            <View style={s.rooms} pointerEvents="box-none">
              {L.map(c => {
                const empty = !students(db, c).length,
                  twin = L.some(y => y !== c && y.name === c.name),
                  k = tone(c.color);
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => onCourse(c)}
                    accessibilityRole="button"
                    accessibilityLabel={courseName(c) + (empty ? ', cargar lista' : '')}
                    style={({ pressed }) => [s.room, { backgroundColor: k.fill, borderWidth: pressed ? 3 : 2 }]}
                  >
                    <T w="700" size={15}>
                      {groupName(c)}
                      {twin ? ` ${c.subject.slice(0, 3)}.` : ''}
                    </T>
                    {empty && <Icon name="plus" size={15} />}
                  </Pressable>
                );
              })}
              {!L.length && (
                <T size={14} style={s.none}>
                  sin cursos
                </T>
              )}
            </View>
          </View>
        );
      }}
    </Stage>
  );
}
const STATE = { A: 'ausente', T: 'tarde' } as const,
  LEVEL = { n1: THEME.n1, n2: THEME.n2, n3: THEME.n3, n4: THEME.n4, none: '#ffffff', bad: '#ffffff' };
const NARROW = 'Asap Condensed';
/** The class as little people. `marks` is an assessment id or 'avg'; without it, the stage shows attendance. */
export function ClassMap({
  course: c,
  date,
  turn = 0,
  marks,
  height,
  onPick,
  still,
}: {
  course: C;
  date: string;
  /** Which class of the day, when the course has several. */
  turn?: number;
  marks?: string;
  height?: number;
  onPick(s: S): void;
  still?: boolean;
}) {
  const db = useDb(),
    { now } = useApp(),
    st = students(db, c),
    { fill, edge } = PALETTE[c.color],
    card = marks ? 50 : 34;
  const people = new Map(
    st.map((p, i) => {
      const b = marks ? badge(db, c, p.id, marks, now) : null,
        state = marks ? '' : (attendance(db, c.id, date, p.id, turn) ?? '');
      return [
        p.id,
        {
          id: p.id,
          state,
          badge: b,
          shirt: b ? LEVEL[b.level] : [edge, fill, '#ffffff', edge, fill][Math.floor(hash(i, p.last.length) * 5)]!,
        } as const,
      ];
    }),
  );
  return (
    <Stage
      items={st}
      height={height ?? Math.max(330, Math.min(900, Math.ceil(st.length / 4) * 100 + 56))}
      signature={`${st.length} ${card} ${fill}`}
      plan={(w, h) => {
        const s = seats(st.length, w, h, card);
        return { back: classroom(s, w, h, [fill, edge]), at: s.at };
      }}
      label={`Aula de ${courseName(c)}`}
    >
      {(p, at) => {
        const { state, shirt, badge: b } = people.get(p.id)!,
          dark = state === 'A',
          small = at.w < 84,
          bg = dark ? THEME.water : state === 'T' ? '#ffe0b0' : b?.level === 'bad' ? THEME.redSoft : '#fff',
          fg = dark ? '#fff' : b?.level === 'bad' ? THEME.red : THEME.ink;
        return (
          <Pressable
            key={p.id}
            disabled={!!still}
            onPress={() => onPick(p)}
            accessibilityRole="button"
            accessibilityState={marks ? {} : { selected: state !== '' }}
            accessibilityLabel={`${fullName(p)}, ${b ? b.text || 'sin nota' : state ? STATE[state] : 'presente'}`}
            style={({ pressed }) => [s.pupil, { left: at.x, top: at.y, width: at.w, height: at.h + card }, pressed && { opacity: 0.65 }]}
          >
            <Pupil id={p.id} shirt={shirt} state={state} size={at.h} />
            <View style={[s.card, { backgroundColor: bg }, small && { paddingHorizontal: 3 }]}>
              {!!b?.text && (
                <T size={17} w="800" color={fg} center style={{ lineHeight: 18 }}>
                  {b.text}
                </T>
              )}
              <T
                size={small ? 13 : 14}
                w="600"
                color={fg}
                center
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}
                style={{ fontFamily: NARROW, lineHeight: 16 }}
              >
                {p.first || p.last}
              </T>
              <T
                size={13}
                w={state ? '600' : '500'}
                color={dark ? '#fff' : state ? THEME.ink : THEME.ink2}
                center
                numberOfLines={1}
                maxFontSizeMultiplier={1.1}
                style={{ fontFamily: NARROW, lineHeight: 14 }}
              >
                {state ? STATE[state] : p.first ? p.last : ''}
              </T>
            </View>
          </Pressable>
        );
      }}
    </Stage>
  );
}
export function Legend({ course, marks }: { course: C; marks: string }) {
  const db = useDb(),
    { now } = useApp();
  return (
    <View style={s.legend}>
      {legend(db, course, marks, now).map(r => (
        <View key={r.level} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View
            style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1, borderColor: '#15233b55', backgroundColor: LEVEL[r.level] }}
          />
          <T size={15}>
            {r.text}:{' '}
            <T size={15} w="700">
              {r.count}
            </T>
          </T>
        </View>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  here: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: '34%',
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: THEME.ink,
    borderRadius: 3,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  bubble: {
    position: 'absolute',
    top: -17,
    zIndex: 2,
    backgroundColor: '#fff',
    borderWidth: 2.4,
    borderColor: THEME.ink,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
  tail: { position: 'absolute', left: '58%', bottom: -16 },
  sign: {
    marginTop: -6,
    maxWidth: 176,
    backgroundColor: '#fff',
    borderRadius: 3,
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderWidth: 2,
    borderColor: THEME.ink,
  },
  rooms: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 5, marginTop: 6, width: 176 },
  room: {
    minHeight: 42,
    minWidth: 44,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderColor: THEME.ink,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  none: { backgroundColor: '#ffffffe0', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 2 },
  pupil: { position: 'absolute', justifyContent: 'flex-end', alignItems: 'center' },
  card: {
    maxWidth: '100%',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingTop: 1,
    paddingBottom: 2,
    borderWidth: 1.5,
    borderColor: THEME.ink,
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },
});
