// Versión web (sin servidor), para la casa del portal: /area/avivo/.
// La arma scripts/build-web.mjs; aquí solo el front (React) con boot.ts en vez de main.tsx.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { releaseDefine } from './vite.release.ts';

export const WEB_BASE = process.env.AVIVO_WEB_BASE ?? '/area/avivo/';

export default defineConfig({
  root: 'src/client',
  base: WEB_BASE,
  publicDir: '../../public',
  mode: 'web',
  define: releaseDefine,
  plugins: [
    react(),
    { name: 'avivo-web-entry', transformIndexHtml: { order: 'pre', handler: (html: string) => html.replace('./main.tsx', './web/boot.ts') } },
  ],
  worker: { format: 'es' },
  build: { outDir: '../../dist/web', emptyOutDir: true },
} as any);
