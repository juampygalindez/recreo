import '@fontsource-variable/asap/wdth.css';
import '@fontsource-variable/asap/wdth-italic.css';
import './styles.css';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { AppProvider, useApp } from './lib/app.tsx';
import { boot } from './lib/session.ts';
import { Shell } from './Shell.tsx';

/** Offers the new version instead of swapping it under someone who is typing marks. */
function Updates() {
  const { offer } = useApp();
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let asked = false;
    const tell = (w: ServiceWorker) =>
      offer('Hay una versión nueva de Recreo.', 'Actualizar', () => {
        asked = true;
        w.postMessage('update');
      });
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (asked) location.reload();
    });
    navigator.serviceWorker
      .register('/sw.js')
      .then(r => {
        if (r.waiting && navigator.serviceWorker.controller) tell(r.waiting);
        r.addEventListener('updatefound', () => {
          const w = r.installing;
          w?.addEventListener('statechange', () => {
            if (w.state === 'installed' && navigator.serviceWorker.controller) tell(w);
          });
        });
        setInterval(() => {
          if (!document.hidden) r.update().catch(() => {});
        }, 3_600_000);
      })
      .catch(e => console.warn('offline mode unavailable', e));
  }, []);
  return null;
}
await boot();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <Shell />
      <Updates />
    </AppProvider>
  </StrictMode>,
);
