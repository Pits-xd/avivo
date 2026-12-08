import { useEffect, useMemo } from 'react';
import { streamView } from '../../shared/live';
import { linkState } from '../../shared/links';
import { useLive } from '../ws';
import { Stage1080 } from './Stage1080';
import { Screen } from './Screen';
import { useDisplaySettings, useSharedSettings } from './useSettings';
import { ndiOutOf, applyNdiOut } from '../../shared/ndiOut';
import type { ObsLyrics } from '../../shared/types';

/**
 * Para OBS (Fuente de navegador 1920×1080): ?bg=transparent|green  ?layout=lower|center
 * Sigue la transmisión (con sync es igual al proyector); ?channel=projector para seguir siempre al proyector.
 */
export function Obs({ only }: { only?: 'letras' } = {}) {
  const { state: raw } = useLive('obs');
  const q = new URLSearchParams(location.search);
  const toProjector = q.get('channel') === 'projector' || q.get('canal') === 'proyector';
  // Solo texto: las fotos y los videos no salen aquí (?media=1 para que sí salgan).
  const withMedia = q.get('media') === '1';
  // En la ventana NDI (?ndi=1) valen los ajustes de la salida "Texto (alfa)": tema, franja y posición.
  const ndi = q.get('ndi') === '1';
  const settings = useSharedSettings();
  const out = ndi ? ndiOutOf(settings, 'obs') : {};
  const state = useMemo(() => {
    let s = toProjector ? raw : streamView(raw);
    s = withMedia ? s : linkState('text', s);
    return ndi ? applyNdiOut(s, out, settings?.themes) : s;
  }, [raw, toProjector, withMedia, ndi, JSON.stringify(out), settings?.themes]); // eslint-disable-line react-hooks/exhaustive-deps
  const textStyle = useDisplaySettings();
  // Estilo propio de las letras en OBS (ventana Rótulos → "Letras no OBS"). La salida NDI no lo usa ni muestra rótulos:
  // tiene sus propios ajustes (Ventanas → Salidas NDI).
  const ly = settings?.obsLyrics as ObsLyrics | undefined;
  const p = new URLSearchParams(location.search);
  const bg = p.get('bg') === 'green' ? 'green' : 'transparent';
  // Con tema propio el texto va donde dice el tema (centro); si no, abajo o al centro según la salida.
  const layout = out.themeId ? 'center' : out.layout ?? (p.get('layout') === 'center' ? 'center' : 'lower');
  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.documentElement.style.colorScheme = 'light'; // si no, el lienzo sale oscuro (la app es color-scheme dark)
    document.body.style.background = bg === 'green' ? '#00b140' : 'transparent';
  }, [bg]);
  return (
    <Stage1080 style={{ width: '100vw', height: '100vh' }}>
      <Screen state={state} opts={{ variant: 'obs', obsBg: bg, obsLayout: layout, obsBand: out.band, textStyle, obsLyrics: ndi || out.themeId ? undefined : ly, lowerThird: !ndi && only !== 'letras', ltSide: true }} />
    </Stage1080>
  );
}

/** Solo las letras (y la Biblia), sin rótulo: para tener el rótulo en otra fuente de OBS (/rotulo). */
export function Letras() {
  return <Obs only="letras" />;
}
