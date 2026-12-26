import type { User } from '@recreo/core';
import { ApiError, plural } from '@recreo/core';
import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { useApp, useDb } from '../lib/app.tsx';
import { A, go, useRoute } from '../lib/router.tsx';
import { api, deleteAccount, enter, flush, leave, leaveDemo } from '../lib/session.ts';
import { Confirm, Head, Icon } from '../ui/kit.tsx';

/** One submit at a time, with the error in words next to the button. */
export function useSubmit(run: (f: FormData) => Promise<void>) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    run(f)
      .catch((x: unknown) => setError(x instanceof ApiError ? x.message : 'Algo falló. Probá de nuevo.'))
      .finally(() => setBusy(false));
  };
  return {
    busy,
    onSubmit,
    alert: error ? (
      <p className="note bad" role="alert">
        {error}
      </p>
    ) : null,
  };
}
type Mode = 'in' | 'up' | 'forgot';
const TITLE: Record<Mode, [string, string]> = {
  in: ['Entrar', 'Tus cursos y notas, en la computadora y en el teléfono.'],
  up: ['Crear una cuenta', 'Lo que ya cargaste acá se suma a tu cuenta y te sigue a cualquier equipo.'],
  forgot: ['Cambiar la contraseña', 'Te mandamos un correo con un enlace para elegir una nueva.'],
};

export function Account() {
  const { user, demo, syncer } = useApp(),
    status = useSyncExternalStore(
      fn => syncer?.subscribe(fn) ?? (() => {}),
      () => syncer?.status,
    );
  if (demo)
    return (
      <div className="page">
        <Head title="Tu cuenta" sub="Estás mirando un ejemplo con datos inventados. Salí del ejemplo para usar tu cuenta." />
        <div>
          <button
            type="button"
            className="btn pri"
            onClick={() => {
              leaveDemo();
              go('/cuenta', true);
            }}
          >
            Salir del ejemplo
          </button>
        </div>
      </div>
    );
  return user && status !== 'auth' ? <Mine user={user} /> : <Door old={user} />;
}

