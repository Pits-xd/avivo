// Sala de Avivo en la nube (control desde cualquier red y VS Multitracks).
// Protocolo compartido entre: el Worker del portal (Durable Object "AvivoSala"), el Avivo anfitrión
// (el Operador que proyecta, web o escritorio), los controles remotos (celular/PC con login del portal)
// y el servidor de VS Multitracks. Ver docs/control-remoto-y-vs.md.
//
// Rutas (Worker del portal, prefijo /area/api/avivo/sala):
//   POST   /area/api/avivo/sala                    login del portal + sala "avivo" → crea { code, hostKey, vsKey }
//   GET    /area/api/avivo/sala/:code/ws?role=host&key=HOSTKEY    WebSocket del anfitrión (sirve desde cualquier origen)
//   GET    /area/api/avivo/sala/:code/ws?role=remote              WebSocket de un control (login del portal, misma casa)
//   POST   /area/api/avivo/sala/:code/acao/:accion  cabecera x-avivo-key: VSKEY, cuerpo JSON → VS Multitracks
//   DELETE /area/api/avivo/sala/:code              login + dueño (o hostKey) → cierra la sala
import type { Command, LiveItemKind, ScreenMode } from './types';

export const CODE_RE = /^\d{6}$/;

/** Lo que el anfitrión publica: lo justo para un control (sin fondos ni temas). */
export interface SalaSlide { label: string; text: string }
export interface SalaState {
  title: string | null;
  kind: LiveItemKind | null;
  index: number;
  slides: SalaSlide[];
  mode: ScreenMode;
  /** Canciones del culto de hoy (para elegir desde el control): id + título. */
  playlist: { id: string; title: string; kind: string }[];
  rev: number;
  /** Catálogos para el control (opcionales: anfitriones viejos no los mandan). Solo nombres, nunca archivos. */
  songs?: { id: string; title: string; author?: string }[];   // biblioteca de canciones (máx. ~1500)
  themes?: { id: string; name: string }[];                    // temas guardados
  media?: { name: string; type: 'image' | 'video' }[];        // fotos y videos del perfil
  backgrounds?: { id: string; name: string }[];               // fondos generados
  announcements?: { title: string }[];                        // anuncios guardados
  announcing?: boolean;                                       // ¿están pasando los anuncios?
  themeId?: string | null;                                    // tema del ítem en vivo
}

/** Pedidos de un control o de VS que el anfitrión resuelve con sus propios datos. */
export type SalaRequest =
  | { t: 'cmd'; cmd: Command }                 // next, prev, goto, mode, message...
  | { t: 'verse'; ref: string }                // "jo 3 16": el anfitrión busca en su Biblia y proyecta
  | { t: 'song'; query: string }               // título (o id) de canción: el anfitrión la busca y proyecta
  | { t: 'entry'; id: string }                 // ítem del culto de hoy
  | { t: 'theme'; id: string }                 // aplicar un tema guardado al ítem en vivo
  | { t: 'media'; name: string }               // proyectar una foto o un video del perfil
  | { t: 'background'; id: string }            // cambiar el fondo: id de fondo generado o "media:<nombre>"
  | { t: 'announcements'; action: 'start' | 'stop' } // pasar / parar los anuncios guardados
  | { t: 'text'; title: string; text: string } // texto rápido (aviso) al vivo
  // Armar el culto de hoy desde el celular (no proyecta nada): agregar, quitar y mover ítems.
  | { t: 'cultoAdd'; song?: string; verse?: string; media?: string; title?: string; text?: string }
  | { t: 'cultoRemove'; id: string }
  | { t: 'cultoMove'; id: string; to: number };

/** Mensajes por WebSocket. */
export type ToRoom =
  | { type: 'state'; state: SalaState }        // anfitrión → sala
  | { type: 'req'; req: SalaRequest }          // control → sala
  | { type: 'ping' };
export type FromRoom =
  | { type: 'state'; state: SalaState | null } // sala → controles (y al conectarse)
  | { type: 'req'; req: SalaRequest; from: string } // sala → anfitrión
  | { type: 'peers'; host: boolean; remotes: number }
  | { type: 'error'; error: string }
  | { type: 'pong' };

/** Comandos que un control remoto puede mandar (nunca cambiar fondos, temas ni ajustes). */
// 'end' = quitar lo que está al aire (Esc); 'media' = play/pausa/parar del video en vivo.
export const REMOTE_CMDS = new Set(['next', 'prev', 'goto', 'gotoLabel', 'mode', 'message', 'timer', 'timerScreen', 'end', 'media']);

