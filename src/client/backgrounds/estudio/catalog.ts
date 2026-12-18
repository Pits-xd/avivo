// Catálogo del Estudio de fondos: búsqueda por id, categorías, valores por defecto y nombres (pt/es).
import { tr } from '../../i18n';
import { LOOKS as BASE_LOOKS } from './looks';
import { CAMERA_LOOKS } from './cameraLooks';
import { FINISHES } from './finishes';
import { PALETTES } from './palettes';
import type { EstItem, EstPalette, FinCat, LookCat } from './types';

/** Los visuales de cámara van primero (su propia categoría). */
const LOOKS = [...CAMERA_LOOKS, ...BASE_LOOKS];
export { LOOKS, FINISHES, PALETTES };

/** Prefijo del id de fondo generado: `est:<look>` (los ajustes van en params). */
export const EST_PREFIX = 'est:';
export const isEstudio = (id: string | undefined) => !!id && id.startsWith(EST_PREFIX);
export const estId = (look: string) => EST_PREFIX + look;
export const lookOf = (id: string) => (isEstudio(id) ? id.slice(EST_PREFIX.length) : id);

export const nameOf = (x: { pt: string; es: string }) => tr(x.pt, x.es);

export const LOOK_CATS: { id: LookCat; label: string }[] = [
  { id: 'camara', label: tr('Câmera', 'Cámara') },
  { id: 'brillo', label: tr('Brilho', 'Brillo') },
  { id: 'luz', label: tr('Luz e espaço', 'Luz y espacio') },
  { id: 'vidrio', label: tr('Vidro', 'Vidrio') },
  { id: 'fluido', label: tr('Fluido', 'Fluido') },
  { id: 'escenario', label: tr('Palco', 'Escenario') },
  { id: 'formas', label: tr('Formas e linhas', 'Formas y líneas') },
  { id: 'tinta', label: tr('Tinta e textura', 'Tinta y textura') },
];
export const FIN_CATS: { id: FinCat; label: string }[] = [
  { id: 'basico', label: tr('Básico', 'Básico') },
  { id: 'vidrio', label: tr('Vidro', 'Vidrio') },
  { id: 'textura', label: tr('Textura', 'Textura') },
  { id: 'movimiento', label: tr('Movimento', 'Movimiento') },
  { id: 'luzcolor', label: tr('Luz e cor', 'Luz y color') },
  { id: 'marco', label: tr('Moldura e máscara', 'Marco y máscara') },
  { id: 'digital', label: tr('Digital', 'Digital') },
];

const byId = <T extends { id: string }>(list: T[]) => new Map(list.map(x => [x.id, x]));
const L = byId(LOOKS), F = byId(FINISHES), P = byId(PALETTES);
export const findLook = (id: string): EstItem => L.get(lookOf(id)) ?? L.get('malla') ?? LOOKS[0];
export const findFinish = (id: string): EstItem => F.get(id) ?? FINISHES[0];
/** Paleta propia sacada de una imagen ("Cores de uma imagem"): "img-" y los 4 colores en hex, sin #. */
export const imgPalId = (cols: string[]) => 'img-' + cols.map(c => c.replace('#', '').toLowerCase()).join('');
export const isImgPal = (id: string) => /^img-[0-9a-f]{24}$/.test(id);
export const findPalette = (id: string): EstPalette => {
  if (isImgPal(id)) return { id, pt: 'Da imagem', es: 'De la imagen', colors: [0, 1, 2, 3].map(i => '#' + id.slice(4 + i * 6, 10 + i * 6)) };
  return P.get(id) ?? PALETTES[0];
};

