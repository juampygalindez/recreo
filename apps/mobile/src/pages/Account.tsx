import type { Copy, Store, User } from '@recreo/core';
import { accountOf, ApiError, isoDay, longDate, makeCopy, plural, readCopy, restoreCopy } from '@recreo/core';
import { router } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { pickCopy, shareCopy } from '../lib/copy.ts';
import { api, deleteAccount, enter, flush, leave, leaveDemo, SERVER, startAgain } from '../lib/session.ts';
import { Big, Screen } from '../ui/Frame.tsx';
import { Bad, RADIUS, Btn, Confirm, Field, H2, Line, Link, Small, T, Title, Tools, Warn } from '../ui/kit.tsx';
import { THEME } from '../ui/theme.ts';

/** One submit at a time, with the error in words next to the button. */
function useSubmit(run: () => Promise<void>) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const go = () => {
    if (busy) return;
    setBusy(true);
    setError('');
    run()
      .catch((x: unknown) => {
        if (!(x instanceof ApiError)) console.warn(x);
        setError(x instanceof ApiError ? x.message : 'Algo falló. Probá de nuevo.');
      })
      .finally(() => setBusy(false));
  };
  return { busy, go, setError, alert: error ? <Bad>{error}</Bad> : null };
}
type Mode = 'in' | 'up' | 'forgot';
const TITLE: Record<Mode, [string, string]> = {
  in: ['Entrar', 'Tus cursos y notas, en la computadora y en el teléfono.'],
  up: ['Crear una cuenta', 'Lo que ya cargaste acá se suma a tu cuenta y te sigue a cualquier equipo.'],
  forgot: ['Cambiar la contraseña', 'Te mandamos un correo con un enlace para elegir una nueva.'],
};
const home = () => router.dismissTo('/');
export function Account() {
  const { user, demo, syncer } = useApp(),
    db = useDb(),
    status = useSyncExternalStore(
      fn => syncer?.subscribe(fn) ?? (() => {}),
      () => syncer?.status,
    );
  if (demo)
    return (
      <Screen
        back
        field={
          <Big sub={`Estás mirando datos inventados. Nada de esto se guarda.${SERVER ? ' Salí del ejemplo para usar tu cuenta.' : ''}`}>
            Es un ejemplo
          </Big>
        }
      >
        <Undo />
        <Btn
          kind="pri"
          big
          text="Salir del ejemplo"
          onPress={() => {
            leaveDemo();
            home();
          }}
        />
      </Screen>
    );
  if (db.meta.storage === 'locked') return <Unreadable />;
  if (!SERVER) return <Local />;
  return user && status !== 'auth' ? <Mine user={user} /> : <Door old={user} />;
}
/** The top bar has no undo: the last change is taken back from here. */
function Undo() {
  const db = useDb(),
    { undo } = useApp();
  return db.canUndo ? <Btn kind="soft" text="Deshacer el último cambio" onPress={undo} /> : null;
}
const unsaved = (db: Store) => db.saveFailed || db.meta.storage === 'none';
/** A version without accounts: all there is to know is whether the phone keeps the data. */
function Local() {
  const db = useDb(),
    bad = unsaved(db);
  return (
    <Screen
      back
      field={
        <Big sub={bad ? 'Este teléfono no deja guardar.' : 'Esta versión guarda todo en este teléfono, sin cuenta.'}>
          {bad ? 'No se está guardando' : 'Guardado acá'}
        </Big>
      }
    >
      <Undo />
      <Keep />
    </Screen>
  );
}
/** The encrypted file is there and cannot be read. Nothing is erased: it is put aside and another one begins. */
function Unreadable() {
  const { busy, go, alert } = useSubmit(startAgain);
  return (
    <Screen back field={<Big sub="No se borró nada. El archivo sigue en este teléfono.">No pudimos abrir tus datos</Big>}>
      <T>Primero cerrá Recreo del todo y volvé a abrirla.</T>
      <T>
        Si sigue igual, es porque falta la llave de este teléfono o el archivo está dañado. Podés empezar de nuevo
        {SERVER ? ' y entrar a tu cuenta, o recuperar una copia.' : ' y recuperar una copia.'} El archivo que no se puede leer queda
        guardado aparte.
      </T>
      {alert}
      <Btn kind="pri" big busy={busy} text="Empezar de nuevo" onPress={go} />
    </Screen>
  );
}
/** The copy file and the record of corrections, the same with and without an account. */
function Keep() {
  const db = useDb(),
    { show, syncer } = useApp(),
    empty = !db.all('school').length,
    last = Number(db.meta.copy ?? 0);
  const save = useSubmit(async () => {
      await shareCopy(makeCopy(db), isoDay(new Date()));
      db.setMeta({ copy: String(Date.now()) });
    }),
    restore = useSubmit(async () => {
      const text = await pickCopy();
      if (text === null) return;
      const copy = readCopy(text);
      if ('error' in copy) throw new ApiError(copy.error);
      // What is newer in the account comes down first, so the copy does not cover it
      await syncer?.run();
      const behind = syncer ? syncer.status !== 'idle' : !!SERVER && !!accountOf(db);
      show(<Restore copy={copy} behind={behind} />);
    });
  if (db.meta.storage === 'none') return null;
  return (
    <>
      <View style={{ gap: 10 }}>
        <H2>Copia de seguridad</H2>
        <Small>
          {last
            ? `Armaste la última copia el ${longDate(isoDay(new Date(last)))}.`
            : empty
              ? 'Cuando cargues tu primera escuela vas a poder guardar una copia.'
              : 'Todavía no hiciste ninguna copia.'}
        </Small>
        <Tools>
          <Btn text="Guardar una copia" busy={save.busy} disabled={empty} onPress={save.go} style={{ flexGrow: 1 }} />
          <Btn text="Recuperar de una copia" busy={restore.busy} onPress={restore.go} style={{ flexGrow: 1 }} />
        </Tools>
        {save.alert}
        {restore.alert}
        <Small>El archivo tiene nombres y notas sin cifrar: guardalo en un lugar seguro. Los PPI no van en la copia.</Small>
      </View>
      <Link text="Ver los cambios hechos" onPress={() => router.navigate('/cambios')} />
    </>
  );
}
/** What a copy has, before anything is written. */
function Restore({ copy, behind }: { copy: Copy; behind: boolean }) {
  const { close, toast, user } = useApp(),
    db = useDb(),
    day = isoDay(new Date(copy.made));
  const yes = () => {
    close();
    const n = restoreCopy(db, copy);
    // The first-day steps are over once the copy brought a school
    if (db.all('school').length) db.setMeta({ setup: 'done' });
    toast(n ? 'Listo, recuperado de la copia.' : 'No había nada para traer: acá ya está todo.', n > 0);
  };
  return (
    <>
      <Title>¿Recuperar esta copia?</Title>
      <T>
        Es del {longDate(day)} de {day.slice(0, 4)} y tiene {plural(copy.schools, 'escuela', 'escuelas')},{' '}
        {plural(copy.courses, 'curso', 'cursos')}, {plural(copy.students, 'estudiante', 'estudiantes')} y{' '}
        {plural(copy.marks, 'nota', 'notas')}.
      </T>
      <T>Trae lo que falte acá, también lo que borraste, y cambia solo lo que sea más viejo. No borra nada.</T>
      {behind && <Warn>No pudimos ponernos al día con tu cuenta. La copia podría pisar algo más nuevo que todavía no llegó acá.</Warn>}
      {!!SERVER && !user && <Small>Si tenés cuenta, entrá antes: así la copia no pisa lo que allá sea más nuevo.</Small>}
      <Tools>
        <Btn kind="pri" text="Recuperar" onPress={yes} style={{ flexGrow: 1 }} />
        <Btn text="Cancelar" onPress={close} />
      </Tools>
    </>
  );
}
function Door({ old }: { old: User | null }) {
  const { show, toast } = useApp(),
    db = useDb(),
    [mode, setMode] = useState<Mode>('in'),
    [sent, setSent] = useState(false),
    [f, set] = useState({ name: '', email: old?.email ?? '', password: '' }),
    [title, sub] = TITLE[mode];
  const inside = async (u: User) => {
    const ok = () => {
      toast(`Hola, ${u.name.split(' ')[0]}.`);
      home();
    };
    if (await enter(u)) return ok();
    show(
      <Confirm
        title="En este teléfono hay cambios de otra cuenta"
        text={`Quedaron cambios sin subir de ${old?.email ?? 'otra persona'}. Si seguís, se borran de este teléfono.`}
        button="Borrarlos y entrar"
        onYes={() => void enter(u, true).then(ok)}
      />,
    );
  };
  const { busy, go, setError, alert } = useSubmit(async () => {
    const email = f.email.trim(),
      { password } = f,
      name = f.name.trim();
    if (!email || (mode !== 'forgot' && !password) || (mode === 'up' && !name)) throw new ApiError('Completá todos los datos.');
    if (mode === 'up' && password.length < 8) throw new ApiError('La contraseña necesita al menos 8 caracteres.');
    if (mode === 'forgot') {
      await api.forgotPassword(email);
      return setSent(true);
    }
    await inside(mode === 'up' ? await api.signUp({ name, email, password }) : await api.signIn({ email, password }));
  });
  const erase = () =>
    show(
      <Confirm
        title="¿Borrar los datos de este teléfono?"
        text={
          db.pending
            ? `${plural(db.pending, 'cambio', 'cambios')} no ${db.pending === 1 ? 'llegó' : 'llegaron'} a la cuenta ${old!.email} y se ${db.pending === 1 ? 'pierde' : 'pierden'}. Lo demás sigue en la cuenta.`
            : `Todo sigue guardado en la cuenta ${old!.email}.`
        }
        button="Borrar los datos"
        onYes={() => void leave().then(home)}
      />,
    );
  const to = (m: Mode) => {
    setMode(m);
    setSent(false);
    setError('');
  };
  return (
    <Screen
      back
      field={
        <Big
          sub={
            old && mode === 'in'
              ? 'Pasó mucho tiempo desde la última vez. Tus datos siguen en este teléfono y se suben cuando entres.'
              : sub
          }
        >
          {old && mode === 'in' ? 'Entrá de nuevo' : title}
        </Big>
      }
    >
      {unsaved(db) ? (
        <Warn>Este teléfono no deja guardar.</Warn>
      ) : (
        !old && <T>La cuenta es opcional. Sin ella, todo queda guardado solo en este teléfono.</T>
      )}
      <Undo />
      {sent ? (
        <T accessibilityLiveRegion="polite">Si ese correo tiene una cuenta, en unos minutos llega el enlace. Fijate también en spam.</T>
      ) : (
        <View style={{ gap: 16 }}>
          {mode === 'up' && (
            <Field
              label="Tu nombre"
              value={f.name}
              onChangeText={name => set({ ...f, name })}
              maxLength={80}
              autoComplete="name"
              autoCapitalize="words"
            />
          )}
          <Field
            label="Correo"
            value={f.email}
            onChangeText={email => set({ ...f, email })}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />
          {mode !== 'forgot' && (
            <Field
              label="Contraseña"
              value={f.password}
              onChangeText={password => set({ ...f, password })}
              secureTextEntry
              autoCapitalize="none"
              autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
              maxLength={128}
              onSubmitEditing={go}
              returnKeyType="go"
              {...(mode === 'up' ? { hint: 'Al menos 8 caracteres.' } : {})}
            />
          )}
          {alert}
          <Btn
            kind="pri"
            big
            busy={busy}
            text={busy ? 'Un momento…' : mode === 'up' ? 'Crear cuenta' : mode === 'in' ? 'Entrar' : 'Mandar el enlace'}
            onPress={go}
          />
        </View>
      )}
      <View>
        {mode !== 'up' && <Link text="Crear una cuenta" onPress={() => to('up')} />}
        {mode !== 'in' && <Link text="Ya tengo cuenta" onPress={() => to('in')} />}
        {mode === 'in' && <Link text="Olvidé mi contraseña" onPress={() => to('forgot')} />}
        {old && <Link text="Borrar los datos de este teléfono" onPress={erase} />}
      </View>
      {!old && mode === 'in' && db.all('school').length > 0 && (
        <Small>Lo que ya cargaste en este teléfono se suma a la cuenta con la que entres.</Small>
      )}
      <Keep />
    </Screen>
  );
}
function Mine({ user }: { user: User }) {
  const db = useDb(),
    { show, syncer, toast } = useApp(),
    [busy, setBusy] = useState(false);
  useSyncExternalStore(
    fn => syncer?.subscribe(fn) ?? (() => {}),
    () => `${syncer?.status}${syncer?.lastSync}${syncer?.rejected.size}`,
  );
  const n = plural(db.pending, 'cambio', 'cambios'),
    rejected = syncer?.rejected.size ?? 0,
    last = syncer?.lastSync ? new Date(syncer.lastSync).toTimeString().slice(0, 5) : '';
  // Whether the data is safe, in one sentence, and whether there is something to try again
  const [title, line, retry]: [string, string, boolean] = unsaved(db)
    ? ['No se está guardando', 'Este teléfono no deja guardar.', false]
    : syncer?.status === 'offline'
      ? [
          'Sin internet',
          db.pending ? `${n} a salvo en este teléfono. Se suben cuando vuelva la señal.` : 'Lo que anotes queda en este teléfono.',
          true,
        ]
      : syncer?.status === 'error'
        ? ['No se pudo subir', db.pending ? `${n} a salvo en este teléfono.` : 'El servidor no responde.', true]
        : db.pending
          ? ['Falta subir', `${plural(db.pending, 'cambio espera', 'cambios esperan')} para subir.`, true]
          : rejected
            ? ['Algo quedó sin subir', last ? `Sincronizado a las ${last}.` : 'Todavía no pudimos sincronizar.', false]
            : last
              ? ['Todo a salvo', `Sincronizado a las ${last}.`, false]
              : ['Sin sincronizar', 'Todavía no pudimos sincronizar.', true];
  const out = async () => {
    setBusy(true);
    const clean = await flush(),
      left = db.pending + (syncer?.rejected.size ?? 0),
      end = () => void leave().then(home);
    setBusy(false);
    if (clean) return end();
    show(
      <Confirm
        title="Hay cambios sin subir"
        text={`${plural(left, 'cambio', 'cambios')} no ${left === 1 ? 'llegó' : 'llegaron'} a tu cuenta. Si salís ahora, se ${left === 1 ? 'pierde' : 'pierden'}.`}
        button="Salir igual"
        onYes={end}
      />,
    );
  };
  return (
    <Screen back title={user.name || 'Tu cuenta'} field={<Big sub={line}>{title}</Big>}>
      {retry && <Btn kind="pri" big text="Probar de nuevo" busy={syncer?.status === 'syncing'} onPress={() => syncer?.kick()} />}
      {!!rejected && (
        <Warn>
          {plural(rejected, 'dato quedó', 'datos quedaron')} solo en este teléfono porque el servidor no {rejected === 1 ? 'lo' : 'los'}{' '}
          aceptó.
        </Warn>
      )}
      <Undo />
      <Keep />
      {/* The ways out stay quiet, at the end */}
      <View style={{ marginTop: 'auto', gap: 8 }}>
        <Small>{user.email}</Small>
        <View style={{ backgroundColor: THEME.paper, borderRadius: RADIUS, overflow: 'hidden' }}>
          <Line label="Salir de este teléfono" onPress={() => !busy && void out()}>
            <View style={{ flex: 1 }}>
              <T w="600">{busy ? 'Subiendo lo último…' : 'Salir de este teléfono'}</T>
              <Small>Tus datos se borran de este teléfono y siguen en tu cuenta.</Small>
            </View>
          </Line>
          <Line
            top
            label="Eliminar la cuenta"
            onPress={() =>
              show(
                <DeleteAccount
                  onDone={() => {
                    toast('Tu cuenta y tus datos se eliminaron.');
                    home();
                  }}
                />,
              )
            }
          >
            <View style={{ flex: 1 }}>
              <T w="600" color={THEME.red}>
                Eliminar la cuenta
              </T>
              <Small>Borra la cuenta y todo lo que guardaste: escuelas, cursos, estudiantes y notas. No se puede deshacer.</Small>
            </View>
          </Line>
        </View>
      </View>
    </Screen>
  );
}
function DeleteAccount({ onDone }: { onDone(): void }) {
  const { close } = useApp(),
    [password, set] = useState(''),
    { busy, go, alert } = useSubmit(async () => {
      if (!password) throw new ApiError('Escribí tu contraseña.');
      await deleteAccount(password);
      close();
      onDone();
    });
  return (
    <>
      <Title>¿Eliminar la cuenta?</Title>
      <T>Se borra todo, en todos tus equipos, y no se puede recuperar.</T>
      <Field
        label="Escribí tu contraseña para confirmar"
        value={password}
        onChangeText={set}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="current-password"
        autoFocus
      />
      {alert}
      <Tools>
        <Btn kind="danger" busy={busy} text={busy ? 'Eliminando…' : 'Eliminar todo'} onPress={go} style={{ flexGrow: 1 }} />
        <Btn text="Cancelar" onPress={close} />
      </Tools>
    </>
  );
}
