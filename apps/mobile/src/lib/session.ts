import { accountOf, createApi, demoStore, hhmm, isoDay, joinAccount, Store, Syncer, type Persistence, type User } from '@recreo/core';
import { addNetworkStateListener, getNetworkStateAsync } from 'expo-network';
import { router } from 'expo-router';
import * as Secure from 'expo-secure-store';
import { Alert, AppState } from 'react-native';
import { dropCopies } from './copy.ts';
import { Locked, phoneDisk } from './disk.ts';

export interface Session {
  db: Store;
  syncer: Syncer | null;
  user: User | null;
  demo: boolean;
  photos: boolean;
}
/** Empty in a build made without EXPO_PUBLIC_API_URL: the app then works only on this phone, and says so. */
export const SERVER = process.env.EXPO_PUBLIC_API_URL ?? (__DEV__ ? 'http://localhost:8787' : '');
const TOKEN = 'recreo.session';
let connected = true,
  token: string | null = null;
export const api = createApi({
  base: SERVER,
  online: () => connected,
  token: {
    get: () => token,
    set(t) {
      if (t === token) return;
      token = t;
      void (t ? Secure.setItemAsync(TOKEN, t) : Secure.deleteItemAsync(TOKEN));
    },
  },
});

const disk = phoneDisk();
let current: Session, mine: Store;
const listeners = new Set<() => void>();
export const session = {
  get: () => current,
  subscribe: (fn: () => void) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};
const set = (s: Session) => {
  current = s;
  listeners.forEach(f => f());
};

export async function boot() {
  dropCopies();
  token = await Secure.getItemAsync(TOKEN).catch(() => null);
  try {
    mine = await Store.open(disk);
  } catch (e) {
    console.error(e);
    const none: Persistence = {
      load: async () => ({ rows: [], meta: {} }),
      save: () => Promise.reject(new Error('no storage')),
      clear: async () => {},
    };
    mine = await Store.open(none);
    if (e instanceof Locked) {
      // Not a first day: the setup steps would look like everything was lost
      mine.setMeta({ storage: 'locked', setup: 'done' });
      Alert.alert('No pudimos abrir tus datos', 'No se borró nada. En Tu cuenta podés ver cómo seguir.', [
        { text: 'Ahora no', style: 'cancel' },
        { text: 'Ver cómo seguir', onPress: () => router.navigate('/cuenta') },
      ]);
    } else mine.setMeta({ storage: 'none' });
  }
  const net = (s: { isConnected?: boolean | undefined }) => {
    const was = connected;
    connected = s.isConnected !== false;
    if (connected !== was) current?.syncer?.kick();
  };
  void getNetworkStateAsync().then(net, () => {});
  addNetworkStateListener(net);
  AppState.addEventListener('change', s => current?.syncer?.setActive(s === 'active'));
  useMine();
}
function useMine() {
  current?.syncer?.stop();
  const user = SERVER ? accountOf(mine) : null,
    syncer = user ? new Syncer(mine, api.transport) : null;
  set({ db: mine, syncer, user, demo: false, photos: false });
  syncer?.start();
  if (user)
    void api.canReadPhotos().then(
      photos => {
        if (photos && current.db === mine) set({ ...current, photos });
      },
      () => {},
    );
}
export function startDemo() {
  current.syncer?.stop();
  const d = new Date();
  set({ db: demoStore({ today: isoDay(d), time: hhmm(d) }), syncer: null, user: null, demo: true, photos: false });
}
export const leaveDemo = useMine;
/** Someone else's leftovers never mix with this account. Returns false if there is unsent work to decide about. */
export async function enter(user: User, force = false): Promise<boolean> {
  if (!joinAccount(mine, user)) {
    if (mine.pending && !force) return false;
    await forget();
    joinAccount(mine, user);
  }
  await mine.settled();
  useMine();
  return true;
}
async function forget() {
  current.syncer?.stop();
  await mine.wipe();
  mine = await Store.open(disk);
}
export async function leave() {
  await api.signOut().catch(() => {});
  await forget();
  useMine();
}
export async function deleteAccount(password: string) {
  await api.deleteAccount(password);
  await forget();
  useMine();
}
/** Puts aside a database that cannot be read, without deleting it, and begins an empty one. */
export async function startAgain() {
  await disk.setAside();
  mine = await Store.open(disk);
  useMine();
}
/** Sends what is left before signing out. True when nothing would be lost. */
export async function flush(): Promise<boolean> {
  await mine.settled();
  return current.syncer ? current.syncer.drain() : !mine.pending;
}
