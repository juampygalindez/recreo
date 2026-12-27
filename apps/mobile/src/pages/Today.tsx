import type { C, IconName, S, Watch } from '@recreo/core';
import {
  assessments,
  classesOn,
  closesOn,
  courseName,
  coursesOf,
  currentTerm,
  cycleAttendance,
  digest,
  focus,
  groupName,
  kindOf,
  lastClass,
  longDate,
  minutes,
  nextAssessments,
  plural,
  recentTopics,
  relative,
  reopenRoll,
  rollButton,
  rollCount,
  rollTaken,
  saveRoll,
  schoolOf,
  schools,
  setRoll,
  setTopic,
  shortDate,
  students,
  tasks,
  THEME,
  topicOf,
  turnAt,
  turnsOn,
  usesRoll,
  watchList,
  watchOf,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AssessmentForm } from '../forms/AssessmentForm.tsx';
import { NoStudents } from '../forms/RosterForm.tsx';
import { courseUrl, useApp, useDb } from '../lib/app.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Btn, Card, Chips, H1, H2, Head, Icon, IconBtn, Input, Link, Row, Segmented, Small, Swatch, T, Tag, tone } from '../ui/kit.tsx';
import { ClassMap, Face, SchoolDrawing, StateLegend } from '../ui/Maps.tsx';

