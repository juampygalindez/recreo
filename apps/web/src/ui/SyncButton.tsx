import type { IconName } from '@recreo/core';
import { plural } from '@recreo/core';
import { useSyncExternalStore } from 'react';
import { useApp, usePhone } from '../lib/app.tsx';
import { go } from '../lib/router.tsx';
import { Icon } from './kit.tsx';

/** Says where the data is right now, in the teacher's words. */
export function SyncButton() {
  const { db, syncer, demo, user } = useApp(),
    phone = usePhone();
  useSyncExternalStore(
    fn => {
      const a = db.subscribe(fn),
        b = syncer?.subscribe(fn);
      return () => {
        a();
        b?.();
      };
    },
    () => `${db.pending}${db.saved}${db.saveFailed}${syncer?.status}${syncer?.rejected.size}`,
  );
  const n = plural(db.pending, 'cambio', 'cambios'),
    s = syncer?.status,
    account = () => go('/cuenta'),
    retry = () => syncer?.kick();
  const [icon, long, short, tone, run]: [IconName, string, string, string, () => void] = demo
    ? ['cloudOff', 'Es un ejemplo: no se guarda', 'Ejemplo', '', account]
    : db.saveFailed || db.meta.storage === 'none'
      ? ['alert', 'Este navegador no deja guardar', 'Sin guardar', 's-err', account]
      : !user
        ? ['cloud', 'Guardado solo en este equipo', 'En este equipo', '', account]
        : s === 'auth'
          ? ['alert', 'Entrá de nuevo para sincronizar', 'Entrar', 's-err', account]
          : s === 'offline'
            ? [
                'cloudOff',
                db.pending ? `Sin internet. ${n} a salvo acá` : 'Sin internet. Podés seguir',
                db.pending ? `${n} sin subir` : 'Sin internet',
                's-off',
                retry,
              ]
            : s === 'error'
              ? ['alert', db.pending ? `No se pudo subir. ${n} a salvo acá` : 'El servidor no responde', 'Reintentar', 's-err', retry]
              : syncer?.rejected.size
                ? [
                    'alert',
                    `${plural(syncer.rejected.size, 'dato no se pudo subir', 'datos no se pudieron subir')}`,
                    'Revisar',
                    's-off',
                    account,
                  ]
                : db.pending || !db.saved
                  ? ['cloud', 'Guardando…', 'Guardando…', '', retry]
                  : ['cloud', 'Todo guardado', 'Todo guardado', '', retry];
  return (
    <span className="sync-box">
      <button type="button" className={`sync ${tone}`} title={long} onClick={run}>
        <Icon name={icon} />
        <span>{phone ? short : long}</span>
      </button>
    </span>
  );
}
