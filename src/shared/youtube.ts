// Links de YouTube: se aceptan en cualquier forma (youtu.be, watch, shorts, embed, playlist) y se guardan como 'yt:<id>'
// en el mediaUrl de un ítem de video, para que el proyector use el reproductor de YouTube en vez de un archivo.

export const YT_PREFIX = 'yt:';
const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'youtu.be', 'www.youtu.be']);

export interface YouTubeRef { video?: string; list?: string; startS?: number }

/** "90", "90s", "1m5s", "1h2m3s" → segundos. */
function parseTime(t: string | null): number | undefined {
  if (!t) return undefined;
  if (/^\d+s?$/.test(t)) return parseInt(t, 10);
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t);
  if (!m || !m[0]) return undefined;
  return (+(m[1] ?? 0)) * 3600 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0));
}

/** Lee un link de YouTube. null si no es de YouTube o no trae un video ni una lista válidos. */
export function parseYouTube(text: string): YouTubeRef | null {
  let raw = (text ?? '').trim();
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  const host = u.hostname.toLowerCase();
  if (!HOSTS.has(host)) return null;
  let video: string | undefined;
  if (host.endsWith('youtu.be')) video = u.pathname.split('/')[1];
  else {
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts[0] === 'watch') video = u.searchParams.get('v') ?? undefined;
    else if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v') video = parts[1];
  }
  if (video !== undefined && !ID_RE.test(video)) video = undefined;
  const listRaw = u.searchParams.get('list');
  const list = listRaw && /^[A-Za-z0-9_-]+$/.test(listRaw) ? listRaw : undefined;
  if (!video && !list) return null;
  const out: YouTubeRef = {};
  if (video) out.video = video;
  if (list) out.list = list;
  const startS = parseTime(u.searchParams.get('t') ?? u.searchParams.get('start'));
  if (video && startS) out.startS = startS;
  return out;
}

export const ytUrl = (video: string) => YT_PREFIX + video;
export function ytIdOf(mediaUrl: string | undefined | null): string | null {
  if (!mediaUrl || !mediaUrl.startsWith(YT_PREFIX)) return null;
  const id = mediaUrl.slice(YT_PREFIX.length);
  return ID_RE.test(id) ? id : null;
}
export const ytThumb = (video: string) => `https://i.ytimg.com/vi/${video}/hqdefault.jpg`;
