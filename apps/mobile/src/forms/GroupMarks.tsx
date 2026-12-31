import {
  assessments,
  casualName,
  closed,
  closeKey,
  groupName,
  parseMark,
  plural,
  rawMark,
  schoolOf,
  setMarks,
  students,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useDb } from '../lib/app.tsx';
import { Bad, Btn, Chips, Field, Icon, Link, Row, Scroller, SIDE, Small, T, Title, Warn } from '../ui/kit.tsx';
import { THEME } from '../ui/theme.ts';
import { Badge, Desk, DESKS } from './LogSheet.tsx';
import { NoStudents } from './RosterForm.tsx';

/** One mark, written once, for everybody who is touched. */
export function GroupMarks({ course, term, of: first }: { course: string; term: number; of: string }) {
  const db = useDb(),
    { close, toast } = useApp(),
    insets = useSafeAreaInsets(),
    [of, setOf] = useState(first),
    [v, set] = useState(''),
    [chosen, choose] = useState<ReadonlySet<string>>(new Set()),
    c = db.get('course', course);
  if (!c) return null;
  const school = schoolOf(db, c),
    list = students(db, c),
    cols = [...assessments(db, c.id, term).map(a => ({ id: a.id, text: a.name })), { id: closeKey(c.id, term), text: 'Cierre' }],
    name = cols.find(x => x.id === of)?.text ?? '',
    who = list.filter(s => chosen.has(s.id)),
    had = who.filter(s => rawMark(db, of, s.id)),
    missing = list.filter(s => !rawMark(db, of, s.id)),
    mark = parseMark(v, school.min, school.max),
    // While it is being typed, the only thing said is what cannot be saved
    wrong = mark.kind === 'error' ? mark.message : '';
  if (closed(db, c.id, term))
    return (
      <View style={{ paddingHorizontal: SIDE, gap: 16, paddingBottom: insets.bottom + 22 }}>
        <Title>Poner a varios</Title>
        <T>Las notas de este período están confirmadas. Abrilas para corregir y volvé a probar.</T>
      </View>
    );
  const touch = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    void Haptics.selectionAsync();
    choose(next);
  };
  const save = () => {
    setMarks(
      db,
      c.id,
      of,
      who.map(s => s.id),
      v,
    );
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    close();
    toast(`${name}: ${v.trim()} a ${plural(who.length, 'estudiante', 'estudiantes')}.`, true);
  };
  return (
    <>
      <Scroller style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ paddingBottom: 16 }}>
        <View style={{ paddingHorizontal: SIDE, gap: 16 }}>
          <Title>{`Poner a varios en ${groupName(c)}`}</Title>
          <Chips label="Evaluación" value={of} items={cols} onPick={setOf} />
          {!!list.length && (
            <>
              <Row style={{ alignItems: 'flex-end' }}>
                <Field
                  label={`Nota, de ${school.min} a ${school.max}`}
                  value={v}
                  onChangeText={set}
                  keyboardType="decimal-pad"
                  maxLength={6}
                />
                <Btn text="Ausente" onPress={() => set('A')} />
              </Row>
              {!!wrong && <Bad>{wrong}</Bad>}
              <Row style={{ flexWrap: 'wrap', columnGap: 24, rowGap: 0 }}>
                {!!missing.length && (
                  <Link text="Todos los que faltan" onPress={() => choose(new Set([...chosen, ...missing.map(s => s.id)]))} />
                )}
                {!!who.length && <Link text="Ninguno" onPress={() => choose(new Set())} />}
              </Row>
            </>
          )}
        </View>
        <View style={{ paddingHorizontal: 12 }}>
          {list.length ? (
            <View style={DESKS}>
              {list.map(p => {
                const old = rawMark(db, of, p.id),
                  on = chosen.has(p.id);
                return (
                  <Desk
                    key={p.id}
                    of={p}
                    chosen={on}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${casualName(p)}, ${old ? `tiene ${old}` : 'sin nota'}`}
                    onPress={() => touch(p.id)}
                    badge={
                      (on || !!old) && (
                        <Badge bg={on ? THEME.green : THEME.ground2}>
                          {on ? (
                            <Icon name="check" size={16} color={THEME.paper} />
                          ) : (
                            <T size={14} w="700" maxFontSizeMultiplier={1.1}>
                              {old}
                            </T>
                          )}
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
        </View>
      </Scroller>
      {!!list.length && (
        <View
          style={{
            paddingHorizontal: SIDE,
            paddingTop: 12,
            paddingBottom: insets.bottom + 12,
            gap: 8,
            borderTopWidth: 1,
            borderColor: THEME.ground2,
            backgroundColor: THEME.ground,
          }}
        >
          <Small>{who.length ? plural(who.length, 'seleccionado', 'seleccionados') : 'Tocá a quienes les va esta nota.'}</Small>
          {!!had.length && (
            // A long list of names scrolls instead of pushing the button away
            <ScrollView style={{ maxHeight: 96, flexGrow: 0 }}>
              <Warn>
                {had.length === 1 ? '1 ya tiene nota y se reemplaza' : `${had.length} ya tienen nota y se reemplazan`}:{' '}
                {had.map(s => `${casualName(s)} (${rawMark(db, of, s.id)})`).join(', ')}.
              </Warn>
            </ScrollView>
          )}
          <Btn
            kind="pri"
            text={who.length ? `Guardar a ${plural(who.length, 'estudiante', 'estudiantes')}` : 'Guardar'}
            disabled={!who.length || mark.kind === 'empty' || !!wrong}
            onPress={save}
          />
        </View>
      )}
    </>
  );
}
