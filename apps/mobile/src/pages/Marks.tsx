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
import { Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useDb } from '../lib/app.tsx';
import { AssessmentForm } from '../forms/AssessmentForm.tsx';
import { ImportMarks } from '../forms/ImportMarks.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Btn, ChipBtn, Chips, FirstStep, Icon, Input, Link, Row, Segmented, Small, T, Title, Tools } from '../ui/kit.tsx';
import { ClassMap } from '../ui/Maps.tsx';
import type { Query } from './Course.tsx';
import { DocButtons, DocView } from './Reports.tsx';

interface TermProps {
  course: C;
  term: number;
}
const ROW = 50;
/** One column at a time and a keypad that walks to the next student by itself. */
export function Marks({ course: c, term, head, q }: TermProps & { head: ReactNode; q: Query }) {
  const db = useDb(),
    { now, show, toast } = useApp(),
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
    const go = () => scroller.current?.scrollTo({ y: Math.max(0, top.current + at * ROW - 110), animated: settled.current });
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
  }, [at, of, lock]);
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
      <Row>
        {terms}
        <Btn
          kind={L.length ? 'warn' : 'plain'}
          text={lock ? 'Confirmadas' : L.length ? plural(L.length, 'aviso', 'avisos') : 'Confirmar'}
          onPress={() => show(<Review course={c} term={term} />)}
          style={{ paddingHorizontal: 12 }}
        />
      </Row>
      <Chips label="Evaluación" items={cols} value={of} onPick={id => setPick({ of: id, who: '' })}>
        {!lock && (
          <>
            <ChipBtn icon="plus" label="Agregar evaluación" onPress={add} />
            {of !== last && (
              <ChipBtn icon="pencil" label="Editar esta evaluación" onPress={() => show(<AssessmentForm course={c.id} id={of} />)} />
            )}
            <ChipBtn icon="upload" label="Importar Excel" onPress={bring} />
          </>
        )}
      </Chips>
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
        onLayout={e => {
          top.current = e.nativeEvent.layout.y;
        }}
      >
        {st.map(s => (
          <PadRow
            key={s.id}
            id={s.id}
            name={fullName(s)}
            v={rawMark(db, of, s.id)}
            on={s === who && !lock}
            min={school.min}
            max={school.max}
            pass={school.pass}
            onPick={choose}
          />
        ))}
      </View>
    </Screen>
  );
}
const PadRow = memo(
  ({
    id,
    name,
    v,
    on,
    min,
    max,
    pass,
    onPick,
  }: {
    id: string;
    name: string;
    v: string;
    on: boolean;
    min: number;
    max: number;
    pass: number;
    onPick(id: string): void;
  }) => {
    const m = parseMark(v, min, max),
      bad = m.kind === 'error',
      low = m.kind === 'mark' && m.n < pass;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${name}, ${v || 'sin nota'}`}
        onPress={() => onPick(id)}
        style={[s.row, on && { backgroundColor: THEME.sea, borderRadius: 8 }]}
      >
        <T w={on ? '700' : '400'} numberOfLines={1} style={{ flex: 1 }}>
          {name}
        </T>
        {v ? (
          <T
            w="700"
            center
            color={bad ? THEME.red : THEME.ink}
            style={[s.mark, { backgroundColor: bad ? THEME.redSoft : low ? '#fde4cc' : 'transparent' }]}
          >
            {v}
          </T>
        ) : (
          <View style={s.mark}>
            <View style={s.blank} />
          </View>
        )}
      </Pressable>
    );
  },
);
function Keypad({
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
  const key = (label: string, run: () => void, off = false) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={off}
      onPressIn={() => void Haptics.selectionAsync()}
      onPress={run}
      style={({ pressed }) => [s.key, { opacity: off ? 0.35 : 1, backgroundColor: pressed ? '#ffe68a' : '#fff' }]}
    >
      <T size={22} w="700" maxFontSizeMultiplier={1.2}>
        {label}
      </T>
    </Pressable>
  );
  const more = (label: string, run: () => void) => (
    <Pressable key={label} accessibilityRole="button" onPress={run} style={({ pressed }) => [s.more, pressed && { opacity: 0.7 }]}>
      <T size={15} w="700" color="#fff" maxFontSizeMultiplier={1.15}>
        {label}
      </T>
    </Pressable>
  );
  return (
    <View style={[s.pad, { paddingBottom: insets.bottom + 10 }]}>
      <View
        style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingHorizontal: 4 }}
        accessibilityLiveRegion="polite"
      >
        <T w="700" color="#fff" numberOfLines={1} style={{ flexShrink: 1 }}>
          {who}
        </T>
        <T color="#fff" numberOfLines={1} style={{ flexShrink: 1 }}>
          {what}
        </T>
      </View>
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
        {more('Saltear', onSkip)}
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
      {L.map((i, k) => (
        <Row
          key={k}
          style={{
            alignItems: 'flex-start',
            backgroundColor: i.kind === 'scale' ? THEME.redSoft : THEME.paper,
            borderRadius: 8,
            padding: 12,
            paddingBottom: 2,
          }}
        >
          <Icon
            name={i.kind === 'scale' ? 'alert' : i.kind === 'term' || i.kind === 'date' ? 'calendar' : 'pencil'}
            color={i.kind === 'scale' ? THEME.red : THEME.ink}
          />
          <View style={{ flex: 1 }}>
            <T>{i.text}</T>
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
      <ClassMap course={c} date={now.today} marks="avg" still height={400} onPick={() => {}} />
      <Tools>
        <DocButtons kind="planilla" course={c.id} term={term} main />
        <Btn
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
  row: {
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 12,
    paddingRight: 8,
    borderBottomWidth: 1,
    borderColor: THEME.line,
  },
  mark: { minWidth: 48, borderRadius: 6, paddingVertical: 4, overflow: 'hidden', alignItems: 'center' },
  blank: { width: 26, height: 22, borderBottomWidth: 2, borderColor: '#7d94a8' },
  pad: { backgroundColor: THEME.ink, paddingHorizontal: 12, paddingTop: 10, gap: 6 },
  keys: { flexDirection: 'row', gap: 6 },
  key: { flex: 1, minHeight: 50, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  more: { flex: 1, minHeight: 46, borderRadius: 8, backgroundColor: '#35496e', alignItems: 'center', justifyContent: 'center' },
});
