import { pinFetch } from '../api';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useOp } from './ctx';
import { getObs } from '../ws';
import { useMidi } from './Midi';
import { matchMidi, runMacro, type Macro, type MidiTrigger } from '../../shared/macros';
import { camActionFor } from '../../shared/ptzMidi';
import { createPtzHold, runCamMidi, type PtzHold } from './ptzHold';
import { tr } from '../i18n';

type Learn = (m: MidiTrigger) => void;
interface Bus { run(m: Macro): void; runKey(key: string): boolean; learn(id: string, cb: Learn): void; learning: string | null; midi: ReturnType<typeof useMidi> }
const Ctx = createContext<Bus | null>(null);

/** Ejecuta macros (botón, F1–F12, MIDI) y acciones MIDI directas. */
export function MacroBusProvider({ children }: { children: ReactNode }) {
  const op = useOp();
  const [learning, setLearning] = useState<string | null>(null);
  const learnCb = useRef<Learn | null>(null);
  const opRef = useRef(op);
  opRef.current = op;

  const run = useCallback((m: Macro) => {
    const o = opRef.current;
    runMacro(m, {
      send: o.live.send,
      sleep: ms => new Promise(r => setTimeout(r, ms)),
      playlist: async i => {
        const e = o.playlist.items[i];
        if (!e) throw new Error(tr(`não há item ${i + 1} no culto`, `no hay ítem ${i + 1} en el culto`));
        const { resolveEntry } = await import('../resolve');
        const item = await resolveEntry(e, o.songs, o.settings.maxLines, pinFetch);
        if (item) { o.setPlIndex(i); o.setPreview({ item, index: 0 }); o.live.send({ t: 'show', item }); }
      },
    });
  }, []);

  const runKey = useCallback((key: string) => {
    const m = (opRef.current.settings.macros as Macro[] | undefined)?.find(x => x.hotkey === key);
    if (m) run(m);
    return !!m;
  }, [run]);

  // Un solo "sostener" para la cámara por MIDI: apretar repite el movimiento, soltar manda ptzStop.
  const holdRef = useRef<PtzHold | null>(null);
  if (!holdRef.current) holdRef.current = createPtzHold(c => { void opRef.current.sendObs(c); });
  const hold = holdRef.current;
  useEffect(() => () => hold.release(), [hold]);

  const midi = useMidi(({ trig, on }) => {
    // Aprender solo con el apretar; el soltar de esa misma tecla no hace nada.
    if (learnCb.current) {
      if (on) { learnCb.current(trig); learnCb.current = null; setLearning(null); }
      return;
    }
    const o = opRef.current;
    const direct = o.settings.midiActions ?? {};
    if (on) {
      const s = o.live.send;
      if (matchMidi(direct.next, trig)) return s({ t: 'next' });
      if (matchMidi(direct.prev, trig)) return s({ t: 'prev' });
      for (const k of ['black', 'logo', 'clear'] as const) {
        if (matchMidi(direct[k], trig)) return s({ t: 'mode', mode: o.live.state.mode === k ? 'normal' : k });
      }
      const m = (o.settings.macros as Macro[] | undefined)?.find(x => matchMidi(x.midi, trig));
      if (m) return run(m);
    }
    const a = camActionFor(direct, trig);
    if (!a) return;
    runCamMidi(a, on, getObs().state, hold, c => { void o.sendObs(c); });
  }, () => hold.release());

  /** id: `direct:<accion>`, `cam:<accion>` (se guarda en midiActions['cam.<accion>']) o el id de una macro. */
  const learn = useCallback((id: string, cb: Learn) => { learnCb.current = cb; setLearning(id); }, []);
  return <Ctx.Provider value={{ run, runKey, learn, learning, midi }}>{children}</Ctx.Provider>;
}

export function useMacroBus(): Bus {
  const c = useContext(Ctx);
  if (!c) throw new Error('useMacroBus fuera de MacroBusProvider');
  return c;
}
