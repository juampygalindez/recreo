import type { Store } from '@recreo/core';
import { addDays, classesOn, courseName, courses, deleteReminder, saveReminder, weekday, weekdayLong } from '@recreo/core';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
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
  const { db, now, close, toast } = useApp(),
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
