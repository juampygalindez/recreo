import { interpret } from '@recreo/core';
import { useState } from 'react';
import { useApp, usePhone } from '../lib/app.tsx';
import { useRoute } from '../lib/router.tsx';
import { Icon } from './kit.tsx';

/** "Benítez 8", "Sofía tarde": says what it understood before doing it. */
export function QuickNote({ sheet = false }: { sheet?: boolean }) {
  const { db, now, act, close, toast } = useApp(),
    phone = usePhone(),
    { parts } = useRoute(),
    [text, setText] = useState(''),
    r = interpret(db, text, parts[0] === 'curso' || parts[0] === 'aula' ? parts[1]! : null, now);
  return (
    <form
      className="quick"
      role="search"
      autoComplete="off"
      onSubmit={e => {
        e.preventDefault();
        if (!r?.ok) return;
        setText('');
        if (r.open) return act({ do: 'student', ...r.open });
        r.run?.();
        if (sheet) close();
        toast(`${r.done}: ${r.text.replace(/^(Poner|Marcar|Anotar en) /, '')}.`, true);
      }}
    >
      <Icon name="pencil" />
      <input
        id={sheet ? undefined : 'quick'}
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Escape' && text) {
            e.stopPropagation();
            setText('');
          }
        }}
        aria-label="Anotar rápido"
        autoFocus={sheet}
        enterKeyHint="done"
        placeholder={phone ? 'Nombre y lo que pasó' : 'Anotá rápido: «Benítez 8», «Sofía tarde», «Bruno ayudó a su grupo»'}
      />
      <div className="quick-result" aria-live="polite">
        {r && (
          <button type="submit" className={r.ok ? '' : 'none'} disabled={!r.ok}>
            {r.text}
            {r.ok && <kbd>Enter</kbd>}
          </button>
        )}
      </div>
    </form>
  );
}
export const QuickSheet = () => (
  <>
    <h2 className="title">Anotar</h2>
    <QuickNote sheet />
    <p className="note">
      Escribí el nombre y seguí: «8» pone nota, «tarde» o «faltó» va a la asistencia, cualquier otra cosa queda como observación.
    </p>
  </>
);
