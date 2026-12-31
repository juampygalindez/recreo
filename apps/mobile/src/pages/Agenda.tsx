import type { C, Class, Now, Store, Watch } from '@recreo/core';
import {
  addDays,
  calendar,
  casualName,
  classesOn,
  comingUp,
  courseName,
  courseNotes,
  courses,
  digest,
  EVENTS,
  focus,
  groupName,
  isGood,
  kindOf,
  lastClass,
  lastCourse,
  longDate,
  minutes,
  monthName,
  nextAssessments,
  plural,
  relative,
  rememberCourse,
  schoolOf,
  setReminderDone,
  shortDate,
  students,
  tasks,
  topicOf,
  weekday,
  weekdayLong,
  weekdayShort,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ReminderForm } from '../forms/ReminderForm.tsx';
import { markOf, useOpenDate } from './Calendar.tsx';
import { toRoom, useApp, useDb } from '../lib/app.tsx';
import { Dividers, Screen } from '../ui/Frame.tsx';
import { Block, Btn, CourseTile, H2, Icon, IconBtn, INSET, Line, Link, More, Peel, s as kit, SIDE, Small, STICKER, T } from '../ui/kit.tsx';
import { Face } from '../ui/Maps.tsx';
import { Pad } from '../forms/Pad.tsx';
import { Press, useGlide, useWay } from '../ui/motion.tsx';
import { Hop, Stone, Tally } from '../ui/recess.tsx';
import { THEME } from '../ui/theme.ts';

