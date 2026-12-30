import type { CalendarItem, IconName, Store } from '@recreo/core';
import {
  addMonths,
  calendar,
  classesOn,
  kindOf,
  longDate,
  monthDays,
  monthName,
  plural,
  relative,
  setReminderDone,
  shortDate,
  weekday,
  weekdayShort,
} from '@recreo/core';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { courseUrl, useApp, useDb } from '../lib/app.tsx';
import { NoticeSwitch, REMIND, ReminderForm } from '../forms/ReminderForm.tsx';
import { SchoolForm } from '../forms/SchoolForm.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Block, Btn, Icon, IconBtn, Labeled, Line, Link, More, s as kit, Select, Small, T, Title } from '../ui/kit.tsx';
import { Slide } from '../ui/motion.tsx';
import { THEME } from '../ui/theme.ts';

const FEW = 6;
/** Each kind has its own drawing and word, so none depends on colour. */
const KINDS = {
  eval: { icon: 'pencil', word: 'Prueba', color: THEME.blue },
  tp: { icon: 'list', word: 'TP', color: THEME.blue },
  close: { icon: 'lock', word: 'Cierre', color: THEME.red },
  reminder: { icon: 'flag', word: 'Recordatorio', color: THEME.ink2 },
} as const satisfies Record<string, { icon: IconName; word: string; color: string }>;
function kind(db: Store, i: CalendarItem) {
  if (i.kind !== 'assessment') return KINDS[i.kind];
  const a = db.get('assessment', i.id);
  return KINDS[a ? kindOf(a) : 'eval'];
}
/** The month at a glance. A day opens in the diary; what is coming is listed below. */
export function Calendar() {
  const db = useDb(),
    { now, show } = useApp(),
    // The side the month comes from goes with it
    [[month, from], setMonth] = useState<[string, number]>([now.today.slice(0, 7), 1]),
    [all, setAll] = useState(false),
    items = calendar(db),
    days = new Map<string, CalendarItem[]>();
  for (const i of items) if (i.date.startsWith(month)) days.set(i.date, [...(days.get(i.date) ?? []), i]);
  const start = (weekday(`${month}-01`) + 6) % 7,
    n = monthDays(month),
    weeks = Math.ceil((start + n) / 7),
    [name, year] = monthName(month).split(' de ') as [string, string],
    next = items.filter(i => i.date >= now.today),
    turn = (by: number) => setMonth([addMonths(month, by), by]);
  return (
    <Screen
      back
      title="El mes"
      field={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
            <T wide size={30} color="#fff" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2}>
              {name[0]!.toUpperCase() + name.slice(1)}
            </T>
            <T color={THEME.onBlue}>{year}</T>
          </View>
          <IconBtn icon="left" label="Mes anterior" color="#fff" onPress={() => turn(-1)} />
          <IconBtn icon="right" label="Mes siguiente" color="#fff" onPress={() => turn(1)} />
        </View>
      }
    >
      <View style={[kit.list, { borderTopWidth: 0, paddingBottom: 8 }]}>
        <View style={{ flexDirection: 'row', paddingBottom: 6 }}>
          {['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map(d => (
            <T key={d} size={13} center color={THEME.ink2} style={{ flex: 1 }} maxFontSizeMultiplier={1.15}>
              {d}
            </T>
          ))}
        </View>
        <Slide on={month} from={from}>
          {Array.from({ length: weeks }, (_, w) => (
            <View key={w} style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: THEME.rule }}>
              {Array.from({ length: 7 }, (_, k) => {
                const d = w * 7 + k - start + 1;
                if (d < 1 || d > n) return <View key={k} style={{ flex: 1 }} />;
                const date = `${month}-${String(d).padStart(2, '0')}`,
                  L = days.get(date) ?? [],
                  classes = classesOn(db, date).length,
                  today = date === now.today,
                  said = [classes ? plural(classes, 'clase', 'clases') : 'sin clases', ...L.map(x => `${kind(db, x).word}, ${x.title}`)];
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityLabel={`${longDate(date)}${today ? ', hoy' : ''}: ${said.join('; ')}`}
                    onPress={() => router.navigate({ pathname: '/', params: { dia: date } })}
                    style={({ pressed }) => [s.day, pressed && { backgroundColor: THEME.ground2 }]}
                  >
                    <View style={[s.number, today && { backgroundColor: THEME.blue }]}>
                      <T
                        size={16}
                        w={classes || today ? '800' : '400'}
                        color={today ? '#fff' : classes ? THEME.ink : THEME.ink2}
                        maxFontSizeMultiplier={1.15}
                      >
                        {d}
                      </T>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 1, height: 14 }}>
                      {L.slice(0, 3).map(x => (
                        <View key={x.id} style={{ opacity: x.done ? 0.35 : 1 }}>
                          <Icon name={kind(db, x).icon} size={L.length > 2 ? 12 : 14} color={kind(db, x).color} />
                        </View>
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </Slide>
        <View style={s.legend}>
          {Object.values(KINDS).map(x => (
            <View key={x.word} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <Icon name={x.icon} size={15} color={x.color} />
              <Small>{x.word}</Small>
            </View>
          ))}
        </View>
      </View>
      <Btn kind="pri" big icon="plus" text="Recordatorio" onPress={() => show(<ReminderForm id={null} date={now.today} />)} />
      <NoticeSwitch />
      <Block title="Lo que viene">
        {!next.length && (
          <View style={{ paddingVertical: 14, paddingLeft: 10, paddingRight: 16 }}>
            <T color={THEME.ink2}>No hay nada agendado.</T>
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
    place = i.school ? db.get('school', i.school)?.name : i.course ? db.get('course', i.course)?.name : '',
    test = i.kind === 'assessment',
    k = kind(db, i),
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
        onPress={() => (test ? router.navigate(courseUrl(i.course!, 'notas')) : show(<Closing item={i} />))}
      >
        <View style={[s.mark, { marginLeft: -6 }]}>
          <Icon name={k.icon} color={k.color} />
        </View>
        {body}
      </Line>
    );
  return (
    <View style={[kit.line, { paddingLeft: 10 }]}>
      {top && <View style={kit.hair} />}
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: !!i.done }}
        accessibilityLabel={`Hecho: ${i.title}`}
        onPress={() => setReminderDone(db, i.id, !i.done)}
        style={s.mark}
      >
        <View style={[s.tick, i.done && { borderColor: THEME.green, backgroundColor: THEME.green }]}>
          {i.done && <Icon name="check" size={18} color="#fff" />}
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
  day: { flex: 1, minHeight: 52, alignItems: 'center', paddingVertical: 3, gap: 2, borderRadius: 12 },
  number: { minWidth: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  legend: {
    borderTopWidth: 1,
    borderColor: THEME.rule,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 14,
    rowGap: 4,
    paddingTop: 9,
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
