import { useSyncExternalStore, type ComponentProps, type MouseEvent } from 'react';

const listeners = new Set<() => void>(),
  tell = () => listeners.forEach(f => f());
addEventListener('popstate', tell);
const safe = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
/** Real addresses, so Back, reload and bookmarks work. */
export function go(to: string, replace = false) {
  if (to !== location.pathname + location.search) history[replace ? 'replaceState' : 'pushState'](null, '', to);
  tell();
}
export function useRoute() {
  const url = useSyncExternalStore(
    fn => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => location.pathname + location.search,
  );
  const u = new URL(url, location.origin);
  return { url, parts: u.pathname.split('/').filter(Boolean).map(safe), query: u.searchParams };
}
export function A({ href, onClick, ...p }: ComponentProps<'a'> & { href: string }) {
  return (
    <a
      href={href}
      {...p}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        go(href);
      }}
    />
  );
}
export const to = {
  room: (course: string, marks = false) => `/aula/${course}${marks ? '?ver=notas' : ''}`,
  course: (course: string, tab = 'notas', q: Record<string, string | number> = {}) => {
    const s = new URLSearchParams(Object.entries(q).map(([k, v]) => [k, String(v)])).toString();
    return `/curso/${course}/${tab}${s ? '?' + s : ''}`;
  },
  report: (course: string, student?: string) => `/informes?curso=${course}${student ? `&estudiante=${student}` : ''}`,
};
