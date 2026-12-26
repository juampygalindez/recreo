import type { CalendarItem } from '@recreo/core';
import {
  addMonths,
  calendar,
  monthDays,
  monthName,
  relative,
  setReminderDone,
  shortDate,
  THEME,
  weekday,
  weekdayShort,
} from '@recreo/core';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { NoticeSwitch, REMIND, ReminderForm } from '../forms/ReminderForm.tsx';
import { SchoolForm } from '../forms/SchoolForm.tsx';
import { Screen } from '../ui/Frame.tsx';
import { Btn, H2, Head, Icon, IconBtn, Row, Select, Small, T, Title, tone } from '../ui/kit.tsx';

const OPTIONS = REMIND.map(([v, t]) => [v as number, t] as const);
export function Calendar() {
  const db = useDb(),
    { now, show } = useApp(),
    [month, setMonth] = useState(now.today.slice(0, 7)),
    all = calendar(db),
    days = new Map<string, CalendarItem[]>();
  for (const i of all) if (i.date.startsWith(month)) days.set(i.date, [...(days.get(i.date) ?? []), i]);
  const start = (weekday(`${month}-01`) + 6) % 7,
    n = monthDays(month),
    next = all.filter(i => i.kind !== 'assessment' && i.date >= now.today).slice(0, 40),
    add = (date: string) => show(<ReminderForm id={null} date={date} />),
    weeks = Math.ceil((start + n) / 7);
  return (
    <Screen>
      <Head title="Agenda" sub="Cierres, evaluaciones y recordatorios de todas tus escuelas.">
        <Btn kind="pri" big icon="plus" text="Recordatorio" onPress={() => add(now.today)} />
      </Head>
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
            <T key={d} size={13} center color={THEME.ink2} style={{ flex: 1 }}>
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
                  accessibilityLabel={`${shortDate(date)}: ${L.map(x => x.title).join(', ') || 'sin nada'}`}
                  onPress={() => (L.length ? show(<Day date={date} />) : add(date))}
                  style={({ pressed }) => ({
                    flex: 1,
                    minHeight: 52,
                    margin: 1.5,
                    borderRadius: 8,
                    alignItems: 'center',
                    paddingTop: 4,
                    gap: 3,
                    backgroundColor: pressed ? THEME.sea2 : today ? THEME.sea : k > 4 ? '#fff' : THEME.paper,
                    borderWidth: today ? 2 : 0,
                    borderColor: THEME.ink,
                  })}
                >
                  <T size={16} w={today ? '700' : '500'} maxFontSizeMultiplier={1.15}>
                    {d}
                  </T>
                  {L.slice(0, 3).map(x => (
                    <View
                      key={x.id}
                      style={{
                        width: 22,
                        height: 5,
                        borderRadius: 3,
                        opacity: x.done ? 0.35 : 1,
                        backgroundColor:
                          x.kind === 'close' ? THEME.red : x.course ? tone(db.get('course', x.course)?.color).edge : THEME.water,
                      }}
                    />
                  ))}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <H2>Lo que viene</H2>
      <NoticeSwitch />
      {next.map(i => (
        <Upcoming key={i.id} item={i} />
      ))}
      {!next.length && <T>No hay nada agendado. Tocá un día para agregar un recordatorio.</T>}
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
      {L.map(i =>
        i.kind === 'assessment' ? (
          <T key={i.id}>
            {i.title}
            {i.course && `, ${db.get('course', i.course)?.name}`}
          </T>
        ) : (
          <Upcoming key={i.id} item={i} />
        ),
      )}
      <Btn icon="plus" text="Agregar recordatorio" onPress={() => show(<ReminderForm id={null} date={date} />)} />
    </>
  );
}
function Upcoming({ item: i }: { item: CalendarItem }) {
  const { db, now, show, toast } = useApp(),
    place = i.school ? db.get('school', i.school)?.name : i.course ? db.get('course', i.course)?.name : '',
    close = i.kind === 'close';
  const remind = (n: number) => {
    db.tx(w => {
      if (close) {
        const s = db.get('school', i.school!)!,
          k = +i.id.split('.').at(-1)!;
        w.patch('school', s.id, { terms: s.terms.map((t, x) => (x === k ? { ...t, remind: n } : t)) });
      } else w.patch('reminder', i.id, { remind: n });
    });
    toast('Aviso actualizado.', true);
  };
  return (
    <View style={{ borderTopWidth: 1, borderColor: THEME.line, paddingTop: 10, gap: 8, opacity: i.done ? 0.6 : 1 }}>
      <Row>
        {close ? (
          <View style={{ width: 44, alignItems: 'center' }}>
            <Icon name="calendar" color={THEME.red} />
          </View>
        ) : (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: !!i.done }}
            accessibilityLabel={`Hecho: ${i.title}`}
            onPress={() => setReminderDone(db, i.id, !i.done)}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <View
              style={{
                width: 26,
                height: 26,
                borderRadius: 7,
                borderWidth: 2,
                borderColor: THEME.ink,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {i.done && <Icon name="check" size={20} />}
            </View>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Editar: ${i.title}`}
          onPress={() => show(close ? <SchoolForm id={i.school!} /> : <ReminderForm id={i.id} date={i.date} />)}
          style={{ flex: 1 }}
        >
          <T w="600" style={i.done && { textDecorationLine: 'line-through' }}>
            {i.title}
          </T>
          <Small>
            {weekdayShort(weekday(i.date))} {shortDate(i.date)}, {relative(i.date, now.today)}
            {place && `. ${place}`}
          </Small>
        </Pressable>
        <View style={{ width: 136 }}>
          <Select small label={`Cuándo avisar: ${i.title}`} value={i.remind ?? 0} options={OPTIONS} onPick={remind} />
        </View>
      </Row>
    </View>
  );
}
