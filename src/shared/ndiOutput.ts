// Salida NDI armada a gusto: qué contenido, qué fondo, qué tema, qué deja pasar, en qué área y de qué tamaño.
// La guarda el servidor (app.json → ndiOutputs) y la dibuja la página /ndi/<id> (ventana invisible que va por NDI).
import type { LinkShow } from './links';

/**
 * Lo que se puede crear: projection (Projetor), stage (Palco), text (Letras), lowerthird (Rótulo),
 * textlt (Rótulo + letras en la franja de abajo), livestream. 'media' y 'link' quedan solo para salidas viejas.
 */
export type NdiContent = 'projection' | 'stage' | 'text' | 'lowerthird' | 'textlt' | 'livestream' | 'media' | 'link';
/** Los tipos que se ofrecen al crear una salida (en este orden). */
export const NDI_KINDS: NdiContent[] = ['lowerthird', 'text', 'textlt', 'livestream', 'stage', 'projection'];
export type NdiBg = 'same' | 'transparent' | 'color' | 'theme';
/** Área del contenido en % de la imagen (x, y, ancho, alto). */
export interface NdiArea { x: number; y: number; w: number; h: number }

export interface NdiOutput {
  id: string; name: string; on: boolean;
  width: number; height: number; fps: number;
  /** Qué va por esta salida. 'link' = un link de red (salidas viejas, de antes del editor). */
  content: NdiContent;
  /** Para content 'link'. */
  slug: string;
  /** Fondo: igual a la proyección, transparente (alfa), un color, o el fondo del tema. */
  bg: NdiBg;
  bgColor: string;
  /** Tema de letras/Biblia/textos en esta salida ('' = igual que el telão). */
  themeId: string;
  /** Lo que deja pasar (si falta, todo). */
  show?: Partial<Record<LinkShow, boolean>>;
  /** Dónde va el contenido dentro de la imagen. */
  area: NdiArea;
  /** Para 'text': franja oscura detrás del texto. */
  band: boolean;
  /** Compatibilidad: transparente para NDI (se deduce de bg). */
  alpha: boolean;
  /** Manda el sonido de los videos al aire por esta salida. */
  sound: boolean;
  /** Letras / Rótulo + letras: estilo guardado de "Letras no OBS" ('' = el estilo actual de Letras no OBS). */
  lyPreset: string;
}

export const AREA_PRESETS: { id: string; area: NdiArea }[] = [
  { id: 'full', area: { x: 0, y: 0, w: 100, h: 100 } },
  { id: 'lower', area: { x: 5, y: 66, w: 90, h: 30 } },
  { id: 'bottom-half', area: { x: 0, y: 50, w: 100, h: 50 } },
  { id: 'top', area: { x: 5, y: 4, w: 90, h: 30 } },
  { id: 'center', area: { x: 10, y: 20, w: 80, h: 60 } },
];
export const areaPresetOf = (a: NdiArea) => AREA_PRESETS.find(p => p.area.x === a.x && p.area.y === a.y && p.area.w === a.w && p.area.h === a.h)?.id ?? 'custom';

const CONTENTS: NdiContent[] = ['projection', 'stage', 'text', 'lowerthird', 'textlt', 'media', 'livestream', 'link'];
const BGS: NdiBg[] = ['same', 'transparent', 'color', 'theme'];
const num = (x: unknown, d: number, lo: number, hi: number) => { const n = Number(x); return Number.isFinite(n) ? Math.round(Math.max(lo, Math.min(hi, n))) : d; };

/** Limpia una salida (también las viejas de 1.7.5, que solo tenían un link). */
export function parseNdiOutput(o: any, i = 0): NdiOutput {
  const content: NdiContent = CONTENTS.includes(o?.content) ? o.content : 'link';
  const bg: NdiBg = BGS.includes(o?.bg) ? o.bg : o?.alpha ? 'transparent' : 'same';
  const a = o?.area ?? {};
  const area = { x: num(a.x, 0, 0, 95), y: num(a.y, 0, 0, 95), w: num(a.w, 100, 5, 100), h: num(a.h, 100, 5, 100) };
  area.w = Math.min(area.w, 100 - area.x); area.h = Math.min(area.h, 100 - area.y);
  const show = o?.show && typeof o.show === 'object' ? Object.fromEntries(Object.entries(o.show).filter(([, v]) => typeof v === 'boolean')) as NdiOutput['show'] : undefined;
  return {
    id: typeof o?.id === 'string' && o.id ? o.id.slice(0, 40) : `n${i}${Date.now().toString(36)}`,
    name: String(o?.name ?? 'Avivo NDI').slice(0, 60) || 'Avivo NDI',
    on: !!o?.on,
    width: num(o?.width, 1920, 160, 3840), height: num(o?.height, 1080, 90, 2160), fps: num(o?.fps, 30, 10, 60),
    content, slug: String(o?.slug ?? 'texto').replace(/[^a-z0-9-]/gi, '').slice(0, 60) || 'texto',
    bg, bgColor: /^#[0-9a-f]{6}$/i.test(String(o?.bgColor)) ? String(o.bgColor) : '#000000',
    themeId: typeof o?.themeId === 'string' ? o.themeId.slice(0, 60) : '',
    show, area, band: o?.band !== false && o?.band !== undefined ? true : o?.band === undefined ? content === 'text' : false,
    alpha: bg === 'transparent',
    sound: typeof o?.sound === 'boolean' ? o.sound : content === 'projection' || content === 'livestream',
    lyPreset: typeof o?.lyPreset === 'string' ? o.lyPreset.slice(0, 60) : '',
  };
}

/**
 * Dos fuentes NDI con el mismo nombre en la misma compu chocan (el OBS ve una sola): a las repetidas se les
 * agrega un número ("Avivo Letras 2").
 */
export function uniqueNames(list: NdiOutput[]): NdiOutput[] {
  const used = new Set<string>();
  return list.map(o => {
    let name = o.name, n = 2;
    while (used.has(name.toLowerCase())) name = `${o.name} ${n++}`;
    used.add(name.toLowerCase());
    return name === o.name ? o : { ...o, name };
  });
}

const KIND_DEFAULTS: Record<string, Partial<NdiOutput>> = {
  projection: { name: 'Avivo Projetor', bg: 'same', sound: true },
  stage: { name: 'Avivo Palco', bg: 'same' },
  text: { name: 'Avivo Letras', bg: 'transparent' },
  lowerthird: { name: 'Avivo Rótulo', bg: 'transparent' },
  textlt: { name: 'Avivo Rótulo e Letras', bg: 'transparent' },
  livestream: { name: 'Avivo Transmissão', bg: 'same', sound: true },
};

/** Una salida nueva del tipo elegido, con lo que más se usa para ese tipo. */
export function newNdiOfKind(content: NdiContent, existing: NdiOutput[] = []): NdiOutput {
  const o = parseNdiOutput({ id: `n${Date.now().toString(36)}`, content, area: AREA_PRESETS[0].area, band: false, on: true, ...KIND_DEFAULTS[content] });
  return uniqueNames([...existing, o])[existing.length];
}

export function newNdiOutput(): NdiOutput {
  return parseNdiOutput({ id: `n${Date.now().toString(36)}`, name: 'Avivo Letras', content: 'text', bg: 'transparent', area: AREA_PRESETS[1].area, band: false, on: false });
}
