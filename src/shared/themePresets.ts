// Temas listos: combinaciones de letra, entrada animada, palabra destacada y fondo, hechas por Avivo.
// Se agregan a settings.themes con ids fijos (pronto-*): agregarlos dos veces no los repite.
// La palabra destacada se marca en la letra con asteriscos: *Santo*.
import { fullTheme, DEFAULT_TEXT, type Theme, type ThemeText } from './theme';
import type { Background } from './types';

const est = (look: string, pal: string): Background => ({ type: 'generated', value: `est:${look}`, params: { look, pal, fin: 'limpio' } });
const color = (hex: string): Background => ({ type: 'color', value: hex });
const noShadow = { ...DEFAULT_TEXT.shadow, on: false };

interface Preset { id: string; pt: string; es: string; text: Partial<ThemeText>; bg: Background }

export const PRESETS: Preset[] = [
  { id: 'pronto-adoracao', pt: 'Adoração', es: 'Adoración', bg: est('malla', 'lirio'),
    text: { font: 'Montserrat', weight: 300, color: '#f2f4ff', enter: { id: 'fadeup', by: 'word', speed: 1 }, kw: { style: 'serif', color: '#ffd77a', font: 'Cormorant Garamond' } } },
  { id: 'pronto-celebracao', pt: 'Celebração', es: 'Celebración', bg: est('plasma', 'fuego'),
    text: { font: 'Anton', weight: 400, uppercase: true, lineHeight: 1.08, enter: { id: 'pop', by: 'word', speed: 1 }, kw: { style: 'block', color: '#fdd835' } } },
  { id: 'pronto-palavra', pt: 'Palavra por palavra', es: 'Palabra por palabra', bg: color('#0d0d0d'),
    text: { font: 'Bebas Neue', weight: 400, uppercase: true, maxSize: 420, lineHeight: 0.9, shadow: noShadow, kinetic: { beatMs: 700, split: true } } },
  { id: 'pronto-ceia', pt: 'Santa Ceia', es: 'Santa Cena', bg: est('halo', 'vino'),
    text: { font: 'Playfair Display', weight: 500, italic: true, color: '#fbeee8', lineHeight: 1.3, enter: { id: 'blur', by: 'char', speed: 1 }, kw: { style: 'color', color: '#e9c08a' } } },
  { id: 'pronto-jovens', pt: 'Jovens', es: 'Jóvenes', bg: est('planos-laser', 'fuego'),
    text: { font: 'Archivo Black', weight: 400, uppercase: true, color: '#07040f', lineHeight: 1.1, shadow: noShadow,
      outline: { on: true, color: '#8ff4ff', width: 3 }, enter: { id: 'slide', by: 'word', speed: 1 }, kw: { style: 'glow', color: '#ff2bd6' } } },
  { id: 'pronto-classico', pt: 'Clássico', es: 'Clásico', bg: est('cielo-abierto', 'avivo'),
    text: { enter: { id: 'fade', by: 'line', speed: 1 }, kw: { style: 'color', color: '#ffd77a' } } },
  { id: 'pronto-manuscrito', pt: 'Manuscrito', es: 'Manuscrito', bg: color('#efe3cf'),
    text: { font: 'Montserrat', weight: 500, color: '#2b2118', shadow: noShadow, enter: { id: 'type', by: 'char', speed: 1 }, kw: { style: 'script', color: '#b5432a', font: 'Caveat' } } },
  { id: 'pronto-poster', pt: 'Pôster', es: 'Póster', bg: color('#efe7d6'),
    text: { font: 'Oswald', weight: 600, uppercase: true, color: '#151515', align: 'left', lineHeight: 0.98, shadow: noShadow,
      enter: { id: 'zoom', by: 'line', speed: 1 }, kw: { style: 'color', color: '#c4372b' } } },
];

/** Los temas listos, en el idioma pedido. */
export function presetThemes(lang: 'pt' | 'es'): Theme[] {
  return PRESETS.map(p => ({ ...fullTheme({ id: p.id, name: lang === 'es' ? p.es : p.pt, text: { ...DEFAULT_TEXT, ...p.text } }), bg: p.bg, scope: 'song' }));
}

/** Agrega a la lista los temas listos que falten (no toca los que ya están, aunque se hayan editado). */
export function addPresets(themes: Theme[], lang: 'pt' | 'es'): { themes: Theme[]; added: number } {
  const have = new Set(themes.map(t => t.id));
  const add = presetThemes(lang).filter(t => !have.has(t.id));
  return { themes: [...themes, ...add], added: add.length };
}
