import { coursesOf, defaultTerms, deleteSchool, markCount, plural, saveSchool, THEME } from '@recreo/core';
import { useState } from 'react';
import { View } from 'react-native';
import { useApp } from '../lib/app.tsx';
import { Bad, Btn, Confirm, DateField, Field, H2, Labeled, Row, Segmented, Title, Tools } from '../ui/kit.tsx';

const num = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : NaN);
export function SchoolForm({ id }: { id: string | null }) {
  const { db, now, close, toast, show } = useApp(),
    old = id ? db.get('school', id) : undefined,
    [error, setError] = useState('');
  const [f, set] = useState({
    name: old?.name ?? '',
    place: old?.place ?? '',
    min: String(old?.min ?? 1),
    max: String(old?.max ?? 10),
    pass: String(old?.pass ?? 7).replace('.', ','),
    terms: old?.terms ?? defaultTerms(2, now.today),
  });
  const edit = (d: Partial<typeof f>) => set(o => ({ ...o, ...d })),
    term = (i: number, d: object) => edit({ terms: f.terms.map((t, k) => (k === i ? { ...t, ...d } : t)) });
  const save = () => {
    const bad = saveSchool(db, id, { ...f, min: num(f.min), max: num(f.max), pass: num(f.pass) });
    if (bad) return setError(bad);
    close();
    toast('Escuela guardada.', true);
  };
  const remove = () => {
    const L = coursesOf(db, id!),
      n = L.reduce((a, c) => a + markCount(db, c.id), 0);
    show(
      <Confirm
        title={`¿Eliminar ${old!.name}?`}
        button="Eliminar escuela"
        text={
          L.length
            ? `Se eliminan también ${plural(L.length, 'curso', 'cursos')}, sus estudiantes y ${plural(n, 'nota', 'notas')}. Podés deshacerlo enseguida.`
            : 'No tiene cursos cargados.'
        }
        onYes={() => {
          deleteSchool(db, id!);
          toast('Escuela eliminada.', true);
        }}
      />,
    );
  };
  return (
    <>
      <Title>{id ? 'Editar escuela' : 'Nueva escuela'}</Title>
      <Field label="Nombre" value={f.name} onChangeText={name => edit({ name })} maxLength={60} autoFocus={!id} autoCapitalize="words" />
      <Field
        label="Barrio o localidad (opcional)"
        value={f.place}
        onChangeText={place => edit({ place })}
        maxLength={60}
        autoCapitalize="words"
      />
      <H2 size={17} style={{ marginTop: 6 }}>
        Escala de notas
      </H2>
      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field
            label="Mínima"
            value={f.min}
            onChangeText={min => edit({ min })}
            keyboardType="number-pad"
            maxLength={3}
            accessibilityLabel="Nota mínima"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Máxima"
            value={f.max}
            onChangeText={max => edit({ max })}
            keyboardType="number-pad"
            maxLength={3}
            accessibilityLabel="Nota máxima"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Aprueba con" value={f.pass} onChangeText={pass => edit({ pass })} keyboardType="decimal-pad" maxLength={5} />
        </View>
      </Row>
      <Labeled label="El año se divide en">
        <Segmented
          label="El año se divide en"
          value={f.terms.length}
          options={[
            [2, '2 cuatrimestres'],
            [3, '3 trimestres'],
          ]}
          onPick={n => edit({ terms: n === old?.terms.length ? old.terms : defaultTerms(n, now.today) })}
        />
      </Labeled>
      {f.terms.map((t, i) => (
        <View key={i} style={{ gap: 8, borderTopWidth: 1, borderColor: THEME.line, paddingTop: 12 }}>
          <H2 size={17}>{t.name}</H2>
          {/* Side by side only while a whole date fits in each */}
          <Row style={{ alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <View style={{ flexGrow: 1, flexBasis: 160 }}>
              <DateField label="Empieza" value={t.from} onChange={from => term(i, { from })} />
            </View>
            <View style={{ flexGrow: 1, flexBasis: 160 }}>
              <DateField label="Cierre de notas" value={t.to} onChange={to => term(i, { to })} />
            </View>
          </Row>
        </View>
      ))}
      {!!error && <Bad>{error}</Bad>}
      <Tools>
        <Btn kind="pri" text="Guardar escuela" onPress={save} style={{ flexGrow: 1 }} />
        {id && <Btn kind="danger-line" text="Eliminar" onPress={remove} />}
      </Tools>
    </>
  );
}
