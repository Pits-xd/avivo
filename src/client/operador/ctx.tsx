import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, pinFetch } from '../api';
import { useLive } from '../ws';
import { kindKey, pickTheme, type Theme, type ThemeDefaults } from '../../shared/theme';
import { ensureBibleTheme } from '../../shared/setup';
import { joinItems, setSongLookup } from '../../shared/slides';
import type { Command, CountdownThen, LiveItem, Playlist, PlaylistEntry, Song } from '../../shared/types';
import { streamSynced, streamView } from '../../shared/live';

export interface Preview { item: LiveItem | null; index: number }
export type Tab = 'letras' | 'texto' | 'audio' | 'video' | 'imagen' | 'present' | 'bible';
/** Editor de textos libres (el mismo editor de canciones en modo texto). entryId = entrada del culto que se edita. */
export interface EditingText { entryId?: string; title: string; text: string; themeId?: string; target?: 'playlist' | 'library'; libraryId?: string }
/** A qué salida van los comandos de pantalla cuando la transmisión no está en sync. */
export type Target = 'proyector' | 'transmision' | 'ambos';
/** Comandos que van a la salida elegida (lo demás —mensajes, temporizador, avisos— es de las dos). */
const SCREEN_CMDS = new Set<Command['t']>(['show', 'next', 'prev', 'goto', 'gotoLabel', 'mode', 'background', 'end', 'media', 'dropBase']);

/** Botón del aviso de abajo (ej. "Desfazer" tras quitar algo). */
export interface ToastAction { label: string; run: () => void }
export type Modal = null | 'attendance' | 'tools' | 'media' | 'shortcuts' | 'remote' | 'plays' | 'ndi' | 'version' | 'sala' | 'announce' | 'custommsg' | 'countdown' | 'links' | 'lowerthirds' | 'streamdeck' | 'multiview' | 'escalar';

/** Primera vez en este navegador (sin idioma guardado): se adopta el idioma que quedó en los ajustes (settings.uiLang). */
function adoptSavedLang(saved: unknown) {
  try {
    if ((saved === 'pt' || saved === 'es') && saved !== lang && localStorage.getItem('avivo.lang') === null) setLang(saved);
  } catch { /* sin almacenamiento */ }
}
const todayStr = () => new Date().toISOString().slice(0, 10);

export function sameItem(a: LiveItem | null | undefined, b: LiveItem | null | undefined) {
  if (!a || !b || a.kind !== b.kind) return false;
  return a.refId ? a.refId === b.refId : a.title === b.title;
}

export { songItem, textItem } from '../resolve';
import { resolveEntry as resolveAny } from '../resolve';
import { tr, lang, setLang } from '../i18n';
import { recordHistory, refOfLive } from '../bibleHistory';
import { applyUiTheme, initUiTheme } from '../uiTheme';

initUiTheme();

