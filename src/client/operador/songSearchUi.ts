/** Utilidades de la búsqueda de canciones compartidas entre el panel y los atajos (Ctrl+F). */
export const LYR_KEY = 'avivo.songSearchLyrics';
/** Aviso para vaciar el buscador (p. ej. al guardar una canción, para no dejar la lista filtrada). */
export const SONG_SAVED_EVENT = 'avivo:songSaved';

export function readLyricsPref(): boolean {
  try { return localStorage.getItem(LYR_KEY) === '1'; } catch { return false; }
}
export function writeLyricsPref(v: boolean) {
  try { localStorage.setItem(LYR_KEY, v ? '1' : '0'); } catch { /* sin almacenamiento */ }
}

/** Enfoca y selecciona el buscador de canciones; espera a que el panel exista si se acaba de cambiar de pestaña. */
export function focusSongSearch(tries = 12) {
  const el = document.getElementById('song-search') as HTMLInputElement | null;
  if (el) { el.focus(); el.select(); return; }
  if (tries > 0) setTimeout(() => focusSongSearch(tries - 1), 25);
}
