import type { C, NoteKind, S } from '@recreo/core';
import {
  assessments,
  casualName,
  courseName,
  courseNotes,
  courses,
  deleteNote,
  editNote,
  EVENTS,
  groupName,
  kindOf,
  logEvent,
  NOTE_KINDS,
  addDays,
  students,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useDb } from '../lib/app.tsx';
import { Btn, Chips, IconBtn, Input, Link, Row, Scroller, SIDE, T, Title } from '../ui/kit.tsx';
import { KIND, KindMark } from '../ui/kinds.tsx';
import { Face } from '../ui/Maps.tsx';
import { go, Press, useGlide } from '../ui/motion.tsx';
import { Tally } from '../ui/recess.tsx';
import { THEME } from '../ui/theme.ts';
import { NoStudents } from './RosterForm.tsx';

interface Last {
  id: string;
  who: string;
  text: string;
}
/** What happened, then to whom: every touch on a face is an event, already kept. */
export function LogSheet({ course, kind: asked = 'good', pick }: { course: string; kind?: NoteKind; pick?: boolean }) {
  const db = useDb(),
    { now } = useApp(),
    [id, setId] = useState(course),
    [kind, setKind] = useState<NoteKind>(asked),
    [last, setLast] = useState<Last | null>(null),
    c = db.get('course', id);
  if (!c) return null;
  const list = students(db, c),
    today = courseNotes(db, c, now.today),
    // The last thing they had to hand in, so that nobody has to write its name
    tp = assessments(db, id)
      .filter(a => kindOf(a) === 'tp' && a.date && a.date <= now.today && a.date >= addDays(now.today, -21))
      .sort((a, b) => b.date.localeCompare(a.date))[0],
    words = kind === 'missing' && tp ? `No entregó ${tp.name}` : EVENTS[kind].text;
  const log = (s: S) => {
    const [note] = logEvent(db, [s.id], kind, now, words);
    void (kind === 'conduct'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
    AccessibilityInfo.announceForAccessibility(`${casualName(s)}: ${words}. Anotado.`);
    setLast({ id: note!, who: casualName(s), text: words });
  };
  return (
    <>
      <View style={{ paddingHorizontal: SIDE, gap: 16, paddingBottom: 12 }}>
        <Title>{`Anotar en ${groupName(c)}`}</Title>
        {pick && (
          <Chips
            label="En qué curso"
            value={id}
            items={courses(db).map(x => ({ id: x.id, text: courseName(x), color: x.color }))}
            onPick={x => {
              setId(x);
              setLast(null);
            }}
          />
        )}
        <Kinds value={kind} onPick={setKind} />
      </View>
      <Scroller style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 16 }}>
        {list.length ? <Faces course={c} kind={kind} today={today} words={words} onPick={log} /> : <NoStudents course={c} />}
      </Scroller>
      <Foot
        last={last}
        hint={list.length ? `Tocá a cada estudiante: ${words.toLowerCase()}` : ''}
        onUndo={() => {
          // The note itself, also when a detail was written after it
          if (last) deleteNote(db, last.id);
          setLast(null);
        }}
      />
    </>
  );
}
function Kinds({ value, onPick }: { value: NoteKind; onPick(k: NoteKind): void }) {
  const [width, setWidth] = useState(0),
    each = width / NOTE_KINDS.length,
    x = useGlide(NOTE_KINDS.indexOf(value) * each, 260);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Qué pasó" style={s.kinds} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 && (
        <Animated.View style={[s.marker, { width: each, transform: [{ translateX: x }] }]}>
          <View style={{ flex: 1, borderRadius: 14, backgroundColor: KIND[value].bg }} />
        </Animated.View>
      )}
      {NOTE_KINDS.map(k => (
        <Pressable
          key={k}
          accessibilityRole="radio"
          accessibilityState={{ checked: k === value }}
          accessibilityLabel={EVENTS[k].name}
          onPress={() => {
            void Haptics.selectionAsync();
            onPick(k);
          }}
          style={s.kind}
        >
          <KindMark kind={k} size={34} />
          <T
            narrow
            size={14}
            center
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            maxFontSizeMultiplier={1.15}
            color={k === value ? KIND[k].fg : THEME.ink2}
          >
            {KIND[k].short}
          </T>
        </Pressable>
      ))}
    </View>
  );
}
function Faces({
  course,
  kind,
  today,
  words,
  onPick,
}: {
  course: C;
  kind: NoteKind;
  today: ReturnType<typeof courseNotes>;
  words: string;
  onPick(s: S): void;
}) {
  const db = useDb(),
    { width, fontScale } = useWindowDimensions(),
    per = width >= 350 && fontScale < 1.2 ? 4 : 3,
    count = useMemo(() => {
      const n = new Map<string, number>();
      for (const x of today) if (x.kind === kind) n.set(x.who.id, (n.get(x.who.id) ?? 0) + 1);
      return n;
    }, [today, kind]);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
      {students(db, course).map(p => (
        <Pupil key={p.id} of={p} kind={kind} n={count.get(p.id) ?? 0} words={words} share={100 / per} onPick={onPick} />
      ))}
    </View>
  );
}
function Pupil({
  of: p,
  kind,
  n,
  words,
  share,
  onPick,
}: {
  of: S;
  kind: NoteKind;
  n: number;
  words: string;
  share: number;
  onPick(s: S): void;
}) {
  // Going back to a kind never draws its sticks again: only a count that grows does
  const was = useRef({ kind, n }),
    fresh = was.current.kind === kind && n > was.current.n;
  useEffect(() => {
    was.current = { kind, n };
  }, [kind, n]);
  return (
    <Press
      accessibilityLabel={`${casualName(p)}: ${words}${n ? `. Hoy ${n}` : ''}`}
      onPress={() => onPick(p)}
      give={0.92}
      style={[s.pupil, { width: `${share}%` }]}
      down={{ backgroundColor: THEME.ground }}
    >
      <View>
        <Face id={p.id} size={56} />
        {n > 0 && (
          <View key={kind} style={[s.badge, { backgroundColor: KIND[kind].bg }]} pointerEvents="none">
            {n > 5 ? (
              <T size={14} w="700" color={KIND[kind].fg} maxFontSizeMultiplier={1.1}>
                {n}
              </T>
            ) : (
              <Tally n={n} from={fresh ? was.current.n : n} size={17} color={KIND[kind].fg} />
            )}
          </View>
        )}
      </View>
      <View style={{ alignItems: 'center' }}>
        <T narrow center numberOfLines={1} maxFontSizeMultiplier={1.25}>
          {p.first || p.last}
        </T>
        {!!p.first && (
          <T narrow size={14} center numberOfLines={1} color={THEME.ink2} maxFontSizeMultiplier={1.25}>
            {p.last}
          </T>
        )}
      </View>
    </Press>
  );
}
/** The last thing that was noted, with the way to say more or to take it back. */
function Foot({ last, hint, onUndo }: { last: Last | null; hint: string; onUndo(): void }) {
  const { db } = useApp(),
    insets = useSafeAreaInsets(),
    [text, set] = useState<string | null>(null),
    v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    set(null);
    v.setValue(0);
    go(v, 1, 240).start();
  }, [last?.id, v]);
  const save = () => {
    if (last && text?.trim()) editNote(db, last.id, `${last.text}: ${text.trim()}`);
    set(null);
  };
  if (!last && !hint) return null;
  return (
    <View style={[s.foot, { paddingBottom: insets.bottom + 12 }]}>
      <Animated.View style={{ opacity: v, minHeight: 48, justifyContent: 'center' }}>
        {!last ? (
          <T color={THEME.ink2}>{hint}</T>
        ) : text == null ? (
          <Row style={{ gap: 16 }}>
            <View style={{ flex: 1 }}>
              <T w="700" numberOfLines={1}>
                {last.who}
              </T>
              <T size={14} color={THEME.ink2} numberOfLines={1}>
                {db.get('note', last.id)?.text ?? last.text}
              </T>
            </View>
            <Link text="Detalle" icon="pencil" accessibilityHint="Agrega un detalle a lo que anotaste" onPress={() => set('')} />
            <Link text="Deshacer" onPress={onUndo} />
          </Row>
        ) : (
          <Row style={{ gap: 8 }}>
            <Input
              autoFocus
              style={{ flex: 1 }}
              value={text}
              onChangeText={set}
              onSubmitEditing={save}
              maxLength={300}
              returnKeyType="done"
              autoCapitalize="sentences"
              accessibilityLabel={`Detalle sobre ${last.who}`}
              placeholder={`Qué más pasó con ${last.who.split(' ')[0]}`}
            />
            {text.trim() ? (
              <Btn kind="pri" text="Guardar" onPress={save} />
            ) : (
              <IconBtn icon="close" label="Sin detalle" onPress={() => set(null)} />
            )}
          </Row>
        )}
      </Animated.View>
    </View>
  );
}
const s = StyleSheet.create({
  kinds: { flexDirection: 'row' },
  kind: { flex: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: 4 },
  marker: { position: 'absolute', left: 0, top: 0, bottom: 0, paddingHorizontal: 1 },
  pupil: { alignItems: 'center', gap: 4, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 16 },
  badge: {
    position: 'absolute',
    right: -12,
    bottom: -4,
    minWidth: 26,
    height: 26,
    paddingHorizontal: 4,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: THEME.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foot: { paddingHorizontal: SIDE, paddingTop: 12, backgroundColor: THEME.paper, borderTopWidth: 1, borderColor: THEME.rule },
});
