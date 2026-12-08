import type { Command } from './types';

export interface MidiTrigger { type: 'note' | 'cc'; channel: number; number: number }
export type MacroStep = { t: 'cmd'; cmd: Command } | { t: 'playlist'; index: number } | { t: 'wait'; ms: number };
export interface Macro { id: string; name: string; hotkey?: string; midi?: MidiTrigger; steps: MacroStep[] }

export interface MacroEnv {
  send(c: Command): void;
  sleep(ms: number): Promise<void>;
  playlist?(index: number): Promise<void>;
}

/** Ejecuta los pasos en orden. Un paso que falla se registra y se sigue con el próximo (en vivo no se corta la macro). */
export async function runMacro(m: Macro, env: MacroEnv): Promise<void> {
  for (const s of m.steps) {
    try {
      if (s.t === 'cmd') env.send(s.cmd);
      else if (s.t === 'wait') await env.sleep(s.ms);
      else if (s.t === 'playlist') await env.playlist?.(s.index);
    } catch (e) {
      console.warn(`[macro ${m.name}] paso falló`, e);
    }
  }
}

/** Mensaje MIDI crudo → disparador. Solo note on (vel > 0) y CC (valor > 0). Canales 1–16. */
export function parseMidi(data: ArrayLike<number>): MidiTrigger | null {
  const status = data[0] & 0xf0, channel = (data[0] & 0x0f) + 1;
  if (status === 0x90 && data[2] > 0) return { type: 'note', channel, number: data[1] };
  if (status === 0xb0 && data[2] > 0) return { type: 'cc', channel, number: data[1] };
  return null;
}

export interface MidiEvent { trig: MidiTrigger; on: boolean }

/** Como parseMidi pero también devuelve el soltar: note off / vel 0 / CC 0 → on=false. */
export function parseMidiEvent(data: ArrayLike<number>): MidiEvent | null {
  const status = data[0] & 0xf0, channel = (data[0] & 0x0f) + 1;
  if (status === 0x90 || status === 0x80) return { trig: { type: 'note', channel, number: data[1] }, on: status === 0x90 && data[2] > 0 };
  if (status === 0xb0) return { trig: { type: 'cc', channel, number: data[1] }, on: data[2] > 0 };
  return null;
}

export function matchMidi(a: MidiTrigger | undefined | null, b: MidiTrigger): boolean {
  return !!a && a.type === b.type && a.channel === b.channel && a.number === b.number;
}

export const midiLabel = (m?: MidiTrigger) => (m ? `${m.type === 'note' ? 'Nota' : 'CC'} ${m.number} · canal ${m.channel}` : '—');
