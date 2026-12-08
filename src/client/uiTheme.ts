// Color de la interfaz del operador (como "Cor (Layout)" de Holyrics): cada uno elige el suyo y lo cambia cuando quiera.
// Los grises de los estilos son variables (--k-xxxxxx, ver scripts/ui-colors.mjs) y las del :root (--bg, --panel…):
// cada tema los transforma (Blanco los invierte; los de color los tiñen). "Azul" es el de siempre, sin cambios.
// Se guarda en el navegador y en los ajustes del perfil (settings.uiTheme).
import { tr } from './i18n';
import { UI_GREYS } from './uiColors';

type Hsl = [number, number, number];
export interface UiTheme { id: string; name: string; swatch: [string, string, string]; light?: boolean; accent?: string; map?: (c: Hsl) => Hsl }

/** Variables de :root que son colores de la interfaz (sus valores de siempre). */
const ROOT: Record<string, string> = {
  '--bg': '#0b0f19', '--panel': '#121828', '--panel-2': '#182033', '--raise': '#1e2740', '--line': '#263049', '--line-2': '#33405f',
  '--text': '#e8ebf3', '--muted': '#8d97ad', '--dim': '#5f6a83',
};

function hexToHsl(hex: string): Hsl {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToHex([h, s, l]: Hsl): string {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map(v => Math.round(Math.min(1, Math.max(0, v + m)) * 255).toString(16).padStart(2, '0')).join('');
}

/** Tiñe con un tono: los fondos oscuros con más color, los textos claros apenas. */
const tint = (hue: number, amount = 0.28) => ([, , l]: Hsl): Hsl => [hue, l < 0.5 ? amount : 0.12, l];

export const UI_THEMES: UiTheme[] = [
  { id: 'azul', name: tr('Azul (padrão)', 'Azul (predeterminado)'), swatch: ['#0b0f19', '#1e2740', '#008dd0'] },
  {
    id: 'branco', name: tr('Branco', 'Blanco'), light: true, accent: '#0a6fd6', swatch: ['#f3f5f9', '#ffffff', '#0a6fd6'],
    // Claro: lo oscuro pasa a claro y el texto a oscuro, con poco color.
    map: ([h, s, l]) => [h, Math.min(s, 0.18), l < 0.5 ? 0.985 - l * 0.55 : Math.max(0.08, 1.02 - l)],
  },
  { id: 'cinza', name: tr('Cinza', 'Gris'), accent: '#3d8bfd', swatch: ['#121212', '#2a2a2a', '#3d8bfd'], map: ([h, , l]) => [h, 0.02, l] },
  { id: 'verde', name: tr('Verde', 'Verde'), accent: '#10b981', swatch: ['#0b1611', '#1c3128', '#10b981'], map: tint(155) },
  { id: 'vermelho', name: tr('Vermelho', 'Rojo'), accent: '#ef4444', swatch: ['#170c0d', '#33191b', '#ef4444'], map: tint(355, 0.3) },
  { id: 'roxo', name: tr('Roxo', 'Morado'), accent: '#8b5cf6', swatch: ['#120d1c', '#2a2040', '#8b5cf6'], map: tint(265) },
  { id: 'dourado', name: tr('Dourado', 'Dorado'), accent: '#e0a526', swatch: ['#15110a', '#2f2717', '#e0a526'], map: tint(40, 0.3) },
];

const KEY = 'avivo.uiTheme';
const OLD: Record<string, string> = { grafite: 'cinza' };

export function applyUiTheme(id: string | undefined | null) {
  const th = UI_THEMES.find(t => t.id === (OLD[id ?? ''] ?? id)) ?? UI_THEMES[0];
  const root = document.documentElement;
  const set = (k: string, v: string | null) => (v ? root.style.setProperty(k, v) : root.style.removeProperty(k));
  for (const g of UI_GREYS) set(`--k-${g.slice(1)}`, th.map ? hslToHex(th.map(hexToHsl(g))) : null);
  for (const [k, v] of Object.entries(ROOT)) set(k, th.map ? hslToHex(th.map(hexToHsl(v))) : null);
  set('--blue', th.accent ?? null);
  set('--preview', th.accent ?? null);
  root.style.colorScheme = th.light ? 'light' : 'dark';
  root.dataset.ui = th.id;
  try { localStorage.setItem(KEY, th.id); } catch { /* sin almacenamiento */ }
}

/** Al abrir: el color guardado en este navegador (antes de que lleguen los ajustes, para que no parpadee). */
export function initUiTheme() {
  try { applyUiTheme(localStorage.getItem(KEY)); } catch { /* nada */ }
}

export const currentUiTheme = (): string => { try { const v = localStorage.getItem(KEY) ?? 'azul'; return OLD[v] ?? v; } catch { return 'azul'; } };
