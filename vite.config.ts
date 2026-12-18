import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { releaseDefine } from './vite.release.ts';

export default defineConfig({
  root: 'src/client',
  publicDir: '../../public',
  plugins: [react()],
  define: releaseDefine,
  build: { outDir: '../../dist/client', emptyOutDir: true },
  server: {
    port: 5173,
    host: true,
    proxy: {
      // Regex: '/api' a secas también atraparía el módulo /api.ts del cliente.
      '^/api/': 'http://localhost:3000',
      '^/media/': 'http://localhost:3000',
      '^/ws(\\?|$)': { target: 'ws://localhost:3000', ws: true },
    },
  },
  test: { root: '.', include: ['tests/**/*.test.ts'], env: { AVIVO_MDNS: '0', AVIVO_ATT_CLOUD: '0' } },
} as any);
