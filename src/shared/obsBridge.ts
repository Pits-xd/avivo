import type { LiveState } from './types';

export type OnAirKind = 'song' | 'bible' | 'text' | 'media' | 'logo' | 'black' | 'none' | 'countdown';

export interface PtzCamera { id: number; name: string; presets: { id: number; name: string }[] }

/** Destino RTMP extra de Avivo Connect (pieza Transmisión). Nunca trae servidor ni clave. */
export interface ObsDestination {
  id: string;
  name: string;
  platform: string;
  state: 'off' | 'connecting' | 'live' | 'reconnecting' | 'error';
  attempt: number;
  error: string;
}

export interface ObsState {
  scenes: string[];
  current: string;
  preview: string | null;
  studioMode: boolean;
  streaming: boolean;
  recording: boolean;
  streamTimeMs: number;
  recordTimeMs: number;
  ptz?: { cameras: PtzCamera[]; active?: number; precision?: boolean };
  destinations?: ObsDestination[];
}

export interface ObsInfo {
  connected: boolean;
  plugin?: string;
  obs?: string;
  caps: string[];
  state: ObsState | null;
  /** settings.obsAuto.on: el dock de OBS y el Operador muestran el mismo interruptor. */
  autoOn: boolean;
  /** Cuántos OBS hay conectados. Lo demás de aquí es del principal, el único que recibe las órdenes. */
  count?: number;
  /** El principal está en la PC de Avivo. */
  local?: boolean;
}

export type ObsCmd =
  | { t: 'scene'; name: string }
  | { t: 'stream'; on: boolean; confirm?: boolean }
  | { t: 'record'; on: boolean }
  | { t: 'source'; scene: string; source: string; visible: boolean }
  | { t: 'setupAvivoSources' }
  | { t: 'ptzPreset'; camera: number; preset: number }
  | { t: 'ptzMove'; camera: number; pan: -1 | 0 | 1; tilt: -1 | 0 | 1; speed: number; tiltSpeed?: number }
  | { t: 'ptzZoom'; camera: number; dir: -1 | 0 | 1; speed: number }
  | { t: 'ptzStop'; camera: number }
  | { t: 'ptzFocus'; camera: number; dir: -1 | 0 | 1; speed: number }
  | { t: 'ptzFocusMode'; camera: number; mode: 'auto' | 'manual' }
  | { t: 'ptzSelect'; camera?: number; step?: -1 | 1 }
  | { t: 'ptzPrecision'; on?: boolean };

/** Comandos de cámara que se repiten mientras se mantiene un botón o una tecla. */
export type PtzMotion = Extract<ObsCmd, { t: 'ptzMove' } | { t: 'ptzZoom' } | { t: 'ptzFocus' }>;

export interface ObsAutoRule { scene?: string; ptz?: { camera: number; preset: number } }
export interface ObsAutoSettings { on: boolean; delayMs: number; rules: Partial<Record<OnAirKind, ObsAutoRule>> }

export const DEFAULT_OBS_AUTO: ObsAutoSettings = { on: false, delayMs: 800, rules: {} };

/** Qué hay al aire, para elegir escena/cámara. El video base, rótulos y mensajes no cuentan. */
export function classifyOnAir(s: LiveState): OnAirKind {
  if (s.timer?.onScreen) return 'countdown';
  if (s.mode === 'black') return 'black';
  if (s.mode === 'logo') return 'logo';
  if (s.mode === 'clear') return 'none';
  if (s.item) {
    switch (s.item.kind) {
      case 'song': return 'song';
      case 'bible': return 'bible';
      case 'announcement': case 'text': case 'presentation': return 'text';
      case 'video': case 'image': return 'media';
    }
  }
  if (!s.item && s.announcements?.running && s.announcements.items.length > 0) return 'text';
  return 'none';
}

/** Comandos a mandar cuando cambia el tipo de contenido al aire: cámara primero, luego escena. */
export function planAuto(prev: OnAirKind | null, next: OnAirKind, cfg: ObsAutoSettings, obs: ObsState | null): ObsCmd[] {
  if (!cfg.on || !obs || prev === next) return [];
  const rule = cfg.rules[next];
  if (!rule) return [];
  const out: ObsCmd[] = [];
  if (rule.ptz) out.push({ t: 'ptzPreset', camera: rule.ptz.camera, preset: rule.ptz.preset });
  if (rule.scene && rule.scene !== obs.current && obs.scenes.includes(rule.scene)) out.push({ t: 'scene', name: rule.scene });
  return out;
}

const str = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const dir = (v: unknown): boolean => v === -1 || v === 0 || v === 1;
const bool = (v: unknown): v is boolean => typeof v === 'boolean';

export function isObsCmd(x: unknown): x is ObsCmd {
  if (!x || typeof x !== 'object') return false;
  const c = x as Record<string, unknown>;
  switch (c.t) {
    case 'scene': return str(c.name);
    case 'stream': return bool(c.on) && (c.confirm === undefined || bool(c.confirm));
    case 'record': return bool(c.on);
    case 'source': return str(c.scene) && str(c.source) && bool(c.visible);
    case 'setupAvivoSources': return true;
    case 'ptzPreset': return num(c.camera) && num(c.preset);
    case 'ptzMove': return num(c.camera) && dir(c.pan) && dir(c.tilt) && num(c.speed) && (c.tiltSpeed === undefined || num(c.tiltSpeed));
    case 'ptzZoom': return num(c.camera) && dir(c.dir) && num(c.speed);
    case 'ptzStop': return num(c.camera);
    case 'ptzFocus': return num(c.camera) && dir(c.dir) && num(c.speed);
    case 'ptzFocusMode': return num(c.camera) && (c.mode === 'auto' || c.mode === 'manual');
    case 'ptzSelect': return (c.camera === undefined) !== (c.step === undefined)
      && (c.camera === undefined || num(c.camera)) && (c.step === undefined || c.step === 1 || c.step === -1);
    case 'ptzPrecision': return c.on === undefined || bool(c.on);
    default: return false;
  }
}
