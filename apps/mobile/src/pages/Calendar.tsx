import type { CalendarItem, IconName, Store } from '@recreo/core';
import {
  addMonths,
  calendar,
  classesOn,
  courseName,
  courses,
  kindOf,
  longDate,
  monthDays,
  monthName,
  ofCourse,
  plural,
  relative,
  setReminderDone,
  shortDate,
  typeName,
  weekday,
  weekdayShort,
} from '@recreo/core';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { courseUrl, useApp, useDb } from '../lib/app.tsx';
import { NoticeSwitch, REMIND, REMINDER_WORDS, ReminderForm } from '../forms/ReminderForm.tsx';
import { SchoolForm } from '../forms/SchoolForm.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Block, Btn, Chips, Icon, IconBtn, CARD, Labeled, Line, Link, More, s as kit, Select, Small, T, Title } from '../ui/kit.tsx';
import { useWay } from '../ui/motion.tsx';
import { THEME } from '../ui/theme.ts';

const FEW = 6;
/** Each kind has its own drawing and word, so none depends on colour. */
const KINDS = {
  eval: { icon: 'pencil', word: 'Prueba', color: THEME.green },
  tp: { icon: 'list', word: 'TP', color: THEME.green },
  meeting: { icon: 'user', word: REMINDER_WORDS.meeting, color: THEME.ink2 },
  handin: { icon: 'upload', word: REMINDER_WORDS.handin, color: THEME.ink2 },
  retake: { icon: 'undo', word: REMINDER_WORDS.retake, color: THEME.ink2 },
  closing: { icon: 'lock', word: REMINDER_WORDS.closing, color: THEME.ink2 },
  personal: { icon: 'bell', word: REMINDER_WORDS.personal, color: THEME.ink2 },
  close: { icon: 'lock', word: 'Cierre de notas', color: THEME.red },
  reminder: { icon: 'flag', word: 'Recordatorio', color: THEME.ink2 },
} as const satisfies Record<string, { icon: IconName; word: string; color: string }>;
function keyOf(db: Store, i: CalendarItem): keyof typeof KINDS {
  if (i.kind === 'close') return 'close';
  if (i.kind === 'reminder') return i.what ?? 'reminder';
  const a = db.get('assessment', i.id);
  return a ? kindOf(a) : 'eval';
}
/** How a date is drawn and called. An assessment goes by the teacher's own word for it. */
export function markOf(db: Store, i: CalendarItem): { icon: IconName; word: string; color: string } {
  const k = KINDS[keyOf(db, i)],
    a = i.kind === 'assessment' ? db.get('assessment', i.id) : undefined;
  return a ? { ...k, word: typeName(a) } : k;
}
/** A date opens what it is about. */
export function useOpenDate() {
  const { db, show } = useApp();
  return (i: CalendarItem) => {
    if (i.kind === 'reminder') return show(<ReminderForm id={i.id} date={i.date} />);
    if (i.kind === 'close') return show(<Closing item={i} />);
    const term = db.get('assessment', i.id)?.term ?? 0;
    router.navigate(courseUrl(i.course!, 'notas', { periodo: String(term + 1) }));
  };
}
/** The month at a glance. A day opens in the diary; what is coming is listed below. */
export function Calendar() {
  const db = useDb(),
    { now, show } = useApp(),
    [month, setMonth] = useState(now.today.slice(0, 7)),
    way = useWay(month),
    [all, setAll] = useState(false),
    [picked, setCourse] = useState(''),
    mine = courses(db),
    // A course that was deleted meanwhile stops filtering
    course = mine.some(c => c.id === picked) ? picked : '',
    items = ofCourse(db, calendar(db), course),
    days = new Map<string, CalendarItem[]>();
  for (const i of items) if (i.date.startsWith(month)) days.set(i.date, [...(days.get(i.date) ?? []), i]);
  const start = (weekday(`${month}-01`) + 6) % 7,
    n = monthDays(month),
    weeks = Math.ceil((start + n) / 7),
    [name, year] = monthName(month).split(' de ') as [string, string],
    next = items.filter(i => i.date >= now.today),
    seen = new Set([...days.values()].flat().map(i => keyOf(db, i))),
    turn = (by: number) => setMonth(addMonths(month, by));
  return (
    <Screen
      back
      leaf={{ on: month, way }}
      title="El mes"
      field={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
            <T
              wide
              size={30}
              color={THEME.paper}
              accessibilityRole="header"
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1.2}
            >
              {name[0]!.toUpperCase() + name.slice(1)}
            </T>
            <T color={THEME.greenSoftDown}>{year}</T>
          </View>
          <IconBtn icon="left" label="Mes anterior" color={THEME.paper} onPress={() => turn(-1)} />
          <IconBtn icon="right" label="Mes siguiente" color={THEME.paper} onPress={() => turn(1)} />
        </View>
      }
    >
      {mine.length > 1 && (
        <Chips
          label="Ver las fechas de"
          value={course}
          items={[{ id: '', text: 'Todos' }, ...mine.map(c => ({ id: c.id, text: courseName(c), color: c.color }))]}
          onPick={setCourse}
        />
      )}
      <View style={[kit.list, { padding: 4, paddingTop: 12 }]}>
        <View style={{ flexDirection: 'row', paddingBottom: 8 }}>
          {['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map(d => (
            <T key={d} size={14} center color={THEME.ink2} style={{ flex: 1 }} maxFontSizeMultiplier={1.15}>
              {d}
            </T>
          ))}
        </View>
        {Array.from({ length: weeks }, (_, w) => (
          <View key={w} style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: THEME.ground2 }}>
            {Array.from({ length: 7 }, (_, k) => {
              const d = w * 7 + k - start + 1;
              if (d < 1 || d > n) return <View key={k} style={{ flex: 1 }} />;
              const date = `${month}-${String(d).padStart(2, '0')}`,
                L = days.get(date) ?? [],
                classes = classesOn(db, date).filter(x => !course || x.course.id === course).length,
                today = date === now.today,
                said = [classes ? plural(classes, 'clase', 'clases') : 'sin clases', ...L.map(x => `${markOf(db, x).word}, ${x.title}`)];
              return (
                <Pressable
                  key={k}
                  accessibilityRole="button"
                  accessibilityLabel={`${longDate(date)}${today ? ', hoy' : ''}: ${said.join('; ')}`}
                  onPress={() => router.navigate({ pathname: '/', params: { dia: date } })}
                  style={({ pressed }) => [s.day, pressed && { backgroundColor: THEME.ground2 }]}
                >
                  <View style={[s.number, today && { backgroundColor: THEME.green }]}>
                    <T
                      w={classes || today ? '600' : '400'}
                      color={today ? THEME.paper : classes ? THEME.ink : THEME.ink2}
                      maxFontSizeMultiplier={1.15}
                    >
                      {d}
                    </T>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 1, height: 14 }}>
                    {L.slice(0, 3).map(x => (
                      <View key={x.id} style={{ opacity: x.done ? 0.35 : 1 }}>
                        <Icon name={markOf(db, x).icon} size={L.length > 2 ? 12 : 14} color={markOf(db, x).color} />
                      </View>
                    ))}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
        {seen.size > 0 && (
          <View style={s.legend}>
            {Object.entries(KINDS)
              .filter(([k]) => seen.has(k as keyof typeof KINDS))
              .map(([k, x]) => (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Icon name={x.icon} size={15} color={x.color} />
                  <Small>{x.word}</Small>
                </View>
              ))}
          </View>
        )}
      </View>
      <Btn kind="pri" big icon="plus" text="Recordatorio" onPress={() => show(<ReminderForm id={null} date={now.today} />)} />
      <NoticeSwitch />
      <Block title="Lo que viene">
        {!next.length && (
          <View style={kit.inside}>
            <T color={THEME.ink2}>No hay nada agendado. Tocá Recordatorio para sumar una fecha.</T>
          </View>
        )}
        {next.slice(0, all ? undefined : FEW).map((i, k) => (
          <Upcoming key={i.id} item={i} top={k > 0} />
        ))}
        {!all && next.length > FEW && <More n={next.length - FEW} onPress={() => setAll(true)} />}
      </Block>
    </Screen>
  );
}
function Upcoming({ item: i, top }: { item: CalendarItem; top: boolean }) {
  const { db, now, show } = useApp(),
    open = useOpenDate(),
    place = i.school ? db.get('school', i.school)?.name : i.course ? db.get('course', i.course)?.name : '',
    test = i.kind === 'assessment',
    k = markOf(db, i),
    when = `${k.word}, ${weekdayShort(weekday(i.date))} ${shortDate(i.date)}, ${relative(i.date, now.today)}`;
  const body: ReactNode = (
    <View style={{ flex: 1 }}>
      <T w="600" color={i.done ? THEME.ink2 : THEME.ink} style={i.done && { textDecorationLine: 'line-through' }}>
        {i.title}
      </T>
      <Small>{when}</Small>
      {!!place && !test && <Small>{place}</Small>}
    </View>
  );
  if (i.kind !== 'reminder')
    return (
      <Line
        top={top}
        label={`${test ? 'Ver notas' : 'Cuándo avisar'}: ${i.title}. ${when}${place && !test ? `, ${place}` : ''}`}
        onPress={() => open(i)}
      >
        <View style={[s.mark, { marginLeft: -9 }]}>
          <Icon name={k.icon} color={k.color} />
        </View>
        {body}
      </Line>
    );
  return (
    <View style={[kit.line, { paddingLeft: CARD - 9 }]}>
      {top && <View style={kit.hair} />}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: !!i.done }}
        accessibilityLabel={`Hecho: ${i.title}`}
        onPress={() => setReminderDone(db, i.id, !i.done)}
        style={s.mark}
      >
        <View style={[s.tick, i.done && { borderColor: THEME.green, backgroundColor: THEME.green }]}>
          {i.done && <Icon name="check" size={18} color={THEME.paper} />}
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Editar: ${i.title}. ${when}`}
        onPress={() => show(<ReminderForm id={i.id} date={i.date} />)}
        style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
      >
        {body}
      </Pressable>
    </View>
  );
}
/** A closing belongs to its school: here only when to be told about it. */
function Closing({ item: i }: { item: CalendarItem }) {
  const db = useDb(),
    { show, toast } = useApp(),
    school = db.get('school', i.school!),
    // The id ends with the number of the term
    at = +i.id.split('.').at(-1)!,
    term = school?.terms[at];
  if (!school || !term) return null;
  const remind = (n: number) => {
    db.tx(w => w.patch('school', school.id, { terms: school.terms.map((t, y) => (y === at ? { ...t, remind: n } : t)) }));
    toast('Aviso actualizado.', true);
  };
  return (
    <>
      <Title>Cierre de notas</Title>
      <T>
        {school.name}, {term.name}: {longDate(term.to)}.
      </T>
      <Labeled label="Avisarme">
        <Select label="Avisarme" value={term.remind} options={REMIND.map(([v, t]) => [v as number, t] as const)} onPick={remind} />
      </Labeled>
      <NoticeSwitch />
      <Link icon="pencil" text="Editar la escuela" onPress={() => show(<SchoolForm id={school.id} />)} />
    </>
  );
}
const s = StyleSheet.create({
  day: { flex: 1, minHeight: 52, alignItems: 'center', paddingVertical: 4, gap: 2, borderRadius: 12 },
  number: { minWidth: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  legend: {
    borderTopWidth: 1,
    borderColor: THEME.ground2,
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 8,
    columnGap: 16,
    rowGap: 4,
    paddingTop: 8,
  },
  mark: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  tick: {
    width: 26,
    height: 26,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: THEME.ink2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
