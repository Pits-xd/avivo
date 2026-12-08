// Anfitrión de la sala: el Operador que proyecta se conecta a la sala del portal, publica lo que hay en vivo
// y ejecuta los pedidos de los controles remotos (celular, PC, VS Multitracks). Protocolo: src/shared/sala.ts.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useOp, songItem as makeSongItem, type OperatorCtx } from '../operador/ctx';
import { api } from '../api';
import { formatRef, parseReference } from '../../shared/bible/reference';
import { CODE_RE, type FromRoom } from '../../shared/sala';
import type { Background, LiveItem } from '../../shared/types';
import { GENERATORS } from '../backgrounds/generators';
import { LOOKS, estId, findLook, nameOf, readEstFavs } from '../backgrounds/estudio/catalog';

/** Fondos para el celular: favoritos del Estudio, fondos guardados, los visuales del Estudio y los generadores. */
function salaBackgrounds(presets: { name: string; bg: Background }[] = []): { id: string; name: string; bg?: Background }[] {
  const est = tr('Estúdio', 'Estudio');
  return [
    ...readEstFavs().map(id => ({ id: 'fav:' + id, name: `${tr('Favorito', 'Favorito')}: ${nameOf(findLook(id))}`, bg: { type: 'generated' as const, value: estId(findLook(id).id) } })),
    ...presets.map((p, i) => ({ id: 'preset:' + i, name: p.name, bg: p.bg })),
    ...LOOKS.map(l => ({ id: estId(l.id), name: `${est}: ${nameOf(l)}` })),
    ...GENERATORS.map(g => ({ id: g.id, name: g.name })),
  ];
}
import type { Theme } from '../../shared/theme';
import { buildCatalogs, buildSalaState, createPublisher, handleRequest, type Catalogs, type HandlerDeps, type Publisher } from './core';
import { tr } from '../i18n';
import { openRoom, wsBase, type RoomSocket } from './socket';

export interface SalaInfo { code: string; hostKey: string; vsKey: string; portal: string }
export type SalaStatus = 'cerrada' | 'desconectado' | 'conectando' | 'conectado';

export const DEFAULT_PORTAL = 'https://www.igrejadonomedejesus.com';
/** Versión web: Avivo corre dentro del portal (mismo origen, login por cookie). En escritorio el portal es remoto. */
export const IS_WEB = import.meta.env.MODE === 'web';
const API = '/area/api/avivo/sala';

export interface SalaHost {
  status: SalaStatus;
  remotes: number;
  /** Celulares conectados por la red local (/remoto). */
  lanRemotes: number;
  sala: SalaInfo | null;
  portal: string;
  /** Enlace para el celular, o null si no hay sala. */
  link: string | null;
  busy: boolean;
  error: string | null;
  last: string | null;
  /** Web: crea la sala con el login del portal. */
  create: () => Promise<void>;
  /** Escritorio: usa el código y la clave de anfitrión creados en el portal web. */
  join: (code: string, hostKey: string, vsKey?: string) => Promise<void>;
  close: () => Promise<void>;
  setPortal: (p: string) => void;
}

export function salaLink(portal: string, code: string) { return `${portal.replace(/\/+$/, '')}/area/avivo/sala?c=${code}`; }

/** Biblia: "jo 3 16" → ítem del capítulo y posición del versículo (misma lógica que BibleView.load). */
async function bibleLookup(text: string, op: OperatorCtx): Promise<{ item: LiveItem; index: number } | null> {
  const ref = parseReference(text);
  if (!ref) return null;
  const list = await api.bibles().catch(() => []);
  let version = op.settings.bibleVersion as string;
  if (!version || !list.some(b => b.id === version)) version = list.find(b => b.lang === 'pt')?.id ?? list[0]?.id ?? '';
  if (!version) return null;
  const v2 = op.settings.bibleVersion2 && op.settings.bibleVersion2 !== version ? (op.settings.bibleVersion2 as string) : null;
  const lang = list.find(b => b.id === version)?.lang ?? 'pt';
  const r = await api.bibleSlides({ book: ref.book, chapter: ref.chapter }, version, v2);
  if (!r.slides.length) return null;
  const item: LiveItem = { kind: 'bible', title: formatRef({ book: ref.book, chapter: ref.chapter }, lang), slides: r.slides, refId: `${version}:${v2 ?? ''}:${ref.book}:${ref.chapter}` };
  const index = Math.max(0, item.slides.findIndex(s => s.label === `${ref.chapter}:${ref.from ?? 1}`));
  return { item, index };
}

