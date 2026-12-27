import type { C } from '@recreo/core';
import {
  groupName,
  assessments,
  average,
  casualName,
  closed,
  closeKey,
  confirmTerm,
  fmt,
  fmt1,
  fullName,
  issues,
  kindOf,
  level,
  markValue,
  parseMark,
  plural,
  rawMark,
  reopenTerm,
  schoolOf,
  setMark,
  shortDate,
  stats,
  students,
  THEME,
  useAverages as fillAverages,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useDb } from '../lib/app.tsx';
import { AssessmentForm } from '../forms/AssessmentForm.tsx';
import { ImportMarks } from '../forms/ImportMarks.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Btn, ChipBtn, FirstStep, Icon, Input, Link, RADIUS, Row, Segmented, Small, T, Title, Tools } from '../ui/kit.tsx';
import { ClassMap } from '../ui/Maps.tsx';
import { VoiceButton } from '../voice/VoiceButton.tsx';
import type { Query } from './Course.tsx';
import { DocButtons, DocView } from './Reports.tsx';

interface TermProps {
  course: C;
  term: number;
}
const ROW = 52,
  /** Room the assessment picker takes above the list, so that it stays in sight. */
  PICKER = 100;
/** Level colours, soft enough to sit behind a number. */
const TINT: Record<string, string> = { n1: `${THEME.n1}80`, n2: `${THEME.n2}90`, n3: `${THEME.n3}90`, n4: `${THEME.n4}80` };
/** One column at a time and a keypad that walks to the next student by itself. */
export function Marks({ course: c, term, head, q }: TermProps & { head: ReactNode; q: Query }) {
  const db = useDb(),
    { now, show, toast } = useApp(),
    { height: tall } = useWindowDimensions(),
    school = schoolOf(db, c),
    st = students(db, c),
    evs = assessments(db, c.id, term),
    last = closeKey(c.id, term),
    cols = [...evs.map(e => ({ id: e.id, text: e.name })), { id: last, text: 'Cierre' }],
    L = issues(db, c, term, now),
    lock = !!closed(db, c.id, term);
  const [pick, setPick] = useState({ of: q.nota ?? '', who: q.de ?? '' }),
    typed = useRef(''),
    scroller = useRef<ScrollViewInstance>(null),
    top = useRef(0);
  const of = cols.some(x => x.id === pick.of) ? pick.of : (L.find(i => i.kind === 'missing')?.of ?? cols[0]!.id),
    blank = (id: string) => !rawMark(db, of, id),
    who = st.find(s => s.id === pick.who) ?? st.find(s => blank(s.id)) ?? st[0]!,
    at = st.indexOf(who);
  useEffect(() => {
    if (!q.nota) return;
    setPick({ of: q.nota, who: q.de ?? '' });
    router.setParams({ nota: '', de: '' });
  }, [q.nota, q.de]);
  const settled = useRef(false);
  useEffect(() => {
    if (lock) return;
    // The picker stays in sight while the row being marked fits above the keypad
    const go = () => {
      const fits = top.current + (at + 2) * ROW <= tall - 330;
      scroller.current?.scrollTo({
        y: fits ? 0 : Math.max(0, top.current - PICKER + Math.max(0, at - 3) * ROW),
        animated: settled.current,
      });
    };
    if (settled.current) return go();
    if (!at) {
      settled.current = true;
      return;
    }
    const t = setTimeout(() => {
      go();
      settled.current = true;
    }, 120);
    return () => clearTimeout(t);
  }, [at, of, lock, tall]);
  const choose = useCallback((id: string) => setPick({ of, who: id }), [of]);
  const terms = (
    <Segmented
      label="Período"
      value={term}
      options={school.terms.map((t, i) => [i, t.name] as const)}
      onPick={i => router.setParams({ periodo: String(i + 1) })}
    />
  );
  const add = () => show(<AssessmentForm course={c.id} id={null} term={term} />),
    bring = () => show(<ImportMarks course={c.id} term={term} />);
  if (!evs.length && !lock)
    return (
      <Screen back>
        {head}
        <Row>{terms}</Row>
        <FirstStep
          title="Agregá la primera evaluación"
          text="Una prueba, un trabajo práctico, un oral. O traé las notas que ya tenés en Excel."
        >
          <Btn kind="pri" icon="plus" text="Evaluación" onPress={add} />
          <Btn icon="upload" text="Importar Excel" onPress={bring} style={{ marginTop: 6 }} />
        </FirstStep>
      </Screen>
    );
  const next = (said: boolean) => {
    const n = [...st.slice(at + 1), ...st.slice(0, at)].find(s => blank(s.id)) ?? st[at + 1];
    if (said && !st.some(s => s !== who && blank(s.id))) {
      toast(`${cols.find(x => x.id === of)!.text}: ${st.length} de ${st.length}. Completa.`);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    setPick({ of, who: (n ?? who).id });
  };
  const put = (v: string) => {
    setMark(db, c.id, of, who.id, v);
    if (v) {
      typed.current = who.id;
      next(true);
    } else setPick({ of, who: who.id });
  };
  const half = () => {
    const s = st.find(x => x.id === typed.current) ?? who,
      n = markValue(db, c, of, s.id);
    if (n == null || n + 0.5 > school.max || n % 1) return toast('Primero tocá la nota y después + ½.');
    setMark(db, c.id, of, s.id, fmt(n + 0.5));
    toast(`${casualName(s)}: ${fmt(n + 0.5)}`, true);
  };
  const name = cols.find(x => x.id === of)!.text;
  return (
    <Screen
      back
      scroller={scroller}
      foot={
        !lock && (
          <Keypad
            course={c.id}
            min={school.min}
            max={school.max}
            who={casualName(who)}
            what={name + (of === last ? `, promedio ${fmt1(average(db, c, term, who.id)) || 'sin notas'}` : '')}
            value={rawMark(db, of, who.id)}
            id={who.id + of}
            onPut={put}
            onHalf={half}
            onSkip={() => next(false)}
          />
        )
      }
    >
      {head}
      <Tools>
        <View style={{ flexDirection: 'row', flexGrow: 1, minWidth: 236 }}>{terms}</View>
        <Btn
          kind={L.length ? 'warn' : 'plain'}
          text={lock ? 'Confirmadas' : L.length ? plural(L.length, 'aviso', 'avisos') : 'Confirmar'}
          onPress={() => show(<Review course={c} term={term} />)}
          style={{ paddingHorizontal: 14 }}
        />
      </Tools>
      <Picker
        value={of}
        onPick={id => setPick({ of: id, who: '' })}
        items={[
          ...evs.map(e => ({
            id: e.id,
            over: `${kindOf(e) === 'tp' ? 'TP' : 'Prueba'}${e.date ? `, ${shortDate(e.date)}` : ''}`,
            text: e.name,
            left: st.filter(s => !rawMark(db, e.id, s.id)).length,
          })),
          { id: last, over: 'Del período', text: 'Cierre', left: st.filter(s => !rawMark(db, last, s.id)).length },
        ]}
      >
        {!lock && (
          <>
            <ChipBtn icon="plus" label="Agregar evaluación" onPress={add} />
            {of !== last && (
              <ChipBtn icon="pencil" label="Editar esta evaluación" onPress={() => show(<AssessmentForm course={c.id} id={of} />)} />
            )}
            <ChipBtn icon="upload" label="Importar Excel" onPress={bring} />
          </>
        )}
      </Picker>
      {of === last && !lock && (
        <Btn
          text="Completar con los promedios"
          onPress={() => {
            fillAverages(db, c, term);
            toast('Cierre completado con los promedios redondeados. Podés cambiar cualquiera.', true);
          }}
        />
      )}
      <View
        style={s.list}
        onLayout={e => {
          top.current = e.nativeEvent.layout.y;
        }}
      >
        {st.map((x, i) => {
          const v = rawMark(db, of, x.id),
            n = markValue(db, c, of, x.id);
          return (
            <PadRow
              key={x.id}
              id={x.id}
              name={fullName(x)}
              v={v}
              avg={fmt1(average(db, c, term, x.id)) || '–'}
              tint={n == null ? '' : (TINT[level(db, c, n)] ?? '')}
              first={!i}
              on={x === who && !lock}
              min={school.min}
              max={school.max}
              onPick={choose}
            />
          );
        })}
      </View>
    </Screen>
  );
}
interface Pickable {
  id: string;
  /** "Prueba, 12 nov" or "TP, 3 oct": what it is, said before its name. */
  over: string;
  text: string;
  /** Marks still missing. */
  left: number;
}
/** The assessments of the term side by side, each one saying what it is and how much of it is missing. */
function Picker({ items, value, onPick, children }: { items: Pickable[]; value: string; onPick(id: string): void; children?: ReactNode }) {
  const scroller = useRef<ScrollViewInstance>(null),
    at = useRef(new Map<string, number>()),
    reach = () => scroller.current?.scrollTo({ x: Math.max(0, (at.current.get(value) ?? 0) - 48), animated: false });
  useEffect(() => void reach(), [value]);
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel="Evaluación"
      keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -16, flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16, alignItems: 'center' }}
    >
      {items.map(x => {
        const on = x.id === value,
          state = x.left ? (x.left === 1 ? 'Falta 1' : `Faltan ${x.left}`) : 'Completa';
        return (
          <Pressable
            key={x.id}
            accessibilityRole="button"
            accessibilityLabel={`${x.text}, ${x.over}, ${state}`}
            accessibilityState={{ selected: on }}
            onPress={() => onPick(x.id)}
            onLayout={e => {
              at.current.set(x.id, e.nativeEvent.layout.x);
              if (on) reach();
            }}
            style={[s.pick, on && { backgroundColor: THEME.waterSoft }]}
          >
            <T size={13} color={THEME.ink2} numberOfLines={1}>
              {x.over}
            </T>
            <T size={16} w="700" color={on ? THEME.water : THEME.ink} numberOfLines={1}>
              {x.text}
            </T>
            <T size={13} w="600" color={x.left ? THEME.amber : THEME.green} numberOfLines={1}>
              {state}
            </T>
          </Pressable>
        );
      })}
      {children}
    </ScrollView>
  );
}
const PadRow = memo(
  ({
    id,
    name,
    v,
    avg,
    tint,
    first,
    on,
    min,
    max,
    onPick,
  }: {
    id: string;
    name: string;
    v: string;
    avg: string;
    tint: string;
    first: boolean;
    on: boolean;
    min: number;
    max: number;
    onPick(id: string): void;
  }) => {
    const bad = parseMark(v, min, max).kind === 'error';
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${name}, ${v || 'sin nota'}`}
        onPress={() => onPick(id)}
        style={[s.row, first && { borderTopWidth: 0 }, on && { backgroundColor: THEME.waterSoft }]}
      >
        <T w={on ? '700' : '400'} numberOfLines={1} style={{ flex: 1 }}>
          {name}
        </T>
        <T size={13} color={THEME.ink2} maxFontSizeMultiplier={1.2}>
          prom. {avg}
        </T>
        {v ? (
          <T
            w="700"
            center
            maxFontSizeMultiplier={1.2}
            color={bad ? THEME.red : THEME.ink}
            style={[s.mark, { backgroundColor: bad ? THEME.redSoft : tint || THEME.sea2 }]}
          >
            {v}
          </T>
        ) : (
          <T size={13} w="700" center maxFontSizeMultiplier={1.2} color={THEME.amber} style={[s.mark, { backgroundColor: THEME.warn }]}>
            falta
          </T>
        )}
      </Pressable>
    );
  },
);
function Keypad({
  course,
  min,
  max,
  who,
  what,
  value,
  id,
  onPut,
  onHalf,
  onSkip,
}: {
  course: string;
  min: number;
  max: number;
  who: string;
  what: string;
  value: string;
  id: string;
  onPut(v: string): void;
  onHalf(): void;
  onSkip(): void;
}) {
  // Schools that mark up to 100 get a plain field instead of ten keys
  const insets = useSafeAreaInsets(),
    keys = max <= 10 && min >= 0,
    [text, setText] = useState(value);
  useEffect(() => setText(value), [id, value]);
  const key = (label: string, run: () => void, off = false) => {
    const is = label === value;
    return (
      <Pressable
        key={label}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: is, disabled: off }}
        disabled={off}
        onPressIn={() => void Haptics.selectionAsync()}
        onPress={run}
        style={({ pressed }) => [s.key, { opacity: off ? 0.35 : 1 }, (pressed || is) && { backgroundColor: THEME.waterSoft }]}
      >
        <T size={22} w="700" color={is ? THEME.water : THEME.ink} maxFontSizeMultiplier={1.2}>
          {label}
        </T>
      </Pressable>
    );
  };
  const more = (label: string, run: () => void, next = false) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      onPress={run}
      style={({ pressed }) => [s.more, next && { backgroundColor: THEME.water }, pressed && { opacity: 0.7 }]}
    >
      <T size={15} w="700" color={next ? '#fff' : THEME.ink} center maxFontSizeMultiplier={1.15}>
        {label}
      </T>
    </Pressable>
  );
  return (
    <View style={[s.pad, { paddingBottom: insets.bottom + 10 }]}>
      <Row style={{ paddingLeft: 4 }}>
        <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
          <T w="700" numberOfLines={1}>
            {who}
          </T>
          <Small numberOfLines={1}>{what}</Small>
        </View>
        <VoiceButton course={course} label="Dictar" />
      </Row>
      {keys ? (
        <>
          <View style={s.keys}>{[1, 2, 3, 4, 5].map(n => key(String(n), () => onPut(String(n)), n < min || n > max))}</View>
          <View style={s.keys}>{[6, 7, 8, 9, 10].map(n => key(String(n), () => onPut(String(n)), n < min || n > max))}</View>
        </>
      ) : (
        <Row>
          <Input
            style={{ flex: 1 }}
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            maxLength={6}
            accessibilityLabel="Nota"
            onSubmitEditing={() => onPut(text)}
            submitBehavior="submit"
          />
          <Btn text="Guardar" onPress={() => onPut(text)} />
        </Row>
      )}
      <View style={s.keys}>
        {keys && more('+ ½', onHalf)}
        {more('Ausente', () => onPut('A'))}
        {more('Borrar', () => onPut(''))}
        {more('Saltear', onSkip, true)}
      </View>
    </View>
  );
}
/** What is missing or wrong, each with the way to fix it, and the button that closes the term. */
function Review({ course: c, term }: TermProps) {
  const db = useDb(),
    { now, act, toast, show, close } = useApp(),
    on = closed(db, c.id, term),
    L = issues(db, c, term, now),
    stop = L.some(i => i.blocks),
    sheet = () => show(<DocView kind="planilla" course={c.id} term={term} />);
  if (on)
    return (
      <>
        <Title>Notas confirmadas</Title>
        <T>Quedaron cerradas el {shortDate(on)}. Para corregir algo, volvé a abrirlas.</T>
        <Tools>
          <Btn
            text="Abrir para corregir"
            onPress={() => {
              reopenTerm(db, c.id, term);
              close();
              toast('Notas abiertas para corregir.', true);
            }}
            style={{ flexGrow: 1 }}
          />
          <Btn text="Ver planilla" onPress={sheet} style={{ flexGrow: 1 }} />
        </Tools>
      </>
    );
  return (
    <>
      <Title>{L.length ? 'Antes de confirmar' : 'Todo en orden'}</Title>
      {L.length > 0 && (
        <View>
          {L.map((i, k) => (
            <Row key={k} style={[s.issue, !k && { borderTopWidth: 0 }]}>
              <Icon
                name={i.kind === 'scale' ? 'alert' : i.kind === 'term' || i.kind === 'date' ? 'calendar' : 'pencil'}
                color={i.kind === 'scale' ? THEME.red : THEME.ink2}
              />
              <View style={{ flex: 1 }}>
                <T color={i.kind === 'scale' ? THEME.red : THEME.ink}>{i.text}</T>
                <Link
                  text={i.button}
                  onPress={() => {
                    if (i.action.do === 'mark' || i.action.do === 'averages') close();
                    act(i.action);
                  }}
                />
              </View>
            </Row>
          ))}
        </View>
      )}
      {!L.length && <T>No falta ninguna nota y todas están dentro de la escala.</T>}
      <Btn
        kind="pri"
        big
        text="Confirmar notas"
        disabled={stop}
        onPress={() => {
          confirmTerm(db, c.id, term, now);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          show(<Closed course={c} term={term} />);
        }}
      />
      <Small>
        {stop
          ? 'Se habilita cuando corrijas las notas fuera de escala y pongas el cierre.'
          : L.length
            ? 'Podés confirmar igual: lo que falta queda anotado.'
            : 'Hasta que confirmes, son un borrador que solo ves vos.'}
      </Small>
      <Link text="Ver planilla" onPress={sheet} />
    </>
  );
}
function Closed({ course: c, term }: TermProps) {
  const db = useDb(),
    { now, undo, close } = useApp(),
    x = stats(db, c, term);
  return (
    <>
      <Title>{`${groupName(c)} quedó confirmado`}</Title>
      <T>
        {c.subject}, {schoolOf(db, c).terms[term]!.name}. Aprueban {x.passing} de {x.list.length}. La planilla ya está lista.
      </T>
      <ClassMap course={c} date={now.today} show="avg" still height={400} onPick={() => {}} />
      <Tools>
        <DocButtons kind="planilla" course={c.id} term={term} main />
        <Btn
          kind="soft"
          text="Deshacer"
          onPress={() => {
            undo();
            close();
          }}
        />
      </Tools>
    </>
  );
}
const s = StyleSheet.create({
  list: { backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden' },
  row: {
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderColor: THEME.line,
  },
  mark: { minWidth: 52, borderRadius: 10, paddingVertical: 6, overflow: 'hidden' },
  pick: { minWidth: 108, maxWidth: 190, borderRadius: RADIUS, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#fff' },
  issue: { alignItems: 'flex-start', borderTopWidth: 1, borderColor: THEME.line, paddingTop: 10 },
  pad: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 12, paddingTop: 10, gap: 6 },
  keys: { flexDirection: 'row', gap: 6 },
  key: { flex: 1, minHeight: 50, borderRadius: RADIUS, backgroundColor: THEME.sea2, alignItems: 'center', justifyContent: 'center' },
  more: { flex: 1, minHeight: 48, borderRadius: RADIUS, backgroundColor: THEME.sea2, alignItems: 'center', justifyContent: 'center' },
});
