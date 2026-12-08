import type { ObsCmd, ObsState, PtzCamera, PtzMotion } from './obsBridge';
import { matchMidi, type MidiTrigger } from './macros';

export const CAM_ACTIONS = ['camUp', 'camDown', 'camLeft', 'camRight', 'zoomIn', 'zoomOut', 'focusNear', 'focusFar', 'focusAuto', 'focusManual',
  'camPrev', 'camNext', 'precision', 'pos1', 'pos2', 'pos3', 'pos4', 'pos5', 'pos6', 'pos7', 'pos8'] as const;
export type CamAction = typeof CAM_ACTIONS[number];

export const CAM_MOVE_SPEED = 12, CAM_ZOOM_SPEED = 4, CAM_FOCUS_SPEED = 3;

/** hold: repetir mientras se mantiene; release: soltar (ptzStop); once: un solo comando al apretar. */
export type CamStep = { kind: 'hold'; cmd: PtzMotion } | { kind: 'release' } | { kind: 'once'; cmd: ObsCmd };

/** La cámara activa del plugin si existe; si no, la primera; si no, null. */
export function activeCamera(obs: ObsState | null): PtzCamera | null {
  const p = obs?.ptz;
  if (!p || p.cameras.length === 0) return null;
  return p.cameras.find(c => c.id === p.active) ?? p.cameras[0];
}

/** Acciones que se sostienen (repiten mientras la tecla está abajo). */
const HOLD_ACTIONS: readonly CamAction[] = ['camUp', 'camDown', 'camLeft', 'camRight', 'zoomIn', 'zoomOut', 'focusNear', 'focusFar'];

export function camStep(action: CamAction, on: boolean, obs: ObsState | null): CamStep | null {
  // Soltar nunca depende del estado de OBS: si se perdiera, el movimiento se repetiría para siempre.
  if (!on) return HOLD_ACTIONS.includes(action) ? { kind: 'release' } : null;
  const cam = activeCamera(obs);
  if (!cam) return null;
  const camera = cam.id;
  const hold = (cmd: PtzMotion): CamStep => (on ? { kind: 'hold', cmd } : { kind: 'release' });
  const once = (cmd: ObsCmd): CamStep | null => (on ? { kind: 'once', cmd } : null);
  switch (action) {
    case 'camUp': return hold({ t: 'ptzMove', camera, pan: 0, tilt: 1, speed: CAM_MOVE_SPEED });
    case 'camDown': return hold({ t: 'ptzMove', camera, pan: 0, tilt: -1, speed: CAM_MOVE_SPEED });
    case 'camLeft': return hold({ t: 'ptzMove', camera, pan: -1, tilt: 0, speed: CAM_MOVE_SPEED });
    case 'camRight': return hold({ t: 'ptzMove', camera, pan: 1, tilt: 0, speed: CAM_MOVE_SPEED });
    case 'zoomIn': return hold({ t: 'ptzZoom', camera, dir: 1, speed: CAM_ZOOM_SPEED });
    case 'zoomOut': return hold({ t: 'ptzZoom', camera, dir: -1, speed: CAM_ZOOM_SPEED });
    case 'focusNear': return hold({ t: 'ptzFocus', camera, dir: -1, speed: CAM_FOCUS_SPEED });
    case 'focusFar': return hold({ t: 'ptzFocus', camera, dir: 1, speed: CAM_FOCUS_SPEED });
    case 'focusAuto': return once({ t: 'ptzFocusMode', camera, mode: 'auto' });
    case 'focusManual': return once({ t: 'ptzFocusMode', camera, mode: 'manual' });
    case 'camPrev': return once({ t: 'ptzSelect', step: -1 });
    case 'camNext': return once({ t: 'ptzSelect', step: 1 });
    case 'precision': return once({ t: 'ptzPrecision' });
    default: {
      const preset = cam.presets[Number(action.slice(3)) - 1];
      return preset ? once({ t: 'ptzPreset', camera, preset: preset.id }) : null;
    }
  }
}

/** Busca qué acción de cámara (clave `cam.<accion>` de settings.midiActions) tiene ese disparador. */
export function camActionFor(map: Partial<Record<string, MidiTrigger>> | undefined, trig: MidiTrigger): CamAction | null {
  if (!map) return null;
  return CAM_ACTIONS.find(a => matchMidi(map[`cam.${a}`], trig)) ?? null;
}
