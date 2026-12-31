import type { C, Entry, EntryFilter, EntryKind, Found, NoteKind, Reached, S } from '@recreo/core';
import {
  assessments,
  casualName,
  contentCounts,
  contents,
  courseName,
  courses,
  coursesFor,
  currentTerm,
  EVENTS,
  findEntries,
  monthDays,
  NOTE_KINDS,
  plural,
  REACHED,
  REACHED_WORDS,
  schoolOf,
  shortDate,
  typeName,
} from '@recreo/core';
import { useLocalSearchParams } from 'expo-router';
import { useDeferredValue, useEffect, useState } from 'react';
import { View } from 'react-native';
import { EntryMark } from '../forms/Timeline.tsx';
import { useApp, useDb } from '../lib/app.tsx';
import { Big, Screen } from '../ui/Frame.tsx';
import { Chips, DateField, IconBtn, Input, Labeled, Line, Link, Row, s as kit, Segmented, Select, Small, T, Tools } from '../ui/kit.tsx';
import { Face } from '../ui/Maps.tsx';
import { THEME } from '../ui/theme.ts';

const WHAT: [id: 'all' | EntryKind, text: string][] = [
  ['all', 'Todo'],
  ['mark', 'Notas'],
  ['note', 'Observaciones'],
  ['content', 'Contenidos'],
  ['attendance', 'Asistencia'],
  ['work', 'Trabajo'],
];
const PAGE = 30;
/** Some of the filter. An empty text in a Select means any. */
type Filter = Omit<EntryFilter, 'text'>;
/** Without the conditions that were emptied. */
const tidy = (f: { [K in keyof Filter]?: Filter[K] | '' | undefined }) =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '' && v !== undefined)) as Filter;

