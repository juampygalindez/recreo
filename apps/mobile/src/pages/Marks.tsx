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
  followsPlan,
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
  typeName,
  useAverages as fillAverages,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useDb } from '../lib/app.tsx';
import { AssessmentForm } from '../forms/AssessmentForm.tsx';
import { GroupMarks } from '../forms/GroupMarks.tsx';
import { ImportMarks } from '../forms/ImportMarks.tsx';
import { Screen, type Leaf } from '../ui/Frame.tsx';
import {
  Btn,
  ChipBtn,
  Chips,
  FirstStep,
  GUTTER,
  Icon,
  IconBtn,
  Input,
  CARD,
  Line,
  Link,
  RADIUS,
  Row,
  Segmented,
  SIDE,
  s as kit,
  Small,
  STICKER,
  T,
  Title,
  Tools,
} from '../ui/kit.tsx';
import { ClassMap } from '../ui/Maps.tsx';
import { Press } from '../ui/motion.tsx';
import { VoiceButton } from '../voice/VoiceButton.tsx';
import type { Query } from './Course.tsx';
import { DocButtons, DocView } from './Reports.tsx';
import { THEME } from '../ui/theme.ts';

interface TermProps {
  course: C;
  term: number;
}
const ROW = 56,
  /** Height of the top bar of `Screen`, without the status bar. */
  BAR = 52;
