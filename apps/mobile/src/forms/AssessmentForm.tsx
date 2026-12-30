import type { AssessmentKind } from '@recreo/core';
import { currentTerm, deleteAssessment, kindOf, saveAssessment, schoolOf, shortDate } from '@recreo/core';
import { useState } from 'react';
import { useApp } from '../lib/app.tsx';
import { Bad, Btn, DateField, Field, Row, Segmented, Small, Title, Tools } from '../ui/kit.tsx';
import { THEME } from '../ui/theme.ts';

export function AssessmentForm({ course, id, term: asked }: { course: string; id: string | null; term?: number }) {
  const { db, now, close, toast } = useApp(),
    c = db.get('course', course)!,
    old = id ? db.get('assessment', id) : undefined;
  const term = old?.term ?? asked ?? currentTerm(db, c, now),
    P = schoolOf(db, c).terms[term]!,
    [kind, setKind] = useState<AssessmentKind>(old ? kindOf(old) : 'eval'),
    [name, setName] = useState(old?.name ?? ''),
    [date, setDate] = useState(old ? old.date : now.today),
    [error, setError] = useState(''),
    out = !!date && (date < P.from || date > P.to);
  const save = () => {
    if (!saveAssessment(db, id, { course, term, name, date, kind }))
      return setError(name.trim() ? 'Elegí la fecha.' : 'Escribí un nombre.');
    close();
    toast('Evaluación guardada.', true);
  };
  return (
    <>
      <Title>{old ? 'Editar evaluación' : 'Nueva evaluación'}</Title>
      <Row>
        <Segmented<AssessmentKind>
          label="Tipo"
          value={kind}
          options={[
            ['eval', 'Prueba'],
            ['tp', 'TP'],
          ]}
          onPick={setKind}
        />
      </Row>
      <Field
        label="Nombre"
        value={name}
        onChangeText={setName}
        maxLength={40}
        autoFocus={!old}
        placeholder={kind === 'tp' ? 'Por ejemplo, TP Cuento' : 'Por ejemplo, Prueba del capítulo 3'}
        onSubmitEditing={save}
        returnKeyType="done"
      />
      <DateField label="Fecha" value={date} onChange={setDate} />
      <Small color={out ? THEME.red : THEME.ink2}>
        {out
          ? `Ojo: esa fecha queda fuera del ${P.name} (${shortDate(P.from)} al ${shortDate(P.to)}).`
          : `El ${P.name} va del ${shortDate(P.from)} al ${shortDate(P.to)}.`}
      </Small>
      {!!error && <Bad>{error}</Bad>}
      <Tools>
        <Btn kind="pri" big text="Guardar" onPress={save} style={{ flexGrow: 1 }} />
        {old && (
          <Btn
            kind="danger-line"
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
