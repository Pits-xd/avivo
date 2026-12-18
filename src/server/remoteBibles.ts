// Biblias que llegan por internet. La actualización OTA solo trae la interfaz y el servidor, no resources/: una Biblia
// nueva no llegaría a las iglesias que ya tienen Avivo instalado. Al abrir, Avivo baja de su servidor las que le faltan
// y las guarda en data/bibles-rede/, que se lista igual que las incluidas.
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const REMOTE_BASE = 'https://avivo.igrejadonomedejesus.com/recursos';
/** Con permiso escrito de las editoriales (2026-12-09). */
export const REMOTE_BIBLES = ['rvr1960', 'nvi-es', 'ntv', 'lbla', 'dhh', 'tla'];

type Fetch = typeof fetch;

/** Baja las que no están en ninguna carpeta. Devuelve los ids bajados. Sin internet no hace nada (se reintenta al abrir). */
export async function fetchMissingBibles(dirs: string[], dest: string, fetchImpl: Fetch = fetch, ids = REMOTE_BIBLES): Promise<string[]> {
  mkdirSync(dest, { recursive: true });
  const got: string[] = [];
  for (const id of ids) {
    if (dirs.some(d => existsSync(join(d, `${id}.json`)))) continue;
    try {
      const r = await fetchImpl(`${REMOTE_BASE}/bibles/${id}.json`, { headers: { 'x-avivo': '1' } });
      if (!r.ok) continue;
      const text = await r.text();
      const data = JSON.parse(text);
      if (!Array.isArray(data?.books) || !data.books.length) continue;
      const tmp = join(dest, `${id}.json.part`);
      writeFileSync(tmp, text);
      renameSync(tmp, join(dest, `${id}.json`));
      got.push(id);
    } catch { /* sin internet o archivo dañado: se intenta la próxima vez */ }
  }
  return got;
}
