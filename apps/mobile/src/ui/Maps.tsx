import type { C, E, S } from '@recreo/core';
import { attendance, badge, courseName, coursesOf, fullName, hash, legend, PALETTE, students, THEME } from '@recreo/core';
import type { Ref } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { Icon, T, tone } from './kit.tsx';
import { Stage, type StageHandle } from './Stage.tsx';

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
    specs = list.map(s => {
      const L = coursesOf(db, s.id);
      return { id: s.id, colors: [...new Set(L.map(c => PALETTE[c.color].edge))], people: L.some(c => students(db, c).length > 0) };
    });
  return (
    <Stage
      items={list}
      height={height ?? 540 + Math.max(0, Math.ceil(list.length / 2) - 2) * 310}
      signature={JSON.stringify(specs)}
      paint={w => w.showSchools(specs)}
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
          said = bubble?.school === x.id ? bubble.text : '',
          a = at.style,
          w = Number(a.width ?? 0),
          wide = Math.max(w, 150),
          box = w ? { ...a, width: wide, left: Number(a.left) - (wide - w) / 2 } : a;
        return (
          <View key={x.id} pointerEvents="box-none" style={[{ alignItems: 'center' }, box, at.flat && s.flatSchool]}>
            {!!said && (
              <View style={[s.bubble, at.flat ? { marginBottom: 6 } : { position: 'absolute', top: -20 }]}>
                <T size={15} w="700" color="#fff" numberOfLines={1}>
                  {said}
                </T>
              </View>
            )}
            {!at.flat && (
              <Pressable
                disabled={!onSchool || !L.length}
                onPress={() => onSchool?.(x.id)}
                accessibilityRole="button"
                accessibilityLabel={`Entrar a ${x.name}`}
                style={{ width: w || '100%', height: at.tall }}
              />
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
                    style={({ pressed }) => [s.room, { backgroundColor: k.fill, borderColor: k.edge, borderWidth: pressed ? 3 : 1.5 }]}
                  >
                    <T w="700" size={15}>
                      {c.name}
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
  marks,
  height,
  onPick,
  still,
}: {
  course: C;
  date: string;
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
        state = marks ? '' : (attendance(db, c.id, date, p.id) ?? '');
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
  const specs = [...people.values()].map(({ id, shirt, state }) => ({ id, shirt, state }));
  return (
    <Stage
      items={st}
      height={height ?? Math.max(330, Math.min(900, Math.ceil(st.length / 4) * 100 + 56))}
      signature={c.id + JSON.stringify(specs)}
      paint={w => w.showClass(`${c.id}-${marks ? 'm' : 'a'}`, specs, [fill, edge], card)}
      label={`Aula de ${courseName(c)}`}
    >
      {(p, at) => {
        const { state, badge: b } = people.get(p.id)!,
          dark = state === 'A',
          bg = dark
            ? THEME.water
            : state === 'T'
              ? '#ffe0b0'
              : b?.level === 'bad'
                ? THEME.redSoft
                : at.flat && b && b.level !== 'none'
                  ? LEVEL[b.level]
                  : '#fffffff0',
          fg = dark ? '#fff' : b?.level === 'bad' ? THEME.red : THEME.ink;
        return (
          <Pressable
            key={p.id}
            disabled={!!still}
            onPress={() => onPick(p)}
            accessibilityRole="button"
            accessibilityState={marks ? {} : { selected: state !== '' }}
            accessibilityLabel={`${fullName(p)}, ${b ? b.text || 'sin nota' : state ? STATE[state] : 'presente'}`}
            style={({ pressed }) => [
              s.pupil,
              at.style,
              at.flat ? { minHeight: 52, width: '31%' } : { height: at.tall + card },
              pressed && { opacity: 0.65 },
            ]}
          >
            <View style={[s.card, { backgroundColor: bg }, at.small && { paddingHorizontal: 3 }]}>
              {!!b?.text && (
                <T size={17} w="800" color={fg} center style={{ lineHeight: 18 }}>
                  {b.text}
                </T>
              )}
              <T
                size={at.small ? 13 : 14}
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
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  flatSchool: { width: '100%', backgroundColor: '#ffffffb0', borderRadius: 12, padding: 14 },
  bubble: { backgroundColor: THEME.ink, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 4, zIndex: 2 },
  sign: {
    marginTop: -6,
    maxWidth: 176,
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderBottomWidth: 2,
    borderColor: '#15233b26',
  },
  rooms: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 5, marginTop: 6, width: 176 },
  room: {
    minHeight: 42,
    minWidth: 44,
    paddingHorizontal: 10,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  none: { backgroundColor: '#ffffffe0', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 2 },
  pupil: { justifyContent: 'flex-end', alignItems: 'center' },
  card: {
    maxWidth: '100%',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingTop: 1,
    paddingBottom: 2,
    borderBottomWidth: 1,
    borderColor: '#15233b2b',
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 },
});
