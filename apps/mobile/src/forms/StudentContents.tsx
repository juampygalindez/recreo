import type { C, Reached, S } from '@recreo/core';
import {
  contents,
  contentsFor,
  casualName,
  progressOf,
  reached,
  REACHED,
  REACHED_WORDS,
  setReached,
  shortDate,
  touchReached,
} from '@recreo/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { contentsUrl, useApp, useDb } from '../lib/app.tsx';
import { Field, Icon, Link, s as kit, Small, T, Tools } from '../ui/kit.tsx';
import { THEME } from '../ui/theme.ts';

/** The three states, as keys of which one can be down. */
export const StatePick = ({ value, label, onPick }: { value: Reached | null; label: string; onPick(v: Reached): void }) => (
  <Tools style={{ gap: 8 }}>
    {REACHED.map(k => {
      const on = k === value;
      return (
        <Pressable
          key={k}
          accessibilityRole="button"
          accessibilityState={{ selected: on }}
          accessibilityLabel={`${REACHED_WORDS[k]}: ${label}`}
          onPress={() => onPick(k)}
          style={[kit.chip, { flexGrow: 1 }, on && { backgroundColor: THEME.blue }]}
        >
          <T w={on ? '600' : '400'} color={on ? '#fff' : THEME.ink}>
            {REACHED_WORDS[k]}
          </T>
        </Pressable>
      );
    })}
  </Tools>
);
/** Every day it was looked at, the newest first: what was pending stays written after it is reached. */
export function History({ content, student }: { content: string; student: string }) {
  const L = progressOf(useDb(), content, student);
  if (!L.length) return <Small>Todavía no se anotó nada.</Small>;
  return (
    <View style={{ gap: 4 }}>
      {L.map(p => (
        <Small key={p.id}>
          {shortDate(p.date)}: {REACHED_WORDS[p.state]}
          {p.text ? `. Falta: ${p.text}` : ''}
        </Small>
      ))}
    </View>
  );
}
function Detail({ content, student: s }: { content: string; student: S }) {
  const db = useDb(),
    { now, toast } = useApp(),
    p = reached(db, content, s.id),
    [text, setText] = useState(p?.text ?? ''),
    name = db.get('content', content)?.name ?? '',
    pick = (k: Reached) => {
      touchReached(db, content, s.id, k, now, k === 'done' ? '' : text);
      if (k === 'done') setText('');
      toast('Anotado.', true);
    };
  return (
    <View style={{ gap: 12, paddingBottom: 12 }}>
      <StatePick value={p?.state ?? null} label={`${name}, ${casualName(s)}`} onPick={pick} />
      {p && p.state !== 'done' && (
        <>
          <Field
            label="Qué falta trabajar"
            value={text}
            onChangeText={setText}
            maxLength={600}
            placeholder="Opcional"
            autoCapitalize="sentences"
          />
          {text.trim() !== (p.text ?? '') && (
            <Link
              text="Guardar lo que falta"
              onPress={() => {
                setReached(db, content, [s.id], p.state, now, text);
                toast('Guardado.', true);
              }}
            />
          )}
        </>
      )}
      <History content={content} student={s.id} />
    </View>
  );
}
const RANK: Record<Reached, number> = { todo: 0, part: 0, done: 1 };
/** What this student reached and what is pending: a part of their card with its own divider, which heads it. */
export function StudentContents({ course: c, student: s }: { course: C; student: S }) {
  const db = useDb(),
    { close } = useApp(),
    [open, setOpen] = useState(''),
    L = contentsFor(db, c, s.id),
    rank = (id: string) => {
      const p = reached(db, id, s.id);
      return p ? RANK[p.state] : 2;
    },
    // Pending first as the card opens, and then nothing moves under the finger
    [order] = useState(() => [...L].sort((a, b) => rank(a.id) - rank(b.id)).map(x => x.id)),
    place = (id: string) => (order.indexOf(id) + order.length + 1) % (order.length + 1),
    sorted = [...L].sort((a, b) => place(a.id) - place(b.id));
  if (!contents(db, c.id).length)
    return (
      <View style={{ gap: 4 }}>
        <T color={THEME.ink2}>Este curso todavía no tiene contenidos para seguir.</T>
        <Link
          text="Agregar contenidos"
          onPress={() => {
            close();
            router.navigate(contentsUrl(c.id));
          }}
        />
      </View>
    );
  return (
    <View style={{ gap: 4 }}>
      {sorted.map((x, i) => {
        const p = reached(db, x.id, s.id),
          on = open === x.id,
          said = p ? `${REACHED_WORDS[p.state]}${p.state !== 'done' && p.text ? `. Falta: ${p.text}` : ''}` : 'Sin registrar';
        return (
          <View key={x.id} style={{ borderTopWidth: i ? 1 : 0, borderColor: THEME.rule }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              accessibilityLabel={`${x.name}: ${said}`}
              onPress={() => setOpen(on ? '' : x.id)}
              style={({ pressed }) => [
                { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
                pressed && { opacity: 0.6 },
              ]}
            >
              <View style={{ flex: 1 }}>
                <T w="600">{x.name}</T>
                <Small>{said}</Small>
              </View>
              <Icon name={on ? 'down' : 'right'} size={16} color={THEME.ink2} />
            </Pressable>
            {on && <Detail content={x.id} student={s} />}
          </View>
        );
      })}
    </View>
  );
}
