import type { C, Class, Now, Store, Watch } from '@recreo/core';
import {
  addDays,
  calendar,
  casualName,
  classesOn,
  courseNotes,
  courses,
  digest,
  EVENTS,
  focus,
  groupName,
  isGood,
  kindOf,
  lastClass,
  longDate,
  minutes,
  monthName,
  nextAssessments,
  plural,
  relative,
  schoolOf,
  setReminderDone,
  students,
  tasks,
  topicOf,
  weekday,
  weekdayLong,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { LogSheet } from '../forms/LogSheet.tsx';
import { ReminderForm } from '../forms/ReminderForm.tsx';
import { courseUrl, toRoom, useApp, useDb } from '../lib/app.tsx';
import { Dividers, Screen } from '../ui/Frame.tsx';
import { Block, Btn, CourseTile, H2, Icon, IconBtn, Line, Link, More, s as kit, Small, T } from '../ui/kit.tsx';
import { Face } from '../ui/Maps.tsx';
import { Press, Slide, useGlide } from '../ui/motion.tsx';
import { Chalk, Hop, Stone, Tally } from '../ui/recess.tsx';
import { TABLE, THEME, tone } from '../ui/theme.ts';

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
    // Which side the new day comes from
    seen = useRef({ day, from: 1 });
  if (seen.current.day !== day) seen.current = { day, from: day > seen.current.day ? 1 : -1 };
  const from = seen.current.from,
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
    enter = (c: C, turn?: number) =>
      students(db, c).length ? router.navigate(toRoom(c.id, '', turn ? String(turn) : '')) : act({ do: 'roster', course: c.id });
  return (
    <Screen
      title={first(monthName(day).replace(` de ${now.today.slice(0, 4)}`, ''))}
      tools={
        <>
          {!isToday && (
            <Press
              accessibilityLabel="Volver a hoy"
              onPress={() => go(now.today)}
              style={s.today}
              down={{ backgroundColor: THEME.blueSoft }}
            >
              <T size={14.5} w="700" color={THEME.blue}>
                Hoy
              </T>
            </Press>
          )}
          <IconBtn icon="calendar" label="Ver el mes" color="#fff" onPress={() => router.navigate('/calendario')} />
        </>
      }
      tabs={<Week day={day} now={now} onPick={go} />}
    >
      {!all.length ? (
        <>
          <Plain title="Tu agenda">Agregá una escuela y sus cursos para empezar.</Plain>
          <Btn kind="pri" big text="Ir a mis cursos" onPress={() => router.navigate('/cursos')} />
        </>
      ) : (
        <Slide on={day} from={from} style={{ gap: 24 }}>
          <View {...swipe.panHandlers}>
            {slot ? (
              <Moment slot={slot} running={f!.when === 'now'} onEnter={() => enter(slot.course, slot.turn)} />
            ) : (
              <Quiet day={day} list={list} />
            )}
          </View>
          {isToday && <Pad course={slot?.course ?? list.at(-1)?.course ?? all[0]!} here={!!slot} />}
          <Hours day={day} list={list} current={slot} onEnter={enter} />
          {isToday && (
            <>
              <Pending />
              <Watching list={digest(db, now)} />
            </>
          )}
          {!isToday && <Link icon="plus" text="Recordatorio para este día" onPress={() => show(<ReminderForm id={null} date={day} />)} />}
        </Slide>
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
    <Dividers label="Semana" ink={TABLE} items={days} value={day} onPick={onPick}>
      {(x, on) => {
        const n = days.find(d => d.id === x.id)!.n,
          color = on ? THEME.blue : n || x.id === now.today ? '#fff' : THEME.onBlue;
        return (
          <View style={s.day}>
            <T size={13} w="600" color={on ? THEME.blue : THEME.onBlue} maxFontSizeMultiplier={1.15}>
              {x.id === now.today ? 'Hoy' : first(weekdayLong(weekday(x.id)).slice(0, 3))}
            </T>
            <T size={19} w={n || on ? '700' : '400'} color={color} maxFontSizeMultiplier={1.15} style={{ fontVariant: ['tabular-nums'] }}>
              {+x.id.slice(8)}
            </T>
            <View style={{ flexDirection: 'row', gap: 3, height: 5 }}>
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
/** Course names go from "5° A" to "4° 2ª Turno tarde": the short ones can be as large as the card allows. */
const nameSize = (n: string) => (n.length < 5 ? 72 : n.length < 7 ? 48 : n.length < 11 ? 34 : 27);
/** The class of the moment, with what a teacher tries to remember in the corridor. */
function Moment({ slot, running, onEnter }: { slot: Class; running: boolean; onEnter(): void }) {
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
  const k = tone(c.color),
    [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View
      style={[s.square, { backgroundColor: k.field }]}
      onLayout={e => setSize({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })}
    >
      {size.w > 0 && <Chalk {...size} part={running ? (t - start) / (end - start) : 0} />}
      <View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 8 }}>
          <T w="600" color={k.on}>
            {running ? 'Ahora' : `A las ${slot.from}`}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {running && <Icon name="bell" size={17} color={k.on} />}
            <T w="600" size={15} color={k.on}>
              {running ? `Timbre en ${span(end - t)}` : `En ${span(start - t)}`}
            </T>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <T
            wide
            size={nameSize(c.name)}
            color={k.on}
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
      </View>
      <View>
        <T size={20} w="700" color={k.on}>
          {c.subject}
        </T>
        <T color={k.on2}>{[schoolOf(db, c).name, slot.room].filter(Boolean).join(', ')}</T>
      </View>
      <View>
        <T size={15} color={k.on2}>
          {last ? 'La última vez' : 'Todavía no anotaste ningún tema'}
        </T>
        {last && (
          <T w="600" color={k.on} numberOfLines={2}>
            {last.topic}
          </T>
        )}
        {!!also && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 6 }}>
            <Icon name="flag" size={16} color={k.on} />
            <T size={15} color={k.on} numberOfLines={1} style={{ flexShrink: 1 }}>
              {also}
            </T>
          </View>
        )}
      </View>
      {well > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessible accessibilityLabel={`${well} a favor hoy`}>
          <Tally n={well} color={k.on} size={24} />
          <T size={15} color={k.on2}>
            {well} a favor hoy
          </T>
        </View>
      )}
      <Press accessibilityLabel={`Abrir la clase de ${groupName(c)}`} onPress={onEnter} style={s.open} down={{ backgroundColor: k.fill }}>
        <T w="700" size={17} color={k.edge}>
          Abrir la clase
        </T>
      </Press>
    </View>
  );
}
const Plain = ({ title, children }: { title: string; children: ReactNode }) => (
  <View style={{ gap: 4 }}>
    <T wide size={34} accessibilityRole="header" maxFontSizeMultiplier={1.2}>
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
    <View style={{ gap: 10 }}>
      <Plain title={title}>
        {isToday
          ? next || 'No hay clases en las próximas dos semanas.'
          : list.length
            ? `${plural(list.length, 'clase', 'clases')} con ${plural(n, 'curso', 'cursos')}, de ${list[0]!.from} a ${list.at(-1)!.to}`
            : `Sin clases, ${relative(day, now.today)}`}
      </Plain>
      {well > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessible accessibilityLabel={`${well} a favor`}>
          <Tally n={well} size={24} />
          <Small>{well} a favor</Small>
        </View>
      )}
    </View>
  );
}
/** What a teacher notes ten times a day, each under the thumb. */
function Pad({ course: c, here }: { course: C; here: boolean }) {
  const { show, act } = useApp(),
    log = (kind: 'good' | 'missing' | 'conduct') => show(<LogSheet course={c.id} kind={kind} pick={!here} />, true),
    key = (text: string, label: string, mark: ReactNode, onPress: () => void) => (
      <Press key={text} accessibilityLabel={label} onPress={onPress} give={0.94} style={s.key} down={{ backgroundColor: THEME.ground2 }}>
        <View style={{ height: 26, justifyContent: 'center' }}>{mark}</View>
        <T size={14.5} w="600" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.2}>
          {text}
        </T>
      </Press>
    );
  return (
    <View style={{ gap: 10 }}>
      <H2>{here ? `Anotar en ${c.name}` : 'Anotar'}</H2>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Press
          accessibilityLabel="Anotar quién participó o ganó un punto extra"
          onPress={() => log('good')}
          give={0.95}
          style={s.hand}
          down={{ backgroundColor: THEME.goldDown }}
        >
          <Icon name="hand" size={46} />
          <View>
            <T size={19} w="700">
              Participó
            </T>
            <T size={14}>o punto extra</T>
          </View>
        </Press>
        <View style={{ flex: 1.62, gap: 8 }}>
          <View style={s.keys}>
            {key(
              'Nota',
              'Poner una nota',
              <T wide size={23} color={THEME.blue} maxFontSizeMultiplier={1}>
                8
              </T>,
              () => router.navigate(courseUrl(c.id, 'notas')),
            )}
            {key('No entregó', 'Anotar quién no entregó', <Icon name="noFile" color={THEME.blue} />, () => log('missing'))}
          </View>
          <View style={s.keys}>
            {key('Conducta', 'Anotar un llamado de atención', <Icon name="alert" color={THEME.red} />, () => log('conduct'))}
            {key('Otra cosa', 'Escribir o dictar otra cosa', <Icon name="pencil" />, () =>
              act({ do: 'voice', ...(here ? { course: c.id } : {}) }),
            )}
          </View>
        </View>
      </View>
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
    { now, show } = useApp(),
    isToday = day === now.today,
    dates = calendar(db).filter(i => i.date === day && !i.done && (!isToday || i.kind !== 'reminder'));
  return (
    <>
      {dates.length > 0 && (
        <Block title={isToday ? 'Hoy además' : 'Ese día'}>
          {dates.map((i, k) => (
            <Line
              key={i.id}
              top={k > 0}
              label={i.title}
              onPress={() =>
                i.kind === 'assessment'
                  ? router.navigate(courseUrl(i.course!, 'notas'))
                  : i.kind === 'reminder'
                    ? show(<ReminderForm id={i.id} date={i.date} />)
                    : router.navigate('/calendario')
              }
            >
              <View style={{ width: 36, alignItems: 'center' }}>
                <Icon name={i.kind === 'close' ? 'lock' : i.kind === 'reminder' ? 'flag' : 'pencil'} size={20} color={THEME.blue} />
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
                      <View style={[s.text, { paddingVertical: 6 }]}>
                        <Small>{free < 30 ? `Recreo, ${span(free)}` : `Libre ${span(free)}`}</Small>
                      </View>
                    </View>
                  )}
                  <Square slot={k} day={day} over={over} on={k === current} hop={i > 0 ? 68 + (free >= 5 ? 40 : 0) : 0} onEnter={onEnter} />
                </Fragment>
              );
            })}
            <View style={[s.row, { minHeight: 40, alignItems: 'flex-start' }]}>
              <View style={[s.cells, { height: 32 }]}>
                <View style={[s.cell, s.out]} />
              </View>
              <Small style={{ paddingTop: 6 }}>Salida, {list.at(-1)!.to}</Small>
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
    ink = tone(c.color),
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
            { left: 3, right: 3, backgroundColor: over ? ink.fill : ink.field, justifyContent: 'center', paddingHorizontal: 2 },
          ]}
        >
          <T
            narrow
            center
            size={20}
            color={over ? ink.edge : ink.on}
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
          <T w="700" color={over ? THEME.ink2 : THEME.ink} style={{ fontVariant: ['tabular-nums'] }}>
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
        <View style={{ paddingVertical: 14, paddingLeft: 10, paddingRight: 16 }}>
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
          <View key={x.id} style={[kit.line, { paddingLeft: 6 }]}>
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
            {x.course ? <CourseTile name={x.course.name} color={x.course.color} size={36} /> : <Icon name="clock" color={THEME.blue} />}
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
          <Icon name="check" size={18} color="#fff" />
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
  today: { minHeight: 34, paddingHorizontal: 14, borderRadius: 17, justifyContent: 'center', backgroundColor: '#fff' },
  day: { alignItems: 'center', gap: 1, paddingTop: 11, paddingBottom: 8 },
  square: { padding: 22, gap: 12, borderRadius: 6, marginRight: -4 },
  open: { minHeight: 52, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  hand: { flex: 1, minHeight: 156, borderRadius: 14, backgroundColor: THEME.gold, padding: 14, justifyContent: 'space-between', gap: 10 },
  keys: { flex: 1, flexDirection: 'row', gap: 8 },
  key: {
    flex: 1,
    minHeight: 74,
    borderRadius: 14,
    backgroundColor: THEME.ground,
    paddingHorizontal: 11,
    paddingVertical: 11,
    justifyContent: 'space-between',
    gap: 4,
  },
  cells: { width: 60, alignSelf: 'stretch', alignItems: 'center' },
  /** Each square shares its line with the next, as when it is drawn on the ground. */
  cell: { position: 'absolute', top: -1, bottom: -1, borderWidth: 2, borderColor: THEME.blue },
  out: { left: 0, right: 0, borderBottomLeftRadius: 30, borderBottomRightRadius: 30, backgroundColor: THEME.blueSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68 },
  text: { flex: 1, alignSelf: 'stretch', justifyContent: 'center', borderBottomWidth: 1, borderColor: THEME.rule, paddingVertical: 9 },
  tick: { width: 26, height: 26, borderRadius: 9, borderWidth: 2, borderColor: THEME.ink2 },
  ticked: {
    position: 'absolute',
    left: -2,
    top: -2,
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: THEME.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
