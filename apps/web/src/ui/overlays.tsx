import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { Icon } from './kit.tsx';

/** `firm` keeps a stray click outside from throwing away what was typed. */
export type SheetKind = 'plain' | 'firm' | 'wide' | 'side';
export function Dialog({ kind, onClose, children }: { kind: SheetKind; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null),
    alive = useRef(false);
  useLayoutEffect(() => {
    const d = ref.current!;
    alive.current = true;
    if (!d.open) d.showModal();
    // The dialog gives the focus back by itself, but only if it is closed before it leaves the page
    return () => {
      alive.current = false;
      d.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`sheet ${kind === 'wide' || kind === 'firm' ? 'wide' : kind}`}
      onClose={() => alive.current && !ref.current?.open && onClose()}
      onCancel={e => {
        if (e.target === ref.current) {
          e.preventDefault();
          onClose();
        }
      }}
      onPointerDown={e => {
        if (e.target === ref.current && kind !== 'firm') {
          const b = ref.current.getBoundingClientRect();
          if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) onClose();
        }
      }}
    >
      <button type="button" className="icon-btn close" onClick={onClose} aria-label="Cerrar">
        <Icon name="close" />
      </button>
      {children}
    </dialog>
  );
}

export interface Notice {
  n: number;
  text: string;
  label?: string;
  run?: () => void;
}
export function Toast({ notice, onDone }: { notice: Notice | null; onDone(): void }) {
  const ref = useRef<HTMLDivElement>(null),
    done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const el = ref.current!;
    if (el.matches(':popover-open')) el.hidePopover();
    if (!notice) return;
    el.showPopover(); // goes on top of an open sheet
    let t = 0;
    const wait = () => {
        clearTimeout(t);
        t = window.setTimeout(() => done.current(), notice.label ? 7000 : 4500);
      },
      hold = () => clearTimeout(t);
    wait();
    el.addEventListener('pointerenter', hold);
    el.addEventListener('pointerleave', wait);
    el.addEventListener('focusin', hold);
    el.addEventListener('focusout', wait);
    return () => {
      hold();
      el.removeEventListener('pointerenter', hold);
      el.removeEventListener('pointerleave', wait);
      el.removeEventListener('focusin', hold);
      el.removeEventListener('focusout', wait);
    };
  }, [notice]);
  return (
    <>
      <div className="sr" role="status">
        {notice?.text}
      </div>
      <div ref={ref} className="toast" popover="manual">
        <span>{notice?.text}</span>
        {notice?.label && (
          <button
            type="button"
            onClick={() => {
              const run = notice.run;
              onDone();
              run?.();
            }}
          >
            {notice.label}
          </button>
        )}
      </div>
    </>
  );
}
