import type { User } from '@recreo/core';
import { ApiError, plural, THEME } from '@recreo/core';
import { router } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { useApp, useDb } from '../lib/app.tsx';
import { api, deleteAccount, enter, flush, leave, leaveDemo, SERVER } from '../lib/session.ts';
import { Screen } from '../ui/Frame.tsx';
import { Bad, Btn, Confirm, Field, H2, Head, Link, Small, T, Title, Tools, Warn } from '../ui/kit.tsx';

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
    status = useSyncExternalStore(
      fn => syncer?.subscribe(fn) ?? (() => {}),
      () => syncer?.status,
    );
  if (demo)
    return (
      <Screen back>
        <Head
          title="Tu cuenta"
          sub={`Estás mirando un ejemplo con datos inventados.${SERVER ? ' Salí del ejemplo para usar tu cuenta.' : ''}`}
        />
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
  if (!SERVER)
    return (
      <Screen back>
        <Head title="Tu cuenta" sub="Esta versión guarda todo solo en este teléfono." />
      </Screen>
    );
  return user && status !== 'auth' ? <Mine user={user} /> : <Door old={user} />;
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
    <Screen back>
      <Head
        title={old && mode === 'in' ? 'Entrá de nuevo' : title}
        sub={
          old && mode === 'in' ? 'Pasó mucho tiempo desde la última vez. Tus datos siguen en este teléfono y se suben cuando entres.' : sub
        }
      />
      {sent ? (
        <T accessibilityLiveRegion="polite">Si ese correo tiene una cuenta, en unos minutos llega el enlace. Fijate también en spam.</T>
      ) : (
        <View style={{ gap: 14 }}>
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
      {!old && <Small>La cuenta es opcional. Sin ella, todo queda guardado solo en este teléfono.</Small>}
    </Screen>
  );
}
function Mine({ user }: { user: User }) {
  const db = useDb(),
    { show, syncer, toast } = useApp(),
    [busy, setBusy] = useState(false);
  useSyncExternalStore(
    fn => syncer?.subscribe(fn) ?? (() => {}),
    () => `${syncer?.lastSync}${syncer?.rejected.size}`,
  );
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
    <Screen back>
      <Head title={user.name || 'Tu cuenta'} sub={user.email} />
      <T>
        {syncer?.lastSync
          ? `Sincronizado a las ${new Date(syncer.lastSync).toTimeString().slice(0, 5)}.`
          : 'Todavía no pudimos sincronizar.'}
        {db.pending > 0 && ` ${plural(db.pending, 'cambio espera', 'cambios esperan')} para subir.`}
      </T>
      {!!syncer?.rejected.size && (
        <Warn>
          {plural(syncer.rejected.size, 'dato quedó', 'datos quedaron')} solo en este teléfono porque el servidor no{' '}
          {syncer.rejected.size === 1 ? 'lo' : 'los'} aceptó.
        </Warn>
      )}
      <View style={{ gap: 10, borderTopWidth: 1, borderColor: THEME.line, paddingTop: 16 }}>
        <H2>Salir de este teléfono</H2>
        <T>Tus datos se borran de este teléfono y siguen en tu cuenta.</T>
        <Btn text={busy ? 'Subiendo lo último…' : 'Salir'} busy={busy} onPress={() => void out()} />
      </View>
      <View style={{ gap: 10, borderTopWidth: 1, borderColor: THEME.line, paddingTop: 16 }}>
        <H2>Eliminar la cuenta</H2>
        <T>Borra la cuenta y todo lo que guardaste: escuelas, cursos, estudiantes y notas. No se puede deshacer.</T>
        <Btn
          kind="danger-line"
          text="Eliminar la cuenta"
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
        />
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
