import type { Cat, Sign as Counts } from '@recreo/core';
import { allCategories, saveCategory } from '@recreo/core';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp, useDb } from '../lib/app.tsx';
import { Bad, Btn, Field, H2, Labeled, Line, Link, Row, s as kit, Scroller, Select, SIDE, Small, T, Title } from '../ui/kit.tsx';
import { THEME } from '../ui/theme.ts';

const COUNTS: [Counts, string][] = [
  ['plus', 'A favor'],
  ['minus', 'En contra'],
  ['part', 'A medias'],
  ['none', 'No cuenta'],
];
/** A sign as it is written in the sheet, in a round token. */
export const Sign = ({ mark, away }: { mark: string; away?: boolean }) => (
  <View
    style={{
      width: 34,
      height: 34,
      borderRadius: 34,
      backgroundColor: away ? THEME.ground2 : THEME.paper,
      borderWidth: 1.5,
      borderColor: away ? THEME.ground2 : THEME.greenSoftDown,
      alignItems: 'center',
      justifyContent: 'center',
    }}
  >
    <T size={mark.length > 2 ? 14 : 16} w="700" color={away ? THEME.ink : THEME.green} numberOfLines={1} maxFontSizeMultiplier={1}>
      {mark}
    </T>
  </View>
);
const about = (c: Cat) =>
  [
    COUNTS.find(x => x[0] === c.sign)![1],
    c.per && c.points ? `cada ${c.per} suman ${String(c.points).replace('.', ',')}` : '',
    c.subject ? `solo ${c.subject}` : '',
  ]
    .filter(Boolean)
    .join(', ');