/** Valida lo que llega por la red; devuelve null si no es válido. */
export function parseToRoom(raw: unknown): ToRoom | null {
  let m: any;
  try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  if (m.type === 'ping') return { type: 'ping' };
  if (m.type === 'state' && m.state && typeof m.state === 'object') return { type: 'state', state: m.state as SalaState };
  if (m.type === 'req') { const req = parseRequest(m.req); return req ? { type: 'req', req } : null; }
  return null;
}

export function parseRequest(r: any): SalaRequest | null {
  if (!r || typeof r !== 'object') return null;
  if (r.t === 'cmd' && r.cmd && typeof r.cmd.t === 'string' && REMOTE_CMDS.has(r.cmd.t)) return { t: 'cmd', cmd: r.cmd as Command };
  if (r.t === 'verse' && typeof r.ref === 'string' && r.ref.length <= 80) return { t: 'verse', ref: r.ref };
  if (r.t === 'song' && typeof r.query === 'string' && r.query.length <= 120) return { t: 'song', query: r.query };
  if (r.t === 'entry' && typeof r.id === 'string' && r.id.length <= 60) return { t: 'entry', id: r.id };
  if (r.t === 'theme' && typeof r.id === 'string' && r.id.length <= 60) return { t: 'theme', id: r.id };
  if (r.t === 'media' && typeof r.name === 'string' && r.name.length <= 200) return { t: 'media', name: r.name };
  if (r.t === 'background' && typeof r.id === 'string' && r.id.length <= 210) return { t: 'background', id: r.id };
  if (r.t === 'announcements' && (r.action === 'start' || r.action === 'stop')) return { t: 'announcements', action: r.action };
  if (r.t === 'text' && typeof r.title === 'string' && typeof r.text === 'string' && r.title.length <= 120 && r.text.length <= 2000) return { t: 'text', title: r.title, text: r.text };
  if (r.t === 'cultoAdd') {
    const s = (v: unknown, max: number) => (typeof v === 'string' && v.trim() && v.length <= max ? v : undefined);
    const out = { song: s(r.song, 120), verse: s(r.verse, 80), media: s(r.media, 200), title: s(r.title, 120), text: s(r.text, 2000) };
    if (!out.song && !out.verse && !out.media && !out.text) return null;
    const clean: SalaRequest = { t: 'cultoAdd' };
    for (const [k, v] of Object.entries(out)) if (v) (clean as any)[k] = v;
    return clean;
  }
  if (r.t === 'cultoRemove' && typeof r.id === 'string' && r.id.length <= 60) return { t: 'cultoRemove', id: r.id };
  if (r.t === 'cultoMove' && typeof r.id === 'string' && r.id.length <= 60 && Number.isInteger(r.to) && r.to >= 0 && r.to < 1000) return { t: 'cultoMove', id: r.id, to: r.to };
  return null;
}

/**
 * Acciones de VS Multitracks: las mismas que usa hoy con Holyrics (api.holyrics.com.br),
 * para que en VS solo cambie el destino. Devuelve el pedido para el anfitrión, o 'read' si es lectura.
 */
export function vsAction(action: string, body: any): SalaRequest | 'read' | null {
  switch (action) {
    case 'GetCurrentPresentation': case 'GetSlideDescriptions': case 'GetTokenInfo': return 'read';
    case 'ActionNext': return { t: 'cmd', cmd: { t: 'next' } };
    case 'ActionPrevious': return { t: 'cmd', cmd: { t: 'prev' } };
    case 'ActionGoToIndex': return Number.isInteger(body?.index) ? { t: 'cmd', cmd: { t: 'goto', index: body.index } } : null;
    case 'ActionGoToSlideDescription': return typeof body?.name === 'string' ? { t: 'cmd', cmd: { t: 'gotoLabel', label: body.name } } : null;
    case 'CloseCurrentPresentation': return { t: 'cmd', cmd: { t: 'mode', mode: 'clear' } };
    case 'ShowSong': {
      const q = body?.title ?? body?.name ?? body?.id;
      return typeof q === 'string' || typeof q === 'number' ? { t: 'song', query: String(q) } : null;
    }
    case 'ShowVerse': return typeof body?.ref === 'string' ? { t: 'verse', ref: body.ref } : null; // propia de Avivo
    default: return null;
  }
}

/** Respuesta "tipo Holyrics" para las lecturas de VS, armada con el estado publicado. */
export function vsRead(action: string, s: SalaState | null) {
  if (action === 'GetTokenInfo') return { status: 'ok', data: { app: 'Avivo', host: !!s } };
  if (!s || !s.title) return { status: 'ok', data: null };
  if (action === 'GetSlideDescriptions') return { status: 'ok', data: s.slides.map((x, i) => ({ index: i, name: x.label, text: x.text })) };
  return { status: 'ok', data: { name: s.title, type: s.kind, slide_index: s.index, total_slides: s.slides.length, slide_description: s.slides[s.index]?.label ?? '' } };
}
