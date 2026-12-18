import { useEffect, useState } from 'react';
import { registerAudioSource } from '../backgrounds/audioLevel';
import { fade } from '../fade';
import { withTimeout } from '../../shared/withTimeout';
import { pageH, pageW, toPage } from '../perf';
import { loadYouTube, YT_HOST, YT_VARS, type YTNamespace, type YTPlayer } from '../youtubeApi';
import { parseYouTube, ytUrl } from '../../shared/youtube';
import type { LiveItem } from '../../shared/types';
import { emptyQueue, qAdd, qFindUrl, qLoad, qMove, qRemove, qSave, qStep, type QItem, type QState } from './musicQueue';

/**
 * Música del operador: una lista con audios del PC y links de YouTube. Suena en esta compu y sigue sonando aunque se
 * proyecte otra cosa. Los audios usan un <audio>; YouTube, un reproductor oficial que se ve pequeño en el panel
 * (las reglas de YouTube no dejan esconderlo) y que flota en una esquina si el panel no está a la vista.
 */
const el = typeof Audio !== 'undefined' ? new Audio() : (null as unknown as HTMLAudioElement);
const KEY = 'avivo.musica';
const XFADE_MS = 1500;
const STOP_MS = 3000;
const DUCK = 0.2;

let q: QState = typeof localStorage !== 'undefined' ? qLoad(localStorage.getItem(KEY)) : emptyQueue();
/** Qué motor tiene la pista actual cargada ('' = nada). */
let src: '' | 'file' | 'yt' = '';
/** Factores del volumen: fundido de la pista, bajar con video, silencio (la misma pista está en el telão). */
let xf = 1, duck = 1, silenced = false;
let xfFade: ReturnType<typeof fade> | null = null, duckFade: ReturnType<typeof fade> | null = null;
let ytTitle = '';
/** La pista de YouTube actual ya llegó a sonar (PLAYING) al menos una vez. */
let ytStarted = false;
/** Estado real del reproductor: cargando no cuenta como sonando para mostrar la caja flotante. */
let ytBuffering = false;

const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
const save = () => { try { localStorage.setItem(KEY, qSave(q)); } catch { /* sin espacio */ } };
const set = (s: QState) => { q = s; save(); emit(); };
const curItem = (): QItem | undefined => q.items[q.cur];

function applyVolume() {
  const v = silenced ? 0 : Math.max(0, Math.min(1, q.volume * xf * duck));
  if (el) el.volume = v;
  if (yt.player) yt.player.setVolume(Math.round(v * 100));
}

// ---- YouTube del panel ------------------------------------------------------------------------------------------
const yt: { api: YTNamespace | null; player: YTPlayer | null; box: HTMLDivElement | null; slot: HTMLElement | null; ready: Promise<YTPlayer> | null; playing: boolean } =
  { api: null, player: null, box: null, slot: null, ready: null, playing: false };

/** Dónde flota la caja de YouTube cuando el panel no está a la vista (esquina superior izquierda, px de la página). */
const FLOAT_KEY = 'avivo.ytFloat';
const FW = 200, FH = 112;
let floatAt: { l: number; t: number } | null = (() => {
  try { const p = JSON.parse(localStorage.getItem(FLOAT_KEY) ?? ''); if (Number.isFinite(p?.l) && Number.isFinite(p?.t)) return p; } catch { /* nada */ }
  return null;
})();
const clampFloat = (p: { l: number; t: number }) => ({ l: Math.max(0, Math.min(p.l, pageW() - FW)), t: Math.max(0, Math.min(p.t, pageH() - FH)) });