/** Looks through everything that was recorded: who has something pending, the marks of a test, what was noted in a period. */
export function Search() {
  const { q } = useLocalSearchParams<{ q?: string }>(),
    [text, setText] = useState(q ?? ''),
    [filter, setFilter] = useState<Filter>({}),
    [by, setBy] = useState<Group>('student'),
    words = useDeferredValue(text.trim()),
    asked = useDeferredValue(filter),
    set = (d: Parameters<typeof tidy>[0]) => setFilter(f => tidy({ ...f, ...d })),
    empty = !words && !Object.keys(asked).length;
  useEffect(() => setText(q ?? ''), [q]);
  return (
    <Screen
      back
      field={
        <>
          <Big>Buscar</Big>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Input
              style={{ flex: 1 }}
              value={text}
              onChangeText={setText}
              returnKeyType="search"
              accessibilityLabel="Buscar en lo registrado"
              placeholder="Nombre, contenido u observación"
            />
            {!!text && <IconBtn icon="close" label="Borrar el texto" color={THEME.paper} onPress={() => setText('')} />}
          </View>
        </>
      }
    >
      <View style={{ gap: 16 }}>
        <Chips
          label="Qué buscar"
          items={WHAT.map(([id, t]) => ({ id, text: t }))}
          value={filter.kind ?? 'all'}
          // Each thing has its own conditions: only the course and the period stay
          onPick={k => setFilter(f => tidy({ kind: k === 'all' ? '' : (k as EntryKind), course: f.course, from: f.from, to: f.to }))}
        />
        <Conditions filter={filter} set={set} />
      </View>
      {empty ? (
        <Examples onPick={setFilter} />
      ) : (
        <Results key={JSON.stringify([words, asked, by])} filter={asked} text={words} by={by} onBy={setBy} />
      )}
      {!empty && (
        <Link
          text="Empezar de nuevo"
          onPress={() => {
            setText('');
            setFilter({});
          }}
        />
      )}
    </Screen>
  );
}
function Conditions({ filter: f, set }: { filter: Filter; set(d: Parameters<typeof tidy>[0]): void }) {
  const db = useDb(),
    { now } = useApp(),
    all = courses(db),
    c = all.find(x => x.id === f.course),
    ym = now.today.slice(0, 7),
    month = { from: `${ym}-01`, to: `${ym}-${monthDays(ym)}` },
    // Schools do not start and end their terms on the same days: from the earliest to the latest
    terms = (c ? [c] : all).map(x => schoolOf(db, x).terms[currentTerm(db, x, now)]!),
    term = {
      from: terms.map(t => t.from).sort()[0] ?? '',
      to:
        terms
          .map(t => t.to)
          .sort()
          .at(-1) ?? '',
    },
    period =
      !f.from && !f.to
        ? 'all'
        : f.from === month.from && f.to === month.to
          ? 'month'
          : f.from === term.from && f.to === term.to
            ? 'term'
            : 'other',
    types = [...new Set((c ? [c] : all).flatMap(x => assessments(db, x.id).map(typeName)))],
    scale = all.map(x => schoolOf(db, x)),
    low = Math.min(...scale.map(x => x.min)),
    high = Math.max(...scale.map(x => x.max)),
    numbers = scale.length ? Array.from({ length: Math.floor(high - low) + 1 }, (_, i) => String(low + i)) : [],
    mark = (label: string, value: number | undefined, pick: (n: number | '') => void) => (
      <Labeled label={label}>
        <Select
          label={label}
          value={value == null ? '' : String(value)}
          options={[['', 'Cualquiera'] as const, ...numbers.map(n => [n, n] as const)]}
          onPick={v => pick(v === '' ? '' : Number(v))}
        />
      </Labeled>
    );
  return (
    <View style={{ gap: 12 }}>
      <Labeled label="Curso">
        <Select
          label="Curso"
          value={f.course ?? ''}
          options={[['', 'Todos los cursos'] as const, ...all.map(x => [x.id, courseName(x)] as const)]}
          onPick={course => set({ course, content: '', assessment: '', type: '' })}
        />
      </Labeled>
      {f.kind === 'content' && (
        <>
          {c ? (
            <Labeled label="Contenido">
              <Select
                label="Contenido"
                value={f.content ?? ''}
                options={[['', 'Todos'] as const, ...contents(db, c.id).map(x => [x.id, x.name] as const)]}
                onPick={content => set({ content })}
              />
            </Labeled>
          ) : (
            <Small>Elegí un curso para elegir un contenido.</Small>
          )}
          <Labeled label="Estado">
            <Select
              label="Estado"
              value={f.state ?? ''}
              options={[['', 'Cualquiera'] as const, ['open', 'Sin lograr'] as const, ...REACHED.map(r => [r, REACHED_WORDS[r]] as const)]}
              onPick={v => set({ state: v as Reached | 'open' | '' })}
            />
          </Labeled>
        </>
      )}
      {f.kind === 'mark' && (
        <>
          {c ? (
            <Labeled label="Evaluación">
              <Select
                label="Evaluación"
                value={f.assessment ?? ''}
                options={[['', 'Todas'] as const, ...assessments(db, c.id).map(a => [a.id, a.name] as const)]}
                onPick={assessment => set({ assessment })}
              />
            </Labeled>
          ) : (
            <Small>Elegí un curso para elegir una evaluación.</Small>
          )}
          <Labeled label="Tipo de evaluación">
            <Select
              label="Tipo de evaluación"
              value={f.type ?? ''}
              options={[['', 'Todos'] as const, ...types.map(t => [t, t] as const)]}
              onPick={type => set({ type })}
            />
          </Labeled>
          <Row style={{ alignItems: 'flex-start' }}>
            {mark('Nota desde', f.min, min => set({ min }))}
            {mark('Nota hasta', f.max, max => set({ max }))}
          </Row>
        </>
      )}
      {f.kind === 'note' && (
        <Labeled label="Tipo de observación">
          <Select
            label="Tipo de observación"
            value={f.note ?? ''}
            options={[
              ['', 'Todas'] as const,
              ['plain', 'Escritas sin tipo'] as const,
              ...NOTE_KINDS.map(k => [k, EVENTS[k].name] as const),
            ]}
            onPick={v => set({ note: v as NoteKind | 'plain' | '' })}
          />
        </Labeled>
      )}
      <Segmented
        label="Período"
        value={period}
        options={
          [
            ['month', 'Este mes'],
            ['term', 'Este período'],
            ['all', 'Todo'],
          ] as const
        }
        onPick={v => set(v === 'month' ? month : v === 'term' ? term : { from: '', to: '' })}
      />
      <Row style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <DateField label="Desde" value={f.from ?? ''} onChange={from => set({ from })} />
        <DateField label="Hasta" value={f.to ?? ''} onChange={to => set({ to })} />
      </Row>
      {!!f.from && !!f.to && f.from > f.to && <Small>La fecha «Desde» es posterior a «Hasta».</Small>}
    </View>
  );
}
/** Three searches that are already worth something, made of what this teacher has. */
function Examples({ onPick }: { onPick(f: Filter): void }) {
  const db = useDb(),
    { now } = useApp(),
    all = courses(db),
    L: [text: string, filter: Filter][] = [];
  const pending = all
    .flatMap(c => contentCounts(db, c).map(n => ({ c, n: n.todo.length + n.part.length, content: n.content })))
    .sort((a, b) => b.n - a.n)[0];
  if (pending?.n)
    L.push([
      `Quiénes no lograron ${pending.content.name}, ${courseName(pending.c)}`,
      { kind: 'content', course: pending.c.id, content: pending.content.id, state: 'open' },
    ]);
  const marked = new Set(findEntries(db, { kind: 'mark', to: now.today }).entries.map(e => e.of)),
    last = all
      .flatMap(c => assessments(db, c.id).map(a => ({ c, a })))
      .filter(x => marked.has(x.a.id))
      .sort((x, y) => y.a.date.localeCompare(x.a.date))[0];
  if (last) L.push([`Las notas de ${last.a.name}, ${courseName(last.c)}`, { kind: 'mark', course: last.c.id, assessment: last.a.id }]);
  const noted = findEntries(db, { kind: 'note', to: now.today }).entries[0];
  if (noted) {
    const ym = noted.date.slice(0, 7);
    L.push([
      ym === now.today.slice(0, 7) ? 'Las observaciones de este mes' : 'Las últimas observaciones',
      { kind: 'note', from: `${ym}-01`, to: `${ym}-${monthDays(ym)}` },
    ]);
  }
  if (L.length < 3 && findEntries(db, { kind: 'attendance' }).entries.length) L.push(['Las ausencias', { kind: 'attendance' }]);
  if (!L.length) return <T color={THEME.ink2}>Todavía no hay nada para buscar. Lo que anotes de tus estudiantes aparece acá.</T>;
  return (
    <View style={{ gap: 8 }}>
      <Small>Probá con</Small>
      <View style={kit.list}>
        {L.slice(0, 3).map(([text, filter], i) => (
          <Line key={text} top={i > 0} label={text} onPress={() => onPick(filter)}>
            <T w="600" style={{ flex: 1 }}>
              {text}
            </T>
          </Line>
        ))}
      </View>
    </View>
  );
}
const said = (e: Entry) => (e.kind === 'note' ? `${e.title}: ${e.detail}` : [e.headline ?? e.title, e.detail].filter(Boolean).join('. '));
type Group = 'student' | 'date';
function Results({ filter, text, by, onBy }: { filter: Filter; text: string; by: Group; onBy(v: Group): void }) {
  const db = useDb(),
    { act } = useApp(),
    [shown, setShown] = useState(PAGE),
    found: Found = findEntries(db, { ...filter, ...(text ? { text } : {}) }),
    { entries, students } = found;
  if (!entries.length) return <T color={THEME.ink2}>No hay registros así. Probá con otro período, otro curso o menos palabras.</T>;
  const course = (s: S, e?: Entry): C | undefined =>
      e?.course ?? coursesFor(db, s).find(c => c.id === filter.course) ?? coursesFor(db, s)[0],
    open = (s: S, e?: Entry) => act({ do: 'student', student: s.id, course: course(s, e)!.id }),
    total = by === 'student' ? students.length : entries.length;
  const theirs = new Map<string, Entry[]>();
  if (by === 'student')
    for (const e of entries) {
      const L = theirs.get(e.student.id);
      if (L) L.push(e);
      else theirs.set(e.student.id, [e]);
    }
  return (
    <View style={{ gap: 12 }}>
      <T w="700" accessibilityLiveRegion="polite">
        {plural(students.length, 'estudiante', 'estudiantes')}, {plural(entries.length, 'registro', 'registros')}
      </T>
      <Segmented
        label="Cómo agrupar los resultados"
        value={by}
        options={
          [
            ['student', 'Por estudiante'],
            ['date', 'Por fecha'],
          ] as const
        }
        onPick={onBy}
      />
      <View style={kit.list}>
        {by === 'student'
          ? students.slice(0, shown).map((s, i) => {
              const L = theirs.get(s.id)!,
                first = L.slice(0, 3),
                more = L.length - first.length,
                lines = first.map(e => (e.date ? `${shortDate(e.date)}: ${said(e)}` : said(e))),
                where = filter.course ? '' : (course(s)?.name ?? '');
              return (
                <Line
                  key={s.id}
                  top={i > 0}
                  label={`${casualName(s)}. ${lines.join('. ')}${more ? `. Y ${more} más` : ''}. Abrir su ficha`}
                  onPress={() => open(s, L[0])}
                >
                  <Face id={s.id} size={40} />
                  <View style={{ flex: 1 }}>
                    <T w="600">{casualName(s)}</T>
                    {!!where && <Small>{where}</Small>}
                    {first.map((e, k) => (
                      <Small key={`${e.kind}/${e.id}`}>{lines[k]}</Small>
                    ))}
                    {!!more && <Small>y {more} más</Small>}
                  </View>
                </Line>
              );
            })
          : entries.slice(0, shown).map((e, i) => (
              <Line
                key={`${e.kind}/${e.id}`}
                top={i > 0}
                label={`${e.date ? shortDate(e.date) : 'Sin fecha'}. ${casualName(e.student)}. ${said(e)}. Abrir su ficha`}
                onPress={() => open(e.student, e)}
              >
                <EntryMark entry={e} />
                <View style={{ flex: 1 }}>
                  <Small>
                    {e.date ? shortDate(e.date) : 'Sin fecha'}
                    {e.course && !filter.course ? `, ${courseName(e.course)}` : ''}
                  </Small>
                  <T w="600">{casualName(e.student)}</T>
                  <T>{said(e)}</T>
                </View>
              </Line>
            ))}
      </View>
      {total > shown && (
        <Tools>
          <Link text="Ver más" accessibilityLabel="Ver más resultados" onPress={() => setShown(shown + PAGE)} />
        </Tools>
      )}
    </View>
  );
}
