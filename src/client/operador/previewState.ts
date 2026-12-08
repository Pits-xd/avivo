import { useMemo } from 'react';
import { initialState } from '../../shared/live';
import { kindKey, pickTheme } from '../../shared/theme';
import type { LiveState } from '../../shared/types';
import { sameItem, useOp } from './ctx';

/**
 * Cómo se va a ver lo seleccionado (azul) al proyectarlo: el mismo tema y fondo que pondría goLive.
 * null si no hay selección o si lo seleccionado ya es lo que está al aire.
 */
export function usePreviewState(): LiveState | null {
  const op = useOp();
  const pv = op.preview;
  const live = op.live.state;
  const same = !!pv.item && sameItem(pv.item, live.item) && pv.index === live.index;
  const show = !!pv.item && pv.index >= 0 && !same;
  return useMemo<LiveState | null>(() => {
    const item = pv.item;
    if (!show || !item) return null;
    const media = item.kind === 'image' || item.kind === 'video' || item.kind === 'presentation';
    const song = item.kind === 'song' ? op.songs.find(x => x.id === item.refId) : undefined;
    const theme = media ? undefined : pickTheme(op.settings.themes, op.settings.themeDefaults, item.kind, song?.themeId ?? item.themeId ?? item.theme?.id, op.settings.themeGeneral as string | undefined);
    const kb = media || item.kind === 'announcement' ? undefined : (op.settings.kindBg ?? {})[kindKey(item.kind)];
    const cue = item.slides.slice(0, pv.index + 1).reverse().find(x => x.bg)?.bg;
    const background = cue ?? song?.bg ?? theme?.bg ?? kb ?? live.background;
    return { ...initialState(), item: theme ? { ...item, theme } : item, index: pv.index, background };
  }, [show, pv.item, pv.index, op.songs, op.settings.themes, op.settings.themeDefaults, op.settings.themeGeneral, op.settings.kindBg, live.background]);
}
