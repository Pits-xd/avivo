import { useEffect, useRef, useState } from 'react';
import { parseMidiEvent, type MidiEvent } from '../../shared/macros';

export type MidiStatus = 'unsupported' | 'denied' | 'ready';

/**
 * Escucha todas las entradas MIDI (Web MIDI). Llama onEvent con cada nota/CC, apretar (on) y soltar (off).
 * Si una entrada desaparece (desenchufada), llama onLost: lo que estaba apretado ya no va a soltarse.
 */
export function useMidi(onEvent: (e: MidiEvent) => void, onLost?: () => void) {
  const [status, setStatus] = useState<MidiStatus>('ready');
  const [devices, setDevices] = useState<string[]>([]);
  const cb = useRef(onEvent);
  cb.current = onEvent;
  const lost = useRef(onLost);
  lost.current = onLost;

  useEffect(() => {
    const nav = navigator as Navigator & { requestMIDIAccess?: () => Promise<MIDIAccess> };
    if (!nav.requestMIDIAccess) { setStatus('unsupported'); return; }
    let access: MIDIAccess | null = null;
    let count = 0;
    const bind = () => {
      if (!access) return;
      const names: string[] = [];
      access.inputs.forEach(input => {
        if (input.state === 'disconnected') return;
        names.push(input.name ?? 'MIDI');
        input.onmidimessage = e => { const m = e.data && parseMidiEvent(e.data); if (m) cb.current(m); };
      });
      if (names.length < count) lost.current?.();
      count = names.length;
      setDevices(names);
    };
    nav.requestMIDIAccess().then(a => { access = a; a.onstatechange = bind; bind(); setStatus('ready'); }).catch(() => setStatus('denied'));
    return () => { access?.inputs.forEach(i => { i.onmidimessage = null; }); };
  }, []);

  return { status, devices };
}
