import type { C, IconName, NoteKind, S, Watch } from '@recreo/core';
import {
  assessments,
  casualName,
  courseName,
  courseNotes,
  coursesOf,
  currentTerm,
  cycleAttendance,
  EVENTS,
  groupName,
  kindOf,
  lastClass,
  longDate,
  nextAssessments,
  plural,
  previousClassDate,
  recentTopics,
  relative,
  reopenRoll,
  rollButton,
  rollCount,
  rollTaken,
  saveRoll,
  schoolOf,
  setTopic,
  shortDate,
  students,
  topicOf,
  turnAt,
  turnsOn,
  watchOf,
  weekday,
  weekdayLong,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AssessmentForm } from '../forms/AssessmentForm.tsx';
import { LogSheet } from '../forms/LogSheet.tsx';
import { NoStudents } from '../forms/RosterForm.tsx';
import { useApp, useDb } from '../lib/app.tsx';
import { Block, Btn, Card, Chips, Field, H2, Icon, IconBtn, Input, Line, More, Link, Row, Small, T, Tag } from '../ui/kit.tsx';
import { KIND, KindMark } from '../ui/kinds.tsx';
import { Face } from '../ui/Maps.tsx';
import { Press } from '../ui/motion.tsx';
import { THEME } from '../ui/theme.ts';

