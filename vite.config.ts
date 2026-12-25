import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const API_PORT = process.env.API_PORT || '8787';

// Public base path: "/" for self-hosting at the domain root, "/<repo>/" for GitHub Pages project sites.
const BASE_PATH = (() => {
  const raw = process.env.BASE_PATH || '/';
  return raw.endsWith('/') ? raw : `${raw}/`;
})();

// Static hosts (GitHub Pages) have no native engine server — the app goes straight to the WASM worker.
const STATIC_HOST = process.env.STATIC_HOST === '1';

/**
 * Emits 404.html (a copy of index.html that redirects deep links back to the app base)
 * so static hosts like GitHub Pages can serve client-side routes such as /learn/board-basics.
 */
function spaFallbackPlugin(base: string): Plugin {
  let outDir = 'dist';
  return {
    name: 'chess-academy:spa-fallback',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const indexFile = path.join(outDir, 'index.html');
      if (!fs.existsSync(indexFile)) return;
      const html = fs.readFileSync(indexFile, 'utf8');
      const redirect = `<script>(function(){var b=${JSON.stringify(base)};var p=location.pathname;if(p!==b&&p!==b+'index.html'){try{sessionStorage.setItem('spa-redirect',p+location.search+location.hash)}catch(e){}location.replace(b);}})();</script>`;
      const restoreRe = /<script[^>]*data-spa-restore[^>]*>[\s\S]*?<\/script>/;
      const out = restoreRe.test(html)
        ? html.replace(restoreRe, redirect)
        : html.replace(/<head[^>]*>/i, (m) => `${m}${redirect}`);
      fs.writeFileSync(path.join(outDir, '404.html'), out);
    },
  };
}

export default defineConfig({
  base: BASE_PATH,
  plugins: [react(), spaFallbackPlugin(BASE_PATH)],
  define: {
    __STATIC_HOST__: JSON.stringify(STATIC_HOST),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': `http://127.0.0.1:${API_PORT}`,
      '/ws': {
        target: `ws://127.0.0.1:${API_PORT}`,
        ws: true,
      },
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
});
