// Temas: cómo se ve el texto en el telão (letra, color, sombra, posición...) y, si se quiere, el fondo.
// Se guardan en los ajustes del perfil (settings.themes) y viajan dentro del ítem en vivo (LiveItem.theme),
// así el proyector, OBS y la versión web los dibujan sin pedir nada más.
import type { Background, LiveItemKind } from './types';

export type Align = 'left' | 'center' | 'right';
export type VAlign = 'top' | 'center' | 'bottom';

export interface ThemeText {
  font: string;          // familia (ej. "Montserrat")
  maxSize: number;       // tamaño máximo en px sobre 1920×1080; se achica solo si no entra
  minSize: number;
  color: string;         // #rrggbb
  weight: number;        // 400, 600, 700, 800
  italic: boolean;
  uppercase: boolean;
  align: Align;
  valign: VAlign;
  lineHeight: number;    // 1.0 a 2.0
  letterSpacing: number; // em, -0.05 a 0.3
  shadow: { on: boolean; color: string; blur: number; x: number; y: number };
  outline: { on: boolean; color: string; width: number };
  /** Franja detrás del texto (para leer sobre fondos claros). */
  band: { on: boolean; color: string; opacity: number; radius: number };
  /** Márgenes de la caja del texto, en px sobre 1920×1080. */
  margin: { x: number; top: number; bottom: number };
  /** Estilo animado de la letra (solo proyector y NDI). Sin él, la letra va quieta como siempre. */
  fx?: ThemeFx;
  /** Entrada animada al cambiar de diapositiva (solo proyector y NDI). */
  enter?: ThemeEnter;
  /** Cómo se ve la palabra destacada (*palabra* en la letra). Sin él, se ve igual que el resto. */
  kw?: ThemeKeyword;
  /** Palabra por palabra: la diapositiva sale en golpes de 1 o 2 palabras gigantes (solo proyector y NDI). */
  kinetic?: ThemeKinetic;
}

export type EnterId = 'fade' | 'fadeup' | 'pop' | 'blur' | 'slide' | 'type' | 'zoom';
export type EnterBy = 'line' | 'word' | 'char';
export interface ThemeEnter { id: EnterId; by: EnterBy; /** 0.3..3: más alto, más rápido. */ speed: number }
export const ENTERS: EnterId[] = ['fade', 'fadeup', 'pop', 'blur', 'slide', 'type', 'zoom'];

export type KeywordStyle = 'color' | 'block' | 'glow' | 'script' | 'serif';
export interface ThemeKeyword { style: KeywordStyle; color: string; /** Letra propia de la palabra (vacío = la del tema). */ font?: string }

export interface ThemeKinetic { /** ms por golpe. */ beatMs: number; /** Pantalla partida negro/blanco en la palabra destacada. */ split: boolean }

/** Tramos de una línea: texto normal y *destacado*. */
export interface KwPart { text: string; kw: boolean }
/** Parte una línea en tramos normales y destacados (*así*). Un asterisco sin cerrar queda como texto. */
export function kwParts(line: string): KwPart[] {
  const out: KwPart[] = [];
  const re = /\*([^*\n]+)\*/g;
  let last = 0;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    if (m.index > last) out.push({ text: line.slice(last, m.index), kw: false });
    out.push({ text: m[1], kw: true });
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last), kw: false });
  return out.length ? out : [{ text: line, kw: false }];
}
/** La línea sin las marcas de destacado (para el palco, el celular, la búsqueda…). */
export const stripKw = (s: string) => s.replace(/\*([^*\n]+)\*/g, '$1');

