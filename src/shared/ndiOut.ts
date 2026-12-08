// Ajustes propios de cada salida NDI fija (Proyector, Escenario, Texto alfa, Live stream): tema y fondo.
// Solo valen en la ventana NDI (?ndi=1): el telão, OBS por navegador y los links no cambian.
import type { LiveState } from './types';
import type { Theme } from './theme';
import { applyCustom } from './links';

export type NdiKind = 'proyector' | 'escenario' | 'obs' | 'livestream';
export interface NdiOut { themeId?: string; noBg?: boolean; band?: boolean; layout?: 'lower' | 'center' }

export function ndiOutOf(settings: { ndiOut?: unknown } | null | undefined, kind: NdiKind): NdiOut {
  const o = (settings?.ndiOut as Record<string, NdiOut> | undefined)?.[kind];
  return o && typeof o === 'object' ? o : {};
}

/** Aplica el tema propio y "sin fondo" de la salida NDI al estado que dibuja. */
export function applyNdiOut(s: LiveState, o: NdiOut, themes: Theme[] | undefined): LiveState {
  const th = o.themeId ? (themes ?? []).find(t => t.id === o.themeId) ?? null : null;
  if (th) s = applyCustom(s, { theme: o.noBg ? { ...th, bg: undefined } : th, bg: o.noBg ? 'transparent' : 'black' });
  if (o.noBg && (s.item?.kind === 'song' || s.item?.kind === 'bible' || s.item?.kind === 'text')) s = { ...s, background: { type: 'none', value: '' } };
  return s;
}
