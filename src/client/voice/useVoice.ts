// Voz en el panel de la Biblia: un solo botón que hace las dos cosas a la vez
// (Camilo prendía el micrófono esperando que detectara citas; dos modos confundían):
// - sigue la lectura y pasa el versículo en vivo solo (src/shared/bible/follow.ts);
// - oye las citas que dice el predicador (src/shared/bible/spoken.ts): con "Proyectar solo" la cita
//   completa va directo al vivo; si no, queda como tarjeta para que el operador la proyecte.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ReadingFollower } from '../../shared/bible/follow';
import { findSpokenRefs, type SpokenRef } from '../../shared/bible/spoken';
import type { Command, LiveState } from '../../shared/types';
import { api } from '../api';
import { VoiceEngine, type VoiceLang } from './engine';
import { listMics } from './devices';
import { resolveMic } from '../../shared/setup';
import { lang as platformLang, tr } from '../i18n';
import { pickVoiceLang } from './lang';

export type VoiceStatus = 'off' | 'loading' | 'on' | 'error';
export interface Suggestion { key: string; ref: SpokenRef; at: number; projected?: boolean }

const MIN_GAP_MS = 700;      // Lectura: nunca dos pasadas seguidas más rápido que esto
const SAME_REF_MS = 60_000;  // Predicación: la misma cita no se repite en este tiempo
const REFINE_MS = 12_000;    // "João três" seguido de "João três dezesseis": se reemplaza
const MAX_SUGGESTIONS = 4;
const CONTEXT_MS = 10_000;  // Predicación: frases que se juntan para encontrar una cita cortada
const STABLE_MS = 1_200;    // Proyectar solo: la cita tiene que quedarse igual este tiempo ("vinte" → "vinte e oito")
const AUTO_KEY = 'avivo.voz.auto';

const refKey = (r: SpokenRef) => `${r.book}:${r.chapter}:${r.from ?? ''}:${r.to ?? ''}`;

/** onProject: lo que hace el panel de la Biblia para mandar una cita al vivo (abre el capítulo y proyecta). */
/**
 * `_bibleLang` (idioma da versão da Bíblia) já não decide: o modelo de voz segue o idioma da plataforma
 * (i18n), ou `voiceLangOverride` (settings.voiceLang) se vier. A citação detectada serve em pt e es.
 */