/** Golpes de "palabra por palabra": 1 palabra, o 2 si la primera es corta (de, o, é…). El destacado va solo. */
export function kineticBeats(lines: string[]): { words: string; kw: boolean }[] {
  const toks: { w: string; kw: boolean }[] = [];
  for (const line of lines) for (const p of kwParts(line)) for (const w of p.text.split(/\s+/)) {
    if (!w) continue;
    // Puntuación suelta (la coma después de un *destacado*) se pega a la palabra anterior: nunca sale sola.
    if (!/[\p{L}\p{N}]/u.test(w) && toks.length) toks[toks.length - 1].w += w;
    else toks.push({ w, kw: p.kw });
  }
  const out: { words: string; kw: boolean }[] = [];
  for (let i = 0; i < toks.length;) {
    const a = toks[i], b = toks[i + 1];
    if (!a.kw && b && !b.kw && a.w.replace(/[^\p{L}]/gu, '').length <= 3) { out.push({ words: `${a.w} ${b.w}`, kw: false }); i += 2; }
    else { out.push({ words: a.w, kw: a.kw }); i += 1; }
  }
  return out;
}

/** Estilo animado: id del catálogo (src/client/outputs/textfx/catalog.ts) y sus 4 ajustes. */
export interface ThemeFx {
  id: string;
  amount: number; // 0..1: cuánto se nota (brillo, opacidad de la pared, distancia del eco…)
  speed: number;  // 0.2..3
  music: number;  // 0..1: cuánto sigue el sonido
  color: string;  // color de acento (#rrggbb)
}
export const DEFAULT_FX: Omit<ThemeFx, 'id'> = { amount: 0.6, speed: 1, music: 0, color: '#7fb6ff' };

export interface ThemeFooter { show: boolean; color: string; size: number; align: Align }

export interface Theme {
  id: string;
  name: string;
  text: ThemeText;
  footer: ThemeFooter;
  /** Fondo del tema (opcional): al proyectar con este tema, también cambia el fondo. */
  bg?: Background;
  /** Dónde aparece en la columna de temas: letras y textos, solo Biblia, o en las dos (si falta). */
  scope?: ThemeScope;
}

export type ThemeScope = 'all' | 'song' | 'bible';
/** El tipo de tema según la pestaña: la Biblia por un lado; letras, textos y lo demás por otro. */
export const tabThemeKind = (tab: string): 'song' | 'bible' | 'text' => (tab === 'bible' ? 'bible' : tab === 'texto' ? 'text' : 'song');
/** ¿Este tema se muestra en la columna para esa pestaña? */
export const themeInTab = (t: Pick<Theme, 'scope'>, tab: string) => {
  const s = t.scope ?? 'all';
  return s === 'all' || (tab === 'bible' ? s === 'bible' : s === 'song');
};

/** Tema por defecto de cada tipo (canción, Biblia, texto/anuncio): ids de settings.themes. */
export type ThemeDefaults = Partial<Record<'song' | 'bible' | 'text', string>>;

export const DEFAULT_TEXT: ThemeText = {
  font: 'Montserrat', maxSize: 110, minSize: 26, color: '#ffffff', weight: 700, italic: false, uppercase: false,
  align: 'center', valign: 'center', lineHeight: 1.22, letterSpacing: 0,
  shadow: { on: true, color: '#000000', blur: 12, x: 0, y: 3 },
  outline: { on: false, color: '#000000', width: 3 },
  band: { on: false, color: '#000000', opacity: 0.45, radius: 18 },
  margin: { x: 120, top: 90, bottom: 130 },
};
export const DEFAULT_FOOTER: ThemeFooter = { show: true, color: '#ffffff', size: 36, align: 'right' };

export const FONTS = ['Montserrat', 'Anton', 'Archivo Black', 'Bebas Neue', 'Caveat', 'Cormorant Garamond', 'Oswald', 'Playfair Display', 'Arial', 'Helvetica', 'Georgia', 'Times New Roman', 'Verdana', 'Trebuchet MS', 'Impact', 'Tahoma', 'Courier New'];