/** One column at a time and a keypad that walks to the next student by itself. */
export function Marks({
  course: c,
  term,
  field,
  tabs,
  title,
  tools,
  leaf,
  q,
}: TermProps & { field: ReactNode; tabs: ReactNode; title: string; tools?: ReactNode; leaf: Leaf; q: Query }) {
  const db = useDb(),
    { now, show, toast } = useApp(),
    { height: tall } = useWindowDimensions(),
    insets = useSafeAreaInsets(),
    school = schoolOf(db, c),
    st = students(db, c),
    evs = assessments(db, c.id, term),
    last = closeKey(c.id, term),
    cols = [...evs.map(e => ({ id: e.id, text: e.name })), { id: last, text: 'Cierre' }],
    L = issues(db, c, term, now),
    lock = !!closed(db, c.id, term);
  const [pick, setPick] = useState({ of: q.nota ?? '', who: q.de ?? '' }),
    [pad, setPad] = useState(0),
    typed = useRef(''),
    scroller = useRef<ScrollViewInstance>(null),
    picker = useRef<ViewInstance>(null),
    list = useRef<ViewInstance>(null);
  const blankIn = (col: string) => st.filter(s => !rawMark(db, col, s.id)).length;
  const of = cols.some(x => x.id === pick.of)
      ? pick.of
      : (L.find(i => i.kind === 'missing')?.of ?? cols.find(x => blankIn(x.id))?.id ?? cols[0]!.id),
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
    if (lock || !pad) return;
    // The row being marked stays above the keypad, with the assessments in sight while both fit
    const go = () => {
      const page = scroller.current,
        inner = page?.getInnerViewRef();
      if (!page || !inner) return;
      const fail = () => {};
      picker.current?.measureLayout(
        inner,
        (_x, head) =>
          list.current?.measureLayout(
            inner,
            (_x2, y) => {
              const view = tall - insets.top - BAR - pad,
                end = y + (at + 2) * ROW,
                want = end <= view ? 0 : end - head + 8 <= view ? head - 8 : end - view;
              page.scrollTo({ y: Math.max(0, Math.min(want, y + at * ROW)), animated: settled.current });
              settled.current = true;
            },
            fail,
          ),
        fail,
      );
    };
    if (settled.current) return go();
    const t = setTimeout(go, 120);
    return () => clearTimeout(t);
  }, [at, of, lock, tall, pad]);
  const choose = useCallback((id: string) => setPick({ of, who: id }), [of]);
  const terms = (
    <Row>
      <Segmented
        label="Período"
        value={term}
        options={school.terms.map((t, i) => [i, t.name] as const)}
        onPick={i => router.setParams({ periodo: String(i + 1) })}
      />
    </Row>
  );
  const add = () => show(<AssessmentForm course={c.id} id={null} term={term} />),
    bring = () => show(<ImportMarks course={c.id} term={term} />);
  if (!evs.length && !lock)
    return (
      <Screen back late title={title} tools={tools} field={field} tabs={tabs} leaf={leaf}>
        {terms}
        <FirstStep
          title="Agregá la primera evaluación"
          text="Una prueba, un trabajo práctico, un oral. O traé las notas que ya tenés en Excel."
        >
          <Btn kind="pri" icon="plus" text="Evaluación" onPress={add} />
          <Btn icon="upload" text="Importar Excel" onPress={bring} style={{ marginTop: 8 }} />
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
  const name = cols.find(x => x.id === of)!.text,
    chosen = evs.find(e => e.id === of),
    left = blankIn(of),
    about = chosen ? `${typeName(chosen)}${chosen.date ? `, ${shortDate(chosen.date)}` : ''}` : 'Del período';
  return (
    <Screen
      back
      late
      title={title}
      tools={tools}
      field={field}
      tabs={tabs}
      leaf={leaf}
      scroller={scroller}
      foot={
        !lock && (
          <View onLayout={e => setPad(e.nativeEvent.layout.height)}>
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
          </View>
        )
      }
    >
      {terms}
      <View ref={picker} collapsable={false} style={{ gap: 4 }}>
        <Chips label="Evaluación" value={of} items={cols} onPick={id => setPick({ of: id, who: '' })}>
          {!lock && <ChipBtn icon="plus" label="Agregar evaluación" onPress={add} />}
        </Chips>
        <Row style={{ flexWrap: 'wrap', columnGap: 16, rowGap: 0, minHeight: 44 }}>
          <Small style={{ flexGrow: 1, flexShrink: 1 }}>
            {about}. {lock ? 'Notas confirmadas' : left ? (left === 1 ? 'Falta 1' : `Faltan ${left}`) : 'Completa'}
          </Small>
          {!lock && (
            <Link
              text="Poner a varios"
              onPress={() => {
                // Stay in this column also when it ends up complete
                setPick({ of, who: '' });
                show(<GroupMarks course={c.id} term={term} of={of} />, true);
              }}
            />
          )}
          {!!chosen && !lock && (
            <Link
              text="Editar"
              accessibilityLabel={`Editar ${chosen.name}`}
              onPress={() => show(<AssessmentForm course={c.id} id={of} />)}
            />
          )}
        </Row>
      </View>
      <View ref={list} collapsable={false} style={kit.list}>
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
              low={n != null && n < school.pass && !followsPlan(db, x.id)}
              first={!i}
              on={x === who && !lock}
              min={school.min}
              max={school.max}
              onPick={choose}
            />
          );
        })}
      </View>
      <View style={kit.list}>
        {of === last && !lock && (
          <Line
            label="Completar con los promedios"
            onPress={() => {
              fillAverages(db, c, term);
              toast('Cierre completado con los promedios redondeados. Podés cambiar cualquiera.', true);
            }}
          >
            <T style={{ flex: 1 }}>Completar con los promedios</T>
          </Line>
        )}
        <Line
          label={lock ? 'Notas confirmadas' : `Revisar y confirmar. ${L.length ? plural(L.length, 'aviso', 'avisos') : 'Todo en orden'}`}
          top={of === last && !lock}
          onPress={() => show(<Review course={c} term={term} />)}
        >
          <T style={{ flex: 1 }}>{lock ? 'Notas confirmadas' : 'Revisar y confirmar'}</T>
          {!lock && L.length > 0 && <Small color={THEME.green}>{plural(L.length, 'aviso', 'avisos')}</Small>}
        </Line>
        <Line label="Ver planilla" top onPress={() => show(<DocView kind="planilla" course={c.id} term={term} />)}>
          <T style={{ flex: 1 }}>Ver planilla</T>
        </Line>
        {!lock && (
          <Line label="Importar notas de Excel" top onPress={bring}>
            <T style={{ flex: 1 }}>Importar notas de Excel</T>
          </Line>
        )}
      </View>
    </Screen>
  );
}
const PadRow = memo(
  ({
    id,
    name,
    v,
    avg,
    low,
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
    low: boolean;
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
        accessibilityLabel={`${name}, ${v || 'sin nota'}, promedio ${avg === '–' ? 'sin notas' : avg}`}
        onPress={() => onPick(id)}
        style={[s.row, first && { borderTopWidth: 0 }, on && { backgroundColor: THEME.greenSoft }]}
      >
        <T w={on ? '600' : '400'} numberOfLines={1} style={{ flex: 1 }}>
          {name}
        </T>
        <T size={14} color={THEME.ink2} maxFontSizeMultiplier={1.2}>
          prom. {avg}
        </T>
        <T
          size={v ? 16 : 14}
          w="700"
          center
          maxFontSizeMultiplier={1.2}
          color={on || bad ? THEME.paper : !v ? THEME.green : low ? THEME.red : THEME.ink}
          style={[s.mark, { backgroundColor: bad ? THEME.red : on ? THEME.green : v ? THEME.ground : THEME.greenSoft }]}
        >
          {v || 'falta'}
        </T>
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
    { undo, act } = useApp(),
    { fontScale } = useWindowDimensions(),
    keys = max <= 10 && min >= 0,
    [text, setText] = useState(value);
  useEffect(() => setText(value), [id, value]);
  const tick = () => void Haptics.selectionAsync();
  const key = (label: string, off: boolean) => {
    const is = label === value;
    return (
      <Press
        key={label}
        accessibilityLabel={label}
        accessibilityState={{ selected: is, disabled: off }}
        disabled={off}
        onPressIn={tick}
        onPress={() => onPut(label)}
        give={0.92}
        style={[s.key, { opacity: off ? 0.35 : 1 }, is && { backgroundColor: THEME.green }]}
        down={{ backgroundColor: is ? THEME.green : THEME.greenSoftDown }}
      >
        <T size={20} wide color={is ? THEME.paper : THEME.ink} maxFontSizeMultiplier={1.2}>
          {label}
        </T>
      </Press>
    );
  };
  const more = (label: string, run: () => void) => (
    <Press key={label} accessibilityLabel={label} onPressIn={tick} onPress={run} style={s.key} down={{ opacity: 0.7 }}>
      <T w="700" center numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.15}>
        {label}
      </T>
    </Press>
  );
  return (
    <View style={[s.pad, { paddingBottom: insets.bottom + 10 }]}>
      <Row>
        <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
          <T w="700" numberOfLines={2}>
            {who}
          </T>
          <Small numberOfLines={1}>{what}</Small>
        </View>
        <IconBtn icon="undo" label="Deshacer" onPress={undo} />
        {fontScale > 1.15 ? (
          <IconBtn icon="mic" label="Dictar" color={THEME.green} onPress={() => act({ do: 'voice', course })} />
        ) : (
          <VoiceButton course={course} label="Dictar" />
        )}
      </Row>
      {keys ? (
        <>
          <View style={s.keys}>{[1, 2, 3, 4, 5].map(n => key(String(n), n < min || n > max))}</View>
          <View style={s.keys}>{[6, 7, 8, 9, 10].map(n => key(String(n), n < min || n > max))}</View>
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
        <DocButtons kind="planilla" course={c.id} term={term} />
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
  row: {
    height: ROW,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: CARD,
    borderTopWidth: 1,
    borderColor: THEME.ground2,
  },
  mark: { minWidth: 52, borderRadius: 10, paddingVertical: 8, overflow: 'hidden' },
  issue: { alignItems: 'flex-start', borderTopWidth: 1, borderColor: THEME.ground2, paddingTop: 12 },
  pad: {
    backgroundColor: THEME.paper,
    borderTopWidth: 1,
    borderColor: THEME.ground2,
    paddingLeft: GUTTER,
    paddingRight: SIDE,
    paddingTop: 12,
    gap: 8,
  },
  keys: { flexDirection: 'row', gap: 8 },
  key: {
    ...STICKER,
    flex: 1,
    minHeight: 52,
    borderRadius: RADIUS,
    backgroundColor: THEME.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