function useOperatorState() {
  const raw = useLive('operador', sessionStorage.getItem('avivo.pin'));
  // Proyector y transmisión: con Sync las dos son lo mismo; sin Sync los comandos de pantalla van a la elegida.
  const [target, setTargetState] = useState<Target>(() => (sessionStorage.getItem('avivo.target') as Target) || 'proyector');
  const setTarget = useCallback((t: Target) => { setTargetState(t); try { sessionStorage.setItem('avivo.target', t); } catch { /* nada */ } }, []);
  const synced = streamSynced(raw.state);
  const rawSend = raw.send;
  const send = useCallback((cmd: Command) => {
    if (synced || !SCREEN_CMDS.has(cmd.t) || target === 'proyector') { rawSend(cmd); return; }
    rawSend({ t: 'stream', cmd });
    if (target === 'ambos') rawSend(cmd);
  }, [rawSend, synced, target]);
  /** Lo que está al aire en la salida que se controla (para saber si un ítem ya está en vivo). */
  const ctrlState = !synced && target === 'transmision' ? streamView(raw.state) : raw.state;
  const live = useMemo(() => ({ ...raw, send }), [raw, send]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [settings, setSettings] = useState<any>({ maxLines: 4, clickToLive: false });
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [playlist, setPlaylistState] = useState<Playlist>({ id: '', name: '', date: todayStr(), items: [] });
  const [plIndex, setPlIndex] = useState(-1);
  const [preview, setPreview] = useState<Preview>({ item: null, index: 0 });
  const [tab, setTab] = useState<Tab>('letras');
  const [modal, setModal] = useState<Modal>(null);
  const [toast, setToastMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState<Song | 'new' | null>(null);
  const [editingText, setEditingText] = useState<EditingText | null>(null);
  const [profileRev, setProfileRev] = useState(0);
  // Historial de lo que salió al vivo (como el "Histórico" de Holyrics).
  const [history, setHistory] = useState<{ item: LiveItem; at: number }[]>([]);
  const liveItem = live.state.item;
  useEffect(() => {
    if (!liveItem) return;
    setHistory(h => (h[0] && sameItem(h[0].item, liveItem) ? h : [{ item: liveItem, at: Date.now() }, ...h.filter(x => !sameItem(x.item, liveItem))].slice(0, 15)));
  }, [liveItem]);
  // Historial de la Biblia: cada versículo que sale al aire, venga de donde venga (bibleHistory.ts).
  const liveIndex = live.state.index;
  useEffect(() => {
    const ref = refOfLive(liveItem, liveIndex);
    if (ref) recordHistory(ref);
  }, [liveItem, liveIndex]);

  // La app de escritorio arma su menú nativo en el idioma de la interfaz.
  useEffect(() => { (window as unknown as { avivo?: { setLang?: (l: string) => void } }).avivo?.setLang?.(lang); }, []);
  // Aviso abajo. Con `action` (ej. Desfazer) dura 8 s y lleva un botón. Un aviso nuevo reemplaza al anterior y su reloj.
  const [toastAction, setToastAction] = useState<ToastAction | null>(null);
  const toastTimer = useRef(0);
  const toastMsg = useCallback((m: string, action?: ToastAction) => {
    setToastMsg(m); setToastAction(action ?? null);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => { setToastMsg(null); setToastAction(null); }, action ? 8000 : 3200);
  }, []);
  const reloadSongs = useCallback(() => api.songs().then(setSongs), []);
  // Marcas "aquí entra otra canción": los slides la buscan en esta lista.
  useEffect(() => { const byId = new Map(songs.map(x => [x.id, x])); setSongLookup(id => byId.get(id)); }, [songs]);

  // Asistencia: aviso cuando quien cuenta entra o termina (el detalle está en Ferramentas → Assistência).
  useEffect(() => {
    const on = (e: Event) => {
      const m = (e as CustomEvent).detail as { event: string; by?: string; total?: number };
      if (m.event === 'done') toastMsg(`${m.by || tr('Contagem', 'Conteo')} ${tr('terminou a contagem', 'terminó el conteo')}: ${m.total ?? 0}`, { label: tr('Ver', 'Ver'), run: () => setModal('attendance') });
      else if (m.event === 'join') toastMsg(`${m.by} ${tr('começou a contagem', 'empezó el conteo')}`);
      else if (m.event === 'rotated') toastMsg(tr('Muitos códigos errados na contagem: o código foi trocado. Passe o novo para quem conta.', 'Muchos códigos equivocados en el conteo: se cambió el código. Pasa el nuevo a quien cuenta.'), { label: tr('Ver', 'Ver'), run: () => setModal('attendance') });
    };
    window.addEventListener('avivo-att', on);
    return () => window.removeEventListener('avivo-att', on);
  }, [toastMsg]);

  // Recuperación tras un cierre: si al arrancar el servidor volvió a poner lo que estaba al aire, se avisa.
  useEffect(() => {
    pinFetch('/api/live/recovered').then(r => r.json()).then((r: { at: number; title: string } | null) => {
      if (r) toastMsg(tr(`Avivo voltou onde estava: ${r.title || 'ao vivo'}`, `Avivo volvió donde estaba: ${r.title || 'en vivo'}`));
    }).catch(() => {});
  }, [toastMsg]);
  useEffect(() => {
    reloadSongs();
    api.settings().then(async s => {
      setSettings(s);
      adoptSavedLang((s as { uiLang?: unknown }).uiLang);
      // Color de la interfaz guardado en el perfil (vale en cualquier navegador o compu).
      if ((s as { uiTheme?: string }).uiTheme) applyUiTheme((s as { uiTheme?: string }).uiTheme);
      // Una sola vez por perfil: agrega el tema propio de la Biblia y lo usa para la Biblia (independiente de canciones).
      if (!(s as { bibleThemeAdded?: boolean }).bibleThemeAdded) {
        const add = ensureBibleTheme((s as { themes?: Theme[] }).themes, (s as { themeDefaults?: ThemeDefaults }).themeDefaults);
        setSettings(await api.saveSettings({ ...(add ?? {}), bibleThemeAdded: true }));
      }
    });
    api.playlists().then(list => {
      setPlaylists(list);
      const today = list.find(p => p.date === todayStr());
      setPlaylistState(today ?? { id: '', name: `${tr('Culto', 'Culto')} ${todayStr()}`, date: todayStr(), items: [] });
    });
  }, [profileRev, reloadSongs]);

  const savePlaylist = useCallback(async (p: Playlist) => {
    setPlaylistState(p);
    const saved = await api.savePlaylist(p);
    setPlaylistState(cur => (cur.id ? cur : { ...cur, id: saved.id }));
    api.playlists().then(setPlaylists);
  }, []);

  const saveSettings = useCallback(async (patch: any) => setSettings(await api.saveSettings(patch)), []);

  const resolveEntry = useCallback((e: PlaylistEntry) => resolveAny(e, songs, settings.maxLines, pinFetch), [songs, settings.maxLines]);

  const selectEntry = useCallback(async (i: number) => {
    const e = playlist.items[i];
    if (!e) return;
    setPlIndex(i);
    if (e.kind === 'header' || e.kind === 'marker' || e.kind === 'countdown') return; // no se proyectan (la cuenta regresiva arranca al presentar)
    const item = await resolveEntry(e);
    setPreview({ item, index: 0 });
  }, [playlist.items, resolveEntry]);

  const addToPlaylist = useCallback((e: Omit<PlaylistEntry, 'id'>) => {
    const entry = { ...e, id: Math.random().toString(36).slice(2, 10) } as PlaylistEntry;
    savePlaylist({ ...playlist, items: [...playlist.items, entry] });
    toastMsg(`${tr('Adicionado ao culto', 'Agregado al culto')}: ${e.title}`);
  }, [playlist, savePlaylist, toastMsg]);

  /** Mandar al vivo. Si ya es el ítem en vivo, solo salta a la diapositiva. */
  const goLive = useCallback((item: LiveItem | null, index = 0) => {
    if (!item) return;
    if (sameItem(item, ctrlState.item) && item.slides.length === ctrlState.item!.slides.length) { live.send({ t: 'goto', index }); return; }
    // Tema: el de la canción o el por defecto de su tipo; viaja dentro del ítem (src/shared/theme.ts).
    const song = item.kind === 'song' ? songs.find(s => s.id === item.refId) : undefined;
    const theme = item.kind === 'image' || item.kind === 'video' || item.kind === 'presentation' ? undefined : pickTheme(settings.themes, settings.themeDefaults, item.kind, song?.themeId ?? item.themeId ?? item.theme?.id, settings.themeGeneral as string | undefined);
    // Video sin ajustes propios pero marcado con loop en la biblioteca: se repite solo.
    // Los videos van en loop por defecto (salvo que se lo hayan quitado en la biblioteca o el ítem traiga sus ajustes).
    const looped = item.kind === 'video' && !!item.mediaUrl && (!item.media || item.media.onEnd === undefined) && !((settings.videoNoLoop ?? []) as string[]).includes(item.mediaUrl);
    const out: LiveItem = looped ? { ...item, media: { ...(item.media ?? {}), onEnd: 'loop' } } : item;
    live.send({ t: 'show', item: theme ? { ...out, theme } : out, index });
    // Fondo: el guardado en la canción ("Guardar tema para canción"), el del tema, o el último que se usó
    // con ese tipo (canciones, Biblia y textos tienen cada uno su propio fondo, independiente).
    const kb = item.kind === 'image' || item.kind === 'video' || item.kind === 'presentation' || item.kind === 'announcement' ? undefined : (settings.kindBg ?? {})[kindKey(item.kind)];
    // Una marca de fondo en la canción (en este slide o antes) manda sobre el fondo del tema.
    const cue = item.slides.slice(0, index + 1).reverse().find(s => s.bg)?.bg;
    const bg = cue ?? song?.bg ?? theme?.bg ?? kb;
    if (bg) live.send({ t: 'background', bg });
  }, [live, ctrlState, songs, settings.themes, settings.themeDefaults, settings.themeGeneral, settings.videoNoLoop, settings.kindBg]);

  /** Doble clic en la lista del culto: carga la entrada y la proyecta desde el slide 0 (título). */
  const presentEntry = useCallback(async (i: number) => {
    const e = playlist.items[i];
    if (!e) return;
    setPlIndex(i);
    if (e.kind === 'header' || e.kind === 'marker') return;
    // Cuenta regresiva del roteiro (Escalar): arranca en la pantalla con los minutos del culto.
    if (e.kind === 'countdown') {
      const ms = Math.max(1, Number(e.data?.minutes ?? 0)) * 60_000;
      live.send({ t: 'timer', action: 'set', mode: 'down', durationMs: ms });
      live.send({ t: 'timer', action: 'start' });
      // Escalar puede decir qué pasa en cero: 'none', 'logo' o 'next' (la entrada siguiente de la lista). Sin dato: logo.
      const tk = e.data?.then;
      const then: CountdownThen = tk === 'none' ? { kind: 'none' } : tk === 'next' && playlist.items[i + 1] ? { kind: 'item', index: i + 1 } : { kind: 'logo' };
      live.send({ t: 'timerScreen', on: true, label: e.title, then });
      return;
    }
    const item = await resolveEntry(e);
    if (!item) return;
    setPreview({ item, index: 0 });
    goLive(item, 0);
  }, [playlist.items, resolveEntry, goLive, live]);

  /** "▶ Todos" / "▶ Selecionadas": una sola presentación continua con las canciones (numeración corrida, termina al final). */
  const presentSongs = useCallback(async (entries: PlaylistEntry[]) => {
    const items = (await Promise.all(entries.filter(e => e.kind === 'song').map(resolveEntry))).filter((x): x is LiveItem => !!x);
    if (!items.length) return;
    const item = items.length === 1 ? items[0] : joinItems(items, `${items.length} ${tr('músicas', 'canciones')}`);
    setPreview({ item, index: 0 });
    goLive(item, 0);
  }, [resolveEntry, goLive]);

  // Cada tipo recuerda su fondo: si cambias el fondo con la Biblia al aire, ese queda como fondo de la Biblia
  // (y el de las canciones no se toca). Así la Biblia y las canciones no se pisan el fondo.
  const liveKind = live.state.item?.kind;
  const liveBg = live.state.background;
  useEffect(() => {
    if (!liveKind || liveKind === 'image' || liveKind === 'video' || liveKind === 'presentation' || liveKind === 'announcement') return;
    const k = kindKey(liveKind);
    const cur = (settings.kindBg ?? {})[k];
    if (cur && JSON.stringify(cur) === JSON.stringify(liveBg)) return;
    const t = setTimeout(() => { saveSettings({ kindBg: { ...(settings.kindBg ?? {}), [k]: liveBg } }); }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveKind, JSON.stringify(liveBg)]);

  // Video terminado con "Siguiente ítem del culto": se manda solo lo que sigue en la lista.
  const media = live.state.media;
  const endedNext = !!media?.ended && media.onEnd === 'next';
  useEffect(() => {
    if (!endedNext || live.state.item?.kind !== 'video') return;
    const url = live.state.item.refId ?? live.state.item.mediaUrl;
    const i = playlist.items.findIndex(e => e.kind === 'video' && e.data?.url === url);
    const next = i >= 0 ? playlist.items[i + 1] : undefined;
    if (!next) return;
    setPlIndex(i + 1);
    resolveEntry(next).then(item => { if (item) { setPreview({ item, index: 0 }); goLive(item, 0); } });
    // Solo al pasar a "terminado"; goLive y la lista cambian a cada rato.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endedNext]);

  return {
    live, sendObs: raw.sendObs, sendRaw: rawSend, target, setTarget, synced, songs, reloadSongs, settings, saveSettings, playlists, playlist, savePlaylist, setPlaylist: setPlaylistState,
    plIndex, setPlIndex, selectEntry, resolveEntry, addToPlaylist, presentEntry, presentSongs, preview, setPreview, tab, setTab, modal, setModal, toast, toastAction, toastMsg, goLive,
    editing, setEditing, editingText, setEditingText, history, reloadProfile: () => setProfileRev(r => r + 1),
  };
}

export type OperatorCtx = ReturnType<typeof useOperatorState>;
const Ctx = createContext<OperatorCtx | null>(null);
export function OperatorProvider({ children }: { children: ReactNode }) {
  const value = useOperatorState();
  return <Ctx.Provider value={useMemo(() => value, [value])}>{children}</Ctx.Provider>;
}
export function useOp(): OperatorCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useOp fuera de OperatorProvider');
  return c;
}
