import type { C, ContentCount, Reached, S } from '@recreo/core';
import {
  casualName,
  contentCounts,
  contents,
  countWords,
  courseName,
  fullName,
  mostPending,
  progressOf,
  reached,
  REACHED_WORDS,
  students,
  touchReached,
} from '@recreo/core';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import { ContentForm, KIND_WORDS } from '../forms/ContentForm.tsx';
import { History, StatePick } from '../forms/StudentContents.tsx';
import { useApp, useDb } from '../lib/app.tsx';
import { Big, Screen } from '../ui/Frame.tsx';
import { Btn, Field, FirstStep, Icon, IconBtn, Link, s as kit, Segmented, Small, T } from '../ui/kit.tsx';
import { Face } from '../ui/Maps.tsx';
import { THEME } from '../ui/theme.ts';

type Group = Reached | 'none';
/** Who has not got there comes first. */
const GROUPS: [Group, string][] = [
  ['todo', REACHED_WORDS.todo],
  ['part', REACHED_WORDS.part],
  ['done', REACHED_WORDS.done],
  ['none', 'Sin registrar'],
];

function Person({
  content,
  name,
  student: s,
  mode,
  text,
}: {
  content: string;
  name: string;
  student: S;
  mode: Reached | null;
  text: string;
}) {
  const db = useDb(),
    { now } = useApp(),
    [open, setOpen] = useState(false),
    p = reached(db, content, s.id),
    on = !!mode && p?.date === now.today && p.state === mode,
    history = () => setOpen(!open);
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable
          accessibilityRole={mode ? 'checkbox' : 'button'}
          accessibilityState={mode ? { checked: on } : { expanded: open }}
          accessibilityLabel={
            mode ? `${casualName(s)}, ${REACHED_WORDS[mode]} en ${name}` : `${casualName(s)}: ver su historial en ${name}`
          }
          onPress={() => {
            if (!mode) return history();
            touchReached(db, content, s.id, mode, now, mode === 'done' ? '' : text);
            // The tick and the counts say it; a notice would cover the names still to be touched
            void Haptics.selectionAsync();
            AccessibilityInfo.announceForAccessibility(
              `${casualName(s)}: ${reached(db, content, s.id)?.date === now.today ? REACHED_WORDS[mode] : 'se quitó lo de hoy'}.`,
            );
          }}
          style={({ pressed }) => [
            { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
            pressed && { opacity: 0.6 },
          ]}
        >
          <Face id={s.id} size={36} />
          <View style={{ flex: 1 }}>
            <T w={on ? '600' : '400'}>{fullName(s)}</T>
            {!!p?.text && p.state !== 'done' && <Small>Falta: {p.text}</Small>}
          </View>
          {on && <Icon name="check" color={THEME.green} />}
        </Pressable>
        {!!mode && progressOf(db, content, s.id).length > 0 && (
          <IconBtn
            icon="clock"
            label={`Historial de ${casualName(s)} en ${name}`}
            color={THEME.ink2}
            accessibilityState={{ expanded: open }}
            onPress={history}
          />
        )}
      </View>
      {open && (
        <View style={{ paddingLeft: 48, paddingBottom: 8 }}>
          <History content={content} student={s.id} />
        </View>
      )}
    </View>
  );
}
/** The students of one content by where they are, and the marking of one or several. */
function Opened({ course: c, count: n }: { course: C; count: ContentCount }) {
  const { show } = useApp(),
    [mode, setMode] = useState<Reached | null>(null),
    [text, setText] = useState(''),
    // While marking, nobody changes place: the next name stays where the finger is going
    [held, setHeld] = useState<Map<string, Group> | null>(null),
    { id, name } = n.content,
    now = new Map<string, Group>(GROUPS.flatMap(([g]) => n[g].map(s => [s.id, g] as const))),
    all = GROUPS.flatMap(([g]) => n[g]),
    pick = (k: Reached) => {
      const next = k === mode ? null : k;
      setHeld(next ? (held ?? now) : null);
      setMode(next);
    };
  return (
    <View style={[kit.inside, { paddingTop: 0, gap: 12 }]}>
      {!all.length ? (
        <T>Este curso todavía no tiene estudiantes.</T>
      ) : (
        <>
          <StatePick value={mode} label={`marcar en ${name}`} onPick={pick} />
          {!!mode && mode !== 'done' && (
            <Field
              label="Qué falta trabajar"
              value={text}
              onChangeText={setText}
              maxLength={600}
              placeholder="Opcional. Se guarda con cada uno que toques"
              autoCapitalize="sentences"
            />
          )}
          <Small>
            {mode
              ? `Tocá a quienes corresponda: quedan como «${REACHED_WORDS[mode]}» hoy. Otro toque lo quita.`
              : 'Elegí un estado para marcar, o tocá un nombre para ver su historial.'}
          </Small>
          {GROUPS.map(([g, title]) => {
            const L = all.filter(s => (held?.get(s.id) ?? now.get(s.id)) === g);
            return (
              !!L.length && (
                <View key={g}>
                  <T w="700" accessibilityRole="header">
                    {title}, {L.length}
                  </T>
                  {L.map(s => (
                    <Person key={s.id} content={id} name={name} student={s} mode={mode} text={text} />
                  ))}
                </View>
              )
            );
          })}
        </>
      )}
      <Link
        text="Editar o borrar"
        accessibilityLabel={`Editar o borrar ${name}`}
        onPress={() => show(<ContentForm course={c.id} id={id} />)}
      />
    </View>
  );
}
export function Contents({ course: c }: { course: C }) {
  const db = useDb(),
    { show } = useApp(),
    [filter, setFilter] = useState<'all' | 'efi'>('all'),
    [order, setOrder] = useState<'list' | 'pending'>('list'),
    [open, setOpen] = useState(''),
    // The order is taken when it is asked for: marking does not move the open one away
    [ranked, setRanked] = useState<string[]>([]),
    all = contentCounts(db, c),
    some = filter === 'efi' ? all.filter(n => n.content.efi) : all,
    place = (id: string) => ranked.indexOf(id),
    L = order === 'pending' ? [...some].sort((a, b) => place(a.content.id) - place(b.content.id)) : some,
    add = () => show(<ContentForm course={c.id} id={null} />),
    studentsHere = students(db, c).length;
  return (
    <Screen back field={<Big sub={courseName(c)}>Contenidos</Big>}>
      {!contents(db, c.id).length ? (
        <FirstStep
          title="Todavía no hay contenidos"
          text="Cargá lo que querés seguir: contenidos, indicadores o aspectos de EFI. Después marcás quién lo logró."
        >
          <Btn kind="pri" icon="plus" text="Agregar contenidos" onPress={add} />
        </FirstStep>
      ) : (
        <>
          <View style={{ gap: 12 }}>
            <Segmented
              label="Qué contenidos ver"
              value={filter}
              options={
                [
                  ['all', 'Todos'],
                  ['efi', 'EFI'],
                ] as const
              }
              onPick={v => setFilter(v)}
            />
            <Segmented
              label="En qué orden"
              value={order}
              options={
                [
                  ['list', 'Como la lista'],
                  ['pending', 'Más pendientes'],
                ] as const
              }
              onPick={v => {
                setRanked(mostPending(all).map(n => n.content.id));
                setOrder(v);
              }}
            />
          </View>
          {!studentsHere && <T>Este curso todavía no tiene estudiantes.</T>}
          {L.length ? (
            <View style={kit.list}>
              {L.map((n, i) => {
                const x = n.content,
                  on = open === x.id,
                  what = [x.kind !== 'content' && KIND_WORDS[x.kind], x.efi && 'EFI'].filter(Boolean).join(', '),
                  words = countWords(n);
                return (
                  <View key={x.id}>
                    {i > 0 && <View style={kit.hair} />}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: on }}
                      accessibilityLabel={[x.name, what, words].filter(Boolean).join('. ')}
                      onPress={() => setOpen(on ? '' : x.id)}
                      style={({ pressed }) => [kit.line, pressed && { backgroundColor: THEME.ground }]}
                    >
                      <View style={{ flex: 1 }}>
                        <T w="600">{x.name}</T>
                        {!!what && <Small>{what}</Small>}
                        <Small>{words}</Small>
                      </View>
                      <Icon name={on ? 'down' : 'right'} size={16} color={THEME.ink2} />
                    </Pressable>
                    {on && <Opened course={c} count={n} />}
                  </View>
                );
              })}
            </View>
          ) : (
            <T>Ningún contenido es parte de EFI. Abrí uno y marcalo al editarlo.</T>
          )}
          <Btn kind="pri" icon="plus" text="Agregar contenidos" onPress={add} />
        </>
      )}
    </Screen>
  );
}
