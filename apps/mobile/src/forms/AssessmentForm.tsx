import { currentTerm, deleteAssessment, saveAssessment, schoolOf, shortDate, THEME } from '@recreo/core';
import { useState } from 'react';
import { useApp } from '../lib/app.tsx';
import { Bad, Btn, DateField, Field, T, Title, Tools } from '../ui/kit.tsx';

export function AssessmentForm({ course, id, term: asked }: { course: string; id: string | null; term?: number }) {
  const { db, now, close, toast } = useApp(),
    c = db.get('course', course)!,
    old = id ? db.get('assessment', id) : undefined;
  const term = old?.term ?? asked ?? currentTerm(db, c, now),
    P = schoolOf(db, c).terms[term]!,
    [name, setName] = useState(old?.name ?? ''),
    [date, setDate] = useState(old ? old.date : now.today),
    [error, setError] = useState(''),
    out = !!date && (date < P.from || date > P.to);
  const save = () => {
    if (!saveAssessment(db, id, { course, term, name, date })) return setError(name.trim() ? 'Elegí la fecha.' : 'Escribí un nombre.');
    close();
    toast('Evaluación guardada.', true);
  };
  return (
    <>
      <Title>{old ? 'Editar evaluación' : 'Nueva evaluación'}</Title>
      <Field
        label="Nombre"
        value={name}
        onChangeText={setName}
        maxLength={40}
        autoFocus={!old}
        placeholder="Por ejemplo, TP Cuento"
        onSubmitEditing={save}
        returnKeyType="done"
      />
      <DateField label="Fecha" value={date} onChange={setDate} />
      <T size={15.5} color={out ? THEME.red : THEME.ink2}>
        {out
          ? `Ojo: esa fecha queda fuera del ${P.name} (${shortDate(P.from)} al ${shortDate(P.to)}).`
          : `El ${P.name} va del ${shortDate(P.from)} al ${shortDate(P.to)}.`}
      </T>
      {!!error && <Bad>{error}</Bad>}
      <Tools>
        <Btn kind="pri" text="Guardar" onPress={save} style={{ flexGrow: 1 }} />
        {old && (
          <Btn
            text="Borrar evaluación"
            onPress={() => {
              deleteAssessment(db, old.id);
              close();
              toast('Evaluación borrada con sus notas.', true);
            }}
          />
        )}
      </Tools>
    </>
  );
}
