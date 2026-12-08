import { api } from '../api';
import { lang, tr } from '../i18n';
import { editedByHand, playlistFromService, type EscalarService } from '../../shared/escalar';
import type { OperatorCtx } from '../operador/ctx';
import { askConfirm } from '../operador/dialogs';
import { client, readLink, setNotice } from './store';

/** Versión de la Biblia para las citas del culto: la elegida en Avivo, o la primera en el idioma de la interfaz. */
async function bibleVersions(op: OperatorCtx): Promise<{ v: string; v2: string | null }> {
  const set = (op.settings.bibleVersion as string) || '';
  if (set) return { v: set, v2: (op.settings.bibleVersion2 as string) || null };
  try {
    const list = await api.bibles();
    return { v: (list.find(b => b.lang === lang) ?? list[0])?.id ?? '', v2: null };
  } catch { return { v: '', v2: null }; }
}

/** Trae el culto completo y lo vuelve la lista del culto de Avivo (crea las canciones que falten). Devuelve false si el operador cancela. */
export async function importService(op: OperatorCtx, serviceId: string, opts: { silent?: boolean } = {}): Promise<boolean> {
  const link = readLink();
  if (!link) return false;
  const svc: EscalarService = await client.service(link, serviceId);
  const existing = op.playlists.find(p => p.escalar?.serviceId === serviceId) ?? (op.playlist.escalar?.serviceId === serviceId ? op.playlist : undefined);
  if (existing && editedByHand(existing) && !opts.silent
    && !(await askConfirm(tr('Você editou esta lista à mão. Substituir pelo culto do Escalar? As suas mudanças se perdem.', 'Editaste esta lista a mano. ¿Reemplazarla por el culto de Escalar? Tus cambios se pierden.')))) return false;
  const [media, ver] = await Promise.all([api.media().catch(() => []), bibleVersions(op)]);
  const { playlist, newSongs } = playlistFromService(svc, { songs: op.songs, media, bibleVersion: ver.v, bibleVersion2: ver.v2, lang }, existing);
  for (const s of newSongs) await api.saveSong(s);
  if (newSongs.length) await op.reloadSongs();
  await op.savePlaylist(playlist);
  op.setPlIndex(-1);
  setNotice(null);
  op.toastMsg(`${tr('Culto trazido do Escalar', 'Culto traído de Escalar')}: ${svc.title}${newSongs.length ? ` · ${newSongs.length} ${tr('música(s) nova(s)', 'canción(es) nueva(s)')}` : ''}`);
  return true;
}
