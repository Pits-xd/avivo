// Arma la página de la contagem por internet en dist-contagem/ (la copia publish-updates.mjs a dist-site/contagem/).
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';

const out = resolve('dist-contagem');
await build({
  configFile: false,
  root: resolve('src/client/contagem/cloud'),
  base: '/contagem/',
  publicDir: false,
  plugins: [react()],
  logLevel: 'warn',
  build: { outDir: out, emptyOutDir: true },
});
copyFileSync(resolve('public/logo-inj.png'), resolve(out, 'logo-inj.png'));
console.log('contagem lista en dist-contagem/');
