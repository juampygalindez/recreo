import type { C, Entry, EntryKind, IconName, S } from '@recreo/core';
import { coursesFor, longDate, monthName, shortDate, story, timeline } from '@recreo/core';
import { useState } from 'react';
import { View } from 'react-native';
import { useDb } from '../lib/app.tsx';
import { Chips, Icon, Link, Small, T } from '../ui/kit.tsx';
import { KindMark } from '../ui/kinds.tsx';
import { THEME } from '../ui/theme.ts';

const FILTERS: [id: 'all' | EntryKind, text: string][] = [
  ['all', 'Todo'],
  ['work', 'Trabajo'],
  ['attendance', 'Asistencia'],
  ['mark', 'Notas'],
  ['note', 'Observaciones'],
  ['content', 'Contenidos'],
];
const PAGE = 30;
/** The drawing of what is not an observation: those have their own in `KindMark`. */
const drawing = (e: Entry): IconName =>
  e.kind === 'work'
    ? e.sign === 'plus'
      ? 'check'
      : e.sign === 'minus'
        ? 'minus'
        : e.sign === 'part'
          ? 'more'
          : 'pencil'
    : e.kind === 'attendance'
      ? e.away === 'T'
        ? 'clock'
        : 'close'
      : e.kind === 'mark'
        ? 'report'
        : 'book';
export function EntryMark({ entry: e }: { entry: Entry }) {
  if (e.kind === 'note') return <KindMark kind={e.note} size={30} />;
  return (
    <View
      style={{ width: 30, height: 30, borderRadius: 30, backgroundColor: THEME.greenSoft, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={drawing(e)} size={18} color={THEME.green} />
    </View>
  );
}
/** What happened with a student, month by month and day by day, the newest first. */
export function Timeline({ student: s }: { student: S }) {
  const db = useDb(),
    [kind, setKind] = useState<'all' | EntryKind>('all'),
    [shown, setShown] = useState(PAGE),
    several = coursesFor(db, s).length > 1,
    all = timeline(db, s),
    L = story(kind === 'all' ? all : all.filter(e => e.kind === kind)),
    page = L.slice(0, shown);
  const course = (c: C | undefined) => (several && c ? c.subject : '');
  return (
    <View style={{ gap: 16 }}>
      <Chips
        label="Qué mostrar de la historia"
        items={FILTERS.map(([id, text]) => ({ id, text }))}
        value={kind}
        onPick={k => {
          setKind(k as 'all' | EntryKind);
          setShown(PAGE);
        }}
      />
      {!L.length && (
        <T color={THEME.ink2}>
          {all.length
            ? 'No hay nada de esto en la historia.'
            : 'Todavía no hay nada anotado. Lo que cargues en la clase, las notas y las observaciones aparecen acá.'}
        </T>
      )}
      {!!page.length && (
        <View>
          {page.map((e, i) => {
            const before = page[i - 1],
              month = e.date.slice(0, 7),
              said = e.headline ?? e.title,
              // An observation is read by what was written; its kind goes below, when it has one
              text = e.kind === 'note' ? e.detail : said,
              under = (e.kind === 'note' ? [e.note && e.title] : [e.detail, course(e.course)]).filter(Boolean).join('. ');
            return (
              <View key={`${e.kind}/${e.id}`}>
                {before?.date.slice(0, 7) !== month && (
                  <T w="700" accessibilityRole="header" style={{ marginTop: i ? 16 : 0 }}>
                    {month ? capital(monthName(month)) : 'Sin fecha'}
                  </T>
                )}
                {!!e.date && before?.date !== e.date && <Small style={{ marginTop: 8 }}>{longDate(e.date).split(' de ')[0]}</Small>}
                <View
                  accessible
                  accessibilityLabel={[e.date ? shortDate(e.date) : 'Sin fecha', said, e.detail, course(e.course)]
                    .filter(Boolean)
                    .join('. ')}
                  style={{
                    flexDirection: 'row',
                    gap: 10,
                    paddingVertical: 8,
                    borderTopWidth: before?.date === e.date ? 1 : 0,
                    borderColor: THEME.ground2,
                  }}
                >
                  <EntryMark entry={e} />
                  <View style={{ flex: 1 }}>
                    <T>{text}</T>
                    {!!under && <Small>{under}</Small>}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}
      {L.length > shown && <Link text="Ver más" accessibilityLabel="Ver más de la historia" onPress={() => setShown(shown + PAGE)} />}
    </View>
  );
}
const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
