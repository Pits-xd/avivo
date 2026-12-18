import { mediaPosMs } from '../../shared/media';
import type { MediaState } from '../../shared/types';

/** Sonando solo se salta si va muy desfasado (cada salto recarga y traba); en pausa se acomoda más fino. */
const JUMP_S = 1.5;
const PAUSED_S = 0.25;
/** Después de un salto se espera antes de otro: con internet lento, saltar mientras carga lo trababa sin fin. */
const SEEK_GAP_MS = 3000;

/**
 * Espejo de la música (el telão sin sonido y el audio en el panel): la boca tiene que ir con el sonido, así que
 * se corrige desde 0,3 s y el salto cae un poco adelante (YouTube tarda en volver a sonar después de saltar).
 */
const TIGHT_S = 0.3;
const SEEK_LEAD_S = 0.25;

/** Qué hacerle al reproductor de YouTube para que siga al estado del reproductor de Avivo. */
export function ytSyncPlan(m: MediaState, now: number, playerS: number, playerPlaying: boolean,
  o: { buffering?: boolean; lastSeekAt?: number; tight?: boolean } = {}): { seekS?: number; play?: boolean; pause?: boolean } {
  const target = mediaPosMs(m, now) / 1000;
  const gap = Math.abs(playerS - target);
  const canSeek = !o.buffering && (o.lastSeekAt == null || now - o.lastSeekAt >= SEEK_GAP_MS);
  if (m.playing) {
    if (gap > (o.tight ? TIGHT_S : JUMP_S)) return canSeek ? { seekS: o.tight ? target + SEEK_LEAD_S : target } : {};
    return playerPlaying ? {} : { play: true };
  }
  if (playerPlaying) return { pause: true };
  return gap > PAUSED_S && canSeek ? { seekS: target } : {};
}