export const toRoom = (id: string, ver?: string, clase = '') => ({
  pathname: '/aula/[id]' as const,
  params: { id, clase, ...(ver ? { ver } : {}) },
});
const first = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function Today() {
  const db = useDb(),
    { now, act } = useApp(),
    f = focus(db, now),
    day = classesOn(db, now.today),
    rest = day.filter(k => !(f?.slot && k.course.id === f.course.id && k.from === f.slot.from)),
    list = schools(db),
    enter = (c: C, turn?: number) =>
      students(db, c).length
        ? router.navigate(toRoom(c.id, undefined, turn == null ? '' : String(turn)))
        : act({ do: 'roster', course: c.id });
  return (
    <Screen>
      <View>
        <H1>{first(longDate(now.today))}</H1>
        <T color={THEME.ink2}>
          {!list.length
            ? 'Agregá una escuela y sus cursos para empezar.'
            : day.length
              ? `${plural(day.length, 'clase', 'clases')} hoy`
              : 'Hoy no tenés clases'}
        </T>
      </View>
      {!list.length && <Btn kind="pri" big text="Ir a mis cursos" onPress={() => router.navigate('/cursos')} />}
      {f && <Moment course={f.course} when={f.when} slot={f.slot} onEnter={() => enter(f.course, f.slot?.turn)} />}
      {rest.length > 0 && (
        <Block title={f?.slot ? 'El resto del día' : 'Las clases de hoy'}>
          {rest.map((k, i) => {
            const over = minutes(k.to) <= minutes(now.time),
              topic = topicOf(db, k.course.id, now.today);
            return (
              <Line
                key={k.course.id + k.from}
                top={i > 0}
                label={`${k.from}, ${courseName(k.course)}`}
                onPress={() => enter(k.course, k.turn)}
              >
                <T w="600" color={over ? THEME.ink2 : THEME.ink} style={{ width: 46, fontVariant: ['tabular-nums'] }}>
                  {k.from}
                </T>
                <View style={{ flex: 1 }}>
                  <Row style={{ gap: 7 }}>
                    <Swatch color={k.course.color} size={16} />
                    <T w="600" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {courseName(k.course)}
                    </T>
                  </Row>
                  <Small numberOfLines={1}>{topic ? `Vieron: ${topic}` : over ? 'Sin tema anotado' : schoolOf(db, k.course).name}</Small>
                </View>
              </Line>
            );
          })}
        </Block>
      )}
      <Watching list={digest(db, now)} all={watchList(db, now).length} />
      <Tasks />
    </Screen>
  );
}
/** The class of the moment, with what a teacher tries to remember in the corridor. */
function Moment({
  course: c,
  when,
  slot,
  onEnter,
}: {
  course: C;
  when: string;
  slot: ReturnType<typeof turnsOn>[number] | undefined;
  onEnter(): void;
}) {
  const db = useDb(),
    { now, act } = useApp(),
    last = lastClass(db, c, now),
    next = nextAssessments(db, c, now, 1)[0],
    school = schoolOf(db, c),
    { fill, edge } = tone(c.color);
  return (
    <View style={s.moment}>
      <View style={[s.scene, { backgroundColor: fill }]}>
        <View style={{ flex: 1, gap: 2, paddingBottom: 14 }}>
          <T w="700" size={14} color={edge}>
            {when === 'work'
              ? `Cierra ${relative(closesOn(db, c, now), now.today)}`
              : when === 'now'
                ? `Ahora, hasta las ${slot!.to}`
                : `A las ${slot!.from}`}
          </T>
          <H1 size={24}>{groupName(c)}</H1>
          <T numberOfLines={2}>{c.subject}</T>
          <Small color={THEME.ink} numberOfLines={2}>
            {[school.name, slot?.room].filter(Boolean).join(', ')}
          </Small>
        </View>
        <View style={{ alignSelf: 'flex-end' }}>
          <SchoolDrawing list={schools(db)} id={c.school} width={172} />
        </View>
      </View>
      <View style={{ padding: 16, gap: 14 }}>
        <Fact icon="list" title={last ? `Última clase, ${relative(last.date, now.today)}` : 'Última clase'}>
          {last ? last.topic : 'Todavía no anotaste ningún tema.'}
        </Fact>
        {next && (
          <Fact icon="flag" title={`${kindOf(next.a) === 'tp' ? 'TP' : 'Prueba'} ${relative(next.a.date, now.today)}`}>
            {next.a.name}
          </Fact>
        )}
        <Row>
          <Btn kind="pri" big text="Abrir la clase" onPress={onEnter} style={{ flex: 1 }} />
          <Btn big icon="mic" text="Dictar" onPress={() => act({ do: 'voice', course: c.id })} />
        </Row>
      </View>
    </View>
  );
}
const Fact = ({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) => (
  <Row style={{ alignItems: 'flex-start' }}>
    <View style={{ paddingTop: 1 }}>
      <Icon name={icon} size={20} color={THEME.water} />
    </View>
    <View style={{ flex: 1 }}>
      <Small>{title}</Small>
      <T w="600">{children}</T>
    </View>
  </Row>
);
/** A titled list on one white block. */
export const Block = ({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) => (
  <View style={{ gap: 8, marginTop: 8 }}>
    <Row style={{ justifyContent: 'space-between', minHeight: 28 }}>
      <H2 style={{ flexShrink: 1 }}>{title}</H2>
      {side}
    </Row>
    <View style={s.list}>{children}</View>
  </View>
);
export const Line = ({ children, label, top, onPress }: { children: ReactNode; label: string; top?: boolean; onPress(): void }) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={label}
    onPress={onPress}
    style={({ pressed }) => [s.line, pressed && { backgroundColor: THEME.paper }]}
  >
    {top && <View style={s.hair} />}
    {children}
    <Icon name="right" size={16} color={THEME.ink2} />
  </Pressable>
);
const LOOK: Record<Watch['kind'], [IconName, keyof typeof SOFT]> = {
  scale: ['alert', 'red'],
  risk: ['alert', 'red'],
  missing: ['pencil', 'amber'],
  ungraded: ['pencil', 'amber'],
  drop: ['down', 'amber'],
  absences: ['user', 'amber'],
  topic: ['list', 'green'],
  soon: ['flag', 'green'],
};
const SOFT = { red: [THEME.redSoft, THEME.red], amber: [THEME.warn, THEME.amber], green: [THEME.waterSoft, THEME.water] } as const;
function Watching({ list, all, title = 'Para mirar' }: { list: Watch[]; all?: number; title?: string }) {
  const { act } = useApp(),
    [open, set] = useState(false),
    few = 5,
    shown = open || list.length <= few + 1 ? list : list.slice(0, few);
  if (!list.length)
    return all == null ? null : (
      <Block title={title}>
        <View style={{ padding: 16 }}>
          <T>Todo al día: ninguna nota pendiente y nadie en riesgo.</T>
        </View>
      </Block>
    );
  return (
    <Block title={title}>
      {shown.map((w, i) => {
        const [icon, mood] = LOOK[w.kind];
        return (
          <Line key={w.id} top={i > 0} label={`${w.title}. ${w.detail}. ${w.button}`} onPress={() => act(w.action)}>
            {w.student ? (
              <Face id={w.student.id} size={40} />
            ) : (
              <View style={[s.dot, { backgroundColor: SOFT[mood][0] }]}>
                <Icon name={icon} size={19} color={SOFT[mood][1]} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <T w="600">{w.title}</T>
              <Small>{w.detail}</Small>
            </View>
          </Line>
        );
      })}
      {shown.length < list.length && (
        <Pressable
          accessibilityRole="button"
          onPress={() => set(true)}
          style={({ pressed }) => [s.line, { justifyContent: 'center' }, pressed && { backgroundColor: THEME.paper }]}
        >
          <View style={s.hair} />
          <T w="600" size={15.5} color={THEME.water}>
            Ver {list.length - few} más
          </T>
        </Pressable>
      )}
    </Block>
  );
}
function Tasks() {
  const db = useDb(),
    { now, act } = useApp(),
    [all, setAll] = useState(false),
    L = tasks(db, now);
  if (!L.length) return null;
  return (
    <Block title="Pendientes" side={L.length > 4 && !all && <Link text={`Ver ${L.length - 4} más`} onPress={() => setAll(true)} />}>
      {L.slice(0, all ? undefined : 4).map((x, i) => (
        <View key={x.id} style={s.line}>
          {i > 0 && <View style={s.hair} />}
          <View style={{ flex: 1 }}>
            <Row style={{ gap: 7 }}>
              {x.course && <Swatch color={x.course.color} size={16} />}
              <T w="600" style={{ flexShrink: 1 }}>
                {x.title}
              </T>
            </Row>
            <Small>{x.detail}</Small>
          </View>
          <Btn
            text={x.button}
            accessibilityLabel={`${x.button}: ${x.title}`}
            onPress={() => act(x.action)}
            style={{ maxWidth: 130, paddingHorizontal: 14 }}
          />
        </View>
      ))}
    </Block>
  );
}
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
/** The notebook of one course: what was seen, what comes, and how everyone is doing. */
export function Room({ course: c, ver, clase }: { course: C; ver: string | undefined; clase: string | undefined }) {
  const db = useDb(),
    { now, act, show } = useApp(),
    id = c.id,
    rolls = usesRoll(db, c),
    roll = rolls && ver === 'lista',
    turn = useTurn(c, clase),
    tap = useRollTap(c, turn),
    school = schoolOf(db, c),
    n = students(db, c).length,
    slot = turnsOn(db, id, now.today)[turn],
    t = minutes(now.time),
    when = !slot
      ? ''
      : t < minutes(slot.from)
        ? `Hoy a las ${slot.from}`
        : t < minutes(slot.to)
          ? `Ahora, hasta las ${slot.to}`
          : `Hoy fue de ${slot.from} a ${slot.to}`,
    due = watchOf(db, c, now).filter(w => ['missing', 'ungraded', 'scale'].includes(w.kind));
  return (
    <Screen back>
      <Head title={groupName(c)} sub={`${c.subject}, ${school.name}`} swatch={c.color}>
        {!!when && <Tag icon="clock" mood="good" text={[when, slot!.room].filter(Boolean).join(', ')} />}
      </Head>
      <Topics key={id + now.today} course={c} />
      {!n ? (
        <NoStudents course={c} />
      ) : (
        <>
          <Row>
            <Btn kind="pri" big icon="mic" text="Dictar" onPress={() => act({ do: 'voice', course: id })} style={{ flex: 1 }} />
            <Btn big icon="pencil" text="Cargar notas" onPress={() => router.navigate(courseUrl(id, 'notas'))} style={{ flex: 1 }} />
          </Row>
          <Works course={c} due={due} onAdd={() => show(<AssessmentForm course={id} id={null} term={currentTerm(db, c, now)} />)} />
          <View style={{ gap: 10, marginTop: 8 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <H2>{roll ? 'Asistencia de hoy' : 'Cómo va cada uno'}</H2>
              {!roll && <Link text="Ver lista" onPress={() => router.navigate(courseUrl(id, 'gente'))} />}
            </Row>
            {rolls && (
              <Row>
                <Segmented
                  label="Qué ver en el aula"
                  value={roll ? 'lista' : 'estado'}
                  options={[
                    ['estado', 'Cómo van'],
                    ['lista', 'Asistencia'],
                  ]}
                  onPick={v => router.setParams({ ver: v })}
                />
              </Row>
            )}
            {roll ? (
              <>
                <Turns course={c} turn={turn} />
                <T color={THEME.ink2}>
                  {rollTaken(db, id, now.today, turn) ? 'La lista quedó guardada.' : 'Tocá solo a quien falta. Otro toque: llegó tarde.'}
                </T>
                <ClassMap course={c} date={now.today} turn={turn} show="roll" onPick={tap} />
                <RollAction course={c} turn={turn} />
              </>
            ) : (
              <>
                <StateLegend course={c} />
                <ClassMap course={c} date={now.today} show="state" onPick={p => act({ do: 'student', student: p.id, course: id })} />
              </>
            )}
          </View>
          {!rolls && (
            <Link
              icon="plus"
              text="Tomar asistencia en este curso"
              onPress={() => (setRoll(db, id, true), router.setParams({ ver: 'lista' }))}
            />
          )}
        </>
      )}
      {coursesOf(db, c.school).length > 1 && (
        <View style={{ gap: 8, marginTop: 8 }}>
          <H2>Otros cursos de {school.name}</H2>
          <Chips
            label="Cambiar de aula"
            value={id}
            items={coursesOf(db, c.school).map(x => ({ id: x.id, text: courseName(x), color: x.color }))}
            onPick={x => router.setParams({ id: x, ver: ver ?? '', clase: '' })}
          />
        </View>
      )}
    </Screen>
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
        <View style={{ padding: 16 }}>
          <T color={THEME.ink2}>Nada pendiente de corregir ni programado.</T>
        </View>
      )}
    </Block>
  );
}
/** What the class saw last time and what it sees today. */
export function Topics({ course: c }: { course: C }) {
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
          <IconBtn icon="mic" label="Dictar el tema" color={THEME.water} onPress={() => act({ do: 'voice', course: c.id })} />
        </Row>
      </View>
    </Card>
  );
}
const s = StyleSheet.create({
  moment: { backgroundColor: '#fff', borderRadius: 22, overflow: 'hidden' },
  scene: { flexDirection: 'row', paddingLeft: 16, paddingTop: 16, overflow: 'hidden' },
  list: { backgroundColor: '#fff', borderRadius: 18, overflow: 'hidden' },
  line: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 11 },
  hair: { position: 'absolute', left: 16, right: 16, top: 0, height: 1, backgroundColor: THEME.line },
  dot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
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
