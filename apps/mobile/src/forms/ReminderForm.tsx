import type { ReminderKind, Store } from '@recreo/core';
import { addDays, classesOn, courseName, courses, deleteReminder, REMINDER_KINDS, saveReminder, weekday, weekdayLong } from '@recreo/core';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useApp } from '../lib/app.tsx';
import { allowed, askPermission, forgetSchedule, schedule } from '../lib/notify.ts';
import { Bad, Btn, Chips, DateField, Field, Labeled, Link, Select, Small, Title, Tools, Warn } from '../ui/kit.tsx';
import { AssessmentForm } from './AssessmentForm.tsx';

export const REMIND = [
  [0, 'Avisar ese día'],
  [1, '1 día antes'],
  [3, '3 días antes'],
  [7, '1 semana antes'],
  [14, '2 semanas antes'],
] as const;
export const REMINDER_WORDS: Record<ReminderKind, string> = {
  meeting: 'Reunión',
  handin: 'Entrega',
  retake: 'Recuperatorio',
  closing: 'Cierre',
  personal: 'Personal',
};
/** What an empty title gets when the kind is chosen first. "Personal" says nothing as a title. */
const proposed = (k: ReminderKind | '') => (k && k !== 'personal' ? REMINDER_WORDS[k] : '');
/** Asks for the phone's permission next to the thing that needs it, never on the first screen. */
export function NoticeSwitch() {
  const { db, demo } = useApp(),
    [ok, set] = useState(true),
    [refused, setRefused] = useState(false);
  useEffect(() => {
    void allowed().then(set);
  }, []);
  if (ok || demo) return null;
  return (
    <>
      <Warn>{refused ? 'Los avisos están apagados para Recreo en este teléfono.' : 'Para avisarte, Recreo necesita permiso.'}</Warn>
      <Link
        text={refused ? 'Abrir los ajustes del teléfono' : 'Permitir avisos'}
        onPress={() => {
          if (refused) return void Linking.openSettings();
          void askPermission().then(yes => {
            set(yes);
            setRefused(!yes);
            if (yes) {
              forgetSchedule();
              void schedule(db);
            }
          });
        }}
      />
    </>
  );
}
/** The dates a reminder is usually for. The next class is the chosen course's, when there is one. */
function usual(db: Store, today: string, course: string) {
  const L: [string, string][] = [
    [today, 'Hoy'],
    [addDays(today, 1), 'Mañana'],
  ];
  for (let i = 1; i <= 14; i++) {
    const d = addDays(today, i);
    if (!classesOn(db, d).some(k => !course || k.course.id === course)) continue;
    // Tomorrow has its own button already
    if (i > 1) L.push([d, `Clase del ${weekdayLong(weekday(d))}`]);
    break;
  }
  return L;
}
export function ReminderForm({ id, date }: { id: string | null; date: string }) {
  const { db, now, show, close, toast } = useApp(),
    r = id ? db.get('reminder', id) : undefined,
    [f, set] = useState({
      title: r?.title ?? '',
      date: r?.date ?? date,
      course: r?.course ?? '',
      remind: r?.remind ?? 1,
      kind: (r?.kind ?? '') as ReminderKind | '',
    }),
    [which, setWhich] = useState(false),
    [error, setError] = useState('');
  const pickKind = (k: ReminderKind) => {
    const kind = f.kind === k ? '' : k,
      title = !f.title || f.title === proposed(f.kind) ? proposed(kind) : f.title;
    set({ ...f, kind, title, ...(kind === 'personal' ? { course: '' } : {}) });
  };
  const assess = (course: string) => show(<AssessmentForm course={course} id={null} date={f.date} />);
  const save = () => {
    const { id: _, course: __, kind: ___, ...old } = r ?? { id: '', course: '', kind: undefined },
      { course, kind, ...rest } = f;
    if (!saveReminder(db, id, { ...old, ...rest, ...(course ? { course } : {}), ...(kind ? { kind } : {}) }))
      return setError('Escribí qué querés recordar.');
    close();
    toast('Recordatorio guardado.', true);
  };
  return (
    <>
      <Title>{r ? 'Editar recordatorio' : 'Nuevo recordatorio'}</Title>
      <Labeled label="Qué tipo de fecha (opcional)">
        <Chips
          label="Qué tipo de fecha"
          value={f.kind}
          items={REMINDER_KINDS.map(k => ({ id: k, text: REMINDER_WORDS[k] }))}
          onPick={k => pickKind(k as ReminderKind)}
        />
      </Labeled>
      {!r && courses(db).length > 0 && (
        <View style={{ gap: 8 }}>
          <Link
            icon="pencil"
            text="¿Es una prueba o un TP? Cargalo en el curso"
            accessibilityState={{ expanded: which }}
            onPress={() => {
              const only = f.course || (courses(db).length === 1 ? courses(db)[0]!.id : '');
              if (only) return assess(only);
              setWhich(!which);
            }}
          />
          {which && (
            <>
              <Small>¿De qué curso?</Small>
              <Tools style={{ gap: 8 }}>
                {courses(db).map(c => (
                  <Btn key={c.id} kind="soft" text={courseName(c)} onPress={() => assess(c.id)} style={{ flexGrow: 1 }} />
                ))}
              </Tools>
            </>
          )}
        </View>
      )}
      <Field
        label="Qué"
        value={f.title}
        onChangeText={title => set({ ...f, title })}
        maxLength={120}
        autoFocus={!r}
        placeholder="Por ejemplo, llevar fotocopias"
        onSubmitEditing={save}
        returnKeyType="done"
      />
      <View style={{ gap: 8 }}>
        <DateField label="Cuándo" value={f.date} onChange={d => set({ ...f, date: d })} />
        <Tools style={{ gap: 8 }}>
          {usual(db, now.today, f.course).map(([d, text]) => (
            <Btn
              key={d}
              kind={f.date === d ? 'pri' : 'soft'}
              text={text}
              accessibilityState={{ selected: f.date === d }}
              onPress={() => set({ ...f, date: d })}
              style={{ flexGrow: 1, paddingHorizontal: 12 }}
            />
          ))}
        </Tools>
      </View>
      <Labeled label="De qué curso">
        <Select
          label="De qué curso"
          value={f.course}
          options={[['', 'Personal, sin curso'] as const, ...courses(db).map(c => [c.id, courseName(c)] as const)]}
          onPick={course => set({ ...f, course })}
        />
      </Labeled>
      <Labeled label="Avisarme">
        <Select
          label="Avisarme"
          value={f.remind}
          options={REMIND.map(([v, t]) => [v as number, t] as const)}
          onPick={remind => set({ ...f, remind })}
        />
      </Labeled>
      <NoticeSwitch />
      {!!error && <Bad>{error}</Bad>}
      <Tools>
        <Btn kind="pri" text="Guardar recordatorio" onPress={save} style={{ flexGrow: 1 }} />
        {r && (
          <Btn
            kind="danger-line"
            text="Borrar"
            onPress={() => {
              deleteReminder(db, r.id);
              close();
              toast('Recordatorio borrado.', true);
            }}
          />
        )}
      </Tools>
    </>
  );
}
