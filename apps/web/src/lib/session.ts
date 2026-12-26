import {
  accountOf,
  createApi,
  demoStore,
  hhmm,
  isoDay,
  joinAccount,
  Store,
  Syncer,
  type Api,
  type Persistence,
  type User,
} from '@recreo/core';
import { browserDisk } from './disk.ts';

/** What the whole app hangs from. A new object replaces it when the person, or the demo, changes. */
export interface Session {
  db: Store;
  syncer: Syncer | null;
  user: User | null;
  demo: boolean;
  photos: boolean;
}

export const api: Api = createApi({ base: '', online: () => navigator.onLine });
const disk = browserDisk(),
  SIGN_OUT = 'recreo.signout';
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
  try {
    mine = await Store.open(disk);
  } catch {
    // Private windows of some browsers have no storage. The app works, and says that nothing is being kept.
    const none: Persistence = {
      load: async () => ({ rows: [], meta: {} }),
      save: () => Promise.reject(new Error('no storage')),
      clear: async () => {},
    };
    mine = await Store.open(none);
    mine.setMeta({ storage: 'none' });
  }
  disk.onRows(rows => mine.adopt(rows));
  disk.onReload(() => location.reload());
  if (sessionStorage.getItem('demo')) startDemo();
  else useMine();
  void endSession();
  document.addEventListener('visibilitychange', () => current.syncer?.setActive(!document.hidden));
  addEventListener('online', () => {
    void endSession();
    current.syncer?.kick();
  });
  addEventListener('offline', () => current.syncer?.kick());
}
function useMine() {
  current?.syncer?.stop();
  const user = accountOf(mine),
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
  current?.syncer?.stop();
  sessionStorage.setItem('demo', '1');
  const d = new Date();
  set({ db: demoStore({ today: isoDay(d), time: hhmm(d) }), syncer: null, user: null, demo: true, photos: false });
}
export function leaveDemo() {
  sessionStorage.removeItem('demo');
  useMine();
}

/** Someone else's leftovers never mix with this account. Returns false if there is unsent work to decide about. */
export async function enter(user: User, force = false): Promise<boolean> {
  localStorage.removeItem(SIGN_OUT);
  if (!joinAccount(mine, user)) {
    if (mine.pending && !force) return false;
    await forget();
    joinAccount(mine, user);
  }
  await mine.settled();
  disk.reloadOthers();
  sessionStorage.removeItem('demo');
  useMine();
  return true;
}
async function forget() {
  current.syncer?.stop();
  await mine.wipe();
  mine = await Store.open(disk);
}
/** Only the server can remove the session cookie. Signing out without internet stays noted until it can. */
async function endSession() {
  if (!localStorage.getItem(SIGN_OUT)) return;
  await api.signOut().then(
    () => localStorage.removeItem(SIGN_OUT),
    () => {},
  );
}
/** Leaves nothing behind: school computers are shared. */
export async function leave() {
  localStorage.setItem(SIGN_OUT, '1');
  await endSession();
  await forget();
  disk.reloadOthers();
  useMine();
}
export async function deleteAccount(password: string) {
  await api.deleteAccount(password);
  await forget();
  disk.reloadOthers();
  useMine();
}
/** Sends what is left before signing out. True when nothing would be lost. */
export async function flush(): Promise<boolean> {
  await mine.settled();
  return current.syncer ? current.syncer.drain() : !mine.pending;
}
