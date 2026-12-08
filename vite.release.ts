// Versión de Avivo: la lee de release.json y la inyecta en el front (ver src/client/version.ts).
import { readFileSync } from 'node:fs';

export const release = JSON.parse(readFileSync(new URL('./release.json', import.meta.url), 'utf8')) as {
  version: string;
  notes: { version: string; date: string; items: string[] }[];
};

export const releaseDefine = {
  __APP_VERSION__: JSON.stringify(release.version),
  __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  __RELEASE_NOTES__: JSON.stringify(release.notes),
};