function Door({ old }: { old: User | null }) {
  const { show, toast } = useApp(),
    db = useDb(),
    [mode, setMode] = useState<Mode>('in'),
    [sent, setSent] = useState(false),
    [title, sub] = TITLE[mode];
  const inside = async (u: User) => {
    const ok = () => {
      toast(`Hola, ${u.name.split(' ')[0]}.`);
      go('/', true);
    };
    if (await enter(u)) return ok();
    show(
      <Confirm
        title="En este equipo hay cambios de otra cuenta"
        text={`Quedaron cambios sin subir de ${old?.email ?? 'otra persona'}. Si seguís, se borran de este equipo.`}
        button="Borrarlos y entrar"
        onYes={() => void enter(u, true).then(ok)}
      />,
    );
  };
  const { busy, onSubmit, alert } = useSubmit(async f => {
    const email = String(f.get('email')).trim(),
      password = String(f.get('password') ?? '');
    if (mode === 'forgot') {
      await api.forgotPassword(email);
      return setSent(true);
    }
    await inside(
      mode === 'up' ? await api.signUp({ name: String(f.get('name')).trim(), email, password }) : await api.signIn({ email, password }),
    );
  });
  const erase = () =>
    show(
      <Confirm
        title="¿Borrar los datos de este equipo?"
        text={
          db.pending
            ? `${plural(db.pending, 'cambio', 'cambios')} no ${db.pending === 1 ? 'llegó' : 'llegaron'} a la cuenta ${old!.email} y se ${db.pending === 1 ? 'pierde' : 'pierden'}. Lo demás sigue en la cuenta.`
            : `Todo sigue guardado en la cuenta ${old!.email}.`
        }
        button="Borrar los datos"
        onYes={() => void leave().then(() => go('/', true))}
      />,
    );
  const to = (m: Mode) => {
    setMode(m);
    setSent(false);
  };
  return (
    <div className="page">
      <Head
        title={old && mode === 'in' ? 'Entrá de nuevo' : title}
        sub={
          old && mode === 'in' ? 'Pasó mucho tiempo desde la última vez. Tus datos siguen en este equipo y se suben cuando entres.' : sub
        }
      />
      {sent ? (
        <p role="status">Si ese correo tiene una cuenta, en unos minutos llega el enlace. Fijate también en spam.</p>
      ) : (
        <form className="account-form" onSubmit={onSubmit}>
          {mode === 'up' && (
            <label>
              Tu nombre
              <input name="name" required maxLength={80} autoComplete="name" />
            </label>
          )}
          <label>
            Correo
            <input name="email" type="email" required autoComplete="email" defaultValue={old?.email} key={mode} />
          </label>
          {mode !== 'forgot' && (
            <label>
              Contraseña
              <input
                name="password"
                type="password"
                required
                minLength={mode === 'up' ? 8 : 1}
                maxLength={128}
                autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
                aria-describedby={mode === 'up' ? 'pw' : undefined}
              />
              {mode === 'up' && <small id="pw">Al menos 8 caracteres.</small>}
            </label>
          )}
          {alert}
          <div className="tools">
            <button className="btn pri" disabled={busy}>
              {busy ? 'Un momento…' : mode === 'up' ? 'Crear cuenta' : mode === 'in' ? 'Entrar' : 'Mandar el enlace'}
            </button>
          </div>
        </form>
      )}
      <div className="account-more">
        {mode !== 'up' && (
          <button type="button" className="link" onClick={() => to('up')}>
            Crear una cuenta
          </button>
        )}
        {mode !== 'in' && (
          <button type="button" className="link" onClick={() => to('in')}>
            Ya tengo cuenta
          </button>
        )}
        {mode === 'in' && (
          <button type="button" className="link" onClick={() => to('forgot')}>
            Olvidé mi contraseña
          </button>
        )}
        {old && (
          <button type="button" className="link" onClick={erase}>
            Borrar los datos de este equipo
          </button>
        )}
      </div>
      {!old && mode === 'in' && db.all('school').length > 0 && (
        <p className="note">Lo que ya cargaste en este equipo se suma a la cuenta con la que entres.</p>
      )}
      {!old && <p className="note">La cuenta es opcional. Sin ella, todo queda guardado solo en este equipo.</p>}
    </div>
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
      end = () => void leave().then(() => go('/', true));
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
    <div className="page">
      <Head title={user.name || 'Tu cuenta'} sub={user.email} />
      <p>
        {syncer?.lastSync
          ? `Sincronizado a las ${new Date(syncer.lastSync).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}.`
          : 'Todavía no pudimos sincronizar.'}
        {db.pending > 0 && ` ${plural(db.pending, 'cambio espera', 'cambios esperan')} para subir.`}
      </p>
      {!!syncer?.rejected.size && (
        <p className="warn" role="alert">
          <Icon name="alert" />
          <span>
            {plural(syncer.rejected.size, 'dato quedó', 'datos quedaron')} solo en este equipo porque el servidor no{' '}
            {syncer.rejected.size === 1 ? 'lo' : 'los'} aceptó.
          </span>
        </p>
      )}
      <section className="account-end">
        <h2>Salir de este equipo</h2>
        <p>Tus datos se borran de este navegador y siguen en tu cuenta. Conviene hacerlo en las computadoras de la escuela.</p>
        <button type="button" className="btn" disabled={busy} onClick={() => void out()}>
          {busy ? 'Subiendo lo último…' : 'Salir'}
        </button>
      </section>
      <section className="account-end">
        <h2>Eliminar la cuenta</h2>
        <p>Borra la cuenta y todo lo que guardaste: escuelas, cursos, estudiantes y notas. No se puede deshacer.</p>
        <button
          type="button"
          className="btn danger-line"
          onClick={() =>
            show(
              <DeleteAccount
                onDone={() => {
                  toast('Tu cuenta y tus datos se eliminaron.');
                  go('/', true);
                }}
              />,
            )
          }
        >
          Eliminar la cuenta
        </button>
      </section>
    </div>
  );
}
function DeleteAccount({ onDone }: { onDone(): void }) {
  const { close } = useApp(),
    { busy, onSubmit, alert } = useSubmit(async f => {
      await deleteAccount(String(f.get('password')));
      close();
      onDone();
    });
  return (
    <>
      <h2 className="title">¿Eliminar la cuenta?</h2>
      <p>Se borra todo, en todos tus equipos, y no se puede recuperar.</p>
      <form onSubmit={onSubmit}>
        <label>
          Escribí tu contraseña para confirmar
          <input name="password" type="password" required autoComplete="current-password" autoFocus />
        </label>
        {alert}
        <div className="tools">
          <button className="btn danger" disabled={busy}>
            {busy ? 'Eliminando…' : 'Eliminar todo'}
          </button>
          <button type="button" className="btn" onClick={close}>
            Cancelar
          </button>
        </div>
      </form>
    </>
  );
}

/** Where the link in the mail lands. */
export function NewPassword() {
  const { query } = useRoute(),
    [token] = useState(query.get('token')),
    [done, setDone] = useState(false),
    { busy, onSubmit, alert } = useSubmit(async f => {
      await api.resetPassword(token!, String(f.get('password')));
      history.replaceState(null, '', '/clave');
      setDone(true);
    });
  let body: ReactNode;
  if (done)
    body = (
      <>
        <p role="status">Listo, ya podés entrar con la contraseña nueva.</p>
        <div>
          <A className="btn pri" href="/cuenta">
            Entrar
          </A>
        </div>
      </>
    );
  else if (!token)
    body = (
      <>
        <p>A este enlace le falta una parte. Pedí uno nuevo desde «Olvidé mi contraseña».</p>
        <div>
          <A className="btn pri" href="/cuenta">
            Ir a mi cuenta
          </A>
        </div>
      </>
    );
  else
    body = (
      <form className="account-form" onSubmit={onSubmit}>
        <label>
          Contraseña nueva
          <input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" autoFocus />
          <small>Al menos 8 caracteres.</small>
        </label>
        {alert}
        <div className="tools">
          <button className="btn pri" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar contraseña'}
          </button>
        </div>
      </form>
    );
  return (
    <div className="page">
      <Head title="Elegí una contraseña nueva" />
      {body}
    </div>
  );
}
