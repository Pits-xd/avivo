// Copia de seguridad: guardar y restaurar.
// Escritorio/servidor: archivo propio .avivo (todo el perfil, por partes; ver src/server/backup.ts).
// Versión web (sin servidor): sigue con el .zip del perfil (un service worker no puede generar el .avivo).
// Un service worker no puede disparar una descarga por navegación, así que la web lo hace con fetch + Blob + <a download>.
import { pinFetch } from '../api';
import { tr } from '../i18n';

const WEB = import.meta.env.MODE === 'web';
const pad = (n: number) => String(n).padStart(2, '0');
export const backupFileName = (d = new Date()) => `avivo-copia-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.${WEB ? 'zip' : 'avivo'}`;
/** Qué archivos acepta "Restaurar". */
// En Mac el selector puede dejar gris una extensión que el sistema no conoce (.avivo): ahí no se filtra y se revisa
// el nombre al elegir.
const MAC = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent);
export const backupAccept = WEB ? '.zip' : MAC ? '' : '.avivo,.zip';

/** Guarda la copia del perfil. En escritorio la descarga va directa (no pasa por la memoria: puede pesar GB). */
export async function downloadBackup(profileId: string): Promise<void> {
  if (!WEB) {
    const pin = sessionStorage.getItem('avivo.pin');
    const a = Object.assign(document.createElement('a'), { href: `/api/backup?profile=${encodeURIComponent(profileId)}${pin ? `&pin=${pin}` : ''}`, download: backupFileName() });
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }
  const r = await pinFetch(`/api/profiles/${profileId}/export`);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? tr('Não foi possível criar a cópia', 'No se pudo crear la copia'));
  const url = URL.createObjectURL(await r.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: backupFileName() });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Restaura un .avivo (o un .zip viejo) como perfil nuevo. Devuelve el id del perfil creado. */
export async function restoreBackup(f: File): Promise<string> {
  if (!/\.(avivo|zip)$/i.test(f.name)) throw new Error(tr('Escolha um arquivo .avivo (cópia do Avivo)', 'Elige un archivo .avivo (copia de Avivo)'));
  const isAvivo = /\.avivo$/i.test(f.name);
  const name = f.name.replace(/\.(zip|avivo)$/i, '');
  const url = isAvivo ? '/api/backup/restore' : `/api/profiles/import?name=${encodeURIComponent(name)}`;
  const r = await pinFetch(url, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: f });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.id) throw new Error(data.error ?? tr('Não foi possível restaurar o arquivo', 'No se pudo restaurar el archivo'));
  return data.id;
}
