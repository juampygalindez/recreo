import type { CalendarItem, IconName, Store } from '@recreo/core';
import {
  addMonths,
  calendar,
  kindOf,
  monthDays,
  monthName,
  relative,
  setReminderDone,
  shortDate,
  THEME,
  weekday,
  weekdayShort,
} from '@recreo/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { courseUrl, useApp, useDb } from '../lib/app.tsx';
import { NoticeSwitch, REMIND, ReminderForm } from '../forms/ReminderForm.tsx';
import { SchoolForm } from '../forms/SchoolForm.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Btn, Card, H2, Head, Icon, IconBtn, Row, Select, Small, T, Title } from '../ui/kit.tsx';

const OPTIONS = REMIND.map(([v, t]) => [v as number, t] as const);
/** Each kind has its own drawing and word, so none depends on colour. */
const KINDS = {
  eval: { icon: 'pencil', word: 'Prueba', color: THEME.water },
  tp: { icon: 'list', word: 'TP', color: THEME.water },
  close: { icon: 'lock', word: 'Cierre', color: THEME.red },
  reminder: { icon: 'flag', word: 'Recordatorio', color: THEME.ink2 },
} as const satisfies Record<string, { icon: IconName; word: string; color: string }>;
function kind(db: Store, i: CalendarItem) {
  if (i.kind !== 'assessment') return KINDS[i.kind];
  const a = db.get('assessment', i.id);
  return KINDS[a ? kindOf(a) : 'eval'];
}
export function Calendar() {
  const db = useDb(),
    { now, show } = useApp(),
    [month, setMonth] = useState(now.today.slice(0, 7)),
    all = calendar(db),
    days = new Map<string, CalendarItem[]>();
  for (const i of all) if (i.date.startsWith(month)) days.set(i.date, [...(days.get(i.date) ?? []), i]);
  const start = (weekday(`${month}-01`) + 6) % 7,
    n = monthDays(month),
    next = all.filter(i => i.date >= now.today).slice(0, 40),
    add = (date: string) => show(<ReminderForm id={null} date={date} />),
    weeks = Math.ceil((start + n) / 7);
  return (
    <Screen>
      <Head title="Agenda" sub="Cierres, evaluaciones y recordatorios de todas tus escuelas.">
        <Btn kind="pri" big icon="plus" text="Recordatorio" onPress={() => add(now.today)} />
      </Head>
      <Card style={{ paddingHorizontal: 8, paddingVertical: 10, gap: 6 }}>
        <Row>
          <IconBtn icon="left" label="Mes anterior" onPress={() => setMonth(addMonths(month, -1))} />
          <H2 center style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {monthName(month)}
          </H2>
          <IconBtn icon="right" label="Mes siguiente" onPress={() => setMonth(addMonths(month, 1))} />
        </Row>
        <View>
          <View style={{ flexDirection: 'row' }}>
            {['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'].map(d => (
              <T key={d} size={13} center color={THEME.ink2} style={{ flex: 1 }} maxFontSizeMultiplier={1.15}>
                {d}
              </T>
            ))}
          </View>
          {Array.from({ length: weeks }, (_, w) => (
            <View key={w} style={{ flexDirection: 'row' }}>
              {Array.from({ length: 7 }, (_, k) => {
                const d = w * 7 + k - start + 1;
                if (d < 1 || d > n) return <View key={k} style={{ flex: 1 }} />;
                const date = `${month}-${String(d).padStart(2, '0')}`,
                  L = days.get(date) ?? [],
                  today = date === now.today;
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="button"
                    accessibilityLabel={`${shortDate(date)}${today ? ', hoy' : ''}: ${L.map(x => `${kind(db, x).word}, ${x.title}`).join('; ') || 'sin nada'}`}
                    onPress={() => (L.length ? show(<Day date={date} />) : add(date))}
                    style={({ pressed }) => ({
                      flex: 1,
                      minHeight: 50,
                      borderRadius: 12,
                      alignItems: 'center',
                      paddingTop: 4,
                      paddingBottom: 4,
                      gap: 2,
                      backgroundColor: pressed ? THEME.sea2 : today ? THEME.waterSoft : 'transparent',
                    })}
                  >
                    <T
                      size={16}
                      w={today ? '800' : '500'}
                      color={today ? THEME.water : k > 4 ? THEME.ink2 : THEME.ink}
                      maxFontSizeMultiplier={1.15}
                    >
                      {d}
                    </T>
                    <View style={{ flexDirection: 'row', gap: 1 }}>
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
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: 4, paddingTop: 4 }}>
          {Object.values(KINDS).map(x => (
            <Row key={x.word} style={{ gap: 5 }}>
              <Icon name={x.icon} size={15} color={x.color} />
              <Small>{x.word}</Small>
            </Row>
          ))}
        </View>
      </Card>
      <H2 style={{ marginTop: 6 }}>Lo que viene</H2>
      <NoticeSwitch />
      {next.length ? (
        <Card style={{ gap: 0, paddingVertical: 4, paddingHorizontal: 10 }}>
          {next.map((i, k) => (
            <Upcoming key={i.id} item={i} first={!k} />
          ))}
        </Card>
      ) : (
        <T>No hay nada agendado. Tocá un día para agregar un recordatorio.</T>
      )}
    </Screen>
  );
}
function Day({ date }: { date: string }) {
  const db = useDb(),
    { show } = useApp(),
    L = calendar(db).filter(i => i.date === date);
  return (
    <>
      <Title>{`${weekdayShort(weekday(date))} ${shortDate(date)}`}</Title>
      <View>
        {L.map((i, k) => (
          <Upcoming key={i.id} item={i} first={!k} inSheet />
        ))}
      </View>
      <Btn icon="plus" text="Agregar recordatorio" onPress={() => show(<ReminderForm id={null} date={date} />)} />
    </>
  );
}
function Upcoming({ item: i, first, inSheet }: { item: CalendarItem; first: boolean; inSheet?: boolean }) {
  const { db, now, show, close: shut, toast } = useApp(),
    place = i.school ? db.get('school', i.school)?.name : i.course ? db.get('course', i.course)?.name : '',
    close = i.kind === 'close',
    test = i.kind === 'assessment',
    k = kind(db, i);
  const remind = (n: number) => {
    db.tx(w => {
      if (close) {
        const s = db.get('school', i.school!)!,
          x = +i.id.split('.').at(-1)!;
        w.patch('school', s.id, { terms: s.terms.map((t, y) => (y === x ? { ...t, remind: n } : t)) });
      } else w.patch('reminder', i.id, { remind: n });
    });
    toast('Aviso actualizado.', true);
  };
  const open = () => {
    if (test) {
      if (inSheet) shut();
      return router.navigate(courseUrl(i.course!, 'notas'));
    }
    show(close ? <SchoolForm id={i.school!} /> : <ReminderForm id={i.id} date={i.date} />);
  };
  return (
    <Row
      style={{
        alignItems: 'flex-start',
        gap: 8,
        borderTopWidth: first ? 0 : 1,
        borderColor: THEME.line,
        paddingVertical: 10,
      }}
    >
      {i.kind === 'reminder' ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: !!i.done }}
          accessibilityLabel={`Hecho: ${i.title}`}
          onPress={() => setReminderDone(db, i.id, !i.done)}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <View
            style={{
              width: 24,
              height: 24,
              borderRadius: 7,
              borderWidth: i.done ? 0 : 2,
              borderColor: THEME.ink2,
              backgroundColor: i.done ? THEME.water : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {i.done && <Icon name="check" size={18} color="#fff" />}
          </View>
        </Pressable>
      ) : (
        <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={k.icon} color={k.color} />
        </View>
      )}
      <View style={{ flex: 1, gap: 6 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${test ? 'Ver notas' : 'Editar'}: ${i.title}`}
          onPress={open}
          style={{ minHeight: 44 }}
        >
          <T w="600" color={i.done ? THEME.ink2 : THEME.ink} style={i.done && { textDecorationLine: 'line-through' }}>
            {i.title}
          </T>
          <Small>
            <Small w="700" color={k.color}>
              {k.word}
            </Small>
            {`  ${weekdayShort(weekday(i.date))} ${shortDate(i.date)}, ${relative(i.date, now.today)}`}
          </Small>
          {!!place && !test && <Small>{place}</Small>}
        </Pressable>
        {!test && (
          <View style={{ alignSelf: 'flex-start', minWidth: 180, maxWidth: '100%' }}>
            <Select small label={`Cuándo avisar: ${i.title}`} value={i.remind ?? 0} options={OPTIONS} onPick={remind} />
          </View>
        )}
      </View>
    </Row>
  );
}
