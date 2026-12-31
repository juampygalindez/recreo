import type { Cat, S } from '@recreo/core';
import {
  casualName,
  categories,
  category,
  courseName,
  dailyOf,
  dayCounts,
  setDaily,
  shortDate,
  students,
  turnOf,
  unsigned,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useDb } from '../lib/app.tsx';
import { Btn, DateField, Link, Row, Scroller, SIDE, Small, T, Title } from '../ui/kit.tsx';
import { THEME } from '../ui/theme.ts';
import { CategoryForm, Sign } from './CategoryForm.tsx';
import { Badge, Desk, DESKS, Kinds } from './LogSheet.tsx';
import { NoStudents } from './RosterForm.tsx';

const AWAY: Record<string, Pick<Cat, 'name' | 'mark'> & { short: string }> = {
  A: { name: 'Ausente', short: 'Ausente', mark: 'A' },
  J: { name: 'Ausente con justificación', short: 'Justificada', mark: 'J' },
};
/** How each one worked on a day: choose a sign, then touch each face. */
export function DailySheet({ course }: { course: string }) {
  const db = useDb(),
    { now, toast, undo } = useApp(),
    insets = useSafeAreaInsets(),
    [date, setDate] = useState(now.today),
    [picked, pick] = useState(''),
    [editing, setEditing] = useState(false),
    // How many changes made here can still be taken back
    [made, setMade] = useState(0),
    c = db.get('course', course);
  if (!c) return null;
  if (editing) return <CategoryForm course={c.id} onBack={() => setEditing(false)} />;
  const list = students(db, c),
    turn = turnOf(db, c.id, date, now),
    signs = [
      ...categories(db, c.subject).map(x => ({ id: x.id, name: x.name, short: x.name, mark: x.mark })),
      ...Object.entries(AWAY).map(([id, x]) => ({ id, ...x })),
    ],
    chosen = signs.find(x => x.id === picked) ?? signs[0]!,
    left = unsigned(db, c, date, turn),
    counts = dayCounts(db, c, date, turn)
      .map(x => `${x.n} ${x.mark}`)
      .join(', ');
  const set = (who: S[], v: string | null, said: string) => {
    setDaily(
      db,
      c.id,
      date,
      who.map(s => s.id),
      v,
      turn,
    );
    setMade(made + 1);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    AccessibilityInfo.announceForAccessibility(said);
  };
  const edit = () => {
    // The last change will be one of a sign: the marks made before are not taken back from here any more
    setMade(0);
    setEditing(true);
  };
  return (
    <>
      <View style={{ paddingHorizontal: SIDE, gap: 8, paddingBottom: 12 }}>
        <Title>Registro del día</Title>
        <Row style={{ flexWrap: 'wrap', columnGap: 16, rowGap: 0 }}>
          <Small style={{ flexGrow: 1, flexShrink: 1 }}>{courseName(c)}</Small>
          <Link text="Editar signos" icon="pencil" onPress={edit} />
        </Row>
        {!!list.length && (
          <>
            <Row style={{ alignItems: 'flex-end' }}>
              <DateField label="Día" value={date} onChange={d => (d > now.today ? toast('Ese día todavía no llegó.') : setDate(d))} />
              <Btn
                kind="pri"
                text="Todos"
                accessibilityLabel={`Todos: poner ${chosen.name} a los ${left.length} sin signo`}
                disabled={!left.length}
                onPress={() => set(left, chosen.id, `${chosen.name} a ${left.length}.`)}
              />
            </Row>
            <Kinds
              label="Qué signo poner"
              value={chosen.id}
              onPick={pick}
              items={signs.map(x => ({
                id: x.id,
                name: x.name,
                short: x.short,
                bg: THEME.greenSoft,
                fg: THEME.green,
                mark: <Sign mark={x.mark} away={x.id in AWAY} />,
              }))}
            />
          </>
        )}
      </View>
      <Scroller style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 16 }}>
        {list.length ? (
          <View style={DESKS}>
            {list.map(p => {
              const v = dailyOf(db, c.id, date, p.id, turn),
                // Also one that was hidden after it was recorded
                has = v ? (AWAY[v] ?? category(db, v)) : undefined,
                who = casualName(p);
              return (
                <Desk
                  key={p.id}
                  of={p}
                  accessibilityLabel={`${who}: ${has?.name ?? 'sin signo'}`}
                  accessibilityHint={v === chosen.id ? `Saca ${chosen.name}` : `Pone ${chosen.name}`}
                  accessibilityState={{ selected: v === chosen.id }}
                  onPress={() => (v === chosen.id ? set([p], null, `${who}: sin signo.`) : set([p], chosen.id, `${who}: ${chosen.name}.`))}
                  badge={
                    has && (
                      <Badge bg={v! in AWAY ? THEME.ground2 : THEME.greenSoft}>
                        <T size={14} w="700" color={v! in AWAY ? THEME.ink : THEME.green} maxFontSizeMultiplier={1.1}>
                          {has.mark}
                        </T>
                      </Badge>
                    )
                  }
                />
              );
            })}
          </View>
        ) : (
          <NoStudents course={c} />
        )}
      </Scroller>
      {!!list.length && (
        <View
          style={{
            paddingHorizontal: SIDE,
            paddingTop: 12,
            paddingBottom: insets.bottom + 12,
            borderTopWidth: 1,
            borderColor: THEME.ground2,
            backgroundColor: THEME.ground,
          }}
        >
          <Row style={{ minHeight: 48, gap: 16 }}>
            <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
              <T w={counts ? '700' : '400'} color={counts ? THEME.ink : THEME.ink2}>
                {counts || 'Elegí un signo y tocá a cada uno.'}
              </T>
              {date !== now.today && <Small>Estás anotando el {shortDate(date)}</Small>}
            </View>
            {made > 0 && (
              <Link
                text="Deshacer"
                onPress={() => {
                  undo();
                  setMade(made - 1);
                }}
              />
            )}
          </Row>
        </View>
      )}
    </>
  );
}
