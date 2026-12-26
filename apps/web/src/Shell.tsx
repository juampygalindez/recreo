import type { IconName } from '@recreo/core';
import { coursesOf, needsSetup, schools } from '@recreo/core';
import { Component, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { useApp, useCalmDb, useDb, usePhone } from './lib/app.tsx';
import { A, useRoute } from './lib/router.tsx';
import { Account, NewPassword } from './pages/Account.tsx';
import { Calendar } from './pages/Calendar.tsx';
import { Course, isTab } from './pages/Course.tsx';
import { CourseLink, Courses } from './pages/Courses.tsx';
import { Reports } from './pages/Reports.tsx';
import { Setup } from './pages/Setup.tsx';
import { Room, Today } from './pages/Today.tsx';
import { Icon } from './ui/kit.tsx';
import { QuickNote, QuickSheet } from './ui/QuickNote.tsx';
import { warmUp } from './ui/Stage.tsx';
import { SyncButton } from './ui/SyncButton.tsx';

const NAV: [string, string, string, IconName][] = [
  ['/', 'Hoy', 'Hoy', 'today'],
  ['/calendario', 'Calendario', 'Agenda', 'calendar'],
  ['/informes', 'Informes', 'Informes', 'report'],
  ['/cursos', 'Mis cursos', 'Cursos', 'book'],
];
const here = (href: string, part = '') =>
  href.slice(1) === part || (href === '/' && part === 'aula') || (href === '/cursos' && part === 'curso');

function Rail() {
  const db = useCalmDb(400),
    { parts } = useRoute(),
    { user } = useApp();
  return (
    <nav className="rail" aria-label="Principal">
      <span className="brand">Recreo</span>
      {NAV.map(([href, text, , icon]) => {
        const on = here(href, parts[0]);
        return (
          <A
            key={href}
            href={href}
            className={`nav ${on ? 'on' : ''}`}
            aria-current={on && href.slice(1) === (parts[0] ?? '') ? 'page' : undefined}
          >
            <Icon name={icon} />
            {text}
          </A>
        );
      })}
      <div className="tree">
        {schools(db).map(s => (
          <section key={s.id}>
            <h2>{s.name}</h2>
            {coursesOf(db, s.id).map(c => (
              <CourseLink key={c.id} course={c} />
            ))}
          </section>
        ))}
      </div>
      <A
        href="/cuenta"
        className={`nav account ${parts[0] === 'cuenta' ? 'on' : ''}`}
        aria-current={parts[0] === 'cuenta' ? 'page' : undefined}
      >
        <Icon name="user" />
        <span>{user ? user.name || user.email : 'Tu cuenta'}</span>
      </A>
    </nav>
  );
}
function Page() {
  const db = useDb(),
    {
      parts: [a, b, t],
    } = useRoute(),
    known = b && db.get('course', b);
  switch (a) {
    case undefined:
      return <Today />;
    case 'aula':
      return known ? <Room id={b} /> : <Lost />;
    case 'curso':
      return known ? <Course id={b} tab={isTab(t) ? t : 'notas'} /> : <Lost />;
    case 'cursos':
      return <Courses />;
    case 'calendario':
      return <Calendar />;
    case 'informes':
      return <Reports />;
    case 'cuenta':
      return <Account />;
    case 'clave':
      return <NewPassword />;
    default:
      return <Lost />;
  }
}
const Lost = () => (
  <div className="page">
    <h1>Acá no hay nada</h1>
    <p>Puede que ese curso se haya eliminado, o que el enlace esté mal escrito.</p>
    <div>
      <A className="btn pri" href="/">
        Volver a Hoy
      </A>
    </div>
  </div>
);

/** A broken page never takes the rest of the app, or the data, with it. */
class Safe extends Component<{ at: string; children: ReactNode }, { failed: string | null }> {
  override state = { failed: null as string | null };
  static getDerivedStateFromError = () => ({ failed: '' });
  override componentDidCatch(e: unknown) {
    console.error(e);
    this.setState({ failed: this.props.at });
  }
  override componentDidUpdate(p: { at: string }) {
    if (this.state.failed !== null && p.at !== this.props.at) this.setState({ failed: null });
  }
  override render() {
    return this.state.failed === null ? (
      this.props.children
    ) : (
      <div className="page" role="alert">
        <h1>Esta pantalla falló</h1>
        <p>Tus datos están a salvo. Probá volver a abrirla.</p>
        <div className="tools">
          <button type="button" className="btn pri" onClick={() => location.reload()}>
            Volver a cargar
          </button>
          <A className="btn" href="/">
            Ir a Hoy
          </A>
        </div>
      </div>
    );
  }
}

export function Shell() {
  const app = useApp(),
    db = useDb(),
    phone = usePhone(),
    { parts, url } = useRoute(),
    { syncer, user } = app,
    main = useRef<HTMLElement>(null),
    path = parts.slice(0, 2).join('/'),
    first = useRef(true);
  const synced = useSyncExternalStore(
    fn => syncer?.subscribe(fn) ?? (() => {}),
    () =>
      syncer ? syncer.lastSync !== null || syncer.status === 'error' || syncer.status === 'offline' || syncer.status === 'auth' : true,
  );
  useEffect(warmUp, []);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    main.current?.scrollTo(0, 0);
    if (!main.current?.contains(document.activeElement)) main.current?.focus({ preventScroll: true });
  }, [path]);
  useEffect(() => {
    const h = main.current?.querySelector('h1')?.textContent;
    document.title = h ? `${h} · Recreo` : 'Recreo';
  }, [url, db, db.rev]);
  const latest = useRef(app);
  latest.current = app;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.matches('input, textarea, select'),
        mod = e.ctrlKey || e.metaKey;
      if (document.querySelector('dialog[open]')) return;
      if (mod && !e.shiftKey && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault();
        latest.current.undo();
      } else if ((mod && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault();
        const q = document.getElementById('quick');
        if (q) q.focus();
        else latest.current.show(<QuickSheet />);
      }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);
  const door = parts[0] === 'cuenta' || parts[0] === 'clave';
  let body: ReactNode;
  if (needsSetup(db) && door)
    body = (
      <div className="app door">
        <header className="topbar">
          <span className="brand">Recreo</span>
        </header>
        <main id="main" ref={main} tabIndex={-1}>
          <Page />
          <div className="page-back">
            <A className="link" href="/">
              Volver
            </A>
          </div>
        </main>
      </div>
    );
  else if (needsSetup(db))
    body =
      user && !synced ? (
        <div className="app opening" role="status">
          <span className="brand">Recreo</span>
          <p>Trayendo tus cursos…</p>
        </div>
      ) : (
        <div className="app">
          <Setup />
        </div>
      );
  else {
    const undo = (
        <button type="button" className="icon-btn" onClick={app.undo} aria-label="Deshacer" title="Deshacer (Ctrl Z)">
          <Icon name="undo" />
        </button>
      ),
      page = (
        <main id="main" ref={main} tabIndex={-1}>
          {phone && (
            <div className="topbar">
              <span className="brand">Recreo</span>
              <SyncButton />
              {undo}
              <A className="icon-btn" href="/cuenta" aria-label="Tu cuenta">
                <Icon name="user" />
              </A>
            </div>
          )}
          <Safe at={url}>
            <Page />
          </Safe>
        </main>
      );
    body = phone ? (
      <div className="app frame">
        {page}
        <nav className="bottom-nav" aria-label="Principal">
          {[NAV[0]!, NAV[3]!, null, NAV[1]!, NAV[2]!].map(n =>
            n ? (
              <A
                key={n[0]}
                href={n[0]}
                className={here(n[0], parts[0]) ? 'on' : ''}
                aria-current={here(n[0], parts[0]) ? 'page' : undefined}
              >
                <Icon name={n[3]} />
                <span>{n[2]}</span>
              </A>
            ) : (
              <button key="+" type="button" className="quick-tab" aria-label="Anotar rápido" onClick={() => app.show(<QuickSheet />)}>
                <Icon name="plus" />
              </button>
            ),
          )}
        </nav>
      </div>
    ) : (
      <div className="app frame">
        <a
          className="skip"
          href="#main"
          onClick={e => {
            e.preventDefault();
            main.current?.focus();
          }}
        >
          Ir al contenido
        </a>
        <Rail />
        <div className="top">
          <QuickNote />
          <SyncButton />
          {undo}
        </div>
        {page}
      </div>
    );
  }
  return body;
}