function ytBox(): HTMLDivElement {
  if (yt.box) return yt.box;
  const b = document.createElement('div');
  b.className = 'music-yt-float';
  Object.assign(b.style, { position: 'fixed', zIndex: '40', width: `${FW}px`, height: `${FH}px`, left: '8px', bottom: '8px', display: 'none', background: '#000', borderRadius: '6px', overflow: 'hidden' });
  const inner = document.createElement('div');
  b.appendChild(inner);
  // Asa para moverla cuando flota (el iframe se traga el mouse, así que va una franja encima).
  const grip = document.createElement('div');
  grip.className = 'music-yt-grip';
  grip.title = 'Arraste para mover / Arrastra para mover';
  grip.textContent = '⠿ YouTube';
  Object.assign(grip.style, { position: 'absolute', left: '0', right: '0', top: '0', height: '18px', zIndex: '2', cursor: 'move', display: 'none',
    background: 'rgba(0,0,0,.65)', color: '#fff', font: '600 10px system-ui', lineHeight: '18px', padding: '0 6px', userSelect: 'none', touchAction: 'none' });
  let drag: { x: number; y: number; l: number; t: number } | null = null;
  grip.addEventListener('pointerdown', e => {
    const r = b.getBoundingClientRect();
    drag = { x: toPage(e.clientX), y: toPage(e.clientY), l: toPage(r.left), t: toPage(r.top) };
    grip.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  grip.addEventListener('pointermove', e => {
    if (!drag) return;
    floatAt = clampFloat({ l: drag.l + toPage(e.clientX) - drag.x, t: drag.t + toPage(e.clientY) - drag.y });
    placeBox();
  });
  const end = () => {
    if (!drag) return;
    drag = null;
    try { if (floatAt) localStorage.setItem(FLOAT_KEY, JSON.stringify(floatAt)); } catch { /* nada */ }
  };
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);
  b.appendChild(grip);
  document.body.appendChild(b);
  yt.box = b;
  // Se acomoda encima del lugar del panel (sin mover el iframe: moverlo lo recargaría).
  setInterval(placeBox, 250);
  window.addEventListener('resize', placeBox);
  return b;
}

function placeBox() {
  const b = yt.box;
  if (!b) return;
  const r = yt.slot && yt.slot.isConnected ? yt.slot.getBoundingClientRect() : null;
  // Sin el panel a la vista (p. ej. un video en vivo), flota en la esquina solo mientras suena: en pausa no tapa nada.
  const show = src === 'yt' && (!!(r && r.width > 0) || (yt.playing && !ytBuffering));
  b.style.display = show ? 'block' : 'none';
  if (!show) return;
  const grip = b.querySelector<HTMLElement>('.music-yt-grip');
  if (r && r.width > 0 && r.height > 0) {
    Object.assign(b.style, { left: `${toPage(r.left)}px`, top: `${toPage(r.top)}px`, bottom: 'auto', width: `${toPage(r.width)}px`, height: `${toPage(r.height)}px` });
    if (grip) grip.style.display = 'none';
  } else {
    // Flotando: donde la dejó el operador, o abajo a la derecha (no tapa la lista de versículos ni la vista previa).
    const at = clampFloat(floatAt ?? { l: pageW() - FW - 8, t: pageH() - FH - 30 });
    Object.assign(b.style, { left: `${at.l}px`, top: `${at.t}px`, bottom: 'auto', width: `${FW}px`, height: `${FH}px` });
    if (grip) grip.style.display = 'block';
  }
}

function ytPlayer(): Promise<YTPlayer> {
  if (yt.ready) return yt.ready;
  // Con tiempo límite: si el script de YouTube carga pero nunca avisa que está listo, no se espera para siempre.
  yt.ready = withTimeout(loadYouTube().then(api => new Promise<YTPlayer>(resolve => {
    yt.api = api;
    const host = ytBox().firstChild as HTMLElement;
    const p = new api.Player(host, {
      host: YT_HOST, width: '100%', height: '100%', playerVars: YT_VARS,
      events: {
        onReady: () => { yt.player = p; applyVolume(); resolve(p); },
        onStateChange: (e: { data: number }) => {
          yt.playing = e.data === api.PlayerState.PLAYING || e.data === api.PlayerState.BUFFERING;
          ytBuffering = e.data === api.PlayerState.BUFFERING;
          if (e.data === api.PlayerState.PLAYING) {
            ytStarted = true;
            ytTitle = p.getVideoData()?.title ?? ytTitle;
            // El link pegado no trae el nombre: se toma el del video la primera vez que suena (videos sueltos).
            const it = curItem();
            if (it && ytTitle && /^YouTube [\w-]{11}$/.test(it.title)) set({ ...q, items: q.items.map(x => x.id === it.id ? { ...x, title: ytTitle } : x) });
          }
          if (e.data === api.PlayerState.ENDED && src === 'yt') {
            const it = curItem();
            const pl = (p as unknown as { getPlaylist?: () => string[] | null; getPlaylistIndex?: () => number });
            const list = it?.list ? pl.getPlaylist?.() : null;
            if (list && (pl.getPlaylistIndex?.() ?? 0) < list.length - 1) return; // la playlist sigue sola
            onTrackEnd();
          }
          emit();
        },
        onError: () => { if (src === 'yt') onTrackError(); },
      },
    });
  })), 15_000).catch(err => { yt.ready = null; throw err; });
  return yt.ready;
}

// ---- Audios del PC ----------------------------------------------------------------------------------------------
if (el) {
  for (const ev of ['play', 'pause', 'timeupdate', 'loadedmetadata']) el.addEventListener(ev, emit);
  el.addEventListener('ended', () => { if (src === 'file' && !el.loop) onTrackEnd(); });
  el.addEventListener('error', () => { if (src === 'file' && el.getAttribute('src')) onTrackError(); });
  // Para el áudio-reativo: se mide solo si algún generador lo pide.
  registerAudioSource(el);
}

function stopSources() {
  if (el) { el.pause(); }
  if (yt.player) { try { yt.player.stopVideo(); } catch { /* */ } }
  yt.playing = false;
}

function onTrackEnd() {
  const n = qStep(q, 1);
  if (n < 0) { stopSources(); src = ''; emit(); return; }
  start(n, false);
}

function onTrackError() {
  const it = curItem();
  if (it) set({ ...q, items: q.items.map(x => x.id === it.id ? { ...x, error: true } : x) });
  onTrackEnd();
}

/**
 * Turno de la pista: cada start/stop/fadeStop/clear/remove lo sube. Un start que despierta de una espera y ve otro
 * turno se va sin tocar nada (si no, un "parar" durante el fundido igual arrancaba la pista siguiente).
 */
let gen = 0;
/** Vigila que YouTube empiece a sonar: sin internet se queda cargando sin avisar error. */
let ytWatch: ReturnType<typeof setTimeout> | null = null;
const YT_START_MS = 15_000;

/** Carga y toca la pista i. `xfade`: baja la actual antes de cambiar. */
async function start(i: number, xfadeOut: boolean) {
  const it = q.items[i];
  if (!it) return;
  const g = ++gen;
  xfFade?.cancel();
  if (ytWatch) { clearTimeout(ytWatch); ytWatch = null; }
  const busy = playing();
  if (xfadeOut && busy) {
    const f = fade(() => xf, v => { xf = v; applyVolume(); }, 0, XFADE_MS);
    xfFade = f;
    if (!(await f.done) || g !== gen) return;
  }
  // Mientras esperaba pudieron borrar o mover filas: se busca la pista por id.
  const idx = q.items.findIndex(x => x.id === it.id);
  if (idx < 0) return;
  stopSources();
  set({ ...q, cur: idx, items: q.items.map(x => x.id === it.id ? { ...x, error: undefined } : x) });
  xf = busy ? 0 : 1;
  if (it.kind === 'file' && it.url) {
    src = 'file';
    el.src = it.url;
    applyVolume();
    el.play().catch(() => {});
  } else if (it.kind === 'yt') {
    src = 'yt';
    ytTitle = it.title;
    placeBox();
    try {
      const p = await ytPlayer();
      if (g !== gen || curItem()?.id !== it.id) return;
      applyVolume();
      ytStarted = false;
      if (it.list && !it.video) p.loadPlaylist({ list: it.list, listType: 'playlist' });
      else p.loadVideoById({ videoId: it.video!, startSeconds: it.startS ?? 0 });
      ytWatch = setTimeout(() => { ytWatch = null; if (g === gen && src === 'yt' && !ytStarted) onTrackError(); }, YT_START_MS);
    } catch { if (g === gen) onTrackError(); return; }
  }
  if (xf < 1) xfFade = fade(() => xf, v => { xf = v; applyVolume(); }, 1, XFADE_MS);
  emit();
}

/** Corta cualquier start que esté esperando (fundido o carga de YouTube). */
function bump() { gen++; if (ytWatch) { clearTimeout(ytWatch); ytWatch = null; } }

function playing(): boolean {
  if (src === 'file') return !!el && !el.paused;
  if (src === 'yt') return yt.playing;
  return false;
}

export const music = {
  state: () => q,
  current: curItem,
  playing,
  source: () => src,
  pos: () => (src === 'file' ? el.currentTime : src === 'yt' && yt.player ? yt.player.getCurrentTime() : 0),
  dur: () => (src === 'file' ? (Number.isFinite(el.duration) ? el.duration : 0) : src === 'yt' && yt.player ? yt.player.getDuration() : 0),
  title: () => (src === 'yt' ? ytTitle || curItem()?.title || '' : src === 'file' ? curItem()?.title ?? '' : ''),

  add(it: Omit<QItem, 'id'>, playNow = false) {
    set(qAdd(q, it));
    if (playNow) start(q.items.length - 1, true);
  },
  /** Pega un link de YouTube a la lista. false = no es un link válido. */
  addLink(text: string, playNow = false): boolean {
    const r = parseYouTube(text);
    if (!r) return false;
    const title = r.video ? `YouTube ${r.video}` : `Playlist ${r.list}`;
    music.add({ kind: 'yt', title, video: r.video, list: r.list, startS: r.startS, mode: 'video' }, playNow);
    return true;
  },
  play(i?: number) { start(i ?? q.cur, true); },
  toggle() {
    if (!src) { if (q.items.length) start(q.cur, false); return; }
    if (src === 'file') { el.paused ? el.play().catch(() => {}) : el.pause(); }
    else if (yt.player) { yt.playing ? yt.player.pauseVideo() : yt.player.playVideo(); }
    emit();
  },
  next() {
    const it = curItem();
    if (src === 'yt' && it?.list && yt.player) {
      const pl = yt.player as unknown as { getPlaylist?: () => string[] | null; getPlaylistIndex?: () => number };
      const list = pl.getPlaylist?.();
      if (list && (pl.getPlaylistIndex?.() ?? 0) < list.length - 1) { yt.player.nextVideo(); return; }
    }
    const n = qStep(q, 1);
    if (n >= 0) start(n, true);
  },
  prev() {
    if (music.pos() > 3) { music.seek(0); return; }
    const n = qStep(q, -1);
    if (n >= 0) start(n, true);
  },
  seek(s: number) {
    if (src === 'file') el.currentTime = Math.max(0, s);
    else if (yt.player) yt.player.seekTo(Math.max(0, s), true);
    emit();
  },
  setVolume(v: number) { set({ ...q, volume: Math.max(0, Math.min(1, v)) }); applyVolume(); },
  /** Baja en 3 s y para (para cuando entra el culto). */
  fadeStop() {
    bump();
    if (!playing()) { stopSources(); src = ''; emit(); return; }
    xfFade?.cancel();
    const f = fade(() => xf, v => { xf = v; applyVolume(); }, 0, STOP_MS);
    xfFade = f;
    f.done.then(ok => { if (!ok || xfFade !== f) return; stopSources(); src = ''; xf = 1; applyVolume(); emit(); });
  },
  stop() { bump(); xfFade?.cancel(); stopSources(); src = ''; xf = 1; applyVolume(); emit(); },
  setMode(id: string, mode: 'audio' | 'video') { set({ ...q, items: q.items.map(x => x.id === id ? { ...x, mode } : x) }); },
  remove(id: string) {
    const i = q.items.findIndex(x => x.id === id);
    const wasCur = i === q.cur && !!src;
    const wasLast = i === q.items.length - 1;
    set(qRemove(q, id));
    if (wasCur) {
      bump(); xfFade?.cancel(); stopSources(); src = ''; xf = 1;
      // Era la última: se para (no vuelve a la anterior, que ya sonó).
      if (q.items.length && !wasLast) start(q.cur, false); else emit();
    }
  },
  move(a: number, b: number) { set(qMove(q, a, b)); },
  clear() { music.stop(); set({ ...q, items: [], cur: 0 }); },
  toggleRepeat() { set({ ...q, repeat: !q.repeat }); },
  toggleShuffle() { set({ ...q, shuffle: !q.shuffle }); },
  toggleDuck() { set({ ...q, duck: !q.duck }); if (!q.duck) music.setDucked(false); },
  /** Un video con sonido está al aire: la música baja al 20 % (si "Baixar com vídeo" está activo). */
  setDucked(on: boolean) {
    const target = on && q.duck ? DUCK : 1;
    if (Math.abs(duck - target) < 0.001) return;
    duckFade?.cancel();
    duckFade = fade(() => duck, v => { duck = v; applyVolume(); }, target, 1000);
  },
  /** La misma pista de YouTube está en el telão: el panel no suena (no duplicar el audio). */
  setSilenced(on: boolean) { if (silenced !== on) { silenced = on; applyVolume(); } },
  /**
   * Ítem para mandar la pista de YouTube actual al telão (desde donde va), o null si no es un video.
   * El audio sigue en el panel sin cortarse: el telão muestra el video en silencio (volumen 0) y lo sigue.
   */
  projectCurrent(): LiveItem | null {
    const it = curItem();
    if (!it || it.kind !== 'yt') return null;
    const vid = (src === 'yt' && yt.player?.getVideoData()?.video_id) || it.video;
    if (!vid) return null;
    const startMs = src === 'yt' && yt.player ? Math.floor(yt.player.getCurrentTime() * 1000) : (it.startS ?? 0) * 1000;
    const title = music.title() || it.title;
    return { kind: 'video', title, slides: [{ label: title, lines: [] }], mediaUrl: ytUrl(vid), refId: ytUrl(vid), media: { startMs, onEnd: 'stop', volume: 0 } };
  },
  /** Dónde se dibuja el reproductor de YouTube del panel (null = flota en la esquina). */
  mountYt(slot: HTMLElement | null) { yt.slot = slot; if (yt.box) placeBox(); },
};

/** API vieja (doble clic en un audio, borrar/renombrar archivos): sigue igual. */
export const audio = {
  el,
  load(url: string, name: string) {
    // Doble clic en un audio que ya está en la lista: lo toca, sin agregarlo otra vez.
    const i = qFindUrl(q, url);
    if (i >= 0) music.play(i); else music.add({ kind: 'file', url, title: name, mode: 'audio' }, true);
  },
  toggle() { music.toggle(); },
  stop() { music.stop(); if (el) el.currentTime = 0; },
  /**
   * Suelta el archivo si es el que está cargado (antes de borrarlo o renombrarlo): en Windows un archivo abierto
   * no se puede borrar del todo y queda "a medio borrar" (EPERM) hasta cerrar Avivo.
   */
  release(url: string) {
    if (!el || !el.src || decodeURIComponent(new URL(el.src, location.href).pathname) !== decodeURIComponent(new URL(url, location.href).pathname)) return;
    if (src === 'file') { bump(); xfFade?.cancel(); src = ''; xf = 1; }
    el.pause(); el.removeAttribute('src'); el.load(); emit();
  },
  seek(sec: number) { music.seek(sec); },
  title: () => music.title(),
};

export function useMusic() {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN(x => x + 1);
    subs.add(f);
    // La barra de tiempo de YouTube no tiene eventos de avance: se refresca sola mientras suena.
    const t = setInterval(() => { if (src === 'yt' && yt.playing) f(); }, 500);
    return () => { subs.delete(f); clearInterval(t); };
  }, []);
}

/** Compatibilidad: devuelve el <audio> y re-renderiza con la música. */
export function useAudio() {
  useMusic();
  return el;
}
