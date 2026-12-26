import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Fills the service worker with the list of built files, so the whole app opens without a network. */
function offline(): Plugin {
  let out = '';
  return {
    name: 'recreo-offline',
    apply: 'build',
    configResolved(c) {
      out = join(c.root, c.build.outDir);
    },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter(f => f.isFile() && f.name !== 'sw.js' && !f.name.endsWith('.map'))
        .map(f => '/' + relative(out, join(f.parentPath, f.name)).replaceAll('\\', '/'))
        .filter(f => f !== '/index.html')
        .sort();
      const hash = createHash('sha256').update(readFileSync(join(out, 'index.html')));
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)));
      const sw = join(out, 'sw.js');
      writeFileSync(
        sw,
        readFileSync(sw, 'utf8')
          .replace('__VERSION__', hash.digest('hex').slice(0, 12))
          .replace('["__FILES__"]', JSON.stringify(['/', ...files])),
      );
    },
  };
}
const server = process.env.API_URL ?? 'http://localhost:8787';
const nothing = fileURLToPath(new URL('src/lib/nothing.ts', import.meta.url));
export default defineConfig(({ command }) => {
  // A NODE_ENV=development left in the shell would ship the slow build of React
  if (command === 'build') process.env.NODE_ENV = 'production';
  return {
    plugins: [react(), offline()],
    server: { port: 5173, strictPort: true, proxy: { '/api': server, '/v1': server } },
    preview: { port: 5173, strictPort: true, proxy: { '/api': server, '/v1': server } },
    // jsPDF loads these only to print HTML, which this app never does
    resolve: { alias: { html2canvas: nothing, dompurify: nothing, canvg: nothing } },
    build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 800 },
  };
});
