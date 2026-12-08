import type { ObsCmd, ObsState, PtzMotion } from '../../shared/obsBridge';
import { camStep, type CamAction } from '../../shared/ptzMidi';

export type { PtzMotion } from '../../shared/obsBridge';

/**
 * El plugin de OBS para la cámara sola si no recibe nada en ~1 s (seguridad).
 * Mientras se mantiene un botón, el movimiento se repite cada 400 ms.
 */
export const PTZ_REPEAT_MS = 400;

export interface PtzHold {
  /**
   * Manda el movimiento ya y lo repite hasta release(). Un press nuevo reemplaza al anterior;
   * si el anterior era de otra cámara, primero le manda ptzStop. `owner` marca quién sostiene.
   */
  press(cmd: PtzMotion, owner?: string): void;
  /**
   * Si había algo apretado: deja de repetir y manda ptzStop. Si no, no hace nada.
   * Con `owner`, solo suelta si ese mismo dueño es el que sostiene.
   */
  release(owner?: string): void;
}

export function createPtzHold(send: (cmd: ObsCmd) => void, repeatMs = PTZ_REPEAT_MS): PtzHold {
  let timer: ReturnType<typeof setInterval> | null = null;
  let camera: number | null = null;
  let holder: string | undefined;
  const clear = () => { if (timer !== null) clearInterval(timer); timer = null; };
  return {
    press(cmd, owner) {
      clear();
      if (camera !== null && camera !== cmd.camera) send({ t: 'ptzStop', camera });
      camera = cmd.camera;
      holder = owner;
      send(cmd);
      timer = setInterval(() => send(cmd), repeatMs);
    },
    release(owner) {
      if (owner !== undefined && owner !== holder) return;
      clear();
      holder = undefined;
      if (camera === null) return;
      const cam = camera;
      camera = null;
      send({ t: 'ptzStop', camera: cam });
    },
  };
}

/**
 * Una tecla MIDI de cámara (apretar o soltar). Soltar suelta solo lo que esa tecla empezó;
 * cambiar de cámara termina antes cualquier movimiento sostenido.
 */
export function runCamMidi(action: CamAction, on: boolean, obs: ObsState | null, hold: PtzHold, send: (cmd: ObsCmd) => void): void {
  const step = camStep(action, on, obs);
  if (!step) return;
  if (step.kind === 'hold') return hold.press(step.cmd, action);
  if (step.kind === 'release') return hold.release(action);
  if (step.cmd.t === 'ptzSelect') hold.release();
  send(step.cmd);
}
