import type { Background, LiveState, Slide } from './types';
import type { Theme } from './theme';

export interface ScreenContent { slide: Slide | null; background: Background; isMedia: boolean; theme?: Theme }

/** Qué se ve en el proyector según el estado: anuncios > ítem en vivo; imagen/video del ítem reemplaza el fondo. */
export function screenContent(s: LiveState): ScreenContent {
  const a = s.announcements;
  const item = a.running && a.items.length ? a.items[a.pos % a.items.length] : s.item;
  const index = a.running && a.items.length ? 0 : s.index;
  if (!item) return { slide: null, background: s.background, isMedia: false };
  if ((item.kind === 'image' || item.kind === 'video') && item.mediaUrl) {
    return { slide: item.slides[index] ?? null, background: { type: item.kind, value: item.mediaUrl }, isMedia: true };
  }
  // Apresentação (PowerPoint/PDF): la página es una imagen a pantalla completa, sin recortar (barras negras si no es 16:9).
  if (item.kind === 'presentation') {
    const slide = item.slides[index] ?? null;
    return slide?.img
      ? { slide, background: { type: 'image', value: slide.img, params: { fit: 'contain' } }, isMedia: true }
      : { slide, background: { type: 'color', value: '#000' }, isMedia: true };
  }
  if (item.kind === 'announcement' && item.mediaUrl) {
    const type = /\.(mp4|webm|mov|m4v)$/i.test(item.mediaUrl) ? 'video' : 'image';
    return { slide: item.slides[index] ?? null, background: { type, value: item.mediaUrl }, isMedia: false, theme: item.theme };
  }
  return { slide: item.slides[index] ?? null, background: s.background, isMedia: false, theme: item.theme };
}

export function nextSlide(s: LiveState): Slide | null {
  return s.item?.slides[s.index + 1] ?? null;
}

/**
 * ¿Hay algo al aire? Como en Holyrics: sin nada presentado la pantalla queda negra y (en Electron) la ventana del proyector se oculta.
 * Cuenta: un ítem, anuncios corriendo, la cuenta regresiva en pantalla, un mensaje/alerta o el logo (F8).
 * El fondo solo no cuenta.
 */
export function hasOnAir(s: LiveState): boolean {
  return !!s.item
    || (s.announcements.running && s.announcements.items.length > 0)
    || !!s.timer.onScreen
    || !!s.message?.text
    || s.mode === 'logo';
}
