import { describe, it, expect } from 'vitest';
import { runMacro, matchMidi, parseMidi, parseMidiEvent, type Macro } from '../src/shared/macros';
import type { Command } from '../src/shared/types';

describe('runMacro', () => {
  it('ejecuta pasos en orden y espera los wait', async () => {
    const log: string[] = [];
    const m: Macro = {
      id: 'm', name: 'Inicio', steps: [
        { t: 'cmd', cmd: { t: 'background', bg: { type: 'generated', value: 'luz' } } },
        { t: 'wait', ms: 500 },
        { t: 'playlist', index: 2 },
        { t: 'cmd', cmd: { t: 'timer', action: 'start' } },
      ],
    };
    await runMacro(m, {
      send: (c: Command) => { log.push(`cmd:${c.t}`); },
      sleep: async (ms: number) => { log.push(`wait:${ms}`); },
      playlist: async (i: number) => { log.push(`pl:${i}`); },
    });
    expect(log).toEqual(['cmd:background', 'wait:500', 'pl:2', 'cmd:timer']);
  });

  it('un paso que falla no detiene los siguientes', async () => {
    const log: string[] = [];
    await runMacro({ id: 'x', name: 'x', steps: [{ t: 'playlist', index: 9 }, { t: 'cmd', cmd: { t: 'next' } }] }, {
      send: c => { log.push(c.t); }, sleep: async () => {}, playlist: async () => { throw new Error('no existe'); },
    });
    expect(log).toEqual(['next']);
  });
});

describe('MIDI', () => {
  it('parsea note on y CC; ignora note off', () => {
    expect(parseMidi([0x90, 60, 100])).toEqual({ type: 'note', channel: 1, number: 60 });
    expect(parseMidi([0x91, 60, 0])).toBeNull();
    expect(parseMidi([0x80, 60, 64])).toBeNull();
    expect(parseMidi([0xb2, 7, 127])).toEqual({ type: 'cc', channel: 3, number: 7 });
    expect(parseMidi([0xb2, 7, 0])).toBeNull();
  });
  it('matchMidi compara tipo, canal y número', () => {
    const a = { type: 'note' as const, channel: 1, number: 60 };
    expect(matchMidi(a, { ...a })).toBe(true);
    expect(matchMidi(a, { ...a, channel: 2 })).toBe(false);
    expect(matchMidi(undefined, a)).toBe(false);
  });
});

describe('parseMidiEvent', () => {
  it('parseMidiEvent: on/off de notas y CC', () => {
    expect(parseMidiEvent([0x90, 60, 100])).toEqual({ trig: { type: 'note', channel: 1, number: 60 }, on: true });
    expect(parseMidiEvent([0x90, 60, 0])?.on).toBe(false);
    expect(parseMidiEvent([0x81, 60, 64])).toEqual({ trig: { type: 'note', channel: 2, number: 60 }, on: false });
    expect(parseMidiEvent([0xb0, 7, 127])?.on).toBe(true);
    expect(parseMidiEvent([0xb0, 7, 0])).toEqual({ trig: { type: 'cc', channel: 1, number: 7 }, on: false });
    expect(parseMidiEvent([0xe0, 0, 64])).toBeNull();
  });
});