export function useSalaHost(op: OperatorCtx): SalaHost {
  const [conn, setConn] = useState<'off' | 'connecting' | 'on'>('off');
  const [remotes, setRemotes] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const opRef = useRef(op);
  opRef.current = op;
  const pubRef = useRef<Publisher | null>(null);
  const [media, setMedia] = useState<{ name: string; url: string; type: 'image' | 'video' | 'audio' }[]>([]);
  const mediaRef = useRef(media);
  mediaRef.current = media;

  const sala = (op.settings.sala as SalaInfo | undefined) ?? null;
  const portal = IS_WEB ? location.origin : ((op.settings.salaPortal as string) || DEFAULT_PORTAL).replace(/\/+$/, '');
  const hostPortal = sala ? (IS_WEB ? location.origin : sala.portal || portal) : portal;

  // Favoritos del Estudio cambiados: la lista de fondos del celular se arma de nuevo.
  const [favTick, setFavTick] = useState(0);
  useEffect(() => {
    const f = () => setFavTick(x => x + 1);
    window.addEventListener('avivo:estfavs', f);
    return () => window.removeEventListener('avivo:estfavs', f);
  }, []);
  // Catálogos para el control: canciones, temas, fotos/videos, fondos y anuncios (se arman de nuevo solo si cambian).
  const catalogs: Catalogs = useMemo(() => buildCatalogs({
    songs: op.songs,
    themes: (op.settings.themes ?? []) as Theme[],
    media,
    backgrounds: salaBackgrounds(op.settings.bgPresets as never),
    announcements: op.settings.announcements ?? [],
  }), [op.songs, op.settings.themes, op.settings.announcements, op.settings.bgPresets, media, favTick]); // eslint-disable-line react-hooks/exhaustive-deps
  const catRef = useRef(catalogs);
  catRef.current = catalogs;

  // Lista de medios: al abrir la sala (o siempre, para el remoto de la red local), cada 3 minutos y al cerrar un diálogo.
  const hasSala = !!sala || !IS_WEB;
  useEffect(() => {
    if (!hasSala) return;
    let off = false;
    const load = () => { api.media().then(l => { if (!off) setMedia(prev => (JSON.stringify(prev) === JSON.stringify(l) ? prev : l)); }).catch(() => {}); };
    load();
    const id = setInterval(load, 180000);
    return () => { off = true; clearInterval(id); };
  }, [hasSala, op.modal]);

  /** Lo que necesita handleRequest para resolver un pedido con los datos de este Operador. */
  const makeDeps = (): HandlerDeps => ({
    send: c => opRef.current.live.send(c),
    songs: () => opRef.current.songs,
    playlist: () => opRef.current.playlist,
    maxLines: () => opRef.current.settings.maxLines ?? 4,
    songItem: makeSongItem,
    resolveEntry: e => opRef.current.resolveEntry(e),
    goLive: (item, i) => opRef.current.goLive(item, i),
    bible: t => bibleLookup(t, opRef.current),
    live: () => ({ item: opRef.current.live.state.item, index: opRef.current.live.state.index }),
    themes: () => (opRef.current.settings.themes ?? []) as Theme[],
    media: () => mediaRef.current,
    backgrounds: () => salaBackgrounds(opRef.current.settings.bgPresets as never),
    announcements: () => opRef.current.settings.announcements ?? [],
    setPlaylistItems: items => { void opRef.current.savePlaylist({ ...opRef.current.playlist, items }); },
  });
  const onReq = (req: Parameters<typeof handleRequest>[0], deps: HandlerDeps) => handleRequest(req, deps)
    .then(what => { setLast(what); opRef.current.toastMsg(`${tr('Controle remoto', 'Control remoto')}: ${what}`); })
    .catch(e => opRef.current.toastMsg(`${tr('Controle remoto', 'Control remoto')}: ${e instanceof Error ? e.message : tr('não foi possível', 'no se pudo')}`));

  // Remoto por la red local (celular en el mismo Wi-Fi): siempre conectado en la app de escritorio / servidor.
  const lanPub = useRef<Publisher | null>(null);
  const [lanRemotes, setLanRemotes] = useState(0);
  useEffect(() => {
    if (IS_WEB) return;
    const deps = makeDeps();
    let sock: RoomSocket | null = null;
    const pub = createPublisher(st => sock?.send({ type: 'state', state: st }));
    lanPub.current = pub;
    sock = openRoom({
      url: () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=salahost`,
      onMessage: (m: FromRoom) => {
        if (m.type === 'peers') setLanRemotes(m.remotes);
        else if (m.type === 'req') onReq(m.req, deps);
      },
      onStatus: st => { if (st === 'on') pub.resend(); },
    });
    pub.push(buildSalaState(opRef.current.live.state, opRef.current.playlist, catRef.current));
    return () => { pub.stop(); lanPub.current = null; sock?.close(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Conexión del anfitrión.
  useEffect(() => {
    if (!sala) { setConn('off'); setRemotes(0); return; }
    const deps = makeDeps();
    let sock: RoomSocket | null = null;
    const pub = createPublisher(s => sock?.send({ type: 'state', state: s }));
    pubRef.current = pub;
    const onMsg = (m: FromRoom) => {
      if (m.type === 'peers') setRemotes(m.remotes);
      else if (m.type === 'error') setError(m.error);
      else if (m.type === 'req') onReq(m.req, deps);
    };
    sock = openRoom({
      url: () => `${wsBase(hostPortal)}${API}/${sala.code}/ws?role=host&key=${encodeURIComponent(sala.hostKey)}`,
      onMessage: onMsg,
      onStatus: s => { setConn(s); if (s === 'on') { setError(null); pub.resend(); } else setRemotes(0); },
    });
    pub.push(buildSalaState(opRef.current.live.state, opRef.current.playlist, catRef.current));
    return () => { pub.stop(); pubRef.current = null; sock?.close(); };
  }, [sala?.code, sala?.hostKey, hostPortal]); // eslint-disable-line react-hooks/exhaustive-deps

  // Publicar cuando cambia lo que está en vivo o el culto de hoy (el publicador limita a 4/s y solo si cambió).
  useEffect(() => {
    const st = buildSalaState(op.live.state, op.playlist, catalogs);
    pubRef.current?.push(st);
    lanPub.current?.push(st);
  }, [op.live.state, op.playlist, catalogs]);

  const save = useCallback(async (s: SalaInfo | null) => { await opRef.current.saveSettings({ sala: s }); }, []);

  const create = useCallback(async () => {
    setBusy(true); setError(null);
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', credentials: 'include' });
      if (r.status === 401 || r.status === 403) throw new Error(tr('Entre primeiro no portal com a sua conta.', 'Entra primero al portal con tu cuenta.'));
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `${tr('Erro', 'Error')} ${r.status}`);
      const d = await r.json() as { code: string; hostKey: string; vsKey: string };
      await save({ code: d.code, hostKey: d.hostKey, vsKey: d.vsKey, portal: location.origin });
    } catch (e) { setError(e instanceof Error ? e.message : tr('Não foi possível abrir a sala', 'No se pudo abrir la sala')); }
    finally { setBusy(false); }
  }, [save]);

  const join = useCallback(async (code: string, hostKey: string, vsKey = '') => {
    const c = code.replace(/\D/g, '');
    if (!CODE_RE.test(c)) { setError(tr('O código tem 6 números.', 'El código tiene 6 números.')); return; }
    if (!hostKey.trim()) { setError(tr('Falta a chave de anfitrião.', 'Falta la clave de anfitrión.')); return; }
    setError(null);
    await save({ code: c, hostKey: hostKey.trim(), vsKey: vsKey.trim(), portal });
  }, [save, portal]);

  const close = useCallback(async () => {
    const s = opRef.current.settings.sala as SalaInfo | undefined;
    setBusy(true);
    try {
      if (s) {
        const base = IS_WEB ? '' : (s.portal || portal);
        await fetch(`${base}${API}/${s.code}`, { method: 'DELETE', headers: { 'x-avivo-key': s.hostKey }, credentials: IS_WEB ? 'include' : 'omit' }).catch(() => {});
      }
      await save(null);
    } finally { setBusy(false); }
  }, [save, portal]);

  const setPortal = useCallback((p: string) => { opRef.current.saveSettings({ salaPortal: p.trim().replace(/\/+$/, '') }); }, []);

  const status: SalaStatus = !sala ? 'cerrada' : conn === 'on' ? 'conectado' : conn === 'connecting' ? 'conectando' : 'desconectado';
  return { status, remotes, lanRemotes, sala, portal, link: sala ? salaLink(hostPortal, sala.code) : null, busy, error, last, create, join, close, setPortal };
}

const SalaCtx = createContext<SalaHost | null>(null);
/** Dentro de OperatorProvider: mantiene la sala conectada mientras el Operador esté abierto. */
export function SalaProvider({ children }: { children: ReactNode }) {
  const op = useOp();
  const host = useSalaHost(op);
  return <SalaCtx.Provider value={host}>{children}</SalaCtx.Provider>;
}
export function useSala(): SalaHost {
  const c = useContext(SalaCtx);
  if (!c) throw new Error('useSala fuera de SalaProvider' /* erro de programação, não vai para a tela */);
  return c;
}
