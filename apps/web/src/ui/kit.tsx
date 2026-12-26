import type { Color, IconName } from '@recreo/core';
import { ICONS, PALETTE } from '@recreo/core';
import type { CSSProperties, ReactNode } from 'react';
import { useApp } from '../lib/app.tsx';

export const Icon = ({ name }: { name: IconName }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
);
/** The pair of colours that marks a course everywhere. */
export const tone = (c?: Color) => ({ '--fill': c ? PALETTE[c].fill : '#fff', '--edge': c ? PALETTE[c].edge : '#15233b' }) as CSSProperties;
export const Swatch = ({ color, children }: { color?: Color | undefined; children?: ReactNode }) => (
  <span className="swatch" style={tone(color)}>
    {children}
  </span>
);

export const Head = ({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) => (
  <header className="head">
    <div>
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </div>
    {children}
  </header>
);
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onPick(v: T): void;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onPick(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}
export const Warn = ({ children }: { children: ReactNode }) => (
  <p className="warn">
    <Icon name="alert" />
    <span>{children}</span>
  </p>
);

export function Confirm({ title, text, button, onYes }: { title: string; text: string; button: string; onYes(): void }) {
  const { close } = useApp();
  return (
    <>
      <h2 className="title">{title}</h2>
      <p>{text}</p>
      <div className="tools">
        <button
          type="button"
          className="btn danger"
          onClick={() => {
            close();
            onYes();
          }}
        >
          {button}
        </button>
        <button type="button" className="btn" autoFocus onClick={close}>
          Cancelar
        </button>
      </div>
    </>
  );
}