/** The teacher's own signs. It takes the place of the daily record, and gives it back. */
export function CategoryForm({ course, onBack }: { course: string; onBack(): void }) {
  const db = useDb(),
    { toast } = useApp(),
    insets = useSafeAreaInsets(),
    [open, setOpen] = useState<{ id: string | null } | null>(null),
    c = db.get('course', course);
  if (!c) return null;
  const all = allCategories(db, c.subject),
    shown = all.filter(x => !x.off),
    hidden = all.filter(x => x.off);
  const show = (x: Cat) => {
    const wrong = saveCategory(db, x.id, { ...x, off: false });
    toast(wrong ?? `«${x.name}» vuelve a ofrecerse.`, !wrong);
  };
  return (
    <Scroller
      style={{ flexGrow: 0, flexShrink: 1 }}
      contentContainerStyle={{ paddingHorizontal: SIDE, gap: 16, paddingBottom: insets.bottom + 22 }}
    >
      {open ? (
        <Edit key={open.id ?? 'new'} of={all.find(x => x.id === open.id)} subject={c.subject} onDone={() => setOpen(null)} />
      ) : (
        <>
          <Title>Signos</Title>
          <Link icon="left" text="Volver al registro" onPress={onBack} />
          {shown.length ? (
            <View style={kit.list}>
              {shown.map((x, i) => (
                <Line key={x.id} top={i > 0} label={`Editar ${x.name}, signo ${x.mark}, ${about(x)}`} onPress={() => setOpen({ id: x.id })}>
                  <Sign mark={x.mark} />
                  <View style={{ flex: 1 }}>
                    <T w="600">{x.name}</T>
                    <Small>{about(x)}</Small>
                  </View>
                </Line>
              ))}
            </View>
          ) : (
            <T color={THEME.ink2}>No se ofrece ningún signo. Agregá uno o mostrá uno oculto.</T>
          )}
          <Btn kind="pri" icon="plus" text="Signo nuevo" onPress={() => setOpen({ id: null })} />
          {!!hidden.length && (
            <View style={{ gap: 8 }}>
              <H2>Ocultos</H2>
              {hidden.map(x => (
                <Row key={x.id}>
                  <Sign mark={x.mark} away />
                  <T style={{ flex: 1 }}>{x.name}</T>
                  <Link text="Mostrar" accessibilityLabel={`Mostrar ${x.name}`} onPress={() => show(x)} />
                </Row>
              ))}
            </View>
          )}
        </>
      )}
    </Scroller>
  );
}
function Edit({ of: x, subject, onDone }: { of: Cat | undefined; subject: string; onDone(): void }) {
  const db = useDb(),
    { toast } = useApp(),
    [f, set] = useState({
      name: x?.name ?? '',
      mark: x?.mark ?? '',
      sign: x?.sign ?? ('plus' as Counts),
      per: x?.per ? String(x.per) : '',
      points: x?.points ? String(x.points).replace('.', ',') : '',
      only: !!x?.subject,
    }),
    [error, setError] = useState('');
  const save = () => {
    const per = Number(f.per),
      points = Number(f.points.replace(',', '.')),
      worth = f.sign !== 'minus' && !!(f.per.trim() || f.points.trim());
    if (worth && !(Number.isInteger(per) && per > 0 && points > 0))
      return setError('Para la equivalencia completá los dos números, mayores que cero.');
    const wrong = saveCategory(db, x?.id ?? null, {
      name: f.name,
      mark: f.mark,
      sign: f.sign,
      ...(worth ? { per, points } : {}),
      ...(f.only ? { subject: x?.subject ?? subject } : {}),
      ...(x?.off ? { off: true } : {}),
    });
    if (wrong) return setError(wrong);
    toast('Signo guardado.', true);
    onDone();
  };
  // What is stored, not what is half written in the form
  const hide = (off: boolean) => {
    const wrong = saveCategory(db, x!.id, { ...x!, off });
    if (wrong) return setError(wrong);
    toast(off ? `«${x!.name}» queda oculto. Lo ya anotado sigue en la planilla.` : `«${x!.name}» vuelve a ofrecerse.`, true);
    onDone();
  };
  return (
    <>
      <Title>{x ? 'Editar signo' : 'Signo nuevo'}</Title>
      <Link icon="left" text="Volver a los signos" onPress={onDone} />
      <Field
        label="Nombre"
        value={f.name}
        onChangeText={name => set({ ...f, name })}
        maxLength={30}
        autoFocus={!x}
        autoCapitalize="sentences"
        placeholder="Por ejemplo, trajo el material"
      />
      <Field
        label="Signo en la planilla"
        value={f.mark}
        onChangeText={mark => set({ ...f, mark })}
        maxLength={3}
        autoCapitalize="characters"
        placeholder="Por ejemplo, M"
      />
      <Labeled label="Cuenta como">
        <Select label="Cuenta como" value={f.sign} options={COUNTS} onPick={sign => set({ ...f, sign })} />
      </Labeled>
      {f.sign === 'minus' ? (
        <Small>En contra no suma puntos, y los negativos nunca los restan.</Small>
      ) : (
        <View style={{ gap: 5 }}>
          <Row style={{ alignItems: 'flex-end' }}>
            <Field label="Cada" value={f.per} onChangeText={per => set({ ...f, per })} keyboardType="number-pad" maxLength={3} />
            <Field
              label="suman (puntos)"
              value={f.points}
              onChangeText={points => set({ ...f, points })}
              keyboardType="decimal-pad"
              maxLength={4}
            />
          </Row>
          <Small>Opcional. Es información para vos: no cambia ninguna nota.</Small>
        </View>
      )}
      <Labeled label="En qué materias">
        <Select
          label="En qué materias"
          value={f.only ? 1 : 0}
          options={[
            [0, 'Todas las materias'],
            [1, `Solo ${x?.subject ?? subject}`],
          ]}
          onPick={v => set({ ...f, only: v === 1 })}
        />
      </Labeled>
      {!!error && <Bad>{error}</Bad>}
      <Btn kind="pri" text="Guardar" onPress={save} />
      {x && <Link text={x.off ? 'Volver a mostrar' : 'Ocultar'} onPress={() => hide(!x.off)} />}
    </>
  );
}
