import type { AssessmentKind } from '@recreo/core';
import { currentTerm, deleteAssessment, kindOf, norm, saveAssessment, schoolOf, shortDate, typeChoices } from '@recreo/core';
import { useState } from 'react';
import { useApp } from '../lib/app.tsx';
import { Bad, Btn, Chips, DateField, Field, Labeled, Row, Segmented, Small, Title, Tools } from '../ui/kit.tsx';
import { THEME } from '../ui/theme.ts';

/** Not a word somebody can write: it is cleaned away from the edges. */
const OTHER = ' other';
export function AssessmentForm({ course, id, term: asked, date: on }: { course: string; id: string | null; term?: number; date?: string }) {
  const { db, now, close, toast } = useApp(),
    c = db.get('course', course)!,
    old = id ? db.get('assessment', id) : undefined;
  // Opened for a date of the calendar, it goes to the term that has that day
  const terms = schoolOf(db, c).terms,
    of = terms.findIndex(t => !!on && on >= t.from && on <= t.to),
    term = old?.term ?? asked ?? (of < 0 ? currentTerm(db, c, now) : of),
    P = terms[term]!,
    [kind, setKind] = useState<AssessmentKind>(old ? kindOf(old) : 'eval'),
    [name, setName] = useState(old?.name ?? ''),
    [date, setDate] = useState(old ? old.date : (on ?? now.today)),
    [type, setType] = useState(old?.type ?? ''),
    [other, setOther] = useState(false),
    [error, setError] = useState(''),
    out = !!date && (date < P.from || date > P.to),
    words = typeChoices(db),
    word = words.find(w => norm(w) === norm(type)) ?? type;
  const save = () => {
    if (!saveAssessment(db, id, { course, term, name, date, kind, type }))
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
      <Labeled label="Cómo la llamás">
        <Chips
          label="Cómo la llamás"
          value={other ? OTHER : word}
          items={[{ id: '', text: kind === 'tp' ? 'TP' : 'Prueba' }, ...words.map(w => ({ id: w, text: w })), { id: OTHER, text: 'Otro' }]}
          onPick={w => {
            setOther(w === OTHER);
            setType(w === OTHER ? '' : w);
          }}
        />
      </Labeled>
      {other && (
        <Field label="Tu palabra" value={type} onChangeText={setType} maxLength={30} autoFocus placeholder="Por ejemplo, Exposición" />
      )}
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