const first = (t: string) => t[0]!.toUpperCase() + t.slice(1);
/** "38 min", "1 h 20". */
const span = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ''}`);
/** What went well that day: who took part and the extra points. */
const wellOn = (db: Store, L: C[], date: string) =>
  L.reduce((n, c) => n + courseNotes(db, c, date).filter(x => x.date === date && isGood(x.kind)).length, 0);

/** The diary: the class of the moment, one touch to note something in it, and the rest of the day by the hour. */
export function Agenda() {
  const db = useDb(),
    { now, act, show } = useApp(),
    { dia } = useLocalSearchParams<{ dia?: string }>(),
    day = dia || now.today,
    isToday = day === now.today,
    way = useWay(day),
    go = (d: string) => router.setParams({ dia: d === now.today ? '' : d }),
    step = useRef(go);
  step.current = go;
  const dayRef = useRef(day);
  dayRef.current = day;
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 22 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > 56) step.current(addDays(dayRef.current, g.dx < 0 ? 1 : -1));
        },
      }),
    [],
  );
  const f = focus(db, now),
    list = classesOn(db, day),
    all = courses(db),
    slot = isToday ? f?.slot : undefined,
    enter = (c: C, turn?: number) => {
      rememberCourse(db, c.id);
      if (students(db, c).length) router.navigate(toRoom(c.id, '', turn ? String(turn) : ''));
      else act({ do: 'roster', course: c.id });
    },
    used = lastCourse(db);
  return (
    <Screen
      title={first(monthName(day).split(' de ')[0]!)}
      tools={
        <>
          {!isToday && (
            <Press
              accessibilityLabel="Volver a hoy"
              onPress={() => go(now.today)}
              style={s.today}
              down={{ backgroundColor: THEME.greenSoft }}
            >
              <T size={14} w="700" color={THEME.green}>
                Hoy
              </T>
            </Press>
          )}
          <IconBtn icon="calendar" label="Ver el mes" color={THEME.paper} onPress={() => router.navigate('/calendario')} />
        </>
      }
      tabs={<Week day={day} now={now} onPick={go} />}
      leaf={{ on: day, way }}
    >
      {!all.length ? (
        <>
          <Plain title="Tu agenda">Agregá una escuela y sus cursos para empezar.</Plain>
          <Btn kind="pri" big text="Ir a mis cursos" onPress={() => router.navigate('/cursos')} />
        </>
      ) : (
        <>
          <View {...swipe.panHandlers} style={{ flexGrow: 1, gap: 32 }}>
            {slot ? (
              <Moment
                slot={slot}
                running={f!.when === 'now'}
                onEnter={() => enter(slot.course, slot.turn)}
                onDaily={() => {
                  rememberCourse(db, slot.course.id);
                  act({ do: 'daily', course: slot.course.id });
                }}
              />
            ) : (
              <Quiet day={day} list={list} />
            )}
            {isToday && (
              <View style={{ gap: 12 }}>
                <H2>{slot ? `Anotar en ${slot.course.name}` : 'Anotar'}</H2>
                <Pad course={slot?.course ?? used ?? list.at(-1)?.course ?? all[0]!} pick={!slot} marks />
              </View>
            )}
            <Hours day={day} list={list} current={slot} onEnter={enter} />
            {isToday && (
              <>
                <Pending />
                {/* Assessments to come are told below, by date */}
                <Watching list={digest(db, now).filter(w => w.kind !== 'soon')} />
                <Coming />
              </>
            )}
            {!isToday && <Link icon="plus" text="Recordatorio para este día" onPress={() => show(<ReminderForm id={null} date={day} />)} />}
          </View>
          {/* Outside the swipe: sliding the row moves the courses, not the day */}
          {isToday && <MyCourses list={used ? [used, ...all.filter(c => c.id !== used.id)] : all} onEnter={enter} />}
        </>
      )}
    </Screen>
  );
}
/** Monday to Sunday, a divider for each day. A dot for each class. */
function Week({ day, now, onPick }: { day: string; now: Now; onPick(d: string): void }) {
  const db = useDb(),
    monday = addDays(day, -((weekday(day) + 6) % 7)),
    days = Array.from({ length: 7 }, (_, i) => {
      const id = addDays(monday, i),
        n = classesOn(db, id).length;
      return { id, n, label: `${longDate(id)}${id === now.today ? ', hoy' : ''}: ${n ? plural(n, 'clase', 'clases') : 'sin clases'}` };
    });
  return (
    <Dividers label="Semana" items={days} value={day} onPick={onPick}>
      {(x, on) => {
        const n = days.find(d => d.id === x.id)!.n,
          color = on ? THEME.green : n || x.id === now.today ? THEME.paper : THEME.greenSoftDown;
        return (
          <View style={s.day}>
            <T size={14} w="600" color={on ? THEME.green : THEME.greenSoftDown} maxFontSizeMultiplier={1.15}>
              {x.id === now.today ? 'Hoy' : first(weekdayLong(weekday(x.id)).slice(0, 3))}
            </T>
            <T size={20} w={n || on ? '600' : '400'} color={color} maxFontSizeMultiplier={1.15}>
              {+x.id.slice(8)}
            </T>
            <View style={{ flexDirection: 'row', gap: 4, height: 5 }}>
              {Array.from({ length: Math.min(n, 4) }, (_, k) => (
                <View key={k} style={{ width: 5, height: 5, borderRadius: 5, backgroundColor: color }} />
              ))}
            </View>
          </View>
        );
      }}
    </Dividers>
  );
}
/** The class of the moment, with what a teacher tries to remember in the corridor: one square of the hopscotch, drawn with the pen. */
function Moment({ slot, running, onEnter, onDaily }: { slot: Class; running: boolean; onEnter(): void; onDaily(): void }) {
  const db = useDb(),
    { now } = useApp(),
    c = slot.course,
    t = minutes(now.time),
    start = minutes(slot.from),
    end = minutes(slot.to),
    well = wellOn(db, [c], now.today),
    last = lastClass(db, c, now),
    next = nextAssessments(db, c, now, 1)[0],
    // What was left over from the last class, if it was not good news
    left = last ? courseNotes(db, c, last.date).filter(n => n.date === last.date && n.kind && !isGood(n.kind)) : [],
    also =
      next && next.days <= 7
        ? `${kindOf(next.a) === 'tp' ? 'Entregan' : 'Tienen'} ${next.a.name} ${relative(next.a.date, now.today)}`
        : left[0]
          ? `${casualName(left[0].who)}: ${EVENTS[left[0].kind!].name.toLowerCase()}${left.length > 1 ? ` y ${left.length - 1} más` : ''}`
          : '';
  return (
    <View style={s.square}>
      <View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8 }}>
          <T w="600" color={THEME.green}>
            {running ? 'Ahora' : `A las ${slot.from}`}
          </T>
          <T color={THEME.ink2}>{running ? `Timbre en ${span(end - t)}` : `En ${span(start - t)}`}</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {/* Course names go from "5° A" to "4° 2ª Turno tarde" */}
          <T
            wide
            size={c.name.length < 6 ? 56 : 30}
            accessibilityRole="header"
            maxFontSizeMultiplier={1.1}
            style={{ flex: 1, marginLeft: -2 }}
          >
            {c.name}
          </T>
          {running && (
            <Hop from={0} on={slot.course.id + slot.from}>
              <Stone size={34} />
            </Hop>
          )}
        </View>
        <T>{[c.subject, schoolOf(db, c).name, slot.room].filter(Boolean).join(', ')}</T>
      </View>
      <View>
        {last ? (
          <T numberOfLines={2}>
            <T color={THEME.ink2}>La última vez: </T>
            {last.topic}
          </T>
        ) : (
          <T color={THEME.ink2}>Todavía no anotaste ningún tema</T>
        )}
        {!!also && <T numberOfLines={2}>{also}</T>}
      </View>
      {well > 0 && <Well n={well} text="a favor hoy" />}
      <View style={{ gap: 8 }}>
        <Btn kind="pri" big text="Abrir la clase" accessibilityLabel={`Abrir la clase de ${groupName(c)}`} onPress={onEnter} />
        <Btn kind="soft" text="Registro del día" accessibilityLabel={`Registro del día de ${groupName(c)}`} onPress={onDaily} />
      </View>
      <Peel />
    </View>
  );
}
/** What went well, counted with the pen. */
const Well = ({ n, text }: { n: number; text: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessible accessibilityLabel={`${n} ${text}`}>
    <Tally n={n} size={24} />
    <Small>
      {n} {text}
    </Small>
  </View>
);
const Plain = ({ title, children }: { title: string; children: ReactNode }) => (
  <View style={{ gap: 4 }}>
    <T wide size={30} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
      {title}
    </T>
    <T color={THEME.ink2}>{children}</T>
  </View>
);
/** A day without a class in front: another day, one that is over, or a free one. */
function Quiet({ day, list }: { day: string; list: Class[] }) {
  const db = useDb(),
    { now } = useApp(),
    isToday = day === now.today,
    well = day <= now.today ? wellOn(db, courses(db), day) : 0,
    n = [...new Set(list.map(k => k.course.id))].length;
  const next = useMemo(() => {
    for (let i = 1; i < 15; i++) {
      const d = addDays(now.today, i),
        k = classesOn(db, d)[0];
      if (k) return `${first(relative(d, now.today))} a las ${k.from}, ${groupName(k.course)}`;
    }
    return '';
  }, [db.rev, now.today]);
  const title = isToday ? (list.length ? 'Listo por hoy' : 'Hoy, libre') : first(weekdayLong(weekday(day)));
  return (
    <View style={{ gap: 12 }}>
      <Plain title={title}>
        {isToday
          ? next || 'No hay clases en las próximas dos semanas.'
          : list.length
            ? `${plural(list.length, 'clase', 'clases')} con ${plural(n, 'curso', 'cursos')}, de ${list[0]!.from} a ${list.at(-1)!.to}`
            : `Sin clases, ${relative(day, now.today)}`}
      </Plain>
      {well > 0 && <Well n={well} text="a favor" />}
    </View>
  );
}
/** The day by the hour, drawn as a hopscotch: one square for each class, two for each break, and the way out at the end. */
function Hours({
  day,
  list,
  current,
  onEnter,
}: {
  day: string;
  list: Class[];
  current: Class | undefined;
  onEnter(c: C, turn?: number): void;
}) {
  const db = useDb(),
    { now } = useApp(),
    open = useOpenDate(),
    isToday = day === now.today,
    dates = calendar(db).filter(i => i.date === day && !i.done && (!isToday || i.kind !== 'reminder'));
  return (
    <>
      {dates.length > 0 && (
        <Block title={isToday ? 'Hoy además' : 'Ese día'}>
          {dates.map((i, k) => (
            <Line key={i.id} top={k > 0} label={`${markOf(db, i).word}: ${i.title}`} onPress={() => open(i)}>
              <View style={{ width: 36, alignItems: 'center' }}>
                <Icon name={markOf(db, i).icon} size={20} color={THEME.green} />
              </View>
              <View style={{ flex: 1 }}>
                <T w="600">{i.title}</T>
                {i.kind === 'close' && <Small>{db.get('school', i.school!)?.name}</Small>}
              </View>
            </Line>
          ))}
        </Block>
      )}
      {list.length > 0 && (
        <View style={{ gap: 12 }}>
          <H2>{isToday ? 'El día' : 'Las clases'}</H2>
          <View>
            {list.map((k, i) => {
              const over = isToday ? minutes(k.to) <= minutes(now.time) : day < now.today,
                before = list[i - 1],
                free = before ? minutes(k.from) - minutes(before.to) : 0;
              return (
                <Fragment key={k.course.id + k.from}>
                  {free >= 5 && (
                    <View style={[s.row, { minHeight: 40 }]}>
                      <View style={s.cells}>
                        <View style={[s.cell, { left: 0, width: 31, backgroundColor: THEME.paper }]} />
                        <View style={[s.cell, { right: 0, width: 31, backgroundColor: THEME.paper }]} />
                      </View>
                      <View style={[s.text, { paddingVertical: 8 }]}>
                        <Small>{free < 30 ? `Recreo, ${span(free)}` : `Libre ${span(free)}`}</Small>
                      </View>
                    </View>
                  )}
                  <Square slot={k} day={day} over={over} on={k === current} hop={i > 0 ? 72 + (free >= 5 ? 40 : 0) : 0} onEnter={onEnter} />
                </Fragment>
              );
            })}
            <View style={[s.row, { minHeight: 40, alignItems: 'flex-start' }]}>
              <View style={[s.cells, { height: 32 }]}>
                <View style={[s.cell, s.out]} />
              </View>
              <Small style={{ paddingTop: 8 }}>Salida, {list.at(-1)!.to}</Small>
            </View>
          </View>
        </View>
      )}
    </>
  );
}
function Square({
  slot: k,
  day,
  over,
  on,
  hop,
  onEnter,
}: {
  slot: Class;
  day: string;
  over: boolean;
  on: boolean;
  /** How far above is the square the stone comes from. */
  hop: number;
  onEnter(c: C, turn?: number): void;
}) {
  const db = useDb(),
    { now } = useApp(),
    c = k.course,
    topic = topicOf(db, c.id, day),
    running = on && now.time >= k.from;
  return (
    <Press
      accessibilityLabel={`${k.from}, ${groupName(c)}, ${c.subject}${running ? ', ahora' : ''}`}
      onPress={() => onEnter(c, k.turn)}
      give={0.985}
      style={s.row}
      down={{ backgroundColor: THEME.ground }}
    >
      <View style={s.cells}>
        <View
          style={[
            s.cell,
            { left: 3, right: 3, justifyContent: 'center', paddingHorizontal: 2, backgroundColor: on ? THEME.green : THEME.paper },
          ]}
        >
          <T
            narrow
            center
            size={20}
            color={on ? THEME.paper : over ? THEME.ink2 : THEME.green}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
            maxFontSizeMultiplier={1.1}
          >
            {c.name.replace(/(\d°?)\s+/, '$1\u00a0')}
          </T>
        </View>
        {running && (
          <View style={{ position: 'absolute', right: -6, bottom: -2 }}>
            <Hop from={hop} on={day + k.from}>
              <Stone size={28} />
            </Hop>
          </View>
        )}
      </View>
      <View style={s.text}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <T w="700" color={over ? THEME.ink2 : THEME.ink}>
            {k.from}
          </T>
          <T w="600" numberOfLines={2} color={over ? THEME.ink2 : THEME.ink} style={{ flex: 1 }}>
            {c.subject}
          </T>
        </View>
        <Small numberOfLines={2}>
          {topic
            ? `Vieron: ${topic}`
            : over
              ? 'Sin tema anotado'
              : [running && 'Ahora', schoolOf(db, c).name, k.room].filter(Boolean).join(', ')}
        </Small>
      </View>
    </Press>
  );
}
/** The next dates, each one a touch away from what it is about. */
function Coming() {
  const db = useDb(),
    { now } = useApp(),
    open = useOpenDate(),
    L = comingUp(db, now);
  return (
    <Block
      title="Lo que viene"
      side={<Link text="Ver el mes" accessibilityLabel="Ver todas las fechas en el mes" onPress={() => router.navigate('/calendario')} />}
    >
      {!L.length && (
        <View style={kit.inside}>
          <T color={THEME.ink2}>Nada nuevo en las próximas dos semanas.</T>
        </View>
      )}
      {L.map((i, k) => {
        const m = markOf(db, i),
          when = `${m.word}, ${weekdayShort(weekday(i.date))} ${shortDate(i.date)}, ${relative(i.date, now.today)}`,
          course = i.kind === 'reminder' && i.course ? db.get('course', i.course) : undefined,
          place = course ? courseName(course) : i.school ? db.get('school', i.school)?.name : '';
        return (
          <Line key={i.id} top={k > 0} label={[i.title, when, place].filter(Boolean).join('. ')} onPress={() => open(i)}>
            <View style={{ width: 36, alignItems: 'center' }}>
              <Icon name={m.icon} size={20} color={m.color} />
            </View>
            <View style={{ flex: 1 }}>
              <T w="600">{i.title}</T>
              <Small>{when}</Small>
              {!!place && <Small>{place}</Small>}
            </View>
          </Line>
        );
      })}
    </Block>
  );
}
/** The courses, one touch away, the last one used first. */
function MyCourses({ list, onEnter }: { list: C[]; onEnter(c: C): void }) {
  return (
    <View style={{ gap: 8 }}>
      <H2>Mis cursos</H2>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginLeft: -INSET, marginRight: -SIDE }}
        contentContainerStyle={{ gap: 8, paddingLeft: INSET, paddingRight: SIDE, paddingVertical: 8 }}
      >
        {list.map(c => (
          <Press
            key={c.id}
            accessibilityLabel={`Abrir ${courseName(c)}`}
            onPress={() => onEnter(c)}
            style={s.mine}
            down={{ backgroundColor: THEME.ground }}
          >
            <CourseTile name={c.name} color={c.color} size={56} />
            <Small center numberOfLines={2}>
              {c.subject}
            </Small>
          </Press>
        ))}
      </ScrollView>
    </View>
  );
}
const FEW = 3;
/** What has to be done. A reminder is crossed out with one touch; the rest opens where it is solved. */
function Pending() {
  const db = useDb(),
    { now, act, show } = useApp(),
    [all, setAll] = useState(false),
    // That this is an example is said on the top bar
    L = tasks(db, now).filter(x => x.id !== 'demo');
  return (
    <Block
      title="Pendientes"
      side={
        <Link
          icon="plus"
          text="Agregar"
          accessibilityHint="Un recordatorio nuevo"
          onPress={() => show(<ReminderForm id={null} date={now.today} />)}
        />
      }
    >
      {!L.length && (
        <View style={kit.inside}>
          <T color={THEME.ink2}>No te queda nada pendiente.</T>
        </View>
      )}
      {L.slice(0, all ? undefined : FEW).map((x, i) => {
        const { action } = x;
        const body = (
          <View style={{ flex: 1 }}>
            <T w="600">{x.title}</T>
            <Small>{x.course && action.do === 'reminderDone' ? `${x.detail}, ${groupName(x.course)}` : x.detail}</Small>
          </View>
        );
        return action.do === 'reminderDone' ? (
          <View key={x.id} style={[kit.line, { paddingLeft: 8 }]}>
            {i > 0 && <View style={kit.hair} />}
            <Tick label={`Hecho: ${x.title}`} onDone={() => setReminderDone(db, action.id, true)} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Cambiar: ${x.title}`}
              style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
              onPress={() => show(<ReminderForm id={action.id} date={now.today} />)}
            >
              {body}
            </Pressable>
          </View>
        ) : (
          <Line key={x.id} top={i > 0} label={`${x.title}. ${x.detail}. ${x.button}`} onPress={() => act(action)}>
            {x.course ? <CourseTile name={x.course.name} color={x.course.color} size={36} /> : <Icon name="clock" color={THEME.green} />}
            {body}
          </Line>
        );
      })}
      {!all && L.length > FEW && <More n={L.length - FEW} onPress={() => setAll(true)} />}
    </Block>
  );
}
/** The tick is drawn first and the line leaves a moment later, so that the hand sees what it did. */
function Tick({ label, onDone }: { label: string; onDone(): void }) {
  const { toast } = useApp(),
    [on, set] = useState(false),
    v = useGlide(on ? 1 : 0, 180);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      disabled={on}
      onPress={() => {
        set(true);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setTimeout(() => {
          onDone();
          toast('Listo, uno menos.', true);
        }, 420);
      }}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={s.tick}>
        <Animated.View
          style={[s.ticked, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}
        >
          <Icon name="check" size={18} color={THEME.paper} />
        </Animated.View>
      </View>
    </Pressable>
  );
}
/** Who needs a look, most useful first. */
function Watching({ list }: { list: Watch[] }) {
  const { act } = useApp(),
    [open, set] = useState(false);
  if (!list.length) return null;
  return (
    <Block title="Para mirar">
      {list.slice(0, open ? undefined : FEW).map((w, i) => (
        <Line key={w.id} top={i > 0} label={`${w.title}. ${w.detail}. ${w.button}`} onPress={() => act(w.action)}>
          {w.student ? <Face id={w.student.id} size={42} /> : <CourseTile name={w.course.name} color={w.course.color} size={36} />}
          <View style={{ flex: 1 }}>
            <T w="600">{w.title}</T>
            <Small>{w.detail}</Small>
          </View>
        </Line>
      ))}
      {!open && list.length > FEW && <More n={list.length - FEW} onPress={() => set(true)} />}
    </Block>
  );
}
const s = StyleSheet.create({
  today: { minHeight: 32, paddingHorizontal: 16, borderRadius: 16, justifyContent: 'center', backgroundColor: THEME.paper },
  day: { alignItems: 'center', gap: 2, paddingTop: 12, paddingBottom: 8 },
  square: { ...STICKER, borderRadius: 20, backgroundColor: THEME.greenSoft, paddingHorizontal: 20, paddingVertical: 16, gap: 12 },
  cells: { width: 60, alignSelf: 'stretch', alignItems: 'center' },
  /** Each square shares its line with the next, as when it is drawn on the ground. */
  cell: { position: 'absolute', top: -1, bottom: -1, borderWidth: 2, borderColor: THEME.green },
  out: { left: 0, right: 0, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, backgroundColor: THEME.greenSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 72 },
  text: { flex: 1, alignSelf: 'stretch', justifyContent: 'center', paddingVertical: 12 },
  mine: { width: 96, alignItems: 'center', gap: 4, paddingVertical: 4, borderRadius: 14 },
  tick: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: THEME.ink2 },
  ticked: {
    position: 'absolute',
    left: -2,
    top: -2,
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: THEME.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
