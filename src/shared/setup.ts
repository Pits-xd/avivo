// Ayudas puras de la configuración inicial y del micrófono (con tests en tests/setup.test.ts).
import { tr } from '../client/i18n';
import { newTheme, uniqueThemeName, type Theme, type ThemeDefaults } from './theme';

export interface MicDevice { deviceId: string; label: string }
export interface SavedMic { id: string; label: string }

/**
 * Qué micrófono usar: el guardado si sigue conectado; si no, el predeterminado (deviceId undefined) y se avisa.
 * Antes de dar permiso el navegador no entrega ids: sin ids no se puede juzgar y se intenta con el guardado.
 */
export function resolveMic(devices: MicDevice[], saved?: SavedMic | null): { deviceId?: string; fellBack: boolean } {
  if (!saved?.id) return { deviceId: undefined, fellBack: false };
  const known = devices.filter(d => d.deviceId);
  if (!known.length) return { deviceId: saved.id, fellBack: false };
  if (known.some(d => d.deviceId === saved.id)) return { deviceId: saved.id, fellBack: false };
  return { deviceId: undefined, fellBack: true };
}

/** Nivel 0 a 1 de un bloque de audio (misma fórmula que el motor de voz). */
export function rmsLevel(samples: ArrayLike<number>): number {
  const step = 4;
  let sum = 0, n = 0;
  for (let i = 0; i < samples.length; i += step) { sum += samples[i] * samples[i]; n++; }
  return n ? Math.min(1, Math.sqrt(sum / n) * 4) : 0;
}

/** Veredicto de la prueba de 3 segundos según el nivel más alto que se oyó. */
export function judgeMicPeak(peak: number): { ok: boolean; text: string } {
  if (peak < 0.03) return { ok: false, text: tr('Não se ouve nada. Veja se o microfone não está mudo ou escolha outro.', 'No se oye nada. Revisa que el micrófono no esté silenciado o elige otro.') };
  if (peak < 0.15) return { ok: false, text: tr('Está muito baixo. Aproxime o microfone ou aumente o volume.', 'Se oye muy bajito. Acerca el micrófono o sube su volumen.') };
  if (peak > 0.97) return { ok: true, text: tr('Está alto (quase satura). Abaixe um pouco o volume se puder.', 'Se oye fuerte (casi se satura). Baja un poco el volumen si puedes.') };
  return { ok: true, text: tr('Está bom.', 'Se oye bien.') };
}

/** Etiqueta corta de un micrófono sin nombre (antes de dar permiso). */
export const micLabel = (d: MicDevice, i: number) => d.label || `${tr('Microfone', 'Micrófono')} ${i + 1}`;

/** Temas de ejemplo para la configuración inicial: cuatro estilos de texto distintos. */
export function starterThemes(): Theme[] {
  const classic = newTheme(tr('Clássico', 'Clásico'));
  const contrast = newTheme(tr('Alto contraste', 'Alto contraste'));
  contrast.text.color = '#ffe14d'; contrast.text.weight = 800; contrast.text.outline = { on: true, color: '#000000', width: 4 };
  contrast.text.shadow.on = false; contrast.footer.color = '#ffe14d';
  const elegant = newTheme(tr('Elegante', 'Elegante'));
  elegant.text.font = 'Georgia'; elegant.text.weight = 400; elegant.text.italic = true; elegant.text.maxSize = 100;
  elegant.text.lineHeight = 1.32; elegant.text.letterSpacing = 0.01; elegant.footer.color = '#d9c48a';
  const band = newTheme(tr('Com faixa', 'Con franja'));
  band.text.weight = 600; band.text.uppercase = true; band.text.align = 'left'; band.text.valign = 'bottom';
  band.text.maxSize = 84; band.text.shadow.on = false;
  band.text.band = { on: true, color: '#000000', opacity: 0.55, radius: 18 };
  band.text.margin = { x: 140, top: 90, bottom: 150 };
  return [classic, contrast, elegant, band];
}

/** Agrega el tema elegido a los del perfil y lo marca por defecto para canciones, Biblia y textos. */
export function applyStarterTheme(themes: Theme[] | undefined, starter: Theme): { themes: Theme[]; themeDefaults: ThemeDefaults } {
  const list = themes ?? [];
  const name = uniqueThemeName(starter.name, list);
  const th: Theme = { ...structuredClone(starter), name };
  return { themes: [...list, th], themeDefaults: { song: th.id, bible: th.id, text: th.id } };
}

/**
 * Agrega todos los temas iniciales que falten (por nombre) y, si se eligió uno, lo deja como predeterminado.
 * Así el perfil arranca con varios temas para elegir.
 */
export function addStarterThemes(themes: Theme[] | undefined, starters: Theme[], pick: number | null): { themes: Theme[]; themeDefaults?: ThemeDefaults } {
  const list = [...(themes ?? [])];
  const names = new Set(list.map(t => t.name));
  let picked: Theme | undefined;
  starters.forEach((st, i) => {
    let th = list.find(t => t.name === st.name);
    if (!th) { th = structuredClone(st); list.push(th); names.add(th.name); }
    if (i === pick) picked = th;
  });
  return picked ? { themes: list, themeDefaults: { song: picked.id, bible: picked.id, text: picked.id } } : { themes: list };
}

/**
 * ¿Mostrar la configuración inicial sola? Solo en un perfil nuevo: sin marca de hecha y sin canciones ni temas
 * (así un perfil que ya se usaba antes de existir el asistente no se interrumpe).
 */
export function shouldAutoShowSetup(settings: { setupDone?: boolean; themes?: unknown[] } | undefined, songCount: number): boolean {
  if (!settings || settings.setupDone) return false;
  return songCount === 0 && !(settings.themes?.length);
}

/**
 * Tema propio de la Biblia (pedido de Camilo, inspirado en el "Holyrics Bible" pero nuestro): letra blanca muy
 * gruesa con sombra suave, centrada, referencia abajo y fondo oscuro e independiente del de las canciones.
 */
export const BIBLE_THEME_NAME = 'Bíblia';
export function bibleTheme(bg?: Theme['bg']): Theme {
  const t = newTheme(BIBLE_THEME_NAME);
  t.text.font = 'Montserrat'; t.text.weight = 800; t.text.color = '#ffffff'; t.text.maxSize = 100;
  t.text.shadow = { on: true, color: '#000000', blur: 18, x: 0, y: 4 };
  t.text.align = 'center'; t.text.valign = 'center';
  t.footer = { show: true, color: '#ffffff', size: 34, align: 'right' };
  // Loop "Luz serena": casi quieto, para que el fondo no distraiga de la lectura.
  t.bg = bg ?? { type: 'generated', value: 'luz-serena', params: { dim: 0.1 } };
  return t;
}

/** Agrega el tema de Biblia si no está y lo deja como tema de la Biblia (sin tocar el de canciones ni textos). */
export function ensureBibleTheme(themes: Theme[] | undefined, defaults: ThemeDefaults | undefined): { themes: Theme[]; themeDefaults: ThemeDefaults } | null {
  const list = themes ?? [];
  if (list.some(t => t.name === BIBLE_THEME_NAME)) return null;
  const th = bibleTheme();
  return { themes: [...list, th], themeDefaults: { ...(defaults ?? {}), bible: th.id } };
}
