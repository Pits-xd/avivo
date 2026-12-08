import { streamView } from '../../shared/live';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLive, type Role } from '../ws';
import { hasOnAir, screenContent } from '../../shared/screen';
import { FADE_MS } from '../../shared/projectorWindow';
import type { Command, LiveState } from '../../shared/types';
import { Stage1080 } from './Stage1080';
import { Screen } from './Screen';
import { useDisplaySettings } from './useSettings';
import { startNdiAudio } from './ndiAudio';
import { projectorBgRes } from '../perf';
import { ndiOutOf, applyNdiOut } from '../../shared/ndiOut';
import { useSharedSettings } from './useSettings';

/** Avisa la forma de esta pantalla (ancho/alto) para que la vista previa del operador la copie. */
function useReportAspect(on = true) {
  useEffect(() => {
    if (!on) return;
    let last = 0;
    let t: ReturnType<typeof setTimeout> | null = null;
    const send = () => {
      const a = Math.round((window.innerWidth / Math.max(1, window.innerHeight)) * 1000) / 1000;
      if (!a || Math.abs(a - last) < 0.01) return;
      last = a;
      fetch('/api/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ outputAspect: a }) }).catch(() => {});
    };
    const later = () => { if (t) clearTimeout(t); t = setTimeout(send, 600); };
    later();
    window.addEventListener('resize', later);
    return () => { window.removeEventListener('resize', later); if (t) clearTimeout(t); };
  }, [on]);
}

/**
 * Fundido de la proyección: al presentar aparece desde negro; al quitarla se desvanece con lo último que había
 * (se guarda ese estado mientras dura el fundido, así no se corta de golpe).
 */
function useFade(state: LiveState, windowFade = false, extraOn = false): { shown: LiveState; visible: boolean } {
  // extraOn: en la transmisión el rótulo solo ya cuenta como algo al aire.
  const on = hasOnAir(state) || extraOn;
  const [held, setHeld] = useState(state);
  const [visible, setVisible] = useState(on);
  const [faded, setFaded] = useState(!on);
  // Mientras hay algo al aire se guarda el último estado (es lo que se desvanece al quitarlo).
  useEffect(() => { if (on) setHeld(state); }, [state, on]);
  useEffect(() => {
    if (on) {
      setFaded(false);
      // Un instante en 0 y luego a 1: la transición CSS hace el fundido de entrada (sin rAF: el proyector puede estar en segundo plano).
      const t = setTimeout(() => setVisible(true), 30);
      return () => clearTimeout(t);
    }
    setVisible(false);
    const t = setTimeout(() => setFaded(true), FADE_MS);
    return () => clearTimeout(t);
  }, [on]);
  // En la app de escritorio el fundido lo hace la ventana (aparece sobre el escritorio): la página queda visible y
  // mientras la ventana se desvanece sigue mostrando lo último (no se pone negra antes).
  if (windowFade) return { shown: on || faded ? state : held, visible: true };
  return { shown: on || faded ? state : held, visible: on && visible };
}

/** Qué está al aire (sin contar el slide): si cambia, la letra hace fundido (sale una, entra la otra). */
function airKey(s: LiveState): string {
  if (!hasOnAir(s)) return '';
  const it = s.item;
  return [s.announcements.running ? 'ann' : '', it?.kind ?? '', it?.refId ?? it?.title ?? '', it?.mediaUrl ?? '', s.mode].join('|');
}

/** Qué fondo hay: si es el mismo entre dos canciones, el fondo NO se toca (sigue corriendo, no vuelve a empezar). */
function bgKey(s: LiveState): string {
  if (!hasOnAir(s) || s.mode === 'black') return '';
  const c = screenContent(s);
  const b = c.background;
  return c.isMedia && b.type === 'video' ? `video|${b.value}` : `${b.type}|${b.value}|${JSON.stringify(b.params ?? {})}`;
}

interface Layer { id: number; key: string; state: LiveState; out: boolean; fresh?: boolean; ready?: boolean }

/**
 * Capas con fundido: al cambiar la clave, la capa que sale queda MONTADA (sin recargarse ni pasar por negro) y se
 * desvanece; la nueva aparece. Mismo valor de clave = se actualiza en el lugar.
 * Con `waitReady` (fondos: fotos, videos, páginas de presentaciones) la capa vieja se queda ENTERA encima hasta que la
 * nueva está cargada; recién ahí empieza el cruce. Así nunca se ve negro en el medio.
 */
function useLayers(shown: LiveState, keyOf: (s: LiveState) => string, waitReady = false): { layers: Layer[]; ready: (id: number) => void } {
  const key = keyOf(shown);
  const layers = useRef<Layer[]>([{ id: 1, key, state: shown, out: false, ready: true }]);
  const [, tick] = useState(0);
  const cur = layers.current[layers.current.length - 1];
  if (cur.key === key || !cur.key || !key) {
    // Mismo ítem/fondo, o entrando/saliendo de "nada" (eso lo hace el fundido general): se actualiza en el lugar.
    if (cur.state !== shown || cur.key !== key) layers.current = [...layers.current.slice(0, -1), { ...cur, key, state: shown, ready: true }];
  } else if (waitReady && !cur.ready) {
    // Llegó otra cosa antes de que la anterior terminara de cargar: se reemplaza la que esperaba.
    layers.current = [...layers.current.slice(0, -1), { ...cur, key, state: shown, id: cur.id + 1 }];
  } else {
    const nextReady = !waitReady;
    layers.current = [
      ...layers.current.slice(0, -1).filter(l => l.out),
      { ...cur, out: nextReady },
      { id: cur.id + 1, key, state: shown, out: false, fresh: true, ready: nextReady },
    ];
  }
  const ready = (id: number) => {
    const l = layers.current.find(x => x.id === id);
    if (!l || l.ready) return;
    // La nueva ya se puede ver: las de antes empiezan a desvanecerse encima.
    layers.current = layers.current.map(x => (x.id === id ? { ...x, ready: true } : x.id < id ? { ...x, out: true } : x));
    tick(x => x + 1);
  };
  const outIds = layers.current.filter(l => l.out).map(l => l.id).join(',');
  useEffect(() => {
    if (!outIds) return;
    const t = setTimeout(() => { layers.current = layers.current.filter(l => !l.out).map(l => (l.fresh ? { ...l, fresh: false } : l)); tick(x => x + 1); }, FADE_MS + 50);
    return () => clearTimeout(t);
  }, [outIds]);
  return { layers: layers.current, ready };
}

/** Avisa cuando la capa está lista para verse: sus fotos cargadas y sus videos con imagen (o, como mucho, 1,5 s). */
function useWhenReady(el: React.RefObject<HTMLDivElement | null>, ready: boolean | undefined, onReady: () => void) {
  useEffect(() => {
    const box = el.current;
    if (ready || !box) return;
    let done = false;
    const finish = () => { if (!done) { done = true; onReady(); } };
    const check = () => {
      const imgs = [...box.querySelectorAll('img')];
      const vids = [...box.querySelectorAll('video')];
      if (imgs.every(i => i.complete) && vids.every(v => v.readyState >= 2)) finish();
    };
    // load / loadeddata no suben, pero sí pasan por la fase de captura del contenedor.
    box.addEventListener('load', check, true);
    box.addEventListener('error', check, true);
    box.addEventListener('loadeddata', check, true);
    const first = setTimeout(check, 0);
    const limit = setTimeout(finish, 1500);
    return () => { done = true; clearTimeout(first); clearTimeout(limit); box.removeEventListener('load', check, true); box.removeEventListener('error', check, true); box.removeEventListener('loadeddata', check, true); };
  }, [el, ready, onReady]);
}

/** Una capa de fondo: hasta estar lista queda debajo de la anterior (que sigue entera encima). */
function BgLayer({ layer, onReady, children }: { layer: Layer; onReady: (id: number) => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const ready = useRef(() => onReady(layer.id));
  ready.current = () => onReady(layer.id);
  const cb = useMemo(() => () => ready.current(), []);
  useWhenReady(ref, layer.ready, cb);
  return (
    <div ref={ref} className={layer.fresh ? 'xf-new' : undefined} style={{ position: 'absolute', inset: 0, zIndex: layer.out ? 2 : layer.ready ? 1 : 0,
      ...(layer.out ? { animation: `avivo-out ${FADE_MS}ms ease forwards`, pointerEvents: 'none' as const } : {}) }}>
      {children}
    </div>
  );
}

/** Salida principal: se adapta a la forma de su pantalla (16:9, 4:3, 16:10, vertical…). Doble clic = pantalla completa (en navegador). */
export function Projector() {
  // La copia NDI del proyector (?ndi=1) no avisa la forma (si no, pisaría la del proyector de verdad).
  const ndi = new URLSearchParams(location.search).get('ndi') === '1';
  const settings = useSharedSettings();
  const out = ndiOutOf(settings, 'proyector');
  const key = JSON.stringify(out);
  // Ventana NDI: tema propio / sin fondo de esa salida (el telão no cambia).
  const filter = useMemo(() => (ndi && (out.themeId || out.noBg) ? (s: LiveState) => applyNdiOut(s, out, settings?.themes) : undefined), [ndi, key, settings?.themes]); // eslint-disable-line react-hooks/exhaustive-deps
  return <ProjectorView role="proyector" sound report={!ndi} filter={filter} keys={!ndi} />;
}

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/;

/**
 * Manejar lo básico desde la propia ventana del proyector (para quien tiene un solo monitor y proyecta encima del
 * operador): se hace clic en la proyección y ya responde al teclado, como en el operador.
 * → / Espacio / PageDown / Enter = siguiente · ← / PageUp = anterior · Esc = terminar
 * (el clic solo da el foco: no pasa slides, así el primer clic no cambia nada sin querer)
 * (Shift+Esc también el video base) · B negro · L limpiar · G logo · F8/F9/F10 igual.
 * Solo en esta compu: la pantalla no tiene permiso de mandar órdenes, así que abre su propia conexión de operador
 * (desde localhost no pide PIN). En otra máquina no hace nada.
 */
function useProjectorKeys(on: boolean, state: LiveState) {
  const st = useRef(state);
  st.current = state;
  useEffect(() => {
    if (!on || !LOCAL_HOST.test(location.hostname)) return;
    let ws: WebSocket | null = null;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const open = () => {
      if (stop) return;
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=operador`);
      ws.onclose = () => { if (!stop) timer = setTimeout(open, 2000); };
    };
    open();
    const send = (cmd: Command) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ type: 'cmd', cmd })); };
    const toggle = (m: 'black' | 'clear' | 'logo') => send({ t: 'mode', mode: st.current.mode === m ? 'normal' : m });
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key;
      const low = k.toLowerCase();
      if (k === 'ArrowRight' || k === 'ArrowDown' || k === ' ' || k === 'PageDown' || k === 'Enter') send({ t: 'next' });
      else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') send({ t: 'prev' });
      else if (k === 'Escape') send(e.shiftKey ? { t: 'end', all: true } : { t: 'end' });
      else if (k === 'F8' || low === 'g') toggle('logo');
      else if (k === 'F9' || low === 'l') toggle('clear');
      else if (k === 'F10' || low === 'b') toggle('black');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      stop = true; clearTimeout(timer); ws?.close();
      window.removeEventListener('keydown', onKey);
    };
  }, [on]);
}

/** La transmisión completa (fondo, letra, videos) para OBS o NDI: con sync es igual al proyector. ?sound=0 sin sonido. */
export function Transmission() {
  const q = new URLSearchParams(location.search);
  const sound = q.get('sound') !== '0';
  const ndi = q.get('ndi') === '1';
  const settings = useSharedSettings();
  const out = ndiOutOf(settings, 'livestream');
  const key = JSON.stringify(out);
  const filter = useMemo(() => (ndi && (out.themeId || out.noBg) ? (s: LiveState) => applyNdiOut(streamView(s), out, settings?.themes) : streamView), [ndi, key, settings?.themes]); // eslint-disable-line react-hooks/exhaustive-deps
  return <ProjectorView role="obs" filter={filter} sound={sound} lowerThird />;
}

/**
 * Lo que dibuja el proyector, con sus fundidos. También lo usan los links de la red (proyección, solo imágenes,
 * solo videos): `filter` deja pasar solo lo que le toca a ese link; `sound` = ese navegador suena.
 */
export function ProjectorView({ role, filter, sound, report, lowerThird, keys }: { role: Role; filter?: (s: LiveState) => LiveState; sound?: boolean; report?: boolean; lowerThird?: boolean; keys?: boolean }) {
  const { state: raw } = useLive(role);
  useProjectorKeys(!!keys, raw);
  // Memo: un objeto nuevo en cada render haría que el fundido se vuelva a guardar sin fin.
  const state = useMemo(() => (filter ? filter(raw) : raw), [raw, filter]);
  const textStyle = useDisplaySettings();
  useReportAspect(!!report);
  const { shown, visible } = useFade(state, role === 'proyector' && new URLSearchParams(location.search).get('win') === '1', !!lowerThird && !!state.lowerThird);
  const { layers: bgLayers, ready: bgReady } = useLayers(shown, bgKey, true);
  const { layers: fgLayers } = useLayers(shown, airKey);
  // La letra nueva espera a que el fondo nuevo esté listo (si no, la letra cambiaría antes que la foto o el video).
  const bgWaiting = bgLayers.some(l => !l.ready);
  useEffect(() => { document.body.style.background = '#000'; document.body.style.cursor = 'none'; startNdiAudio(); }, []);
  return (
    <Stage1080 aspect="fit" style={{ width: '100vw', height: '100vh', background: '#000' }}>
      {/* pv-root: en el proyector el fondo NO hace su propio fundido desde negro (lo hacen las capas). Antes, al terminar
          un cruce la capa nueva perdía .xf-new y la animación del fondo arrancaba otra vez: negro de golpe y vuelta. */}
      <div className="pv-root" style={{ position: 'absolute', inset: 0, opacity: visible ? 1 : 0, transition: `opacity ${FADE_MS}ms ease` }} onDoubleClick={() => document.documentElement.requestFullscreen?.()}>
        {/* Fondo: se cruza solo si cambia (otro fondo, video ↔ letra). Lo que sale queda encima desvaneciéndose. */}
        {bgLayers.map(l => (
          <BgLayer key={`b${l.id}`} layer={l} onReady={bgReady}>
            {/* La que todavía no está lista no suena (suena la que sigue encima). */}
            <Screen state={l.state} opts={{ variant: 'projector', textStyle, bgRes: projectorBgRes(), mediaSound: !!sound && !l.out && !!l.ready, idleBlack: true, part: 'bg' }} />
          </BgLayer>
        ))}
        {/* Letra: la que sale se va en la primera mitad y la nueva entra en la segunda (no se encimen). */}
        {fgLayers.map(l => (
          <div key={`f${l.id}`} style={{ position: 'absolute', inset: 0, zIndex: 3, pointerEvents: 'none',
            animation: l.out ? `avivo-out ${FADE_MS / 2}ms ease forwards` : l.fresh ? `avivo-in ${FADE_MS / 2}ms ease ${FADE_MS / 2}ms both` : undefined,
            ...(bgWaiting && l.fresh && !l.out ? { animationPlayState: 'paused' as const } : {}) }}>
            <Screen state={l.state} opts={{ variant: 'projector', textStyle, idleBlack: true, showMessage: !l.out, part: 'fg', lowerThird: !!lowerThird && !l.out }} />
          </div>
        ))}
        {/* En el cruce el fondo nuevo ya está entero debajo (no entra desde negro): así no se oscurece en el medio. */}
        <style>{'@keyframes avivo-out { from { opacity: 1 } to { opacity: 0 } } @keyframes avivo-in { from { opacity: 0 } to { opacity: 1 } } .pv-root .bg-fade { animation: none !important }'}</style>
      </div>
    </Stage1080>
  );
}