export function useVoice(live: { state: LiveState; send: (c: Command) => void }, _bibleLang: string | undefined, version: string, onProject?: (ref: SpokenRef) => void, mic?: { id: string; label: string } | null, voiceLangOverride?: string | null) {
  const [micNote, setMicNote] = useState('');
  const micRef = useRef(mic);
  micRef.current = mic;
  const [status, setStatus] = useState<VoiceStatus>('off');
  const [error, setError] = useState('');
  const [heard, setHeard] = useState('');
  const [progress, setProgress] = useState(0);
  const [level, setLevel] = useState(0);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const engine = useRef<VoiceEngine | null>(null);
  const follower = useRef(new ReadingFollower());
  const lastAdvance = useRef(0);
  const liveRef = useRef(live);
  liveRef.current = live;
  const counts = useRef<number[][] | null>(null);
  const recent = useRef(new Map<string, number>());
  // Proyectar solo: cuando el predicador dice libro, capítulo y versículo, va directo al vivo.
  const [auto, setAutoState] = useState<boolean>(() => { try { return localStorage.getItem(AUTO_KEY) !== '0'; } catch { return true; } });
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const setAuto = useCallback((v: boolean) => { setAutoState(v); try { localStorage.setItem(AUTO_KEY, v ? '1' : '0'); } catch { /* sin almacenamiento */ } }, []);
  const projectRef = useRef(onProject);
  projectRef.current = onProject;
  const projected = useRef(new Map<string, number>());
  const pending = useRef<{ key: string; ref: SpokenRef; timer: number } | null>(null);

  // Versículos por capítulo de la versión elegida: descarta citas imposibles ("João 3:90").
  useEffect(() => {
    counts.current = null;
    if (version) api.verseCounts(version).then(c => { counts.current = c; }).catch(() => {});
  }, [version]);

  const item = live.state.item;
  const index = live.state.index;
  const isBible = item?.kind === 'bible';

  useEffect(() => {
    if (!isBible || !item) { follower.current.setSlide([], null); return; }
    follower.current.setSlide(item.slides[index]?.lines ?? [], item.slides[index + 1]?.lines ?? null);
    setProgress(0);
  }, [item, index, isBible]);

  const onLectura = (text: string, final: boolean) => {
    const st = liveRef.current.state;
    if (st.item?.kind !== 'bible') return;
    const go = follower.current.hear(text, final);
    setProgress(follower.current.progress);
    const now = Date.now();
    if (go && now - lastAdvance.current > MIN_GAP_MS && st.index < st.item.slides.length - 1) {
      lastAdvance.current = now;
      liveRef.current.send({ t: 'next' });
    }
  };

  // Frases recientes: una pausa puede cortar la cita ("João capítulo três" | "versículo dezesseis").
  const finals = useRef<{ text: string; at: number }[]>([]);
  const onPredica = (text: string, final: boolean) => {
    const c = counts.current;
    const now0 = Date.now();
    finals.current = finals.current.filter(f => now0 - f.at < CONTEXT_MS).slice(-3);
    const context = [...finals.current.map(f => f.text), text].join(' ');
    if (final && text) finals.current.push({ text, at: now0 });
    const refs = findSpokenRefs(context, c ? (b, ch) => c[b - 1]?.[ch - 1] : undefined);
    if (!refs.length) return;
    const now = Date.now();
    // Proyectar solo: la última cita completa (con versículo). En una frase terminada va de una vez;
    // mientras habla, espera a que la cita no cambie un momento.
    const full = [...refs].reverse().find(r => r.from !== undefined);
    if (autoRef.current && full) {
      const key = refKey(full);
      const done = projected.current.get(key);
      if (!done || now - done > SAME_REF_MS) {
        if (pending.current && pending.current.key !== key) { clearTimeout(pending.current.timer); pending.current = null; }
        if (final) { if (pending.current) clearTimeout(pending.current.timer); pending.current = null; project(key, full); }
        // Con Whisper en la nube, se proyecta su frase final (más precisa); lo parcial de Vosk solo sugiere.
        else if (!pending.current && !engine.current?.cloudLive) pending.current = { key, ref: full, timer: window.setTimeout(() => { pending.current = null; project(key, full); }, STABLE_MS) };
      }
    }
    setSuggestions(prev => {
      let list = prev;
      for (const ref of refs) {
        const key = refKey(ref);
        if (list.some(x => x.key === key && x.projected)) continue;
        const seen = recent.current.get(key);
        if (seen && now - seen < SAME_REF_MS) continue;
        recent.current.set(key, now);
        // Mientras habla, la frase crece: "João três" → "João três dezesseis". Se reemplaza la anterior.
        const top = list[0];
        const refines = top && now - top.at < REFINE_MS && top.ref.book === ref.book && top.ref.chapter === ref.chapter
          && (top.ref.from === undefined || (top.ref.from === ref.from && top.ref.to === undefined));
        list = [{ key, ref, at: now }, ...(refines ? list.slice(1) : list)].slice(0, MAX_SUGGESTIONS);
      }
      return list;
    });
  };

  const project = (key: string, ref: SpokenRef) => {
    if (!projectRef.current) return;
    projected.current.set(key, Date.now());
    projectRef.current(ref);
    lastAdvance.current = Date.now(); // que la lectura no pase enseguida al siguiente
    setSuggestions(prev => {
      const rest = prev.filter(x => x.key !== key && !(x.ref.book === ref.book && x.ref.chapter === ref.chapter && x.ref.from === undefined));
      return [{ key, ref, at: Date.now(), projected: true }, ...rest].slice(0, MAX_SUGGESTIONS);
    });
  };

  const onText = useCallback((text: string, final: boolean) => {
    if (text) setHeard(text.split(' ').slice(-12).join(' '));
    onLectura(text, final);
    onPredica(text, final);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const voiceLang: VoiceLang = pickVoiceLang(platformLang, voiceLangOverride);

  const start = useCallback(async () => {
    setStatus('loading'); setError('');
    try {
      engine.current ??= new VoiceEngine();
      // Sin vocabulario cerrado: probado con Juan 3 en portugués, el modelo libre entiende mucho mejor.
      // Micrófono elegido; si ya no está conectado, se usa el predeterminado y se avisa.
      const saved = micRef.current;
      let dev: string | undefined;
      if (saved?.id) {
        const r = resolveMic(await listMics(false), saved);
        dev = r.deviceId;
        setMicNote(r.fellBack ? `«${saved.label || tr('O microfone salvo', 'El micrófono guardado')}» ${tr('não está conectado: usa-se o padrão.', 'no está conectado: se usa el predeterminado.')}` : '');
      } else setMicNote('');
      try { await engine.current.start(voiceLang, onText, undefined, dev); }
      catch (e: any) {
        if (dev && (e?.name === 'OverconstrainedError' || e?.name === 'NotFoundError')) {
          setMicNote(`«${saved?.label || tr('O microfone salvo', 'El micrófono guardado')}» ${tr('não está disponível: usa-se o padrão.', 'no está disponible: se usa el predeterminado.')}`);
          await engine.current.start(voiceLang, onText);
        } else throw e;
      }
      setStatus('on');
    } catch (e: any) {
      engine.current?.stop();
      setStatus('error');
      setError(e?.name === 'NotAllowedError' ? tr('Sem permissão para usar o microfone.', 'Sin permiso para usar el micrófono.') : e?.name === 'NotFoundError' ? tr('Não há microfone conectado.', 'No hay micrófono conectado.') : `${tr('Não foi possível iniciar a voz', 'No se pudo iniciar la voz')}: ${e?.message ?? e}`);
    }
  }, [voiceLang, onText]);

  const stop = useCallback(() => {
    engine.current?.stop();
    if (pending.current) { clearTimeout(pending.current.timer); pending.current = null; }
    setStatus('off'); setHeard(''); setProgress(0);
  }, []);

  /** Botón de voz: prende o apaga. */
  const toggle = useCallback(() => {
    if (status === 'on' || status === 'loading') stop(); else start();
  }, [status, start, stop]);

  const dismiss = useCallback((key: string) => setSuggestions(s => s.filter(x => x.key !== key)), []);

  useEffect(() => {
    if (status !== 'on') { setLevel(0); return; }
    const i = setInterval(() => setLevel(engine.current?.level ?? 0), 120);
    return () => clearInterval(i);
  }, [status]);

  useEffect(() => { if (status === 'on') start(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [voiceLang]);
  // Cambiar de micrófono (o que el guardado se desconecte) mientras escucha: se reinicia el motor.
  const statusRef = useRef(status);
  statusRef.current = status;
  const micId = mic?.id ?? '';
  const firstMic = useRef(true);
  useEffect(() => {
    if (firstMic.current) { firstMic.current = false; return; }
    if (statusRef.current === 'on' || statusRef.current === 'loading') start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [micId]);
  useEffect(() => {
    if (status !== 'on' || !micId) return;
    const md = navigator.mediaDevices;
    const h = () => { listMics(false).then(l => { if (resolveMic(l, micRef.current).fellBack) start(); }); };
    md?.addEventListener?.('devicechange', h);
    return () => md?.removeEventListener?.('devicechange', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, micId]);
  useEffect(() => () => { engine.current?.stop(); if (pending.current) clearTimeout(pending.current.timer); }, []);

  return { status, error, heard, progress, level, suggestions, toggle, stop, dismiss, auto, setAuto, micNote };
}
