/** The extra lock of the PPI: the phone's own. What it opens lasts a few minutes and lives only in memory. */
import * as Auth from 'expo-local-authentication';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

const OPEN_FOR = 5 * 60_000;
let until = 0,
  timer: ReturnType<typeof setTimeout>;
const listeners = new Set<() => void>(),
  tell = () => listeners.forEach(fn => fn()),
  listen = (fn: () => void) => {
    listeners.add(fn);
    return () => void listeners.delete(fn);
  };
export const isOpen = () => Date.now() < until;
export function lock() {
  clearTimeout(timer);
  if (!until) return;
  until = 0;
  tell();
}
// A phone that is put away or handed over is not left open
AppState.addEventListener('change', s => {
  if (s === 'background') lock();
});
export const useUnlocked = () => useSyncExternalStore(listen, isOpen);
/** Asks for fingerprint, face or PIN. A phone without a screen lock stays closed: there is no way around it. */
export async function unlock(): Promise<'open' | 'no-lock' | 'refused'> {
  if (isOpen()) return 'open';
  try {
    if ((await Auth.getEnrolledLevelAsync()) === Auth.SecurityLevel.NONE) return 'no-lock';
    const r = await Auth.authenticateAsync({ promptMessage: 'Abrir PPI y adecuaciones', cancelLabel: 'Cancelar' });
    if (!r.success) return r.error === 'passcode_not_set' ? 'no-lock' : 'refused';
  } catch {
    return 'refused';
  }
  until = Date.now() + OPEN_FOR;
  clearTimeout(timer);
  timer = setTimeout(lock, OPEN_FOR);
  tell();
  return 'open';
}