const first = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** The class being looked at: the one asked for, or the one of the moment. */
export function useTurn(c: C, asked?: string) {
  const db = useDb(),
    { now } = useApp();
  return asked && turnsOn(db, c.id, now.today)[+asked] ? +asked : turnAt(db, c.id, now);
}
/** Only for a course with several classes today: each one has its own roll. */
export function Turns({ course: c, turn }: { course: C; turn: number }) {
  const db = useDb(),
    { now } = useApp(),
    L = turnsOn(db, c.id, now.today);
  if (L.length < 2) return null;
  return (
    <Chips
      label="Qué clase de hoy"
      value={String(turn)}
      items={L.map(k => ({ id: String(k.turn), text: `Clase de ${k.from}${rollTaken(db, c.id, now.today, k.turn) ? ' ✓' : ''}` }))}
      onPick={clase => router.setParams({ clase })}
    />
  );
}
export function RollAction({ course: c, turn }: { course: C; turn: number }) {
  const db = useDb(),
    { now, toast } = useApp(),
    n = rollCount(db, c, now.today, turn);
  if (!n.total) return null;
  return rollTaken(db, c.id, now.today, turn) ? (
    <View style={s.done}>
      <Icon name="check" color={THEME.green} />
      <T w="600" style={{ flex: 1 }}>
        Lista tomada: {plural(n.present, 'presente', 'presentes')}
      </T>
      <Link text="Cambiar" onPress={() => reopenRoll(db, c.id, now.today, turn)} />
    </View>
  ) : (
    <Btn
      kind="pri"
      big
      text={rollButton(n)}
      onPress={() => {
        saveRoll(db, c.id, now.today, turn);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        toast(`Lista de ${groupName(c)} guardada.`, true);
      }}
    />
  );
}
/** One touch: absent. Another: late. Touching after saving opens the list again. */
export function useRollTap(c: C, turn: number) {
  const db = useDb(),
    { now } = useApp();
  return (p: S) => {
    void Haptics.selectionAsync();
    if (rollTaken(db, c.id, now.today, turn)) reopenRoll(db, c.id, now.today, turn);
    cycleAttendance(db, c.id, now.today, p.id, turn);
  };
}
/** The class itself: one touch to note something, the topic, what was noted lately and what comes. */
export function Room({ course: c }: { course: C }) {
  const db = useDb(),
    { now, show } = useApp(),
    id = c.id,
    n = students(db, c).length,
    due = watchOf(db, c, now).filter(w => ['missing', 'ungraded', 'scale'].includes(w.kind));
  return (
    <>
      {!n ? <NoStudents course={c} /> : <Pad course={c} />}
      <Topics key={id + now.today} course={c} />
      {!!n && (
        <>
          <Noted course={c} />
          <Works course={c} due={due} onAdd={() => show(<AssessmentForm course={id} id={null} term={currentTerm(db, c, now)} />)} />
          <Link
            icon="chart"
            text="Ver estadísticas del curso"
            onPress={() => router.navigate({ pathname: '/estadisticas', params: { curso: id } })}
          />
        </>
      )}
      {coursesOf(db, c.school).length > 1 && (
        <View style={{ gap: 8 }}>
          <H2>Otros cursos de {schoolOf(db, c).name}</H2>
          <Chips
            label="Cambiar de curso"
            value={id}
            items={coursesOf(db, c.school).map(x => ({ id: x.id, text: courseName(x), color: x.color }))}
            onPick={x => router.setParams({ id: x, tab: 'clase', ver: '', clase: '', periodo: '' })}
          />
        </View>
      )}
    </>
  );
}
/** What a teacher notes ten times a day, each under the thumb. */
function Pad({ course: c }: { course: C }) {
  const { show, act } = useApp(),
    log = (kind: NoteKind) => show(<LogSheet course={c.id} kind={kind} />, true),
    key = (text: string, label: string, icon: IconName, color: string, onPress: () => void) => (
      <Press accessibilityLabel={label} onPress={onPress} give={0.94} style={s.key} down={{ backgroundColor: THEME.ground2 }}>
        <Icon name={icon} color={color} />
        <T narrow size={16.5} w="600" center numberOfLines={2} maxFontSizeMultiplier={1.2}>
          {text}
        </T>
      </Press>
    );
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <Press
        accessibilityLabel="Anotar quién participó o ganó un punto extra"
        onPress={() => log('good')}
        give={0.95}
        style={s.hand}
        down={{ backgroundColor: THEME.goldDown }}
      >
        <Icon name="hand" size={40} />
        <T size={18} w="700" maxFontSizeMultiplier={1.2}>
          Participó
        </T>
      </Press>
      <View style={{ flex: 1.8, gap: 8 }}>
        <View style={s.keys}>
          {key('No entregó', 'Anotar quién no entregó', 'noFile', THEME.blue, () => log('missing'))}
          {key('Conducta', 'Anotar un llamado de atención', 'alert', THEME.red, () => log('conduct'))}
        </View>
        <View style={s.keys}>
          {key('Le cuesta', 'Anotar a quién le cuesta el tema', 'help', KIND.help.fg, () => log('help'))}
          {key('Dictar', 'Dictar o escribir otra cosa', 'mic', THEME.red, () => act({ do: 'voice', course: c.id }))}
        </View>
      </View>
    </View>
  );
}
const FEW = 4;
/** What was noted today and in the last class. */
function Noted({ course: c }: { course: C }) {
  const db = useDb(),
    { now, act } = useApp(),
    [all, setAll] = useState(false),
    from = previousClassDate(db, c, now) ?? lastClass(db, c, now)?.date ?? now.today,
    L = courseNotes(db, c, from).filter(x => x.date <= now.today);
  if (!L.length) return null;
  return (
    <Block title="Lo anotado">
      {L.slice(0, all ? undefined : FEW).map((x, i) => {
        const who = casualName(x.who),
          when = x.date === now.today ? 'Hoy' : shortDate(x.date);
        return (
          <Line
            key={x.id}
            top={i > 0}
            label={[who, x.kind && EVENTS[x.kind].name, x.text, when].filter(Boolean).join(', ')}
            onPress={() => act({ do: 'student', student: x.who.id, course: c.id })}
          >
            <Face id={x.who.id} size={40} />
            <View style={{ flex: 1 }}>
              <T w="600">{who}</T>
              <Small numberOfLines={2}>
                {when}: {x.text}
              </Small>
            </View>
            <KindMark kind={x.kind} size={28} />
          </Line>
        );
      })}
      {!all && L.length > FEW && <More n={L.length - FEW} onPress={() => setAll(true)} />}
    </Block>
  );
}
/** Assessments and TPs of the course: what comes and what is still to be marked. */
function Works({ course: c, due, onAdd }: { course: C; due: Watch[]; onAdd(): void }) {
  const db = useDb(),
    { now, act } = useApp(),
    next = nextAssessments(db, c, now, 3),
    // One line per assessment that lacks marks, however many students it is
    late = new Map<string, Watch[]>();
  for (const w of due) if (w.action.do === 'mark') late.set(w.action.of, [...(late.get(w.action.of) ?? []), w]);
  const rows = assessments(db, c.id).filter(a => late.has(a.id));
  return (
    <Block title="Pruebas y TP" side={<Link icon="plus" text="Agregar" onPress={onAdd} />}>
      {next.map(({ a, kind }, i) => (
        <Line
          key={a.id}
          top={i > 0}
          label={`${a.name}, ${relative(a.date, now.today)}`}
          onPress={() => act({ do: 'assessment', course: c.id, id: a.id })}
        >
          <View style={{ flex: 1 }}>
            <T w="600">{a.name}</T>
            <Small>
              {kind === 'tp' ? 'TP' : 'Prueba'}, {first(relative(a.date, now.today)).toLowerCase()} ({shortDate(a.date)})
            </Small>
          </View>
        </Line>
      ))}
      {rows.map((a, i) => {
        const L = late.get(a.id)!,
          who = L.flatMap(w => (w.student ? [w.student.last] : []));
        return (
          <Line key={a.id} top={i + next.length > 0} label={`${a.name}, faltan notas. Completar`} onPress={() => act(L[0]!.action)}>
            <View style={{ flex: 1 }}>
              <T w="600">{a.name}</T>
              <Small>
                {who.length
                  ? `Falta la nota de ${who.slice(0, 3).join(', ')}${who.length > 3 ? ` y ${who.length - 3} más` : ''}`
                  : `${kindOf(a) === 'tp' ? 'TP' : 'Prueba'}, ${shortDate(a.date)}`}
              </Small>
            </View>
            <View>
              <Tag mood="warn" text={who.length ? `faltan ${who.length}` : 'sin corregir'} />
            </View>
          </Line>
        );
      })}
      {!next.length && !rows.length && (
        <View style={{ paddingVertical: 14, paddingLeft: 10, paddingRight: 16 }}>
          <T color={THEME.ink2}>Nada pendiente de corregir ni programado.</T>
        </View>
      )}
    </Block>
  );
}
/** What the class saw last time and what it sees today. */
function Topics({ course: c }: { course: C }) {
  const db = useDb(),
    { now, act, toast } = useApp(),
    saved = topicOf(db, c.id, now.today),
    past = recentTopics(db, c, now, 9).filter(x => x.date < now.today),
    [open, setOpen] = useState(false),
    [text, set] = useState(saved);
  useEffect(() => set(saved), [saved]);
  const save = () => {
    if (text.trim() === saved) return;
    setTopic(db, c.id, now.today, text);
    toast('Tema guardado.', true);
  };
  return (
    <Card>
      <View style={{ gap: 2 }}>
        <Small>{past[0] ? `La última clase, ${relative(past[0].date, now.today)}` : 'La última clase'}</Small>
        <T size={18} w="600">
          {past[0]?.text ?? 'Todavía no anotaste ningún tema.'}
        </T>
      </View>
      {open &&
        past.slice(1).map(x => (
          <Fragment key={x.date}>
            <View style={{ height: 1, backgroundColor: THEME.line }} />
            <View>
              <Small>{first(longDate(x.date))}</Small>
              <T>{x.text}</T>
            </View>
          </Fragment>
        ))}
      {past.length > 1 && (
        <Link icon={open ? 'minus' : 'list'} text={open ? 'Ver menos' : 'Temas anteriores'} onPress={() => setOpen(!open)} />
      )}
      <Seen course={c} />
      <View style={{ gap: 6 }}>
        <T w="600" size={14.5} color={THEME.ink2}>
          Tema de hoy
        </T>
        <Row style={{ gap: 4 }}>
          <Input
            style={{ flex: 1 }}
            value={text}
            onChangeText={set}
            onBlur={save}
            maxLength={200}
            returnKeyType="done"
            autoCapitalize="sentences"
            accessibilityLabel="Tema de hoy"
            placeholder="Qué vieron hoy"
          />
          <IconBtn icon="mic" label="Dictar el tema" color={THEME.blue} onPress={() => act({ do: 'voice', course: c.id })} />
        </Row>
      </View>
    </Card>
  );
}
/** The field for the last class, when nobody wrote down what was seen. */
function Seen({ course: c }: { course: C }) {
  const db = useDb(),
    { now, toast } = useApp(),
    previous = previousClassDate(db, c, now),
    [due] = useState(() => (previous && !topicOf(db, c.id, previous) ? previous : null)),
    [text, set] = useState('');
  if (!due) return null;
  const save = () => {
    if (text.trim() === topicOf(db, c.id, due)) return;
    setTopic(db, c.id, due, text);
    toast('Tema anotado en el libro.', true);
  };
  return (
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
  );
}
const s = StyleSheet.create({
  hand: { flex: 1, borderRadius: 14, backgroundColor: THEME.gold, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 8 },
  keys: { flexDirection: 'row', gap: 8 },
  key: {
    flex: 1,
    minHeight: 68,
    borderRadius: 14,
    backgroundColor: THEME.ground,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  done: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 16,
  },
});
