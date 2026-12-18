// Carga única de la API oficial del reproductor de YouTube (IFrame Player API). Necesita internet.

/** Lo mínimo que usamos de YT.Player (la API no trae tipos en el proyecto). */
export interface YTPlayer {
  playVideo(): void; pauseVideo(): void; stopVideo(): void;
  seekTo(s: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number; getDuration(): number; getPlayerState(): number;
  setVolume(v: number): void; mute(): void; unMute(): void;
  loadVideoById(o: { videoId: string; startSeconds?: number }): void;
  cueVideoById(o: { videoId: string; startSeconds?: number }): void;
  loadPlaylist(o: { list: string; listType: 'playlist'; index?: number }): void;
  nextVideo(): void; previousVideo(): void;
  getVideoData(): { title?: string; video_id?: string };
  destroy(): void;
}
export interface YTNamespace {
  Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
  PlayerState: { ENDED: 0; PLAYING: 1; PAUSED: 2; BUFFERING: 3; CUED: 5 };
}

let loading: Promise<YTNamespace> | null = null;

export function loadYouTube(): Promise<YTNamespace> {
  const w = window as unknown as { YT?: YTNamespace & { loaded?: number }; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (loading) return loading;
  loading = new Promise<YTNamespace>((resolve, reject) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => { prev?.(); resolve(w.YT!); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => { loading = null; reject(new Error('sem internet')); };
    document.head.appendChild(s);
  });
  return loading;
}

/** Opciones comunes: sin controles propios de YouTube ni videos sugeridos (los controla Avivo). */
export const YT_VARS = { controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1, iv_load_policy: 3, fs: 0 };
export const YT_HOST = 'https://www.youtube-nocookie.com';