/** Ajustes numéricos del Estudio: [clave, nombre, mín, máx, paso, por defecto]. */
export const EST_SLIDERS: { key: keyof EstNumbers; label: string; hint: string; min: number; max: number; step: number; def: number }[] = [
  { key: 'speed', label: tr('Velocidade', 'Velocidad'), hint: tr('Quão rápido se move.', 'Qué tan rápido se mueve.'), min: 0, max: 3, step: 0.05, def: 1 },
  { key: 'scale', label: tr('Tamanho', 'Tamaño'), hint: tr('Aproxima ou afasta o desenho.', 'Acerca o aleja el dibujo.'), min: 0.4, max: 2.5, step: 0.05, def: 1 },
  { key: 'warp', label: tr('Deformação', 'Deformación'), hint: tr('Quanto o desenho ondula.', 'Cuánto se ondula el dibujo.'), min: 0, max: 2, step: 0.05, def: 1 },
  { key: 'bright', label: tr('Brilho', 'Brillo'), hint: tr('Mais escuro deixa a letra mais legível.', 'Más oscuro deja la letra más legible.'), min: 0.3, max: 1.8, step: 0.05, def: 1 },
  { key: 'amount', label: tr('Força do acabamento', 'Fuerza del acabado'), hint: tr('0 = sem acabamento.', '0 = sin acabado.'), min: 0, max: 1, step: 0.05, def: 1 },
  { key: 'grain', label: tr('Grão', 'Grano'), hint: tr('Textura de filme.', 'Textura de película.'), min: 0, max: 1, step: 0.05, def: 0.2 },
  { key: 'vignette', label: tr('Vinheta', 'Viñeta'), hint: tr('Escurece as bordas.', 'Oscurece los bordes.'), min: 0, max: 1, step: 0.05, def: 0.3 },
  { key: 'safe', label: tr('Zona da letra', 'Zona de la letra'), hint: tr('Escurece a faixa do meio onde vai o texto.', 'Oscurece la franja del medio donde va el texto.'), min: 0, max: 1, step: 0.05, def: 0 },
  { key: 'music', label: tr('Seguir a música', 'Seguir la música'), hint: tr('Reage ao som (microfone ou mídia tocando).', 'Reacciona al sonido (micrófono o medio sonando).'), min: 0, max: 1, step: 0.05, def: 0 },
  { key: 'pulse', label: tr('Pulso ao trocar slide', 'Pulso al cambiar diapositiva'), hint: tr('Um brilho rápido a cada slide.', 'Un brillo rápido en cada diapositiva.'), min: 0, max: 1, step: 0.05, def: 0 },
  { key: 'layerA', label: tr('Força da camada', 'Fuerza de la capa'), hint: tr('Quão visível fica o logo.', 'Qué tan visible queda el logo.'), min: 0.05, max: 1, step: 0.05, def: 0.35 },
  // Ajustes propios del visual: cada visual que los usa les da su nombre (EstItem.knobs); si no los usa, no se muestran.
  { key: 'k1', label: tr('Ajuste 1', 'Ajuste 1'), hint: '', min: 0, max: 1, step: 0.05, def: 0.5 },
  { key: 'k2', label: tr('Ajuste 2', 'Ajuste 2'), hint: '', min: 0, max: 1, step: 0.05, def: 0.5 },
];
/** Ajustes propios (k1, k2) que usa este visual, con su nombre. */
export function lookKnobs(lookId: string): { key: 'k1' | 'k2'; label: string }[] {
  const k = findLook(lookId).knobs ?? [];
  return k.map((x, i) => ({ key: (i ? 'k2' : 'k1') as 'k1' | 'k2', label: tr(x.pt, x.es) }));
}

export interface EstNumbers { speed: number; scale: number; warp: number; bright: number; amount: number; grain: number; vignette: number; safe: number; music: number; pulse: number; layerA: number; k1: number; k2: number }
/** Capa encima del fondo (debajo de la letra). */
export type EstLayer = 'none' | 'logo';
export const LAYERS: { id: EstLayer; label: string }[] = [
  { id: 'none', label: tr('Nada', 'Nada') },
  { id: 'logo', label: tr('Logo da igreja', 'Logo de la iglesia') },
];
export interface EstValues extends EstNumbers { look: string; fin: string; pal: string; layer: EstLayer; adaptive: boolean; cam: string; camLabel: string; camMirror: boolean }

export const EST_DEFAULTS: Record<string, number | string> = {
  fin: 'limpio', pal: 'original', layer: 'none', ...Object.fromEntries(EST_SLIDERS.map(s => [s.key, s.def])),
};

const n = (v: unknown, d: number) => { const x = typeof v === 'number' ? v : Number(v); return Number.isFinite(x) ? x : d; };
/** Lee los params guardados (pueden venir de versiones viejas o del celular) con valores seguros. */
export function estValues(raw: Record<string, number | string | undefined>): EstValues {
  const out = { look: String(raw.look ?? 'malla'), fin: String(raw.fin ?? 'limpio'), pal: String(raw.pal ?? 'original'), layer: (String(raw.layer) === 'logo' ? 'logo' : 'none') as EstLayer, adaptive: raw.adaptive !== 0, cam: String(raw.cam ?? ''), camLabel: String(raw.camLabel ?? ''), camMirror: Number(raw.camMirror) === 1 } as EstValues;
  for (const s of EST_SLIDERS) out[s.key] = Math.min(s.max, Math.max(s.min, n(raw[s.key], s.def)));
  return out;
}

/** Búsqueda sin acentos ni mayúsculas, en los dos idiomas. */
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const matches = (x: { pt: string; es: string }, q: string) => !q.trim() || fold(`${x.pt} ${x.es}`).includes(fold(q.trim()));

/** Diseño al azar: look cualquiera, a veces con acabado y paleta. */
export function randomDesign(rnd = Math.random): Record<string, number | string> {
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  return {
    ...EST_DEFAULTS,
    look: pick(BASE_LOOKS).id,
    fin: rnd() < 0.45 ? 'limpio' : pick(FINISHES).id,
    pal: rnd() < 0.5 ? 'original' : pick(PALETTES).id,
  };
}

/** Visuales favoritos (en esta compu). Al cambiar se avisa con el evento "avivo:estfavs" (la Sala rearma su lista). */
const FAV_KEY = 'avivo.estudio.favs';
export function readEstFavs(): string[] {
  try { const v = JSON.parse(localStorage.getItem(FAV_KEY) ?? '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string' && L.has(x)) : []; } catch { return []; }
}
export function writeEstFavs(ids: string[]) {
  try { localStorage.setItem(FAV_KEY, JSON.stringify(ids)); window.dispatchEvent(new Event('avivo:estfavs')); } catch { /* sin espacio */ }
}