/** Completa un tema guardado (quizás de una versión vieja, con campos de menos) con los valores por defecto. */
export function fullTheme(t: Partial<Theme> & { id: string; name: string }): Theme {
  const x = (t.text ?? {}) as Partial<ThemeText>;
  return {
    id: t.id, name: t.name, bg: t.bg,
    text: {
      ...DEFAULT_TEXT, ...x,
      shadow: { ...DEFAULT_TEXT.shadow, ...(x.shadow ?? {}) },
      outline: { ...DEFAULT_TEXT.outline, ...(x.outline ?? {}) },
      band: { ...DEFAULT_TEXT.band, ...(x.band ?? {}) },
      margin: { ...DEFAULT_TEXT.margin, ...(x.margin ?? {}) },
    },
    footer: { ...DEFAULT_FOOTER, ...(t.footer ?? {}) },
  };
}

export function newTheme(name: string, base?: Theme): Theme {
  const id = 'th' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  return base ? { ...structuredClone(base), id, name } : fullTheme({ id, name });
}

export const kindKey = (k: LiveItemKind): keyof ThemeDefaults => (k === 'song' ? 'song' : k === 'bible' ? 'bible' : 'text');

/**
 * Qué tema usar para un ítem: el propio (canción con tema elegido) o el por defecto de su tipo.
 * Devuelve undefined si no hay ninguno: se dibuja como siempre (ajustes de exhibición).
 */
/**
 * Tema para proyectar: el tema GENERAL (si se eligió "usar para tudo") gana sobre todo; si no, el propio de la canción/ítem
 * y, si no tiene, el predeterminado de su tipo.
 */
export function pickTheme(themes: Theme[] | undefined, defaults: ThemeDefaults | undefined, kind: LiveItemKind, ownId?: string, generalId?: string | null): Theme | undefined {
  const list = themes ?? [];
  const general = generalId && (kind === 'song' || kind === 'bible' || kind === 'text') ? list.find(x => x.id === generalId) : undefined;
  if (general) return fullTheme(general);
  const id = ownId ?? defaults?.[kindKey(kind)];
  const t = id ? list.find(x => x.id === id) : undefined;
  return t ? fullTheme(t) : undefined;
}

/** CSS de la sombra y el contorno del texto. */
export function textShadowCss(t: ThemeText): string {
  const parts: string[] = [];
  if (t.outline.on && t.outline.width > 0) {
    const w = t.outline.width, c = t.outline.color;
    // Contorno con 8 sombras duras (anda en todos los navegadores, también viejos).
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) parts.push(`${dx * w}px ${dy * w}px 0 ${c}`);
  }
  if (t.shadow.on) parts.push(`${t.shadow.x}px ${t.shadow.y}px ${t.shadow.blur}px ${t.shadow.color}`);
  return parts.length ? parts.join(', ') : 'none';
}

export function hexToRgba(hex: string, a: number): string {
  const m = hex.replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return `rgba(0,0,0,${a})`;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
}

/** Marca (o desmarca) un tema como el por defecto de un tipo. Devuelve un objeto nuevo. */
export function setThemeDefault(defaults: ThemeDefaults | undefined, kind: keyof ThemeDefaults, id: string, on: boolean): ThemeDefaults {
  const next: ThemeDefaults = { ...(defaults ?? {}) };
  if (on) next[kind] = id;
  else if (next[kind] === id) delete next[kind];
  return next;
}

/** Quita un tema borrado de los por defecto. */
export function dropThemeFromDefaults(defaults: ThemeDefaults | undefined, id: string): ThemeDefaults {
  const next: ThemeDefaults = {};
  for (const k of ['song', 'bible', 'text'] as const) if (defaults?.[k] && defaults[k] !== id) next[k] = defaults[k];
  return next;
}

/** Tema inicial a partir del estilo actual de los ajustes (fuente y mayúsculas). */
export function themeFromSettings(name: string, s: { fontFamily?: string; uppercase?: boolean } | undefined): Theme {
  const t = newTheme(name);
  if (s?.fontFamily) t.text.font = s.fontFamily;
  if (s?.uppercase) t.text.uppercase = true;
  return t;
}

/** Nombre único tipo "Tema 2" / "Copia de X 2" que no choque con los existentes. */
export function uniqueThemeName(base: string, themes: Theme[]): string {
  const names = new Set(themes.map(t => t.name));
  if (!names.has(base)) return base;
  let i = 2;
  while (names.has(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}
