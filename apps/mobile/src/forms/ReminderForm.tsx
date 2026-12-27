import { courseName, courses, deleteReminder, saveReminder } from '@recreo/core';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { useApp } from '../lib/app.tsx';
import { allowed, askPermission, forgetSchedule, schedule } from '../lib/notify.ts';
import { Bad, Btn, DateField, Field, Labeled, Link, Select, Title, Tools, Warn } from '../ui/kit.tsx';

export const REMIND = [
  [0, 'Avisar ese día'],
  [1, '1 día antes'],
  [3, '3 días antes'],
  [7, '1 semana antes'],
] as const;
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
export function ReminderForm({ id, date }: { id: string | null; date: string }) {
  const { db, close, toast } = useApp(),
    r = id ? db.get('reminder', id) : undefined,
    [f, set] = useState({ title: r?.title ?? '', date: r?.date ?? date, course: r?.course ?? '', remind: r?.remind ?? 1 }),
    [error, setError] = useState('');
  const save = () => {
    const { id: _, course: __, ...old } = r ?? { id: '', course: '' },
      { course, ...rest } = f;
    if (!saveReminder(db, id, { ...old, ...rest, ...(course ? { course } : {}) })) return setError('Escribí qué querés recordar.');
    close();
    toast('Recordatorio guardado.', true);
  };
  return (
    <>
      <Title>{r ? 'Editar recordatorio' : 'Nuevo recordatorio'}</Title>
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
      <DateField label="Cuándo" value={f.date} onChange={d => set({ ...f, date: d })} />
      <Labeled label="De qué curso">
        <Select
          label="De qué curso"
          value={f.course}
          options={[['', 'De ninguno en particular'] as const, ...courses(db).map(c => [c.id, courseName(c)] as const)]}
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
