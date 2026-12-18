// Control remoto del celular: por la red local (/remoto, habla con este mismo Avivo) o por internet (/sala, sala del portal).
// Tres áreas abajo (Ao vivo, Bíblia, Chat) según los permisos del celular; lo demás (Mídias, Avisos, Culto, Temas,
// idioma y Sair) va en el menú ⋯ de arriba. El chat y el aviso flotante viven en remoteStore (no redibujan el área).
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { APP_NAME } from '../../shared/brand';
import { CODE_RE, type FromRoom, type SalaRequest, type SalaSlide, type SalaState } from '../../shared/sala';
import { BOOKS } from '../../shared/bible/books';
import { parseReference } from '../../shared/bible/reference';
import type { ScreenMode } from '../../shared/types';
import { lang, t, tr, setLang, LANGS } from '../i18n';
import { norm } from './core';
import { openRoom, wsBase, type RoomSocket, type RoomStatus } from './socket';
import './sala.css';
import { ChatView, type ChatLine } from '../chat/ChatView';
import { CHAT_NAME_MAX, QUICK_PHONE, type ChatMsg } from '../../shared/chat';
import { DEV_RE, PROFILES, chatOnly as isChatOnly, menuFor, tabsFor, type Perm, type PhoneMenu, type PhoneTab } from '../../shared/devices';
import { addIncoming, mergeHistory, newCid, store, useStore } from './remoteStore';

const KEY = 'avivo.sala';
/** Remoto de la red local (/remoto): habla con este mismo Avivo; el "código" es el PIN y se recuerda en el celular. */
const IS_LAN = /\/remoto\/?$/.test(location.pathname);
const LAN_KEY = 'avivo.remoto.pin';
const PIN_RE = /^\d{4,8}$/;
/** Red local sin PIN: el celular pide permiso y el operador lo aprueba. */
const ASK = '-';
const codeOk = (c: string) => (IS_LAN ? c === ASK || PIN_RE.test(c) : CODE_RE.test(c));
/** Llave propia de este celular (red local): el operador lo reconoce por ella y le da sus permisos. */
const DEV_KEY = 'avivo.remoto.dev';
function devToken(): string {
  try {
    let tk = localStorage.getItem(DEV_KEY);
    if (!tk || !DEV_RE.test(tk)) {
      const b = new Uint8Array(18);
      crypto.getRandomValues(b);
      tk = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      localStorage.setItem(DEV_KEY, tk);
    }
    return tk;
  } catch { return ''; }
}
const AREA_KEY = 'avivo.sala.area';
const PARTS_KEY = 'avivo.sala.parts';
const NAME_KEY = 'avivo.chat.name';
const params = new URLSearchParams(location.search);
// ?p=https://otro-portal solo para probar contra una sala local (por defecto: este mismo origen).
const PORTAL = params.get('p') || location.origin;
/** PIN del QR (red local). Se olvida si el Avivo lo rechaza. */
let qrPin: string | null = IS_LAN && PIN_RE.test(params.get('pin') ?? '') ? params.get('pin') : null;
const savedPin = (): string | null => { try { const v = localStorage.getItem(LAN_KEY); return v && codeOk(v) ? v : null; } catch { return null; } };
const forgetPin = () => { try { localStorage.removeItem(LAN_KEY); sessionStorage.removeItem(KEY); } catch { /* nada */ } };
const cutName = (s: string) => s.trim().slice(0, CHAT_NAME_MAX);
const bookName = (b: { pt: string; es: string }) => (lang === 'es' ? b.es : b.pt);
const vibrate = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } };

/** Respuestas rápidas para quien no maneja la proyección. */
const QUICK_GENERIC: [string, string][] = [['Ok', 'Ok'], ['Aguarde', 'Espera'], ['Já vou', 'Ya voy'], ['Obrigado', 'Gracias']];

/** Las secciones se guardan en español (Estrofa, Coro, Puente): en portugués se muestran traducidas. */
const LABEL_PT: [RegExp, string][] = [[/^Estrofa/i, 'Estrofe'], [/^Puente/i, 'Ponte'], [/^Pre-?coro/i, 'Pré-coro']];
const partLabel = (l: string) => (lang === 'es' ? l : LABEL_PT.reduce((s, [re, pt]) => s.replace(re, pt), l));

/* ---------- Estado chico fuera de React (aviso flotante y chat) ---------- */

const toastS = store<{ msg: string; bad: boolean; n: number } | null>(null);
const chatS = store<ChatLine[]>([]);
const unreadS = store(0);
const draftS = store<{ text: string; n: number } | undefined>(undefined);
let toastN = 0;
const showToast = (msg: string, bad = false) => toastS.set({ msg, bad, n: ++toastN });

function Toast() {
  const v = useStore(toastS);
  useEffect(() => {
    if (!v) return;
    const id = setTimeout(() => toastS.set(null), v.bad ? 3800 : 1800);
    return () => clearTimeout(id);
  }, [v]);
  return v ? <div key={v.n} className={`sr-toast ${v.bad ? 'bad' : ''}`} role="status">{v.msg}</div> : null;
}

function useLatest<T>(v: T) { const r = useRef(v); r.current = v; return r; }

/* ---------- Piezas ---------- */

/** PT | ES: este celular guarda el idioma por su cuenta (localStorage del navegador). */
function LangToggle() {
  return (
    <span className="sr-lang" role="group" aria-label={tr('Idioma', 'Idioma')}>
      {LANGS.map(l => <button key={l.id} className={l.id === lang ? 'on' : ''} aria-pressed={l.id === lang} onClick={() => { if (l.id !== lang) setLang(l.id); }}>{l.id.toUpperCase()}</button>)}
    </span>
  );
}

function Icon({ children, size = 22 }: { children: ReactNode; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>;
}
const KIND_ICON: Record<'image' | 'video', ReactNode> = {
  image: <path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M16 9h.01" />,
  video: <path d="M3 6h13v12H3zM16 10l5-3v10l-5-3z" />,
};
const SEARCH_ICON = <path d="M11 4a7 7 0 105 12l4 4M11 4a7 7 0 010 14" />;
const THEME_ICON = <path d="M12 3a9 9 0 100 18c1.6 0 2-1 1.4-2-.7-1.2 0-2.5 1.5-2.5H17a4 4 0 004-4c0-5-4-9.5-9-9.5z" />;
const AREAS: Record<PhoneTab, { label: string; icon: ReactNode }> = {
  vivo: { label: tr('Ao vivo', 'En vivo'), icon: <path d="M4 5h16v11H4zM8 20h8M12 16v4" /> },
  biblia: { label: tr('Bíblia', 'Biblia'), icon: <path d="M6 3h12v18H6zM6 17h12M12 6v6M9.5 8.5h5" /> },
  chat: { label: tr('Chat', 'Chat'), icon: <path d="M4 5h16v11H9l-5 4z" /> },
};
const MENU_LABEL: Record<PhoneMenu, string> = {
  medios: tr('Mídias', 'Medios'), avisos: tr('Avisos', 'Avisos'), culto: tr('Culto de hoje', 'Culto de hoy'), temas: tr('Temas', 'Temas'),
};

/** Miniatura (solo en la red local, donde el celular puede abrir los archivos); si no hay, el ícono. */
function Thumb({ name, type }: { name: string; type: 'image' | 'video' }) {
  const [bad, setBad] = useState(false);
  if (!IS_LAN || bad) return <Icon size={20}>{KIND_ICON[type]}</Icon>;
  const src = type === 'image' ? `/media/${encodeURIComponent(name)}` : `/media-thumb/${encodeURIComponent(name)}`;
  return <img className="sr-thumb" src={src} alt="" loading="lazy" onError={() => setBad(true)} />;
}

const Mark = () => <img src={`${import.meta.env.BASE_URL}avivo-mark.svg`} alt="" style={{ width: 80 }} />;

/** Pantalla de un solo mensaje (esperando, bloqueado, conectando…). */
function Screen({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="sr-gate">
      <div className="sr-gate-in">
        <Mark />
        <h2>{title}</h2>
        {sub && <div className="sr-sub">{sub}</div>}
        {children}
      </div>
    </div>
  );
}

/** Entrada en la red local: primero el nombre (también con el PIN del QR), después pedir acceso o el PIN. */
function LanGate({ name, msg, onGo }: { name: string; msg: string | null; onGo: (name: string, code: string) => void }) {
  const [n, setN] = useState(name);
  const [v, setV] = useState('');
  const [withPin, setWithPin] = useState(false);
  const nm = cutName(n);
  const quick = qrPin ?? savedPin();
  const go = (c: string) => { if (nm) onGo(nm, c); };
  return (
    <div className="sr-gate">
      <div className="sr-gate-in">
        <Mark />
        <LangToggle />
        <h2>{tr('Controle remoto', 'Control remoto')}</h2>
        <div className="sr-sub">{tr('Seu nome (o operador vê quem está no celular):', 'Tu nombre (el operador ve quién está en el celular):')}</div>
        <input className="sr-name" value={n} maxLength={CHAT_NAME_MAX} autoFocus placeholder={tr('Ex.: Pr. João', 'Ej.: Pr. João')} onChange={e => setN(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && nm && !withPin) go(quick ?? ASK); }} enterKeyHint="go" />
        {!withPin && (quick
          ? <button className="sr-go" disabled={!nm} onClick={() => go(quick)}>{t.remote.enter}</button>
          : <>
            <button className="sr-go" disabled={!nm} onClick={() => go(ASK)}>{tr('Pedir acesso ao operador', 'Pedir acceso al operador')}</button>
            <button className="sr-link" onClick={() => setWithPin(true)}>{tr('Tenho o PIN', 'Tengo el PIN')}</button>
          </>)}
        {withPin && <>
          <div className="sr-sub">{tr('PIN que aparece no Avivo (Janelas → Controle remoto). Este celular vai lembrar.', 'PIN que aparece en Avivo (Ventanas → Control remoto). Este celular lo va a recordar.')}</div>
          <input className="sr-code" inputMode="numeric" maxLength={8} value={v} placeholder="····"
            onChange={e => setV(e.target.value.replace(/\D/g, ''))} onKeyDown={e => { if (e.key === 'Enter' && PIN_RE.test(v)) go(v); }} />
          <button className="sr-go" disabled={!nm || !PIN_RE.test(v)} onClick={() => go(v)}>{t.remote.enter}</button>
        </>}
        {msg && <div className="sr-bad">{msg}</div>}
      </div>
    </div>
  );
}

/** Entrada por internet: el código de 6 números de la sala. */
function NetGate({ onCode, wrong }: { onCode: (c: string) => void; wrong: boolean }) {
  const [v, setV] = useState('');
  return (
    <div className="sr-gate">
      <div className="sr-gate-in">
        <Mark />
        <LangToggle />
        <h2>{tr('Controle pela internet', 'Control por internet')}</h2>
        <div className="sr-sub">{tr('Digite o código de 6 números que o Avivo mostra no telão.', 'Escribe el código de 6 números que muestra Avivo en el telão.')}</div>
        <input className="sr-code" inputMode="numeric" maxLength={6} value={v} autoFocus placeholder="······"
          onChange={e => setV(e.target.value.replace(/\D/g, ''))} onKeyDown={e => { if (e.key === 'Enter' && CODE_RE.test(v)) onCode(v); }} />
        {wrong && <div className="sr-bad">{tr('Não consegui entrar nessa sala. Confira o código.', 'No pude entrar a esa sala. Revisa el código.')}</div>}
        <button className="sr-go" disabled={!CODE_RE.test(v)} onClick={() => onCode(v)}>{t.remote.enter}</button>
      </div>
    </div>
  );
}

type Sender = (r: SalaRequest, label: string, key?: string, lockMs?: number) => boolean;
/** Lo que puede este celular (sale de sus permisos). */
interface Can { live: boolean; songs: boolean; bible: boolean; media: boolean; messages: boolean; culto: boolean; chat: boolean }

/** Fila tocable: título, subtítulo, marca de "en vivo" / "enviado" y, si hay, el botón "+ Culto" aparte. */
const Row = memo(function Row({ id, title, sub, lead, thumb, on, sent, disabled, onTap, onAdd }: {
  id: string; title: string; sub?: string; lead?: string | number;
  /** Miniatura: foto o video (id = nombre del archivo), muestra de fondo o ícono de tema. */
  thumb?: 'image' | 'video' | 'swatch' | 'theme';
  on?: boolean; sent?: boolean; disabled?: boolean; onTap: (id: string) => void; onAdd?: (id: string) => void;
}) {
  const row = (
    <button className={`sr-row ${on ? 'on' : ''} ${sent ? 'sent' : ''}`} disabled={disabled} onClick={() => onTap(id)}>
      {thumb ? <span className="sr-lead">{thumb === 'swatch' ? <i className="sr-swatch" /> : thumb === 'theme' ? <Icon size={20}>{THEME_ICON}</Icon> : <Thumb name={id} type={thumb} />}</span>
        : lead != null && <span className="sr-lead">{lead}</span>}
      <span className="sr-rt"><span className="sr-t">{title}</span>{sub && <span className="sr-s">{sub}</span>}</span>
      {sent ? <span className="sr-tag ok">{tr('enviado', 'enviado')}</span> : on ? <span className="sr-tag">{tr('ao vivo', 'en vivo')}</span> : <span className="sr-chev" aria-hidden>›</span>}
    </button>
  );
  return onAdd
    ? <div className="sr-rw">{row}<button className="sr-act add" aria-label={tr('Adicionar ao culto', 'Agregar al culto')} onClick={() => onAdd(id)}>+ {tr('Culto', 'Culto')}</button></div>
    : row;
});

/** Botoncito al costado de una fila. */
const Act = ({ label, onClick, children, danger }: { label: string; onClick: () => void; children: ReactNode; danger?: boolean }) => (
  <button className={`sr-act ${danger ? 'danger' : ''}`} aria-label={label} title={label} onClick={onClick}>{children}</button>
);
const Empty = ({ children }: { children: ReactNode }) => <div className="sr-empty">{children}</div>;
const Head = ({ children, right }: { children: ReactNode; right?: ReactNode }) => <div className="sr-head"><span>{children}</span>{right}</div>;

/** Lo que está en el telão: título, n/N, el texto y el que sigue. */
const LiveCard = memo(function LiveCard({ title, n, total, text, next, mode, big }: {
  title: string | null; n: number; total: number; text?: string; next?: string; mode: ScreenMode; big?: boolean;
}) {
  return (
    <div className={`sr-now ${mode !== 'normal' ? 'muted' : ''} ${big ? 'big' : ''}`}>
      <div className="sr-now-h">
        <span className="sr-now-t">{title ?? t.panes.nothingLive}</span>
        {mode !== 'normal' && <span className="sr-modetag">{MODE_NAME[mode]}</span>}
        {title && total > 0 && <span className="sr-count">{n}/{total}</span>}
      </div>
      <div className="sr-text">{text || (title ? '—' : tr('Nada na tela', 'Nada en pantalla'))}</div>
      {next && <div className="sr-next"><span>{tr('Segue:', 'Sigue:')}</span>{next}</div>}
    </div>
  );
});

const MODE_NAME: Record<ScreenMode, string> = { normal: '', black: tr('Preto', 'Negro'), logo: 'Logo', clear: tr('Limpo', 'Limpio') } as Record<ScreenMode, string>;
const MODES: { m: ScreenMode; hint: string }[] = [
  { m: 'black', hint: tr('tela preta', 'pantalla negra') },
  { m: 'logo', hint: tr('só o logo', 'solo el logo') },
  { m: 'clear', hint: tr('sem a letra', 'sin la letra') },
];

/** Una fila de modos: Preto, Logo, Limpo (tocar de nuevo vuelve a lo normal) y Tirar (saca lo que está al aire). */
const Modes = memo(function Modes({ mode, onAir, send }: { mode: ScreenMode; onAir: boolean; send: Sender }) {
  const set = (m: ScreenMode) => { const to = mode === m ? 'normal' : m; send({ t: 'cmd', cmd: { t: 'mode', mode: to } }, to === 'normal' ? tr('tela normal', 'pantalla normal') : MODE_NAME[m].toLowerCase(), `mode:${m}`, 250); };
  return (
    <div className="sr-modes">
      {MODES.map(x => <button key={x.m} className={mode === x.m ? 'on' : ''} aria-pressed={mode === x.m} onClick={() => set(x.m)}><b>{MODE_NAME[x.m]}</b><small>{x.hint}</small></button>)}
      <button className="end" disabled={!onAir} onClick={() => send({ t: 'cmd', cmd: { t: 'end' } }, tr('tirar da tela', 'quitar de la pantalla'), 'end', 300)}>
        <b>{tr('Tirar', 'Quitar')}</b><small>{tr('tira da tela', 'quita de pantalla')}</small>
      </button>
    </div>
  );
});

const VideoCtl = memo(function VideoCtl({ send }: { send: Sender }) {
  return (
    <div className="sr-modes sr-video">
      <button onClick={() => send({ t: 'cmd', cmd: { t: 'media', m: { a: 'play' } } }, tr('tocar vídeo', 'reproducir video'), 'vplay', 250)}><b>▶ {tr('Tocar', 'Reproducir')}</b></button>
      <button onClick={() => send({ t: 'cmd', cmd: { t: 'media', m: { a: 'pause' } } }, tr('pausar vídeo', 'pausar video'), 'vpause', 250)}><b>⏸ {tr('Pausar', 'Pausar')}</b></button>
      <button onClick={() => send({ t: 'cmd', cmd: { t: 'media', m: { a: 'stop' } } }, tr('parar vídeo', 'parar video'), 'vstop', 250)}><b>■ {tr('Parar', 'Parar')}</b></button>
    </div>
  );
});

/** Partes de lo que está al aire (una fila por sección: Estrofa 1, Coro…); tocar = ir ahí. */
function Parts({ slides, idx, sig, send }: { slides: SalaSlide[]; idx: number; sig: string; send: Sender }) {
  const [open, setOpen] = useState(() => { try { return sessionStorage.getItem(PARTS_KEY) !== '0'; } catch { return true; } });
  const slidesRef = useLatest(slides);
  const groups = useMemo(() => {
    const g: { label: string; first: number; text: string }[] = [];
    slidesRef.current.forEach((s, i) => {
      const prev = g[g.length - 1];
      // Diapositivas seguidas de la misma sección (o sin etiqueta tras una con etiqueta) van juntas.
      if (prev && (!s.label ? prev.label !== '' : s.label === prev.label)) return;
      g.push({ label: s.label, first: i, text: (s.text || '').split('\n')[0] });
    });
    return g;
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  if (groups.length < 2) return null;
  let cur = -1;
  groups.forEach((x, i) => { if (x.first <= idx) cur = i; });
  const toggle = () => setOpen(o => { try { sessionStorage.setItem(PARTS_KEY, o ? '0' : '1'); } catch { /* nada */ } return !o; });
  return (
    <>
      <button className="sr-fold" onClick={toggle} aria-expanded={open}><span>{open ? '▾' : '▸'} {tr('Partes', 'Partes')}</span><span className="sr-dim">{groups.length}</span></button>
      {open && (
        <div className="sr-list">
          {groups.map((x, i) => (
            <button key={x.first} className={`sr-part ${i === cur ? 'on' : ''}`} onClick={() => send({ t: 'cmd', cmd: { t: 'goto', index: x.first } }, partLabel(x.label) || `${x.first + 1}`, `p${x.first}`, 250)}>
              <b>{partLabel(x.label) || x.first + 1}</b><span>{x.text || '—'}</span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}

/** Culto de hoy. `edit`: subir, bajar y quitar (el operador guarda). Tocar una fila la pone al aire (con permiso). */
function CultoList({ state, send, sentKey, edit, canTap }: { state: SalaState; send: Sender; sentKey: string | null; edit?: boolean; canTap: boolean }) {
  const pl = state.playlist;
  const plRef = useLatest(pl);
  const tap = useCallback((id: string) => { if (canTap) send({ t: 'entry', id }, plRef.current.find(x => x.id === id)?.title ?? tr('item', 'ítem'), `entry:${id}`); }, [send, canTap, plRef]);
  if (!pl.length) return <Empty>{tr('O culto de hoje está vazio. Use “+ Culto” nas músicas, versículos e mídias.', 'El culto de hoy está vacío. Usa “+ Culto” en canciones, versículos y medios.')}</Empty>;
  return (
    <>
      <Head right={<span className="sr-dim">{pl.length}</span>}>{tr('Culto de hoje', 'Culto de hoy')}</Head>
      <div className="sr-list">
        {pl.map((e, i) => edit ? (
          <div key={e.id} className="sr-rw">
            <Row id={e.id} title={e.title} sub={e.kind === 'song' ? undefined : e.kind} lead={i + 1} on={state.title === e.title} sent={sentKey === `entry:${e.id}`} disabled={!canTap} onTap={tap} />
            <span className="sr-acts">
              <Act label={tr('Subir', 'Subir')} onClick={() => i > 0 && send({ t: 'cultoMove', id: e.id, to: i - 1 }, e.title, `mv:${e.id}`, 150)}>▲</Act>
              <Act label={tr('Descer', 'Bajar')} onClick={() => i < pl.length - 1 && send({ t: 'cultoMove', id: e.id, to: i + 1 }, e.title, `mv:${e.id}`, 150)}>▼</Act>
              <Act label={tr('Tirar do culto', 'Quitar del culto')} danger onClick={() => send({ t: 'cultoRemove', id: e.id }, e.title, `rm:${e.id}`)}>✕</Act>
            </span>
          </div>
        ) : <Row key={e.id} id={e.id} title={e.title} sub={e.kind === 'song' ? undefined : e.kind} lead={i + 1} on={state.title === e.title} sent={sentKey === `entry:${e.id}`} disabled={!canTap} onTap={tap} />)}
      </div>
    </>
  );
}

/* ---------- Áreas ---------- */

const FIND_MAX = 8;
/** Una sola caja: "jo 3 16" proyecta el versículo; si no, busca entre las músicas. */
function QuickFind({ state, can, send, sentKey }: { state: SalaState | null; can: Can; send: Sender; sentKey: string | null }) {
  const [q, setQ] = useState('');
  const songs = state?.songs;
  const songsRef = useLatest(songs);
  const sig = songs ? `${songs.length}|${songs[0]?.id}|${songs[songs.length - 1]?.id}` : '-';
  const idx = useMemo(() => (songsRef.current ?? []).map(s => ({ s, n: norm(`${s.title} ${s.author ?? ''}`), tn: norm(s.title) })), [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  const qt = q.trim();
  const ref = useMemo(() => (can.bible && qt ? parseReference(qt) : null), [qt, can.bible]);
  const found = useMemo(() => {
    const words = norm(qt).split(' ').filter(Boolean);
    if (!can.songs || !words.length) return [];
    const list = idx.filter(x => words.every(w => x.n.includes(w)));
    return list.sort((a, b) => Number(b.tn.startsWith(words[0])) - Number(a.tn.startsWith(words[0])));
  }, [idx, qt, can.songs]);
  const tapSong = useCallback((id: string) => send({ t: 'song', query: id }, songsRef.current?.find(x => x.id === id)?.title ?? tr('música', 'canción'), `song:${id}`), [send, songsRef]);
  const addSong = useCallback((id: string) => send({ t: 'cultoAdd', song: id }, `+ ${songsRef.current?.find(x => x.id === id)?.title ?? ''}`, `add:${id}`), [send, songsRef]);
  const goRef = () => send({ t: 'verse', ref: qt }, qt, 'ref');
  const addRef = () => send({ t: 'cultoAdd', verse: qt }, `+ ${qt}`, 'addref');
  const askSong = () => send({ t: 'song', query: qt }, qt, 'q');
  const submit = () => {
    if (!qt) return;
    if (ref) goRef();
    else if (found[0]) tapSong(found[0].s.id);
    else if (can.songs && songs === undefined) askSong();
  };
  const liveSong = state?.kind === 'song' ? state.title : null;
  const ph = can.songs && can.bible ? tr('Música ou jo 3 16', 'Canción o jn 3 16') : can.songs ? tr('Buscar música…', 'Buscar canción…') : tr('jo 3 16', 'jn 3 16');
  return (
    <>
      <form className="sr-search" onSubmit={e => { e.preventDefault(); submit(); }}>
        <Icon size={18}>{SEARCH_ICON}</Icon>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={ph} autoCorrect="off" autoCapitalize="none" spellCheck={false} enterKeyHint="go" aria-label={ph} />
        {q && <button type="button" className="sr-x" onClick={() => setQ('')} aria-label={tr('Apagar', 'Borrar')}>✕</button>}
      </form>
      {!!qt && (ref || found.length > 0 || (can.songs && songs === undefined)) && (
        <div className="sr-list">
          {ref && <Row id="ref" title={`${tr('Projetar', 'Proyectar')} ${qt}`} sub={tr('Bíblia', 'Biblia')} lead="§" sent={sentKey === 'ref' || sentKey === 'addref'} onTap={goRef} onAdd={can.culto ? addRef : undefined} />}
          {found.slice(0, FIND_MAX).map(x => <Row key={x.s.id} id={x.s.id} title={x.s.title} sub={x.s.author} on={liveSong === x.s.title}
            sent={sentKey === `song:${x.s.id}` || sentKey === `add:${x.s.id}`} onTap={tapSong} onAdd={can.culto ? addSong : undefined} />)}
          {can.songs && songs === undefined && <Row id="q" title={`${tr('Projetar música', 'Proyectar canción')} “${qt}”`} sent={sentKey === 'q'} onTap={askSong} />}
        </div>
      )}
      {found.length > FIND_MAX && <div className="sr-more">{tr(`Mais ${found.length - FIND_MAX}. Continue digitando para refinar.`, `${found.length - FIND_MAX} más. Sigue escribiendo para afinar.`)}</div>}
      {!!qt && !ref && !found.length && songs !== undefined && <Empty>{can.songs ? `${tr('Nenhuma música parece com', 'Ninguna canción se parece a')} “${qt}”.` : tr('Não entendi a referência. Ex.: jo 3 16', 'No entendí la referencia. Ej.: jn 3 16')}</Empty>}
    </>
  );
}

function AreaVivo({ state, can, send, sentKey }: { state: SalaState | null; can: Can; send: Sender; sentKey: string | null }) {
  const slides = state?.slides ?? [];
  const idx = state?.index ?? -1;
  const mode = state?.mode ?? 'normal';
  const readOnly = !can.live && !can.songs && !can.bible;
  return (
    <>
      <LiveCard title={state?.title ?? null} n={idx + 1} total={slides.length} text={slides[idx]?.text} next={slides[idx + 1]?.text} mode={mode} big={readOnly} />
      {can.live && <Modes mode={mode} onAir={!!state?.title} send={send} />}
      {can.live && state?.kind === 'video' && <VideoCtl send={send} />}
      {(can.songs || can.bible) && <QuickFind state={state} can={can} send={send} sentKey={sentKey} />}
      {can.live && slides.length > 1 && <Parts slides={slides} idx={idx} sig={`${state?.title}|${slides.length}|${slides[0]?.label}|${slides[slides.length - 1]?.label}`} send={send} />}
      {can.live && state && <CultoList state={state} send={send} sentKey={sentKey} canTap />}
    </>
  );
}

function AreaBiblia({ state, can, send }: { state: SalaState | null; can: Can; send: Sender }) {
  const [ref, setRef] = useState('');
  const [book, setBook] = useState<number | null>(null);
  const [books, setBooks] = useState(false);
  const onAir = state?.kind === 'bible' && !!state.title;
  const cur = onAir ? parseReference(state!.title!) : null;
  const go = (text: string, key: string) => send({ t: 'verse', ref: text }, text, key);
  const info = book ? BOOKS[book - 1] : null;
  const chap = (d: number) => cur && go(`${bookName(BOOKS[cur.book - 1])} ${cur.chapter + d}`, `ch${d}`);
  const slides = state?.slides ?? [];
  const idx = state?.index ?? -1;
  return (
    <>
      {onAir && <LiveCard title={state!.title} n={idx + 1} total={slides.length} text={slides[idx]?.text} next={slides[idx + 1]?.text} mode={state!.mode} />}
      {/* La referencia queda escrita después de proyectar: así "+ Culto" sigue sirviendo. */}
      <form className="sr-search gold" onSubmit={e => { e.preventDefault(); if (ref.trim()) go(ref.trim(), 'ref'); }}>
        <input value={ref} onChange={e => setRef(e.target.value)} placeholder={tr('jo 3 16', 'jn 3 16')} aria-label={tr('Referência', 'Referencia')} autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" />
        {ref && <button type="button" className="sr-x" onClick={() => setRef('')} aria-label={tr('Apagar', 'Borrar')}>✕</button>}
        <button className="sr-go sm" disabled={!ref.trim()}>{tr('Projetar', 'Proyectar')}</button>
        {can.culto && <button type="button" className="sr-go sm ghost" disabled={!ref.trim()} onClick={() => send({ t: 'cultoAdd', verse: ref.trim() }, `+ ${ref.trim()}`, 'addref')}>+ {tr('Culto', 'Culto')}</button>}
      </form>
      <div className="sr-hint">{tr('Livro, capítulo e versículo: “sl 23”, “1 co 13 4”, “jo 3 16-18”.', 'Libro, capítulo y versículo: “sal 23”, “1 co 13 4”, “jn 3 16-18”.')}</div>
      {cur && (
        <div className="sr-chap">
          <button disabled={cur.chapter <= 1} onClick={() => chap(-1)}>◀ {tr('Cap.', 'Cap.')} {cur.chapter - 1}</button>
          <b>{bookName(BOOKS[cur.book - 1])} {cur.chapter}</b>
          <button disabled={cur.chapter >= BOOKS[cur.book - 1].chapters} onClick={() => chap(1)}>{tr('Cap.', 'Cap.')} {cur.chapter + 1} ▶</button>
        </div>
      )}
      <button className="sr-fold" onClick={() => { setBooks(v => !v); setBook(null); }} aria-expanded={books}>
        <span>{books ? '▾' : '▸'} {tr('Livros', 'Libros')}</span>{info && <span className="sr-dim">{bookName(info)}</span>}
      </button>
      {books && (info ? (
        <>
          <Head right={<button className="sr-link" onClick={() => setBook(null)}>{tr('← Livros', '← Libros')}</button>}>{bookName(info)} · {info.chapters} {tr('cap.', 'cap.')}</Head>
          <div className="sr-nums">
            {Array.from({ length: info.chapters }, (_, i) => i + 1).map(n => (
              <button key={n} className={cur?.book === info.n && cur.chapter === n ? 'on' : ''} onClick={() => { const r = `${bookName(info)} ${n}`; setRef(r); go(r, `c${n}`); }}>{n}</button>
            ))}
          </div>
        </>
      ) : (
        [[tr('Antigo Testamento', 'Antiguo Testamento'), 0, 39], [tr('Novo Testamento', 'Nuevo Testamento'), 39, 66]].map(([name, a, b]) => (
          <div key={name as string}>
            <Head>{name}</Head>
            <div className="sr-books">
              {BOOKS.slice(a as number, b as number).map(bk => <button key={bk.n} className={cur?.book === bk.n ? 'on' : ''} onClick={() => setBook(bk.n)}>{bookName(bk)}</button>)}
            </div>
          </div>
        ))
      ))}
    </>
  );
}

/** Chat a pantalla completa: solo la lista se desplaza; arriba una línea con lo que está al aire. */
const AreaChat = memo(function AreaChat({ air, quick, mine, onSend, onRetry }: {
  air: string | null; quick: [string, string][]; mine: (m: ChatMsg) => boolean; onSend: (t: string) => boolean; onRetry: (m: ChatLine) => void;
}) {
  const msgs = useStore(chatS);
  const draft = useStore(draftS);
  return (
    <div className="sr-chatarea">
      {air && <div className="sr-air">{air}</div>}
      <ChatView msgs={msgs} quick={quick} mine={mine} onSend={onSend} onRetry={onRetry} draft={draft} oneRow />
    </div>
  );
});

/** Último mensaje del chat en una línea (en Ao vivo y Bíblia); tocar abre el chat. */
function ChatStrip({ onOpen }: { onOpen: () => void }) {
  const msgs = useStore(chatS);
  const unread = useStore(unreadS);
  const last = msgs[msgs.length - 1];
  if (!last) return null;
  return (
    <button className={`sr-strip ${unread ? 'new' : ''}`} onClick={onOpen} aria-label={tr('Abrir o chat', 'Abrir el chat')}>
      <b>{last.from}:</b><span>{last.text}</span>{unread > 0 && <i className="sr-cnt">{unread}</i>}
    </button>
  );
}
function UnreadBadge() {
  const n = useStore(unreadS);
  return n > 0 ? <i className="sr-badge num">{n > 9 ? '9+' : n}</i> : null;
}

/* ---------- Menú ⋯ ---------- */

function TabMedios({ state, can, send, sentKey }: { state: SalaState | null; can: Can; send: Sender; sentKey: string | null }) {
  const [asBg, setAsBg] = useState(false);
  const [q, setQ] = useState('');
  const media = state?.media;
  const bgs = state?.backgrounds;
  const mediaRef = useLatest(media);
  const bgsRef = useLatest(bgs);
  const asBgRef = useLatest(asBg);
  const sig = media ? `${media.length}|${media[0]?.name}|${media[media.length - 1]?.name}` : '-';
  const all = useMemo(() => (mediaRef.current ?? []).map(m => ({ m, n: norm(m.name) })), [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  const nq = norm(q);
  const list = useMemo(() => (nq ? all.filter(x => x.n.includes(nq)) : all), [all, nq]);
  const label = (n: string) => n.replace(/\.[^.]+$/, '');
  const tapMedia = useCallback((name: string) => send(asBgRef.current ? { t: 'background', id: `media:${name}` } : { t: 'media', name }, label(name), `m:${name}`), [send, asBgRef]);
  const addMedia = useCallback((name: string) => send({ t: 'cultoAdd', media: name }, `+ ${label(name)}`, `addm:${name}`), [send]);
  const tapBg = useCallback((id: string) => send({ t: 'background', id }, bgsRef.current?.find(b => b.id === id)?.name ?? tr('fundo', 'fondo'), `b:${id}`), [send, bgsRef]);
  const liveTitle = state?.kind === 'image' || state?.kind === 'video' ? state.title : null;
  return (
    <>
      {asBg && <div className="sr-hint warn">{tr('Modo fundo: tocar troca o fundo, não projeta.', 'Modo fondo: tocar cambia el fondo, no proyecta.')}</div>}
      {asBg && !!bgs?.length && (
        <>
          <Head>{tr('Fundos animados', 'Fondos animados')}</Head>
          <div className="sr-list">{bgs.map(b => <Row key={b.id} id={b.id} title={b.name} thumb="swatch" sent={sentKey === `b:${b.id}`} onTap={tapBg} />)}</div>
        </>
      )}
      <Head right={<span className="sr-dim">{list.length}</span>}>{asBg ? tr('Fotos e vídeos como fundo', 'Fotos y videos como fondo') : tr('Fotos e vídeos', 'Fotos y videos')}</Head>
      {!!media?.length && (
        <div className="sr-search">
          <Icon size={18}>{SEARCH_ICON}</Icon>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder={tr('Filtrar por nome…', 'Filtrar por nombre…')} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          {q && <button className="sr-x" onClick={() => setQ('')} aria-label={tr('Apagar', 'Borrar')}>✕</button>}
        </div>
      )}
      {!!list.length && (
        <div className="sr-list">
          {list.map(({ m }) => <Row key={m.name} id={m.name} title={label(m.name)} sub={m.type === 'video' ? tr('Vídeo', 'Video') : tr('Foto', 'Foto')} thumb={m.type}
            on={!asBg && liveTitle === label(m.name)} sent={sentKey === `m:${m.name}` || sentKey === `addm:${m.name}`} onTap={tapMedia} onAdd={!asBg && can.culto ? addMedia : undefined} />)}
        </div>
      )}
      {!list.length && <Empty>{media === undefined ? tr('Este Avivo não compartilha fotos nem vídeos.', 'Este Avivo no comparte fotos ni videos.') : media.length ? tr(`Nada parece com “${q}”.`, `Nada se parece a “${q}”.`) : tr('O perfil ainda não tem fotos nem vídeos.', 'El perfil no tiene fotos ni videos todavía.')}</Empty>}
      <button className="sr-fold" onClick={() => setAsBg(v => !v)}>
        <span>{asBg ? tr('← Voltar a projetar', '← Volver a proyectar') : tr('Usar como fundo…', 'Usar como fondo…')}</span>
      </button>
    </>
  );
}

function TabTemas({ state, send, sentKey }: { state: SalaState | null; send: Sender; sentKey: string | null }) {
  const themes = state?.themes;
  const themesRef = useLatest(themes);
  const tap = useCallback((id: string) => send({ t: 'theme', id }, themesRef.current?.find(x => x.id === id)?.name ?? tr('tema', 'tema'), `t:${id}`), [send, themesRef]);
  if (!themes) return <Empty>{tr('Este Avivo não compartilha seus temas.', 'Este Avivo no comparte sus temas.')}</Empty>;
  if (!themes.length) return <Empty>{tr('Não há temas salvos. Eles são criados no Avivo, no computador (coluna Temas).', 'No hay temas guardados. Se crean desde Avivo en la compu (columna Temas).')}</Empty>;
  return (
    <>
      {!state?.title && <div className="sr-hint warn">{tr('Não há nada ao vivo: coloque uma música ou um versículo e depois escolha o tema.', 'No hay nada en vivo: pon una canción o un versículo y luego elige el tema.')}</div>}
      <Head right={<span className="sr-dim">{themes.length}</span>}>{tr('Tema do que está ao vivo', 'Tema de lo que está en vivo')}</Head>
      <div className="sr-list">
        {themes.map(th => <Row key={th.id} id={th.id} title={th.name} thumb="theme" on={state?.themeId === th.id} sent={sentKey === `t:${th.id}`} disabled={!state?.title} onTap={tap} />)}
      </div>
    </>
  );
}

function TabAvisos({ state, send }: { state: SalaState | null; send: Sender }) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const anns = state?.announcements;
  const running = !!state?.announcing;
  return (
    <>
      <div className={`sr-ann ${running ? 'on' : ''}`}>
        <div className="sr-ann-top">
          <span className="sr-led" />
          <b>{running ? tr('Passando avisos', 'Pasando anuncios') : tr('Avisos parados', 'Anuncios detenidos')}</b>
        </div>
        <button className={`sr-go ${running ? 'stop' : ''}`} disabled={!running && !anns?.length}
          onClick={() => send({ t: 'announcements', action: running ? 'stop' : 'start' }, running ? tr('parar avisos', 'detener anuncios') : tr('passar avisos', 'pasar anuncios'), 'ann', 900)}>
          {running ? tr('Parar avisos', 'Detener anuncios') : tr('Passar avisos', 'Pasar anuncios')}
        </button>
        {anns?.length ? <ol className="sr-ann-list">{anns.map((a, i) => <li key={i}>{a.title}</li>)}</ol> : <div className="sr-hint">{anns ? tr('Não há avisos salvos (são criados em Ferramentas do Avivo).', 'No hay anuncios guardados (se crean en Herramientas de Avivo).') : tr('Este Avivo não compartilha seus avisos.', 'Este Avivo no comparte sus anuncios.')}</div>}
      </div>
      <Head>{tr('Aviso rápido', 'Aviso rápido')}</Head>
      <form className="sr-quick" onSubmit={e => { e.preventDefault(); if (text.trim() && send({ t: 'text', title: title.trim() || tr('Aviso', 'Aviso'), text: text.trim() }, title.trim() || tr('aviso', 'aviso'), 'text', 900)) { setText(''); setTitle(''); } }}>
        <input value={title} onChange={e => setTitle(e.target.value)} placeholder={tr('Título (opcional)', 'Título (opcional)')} maxLength={80} />
        <textarea value={text} onChange={e => setText(e.target.value)} placeholder={tr('Texto para a tela.\nUma linha em branco separa os slides.', 'Texto para la pantalla.\nUna línea en blanco separa diapositivas.')} rows={4} />
        <button className="sr-go gold" disabled={!text.trim()}>{tr('Projetar aviso', 'Proyectar aviso')}</button>
      </form>
    </>
  );
}

/** Menú ⋯ (hoja que sube desde abajo): lo que el celular puede hacer además de las áreas, idioma y Sair. */
function Sheet({ items, state, can, send, sentKey, onClose, onLeave }: {
  items: PhoneMenu[]; state: SalaState | null; can: Can; send: Sender; sentKey: string | null; onClose: () => void; onLeave: () => void;
}) {
  const [view, setView] = useState<PhoneMenu | null>(null);
  return (
    <div className="sr-sheet-bg" onClick={onClose}>
      <div className="sr-sheet" role="dialog" aria-modal aria-label={view ? MENU_LABEL[view] : tr('Menu', 'Menú')} onClick={e => e.stopPropagation()}>
        <div className="sr-sheet-h">
          {view ? <button className="sr-link" onClick={() => setView(null)}>← {MENU_LABEL[view]}</button> : <b>{tr('Menu', 'Menú')}</b>}
          <button className="sr-x" onClick={onClose} aria-label={tr('Fechar', 'Cerrar')}>✕</button>
        </div>
        <div className="sr-sheet-body">
          {!view && <>
            {items.map(i => (
              <button key={i} className="sr-mi" onClick={() => setView(i)}>
                <span>{MENU_LABEL[i]}{i === 'avisos' && state?.announcing && <span className="sr-on-tag">{tr('passando', 'pasando')}</span>}{i === 'culto' && !!state?.playlist.length && <span className="sr-dim"> · {state.playlist.length}</span>}</span>
                <span className="sr-dim">›</span>
              </button>
            ))}
            <div className="sr-mi static"><span>{tr('Idioma', 'Idioma')}</span><LangToggle /></div>
            <button className="sr-mi danger" onClick={onLeave}><span>{tr('Sair', 'Salir')}</span></button>
          </>}
          {view === 'medios' && <TabMedios state={state} can={can} send={send} sentKey={sentKey} />}
          {view === 'avisos' && <TabAvisos state={state} send={send} />}
          {view === 'temas' && <TabTemas state={state} send={send} sentKey={sentKey} />}
          {view === 'culto' && (state ? <CultoList state={state} send={send} sentKey={sentKey} edit canTap={can.live} /> : <Empty>{tr('Conectando…', 'Conectando…')}</Empty>)}
        </div>
      </div>
    </div>
  );
}

/* ---------- Pantalla principal ---------- */

type Stop = 'blocked' | 'replaced' | 'busy';

export function SalaRemote() {
  const [name, setName] = useState(() => { try { return cutName(localStorage.getItem(NAME_KEY) ?? ''); } catch { return ''; } });
  const [code, setCode] = useState<string | null>(() => {
    if (!IS_LAN) {
      const c = params.get('c');
      if (c && codeOk(c)) return c;
      try { return sessionStorage.getItem(KEY); } catch { return null; }
    }
    // Red local: el nombre va antes que todo (también con el PIN del QR).
    let n = '';
    try { n = cutName(localStorage.getItem(NAME_KEY) ?? ''); } catch { /* nada */ }
    if (!n) return null;
    return qrPin ?? savedPin();
  });
  const [gateMsg, setGateMsg] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<SalaState | null>(null);
  const [status, setStatus] = useState<RoomStatus>('off');
  const [host, setHost] = useState(false);
  const [failures, setFailures] = useState(0);
  const [ready, setReady] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [stopped, setStopped] = useState<Stop | null>(null);
  const [pending, setPending] = useState(false);
  // Permisos de este celular (red local). null = celular sin llave o por internet: puede todo, como antes.
  const [perms, setPerms] = useState<Perm[] | null>(null);
  const [chatOnlyFlag, setChatOnlyFlag] = useState(false);
  const [devName, setDevName] = useState('');
  const [area, setArea] = useState<PhoneTab>(() => { try { const v = sessionStorage.getItem(AREA_KEY); if (v === 'vivo' || v === 'biblia' || v === 'chat') return v; } catch { /* nada */ } return 'vivo'; });
  const [menu, setMenu] = useState(false);
  const [sentKey, setSentKey] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const sock = useRef<RoomSocket | null>(null);
  const lock = useRef(0);
  /** Área que se ve de verdad (para contar no leídos solo cuando el chat no está a la vista). */
  const visible = useRef<PhoneTab | 'none'>('none');
  const sentCids = useRef(new Set<string>());
  const myName = cutName(devName || name);
  const nameRef = useLatest(name);
  const myNameRef = useLatest(myName);

  // Alto real de la pantalla visible (el teclado del celular la achica): lo usa .sr como alto.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const f = () => document.documentElement.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    f();
    vv.addEventListener('resize', f);
    return () => { vv.removeEventListener('resize', f); document.documentElement.style.removeProperty('--vvh'); };
  }, []);

  useEffect(() => {
    if (!code) return;
    if (!IS_LAN) { try { sessionStorage.setItem(KEY, code); } catch { /* sin almacenamiento */ } }
    // El PIN viene en el QR: se saca de la dirección (que no quede a la vista) y se recuerda al entrar bien.
    if (IS_LAN && params.has('pin')) history.replaceState(null, '', location.pathname);
    setReady(false); setStopped(null); setFailures(0);
    let fails = 0, got = false;
    const onChatMsg = (msg: ChatMsg) => {
      chatS.set(l => addIncoming(l, msg));
      const mine = (!!msg.cid && sentCids.current.has(msg.cid)) || (msg.role === 'phone' && msg.from === myNameRef.current);
      if (!mine && visible.current !== 'chat') { unreadS.set(n => n + 1); vibrate([30, 60, 30]); }
    };
    const onChatError = (cid: string | undefined, reason: string | undefined) => {
      const line = cid ? chatS.get().find(m => m.cid === cid && m.st) : undefined;
      if (line) {
        chatS.set(l => l.map(m => (m === line ? { ...m, st: 'failed' as const } : m)));
        draftS.set(d => ({ text: line.text, n: (d?.n ?? 0) + 1 }));
      }
      showToast(reason === 'rate' ? tr('Muitas mensagens seguidas: espere um pouco.', 'Demasiados mensajes seguidos: espera un poco.') : tr('Mensagem não enviada.', 'Mensaje no enviado.'), true);
    };
    const s = openRoom({
      url: () => IS_LAN
        ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=sala&dev=${encodeURIComponent(devToken())}&name=${encodeURIComponent(cutName(nameRef.current))}${code === ASK ? '' : `&pin=${encodeURIComponent(code)}`}`
        : `${wsBase(PORTAL)}/area/api/avivo/sala/${code}/ws?role=remote`,
      onMessage: (m: FromRoom) => {
        const c = m as any;
        // Conectado de verdad recién con el primer `mode` o `state` (el servidor ya aceptó el PIN o la llave).
        if (c.type === 'mode' || c.type === 'state') {
          if (!got) {
            got = true; fails = 0; setFailures(0); setReady(true);
            if (IS_LAN) { try { localStorage.setItem(LAN_KEY, code); } catch { /* nada */ } }
          }
          setReloading(false);
        }
        if (c.type === 'chat.history' && Array.isArray(c.msgs)) { chatS.set(l => mergeHistory(c.msgs, l)); return; }
        if (c.type === 'chat.msg' && c.msg) { onChatMsg(c.msg); return; }
        if (c.type === 'chat.error') { onChatError(c.cid, c.reason); return; }
        if (c.type === 'mode') {
          if (c.pending) { setPending(true); return; }
          if (Array.isArray(c.perms)) { setPending(false); setPerms(c.perms); if (typeof c.name === 'string') setDevName(c.name); }
          if (c.chatOnly) { setPending(false); setChatOnlyFlag(true); }
          return;
        }
        if (m.type === 'state') setState(m.state);
        else if (m.type === 'peers') setHost(m.host);
        else if (m.type === 'error') showToast(m.error, true);
      },
      onStatus: st => { setStatus(st); if (st === 'connecting' && !got && ++fails >= 3) setFailures(fails); },
      onClose: (cc, reason) => {
        switch (cc) {
          case 4001: // PIN malo o bloqueado por intentos: no reintenta, olvida el PIN y vuelve a la entrada con el motivo.
            forgetPin(); qrPin = null; setGateMsg(reason || tr('PIN incorreto.', 'PIN incorrecto.')); setCode(null); return true;
          case 4003: setStopped('blocked'); setPending(false); return true;
          case 4004: setStopped('replaced'); setPending(false); return true;
          case 4006: setStopped('busy'); setPending(false); return true;
          case 4007: // El operador lo quitó: olvida el PIN y pide acceso de nuevo.
            forgetPin(); setPerms(null); setPending(false); setChatOnlyFlag(false);
            setGateMsg(tr('O operador tirou este celular da lista. Peça acesso de novo.', 'El operador quitó este celular de la lista. Pide acceso de nuevo.'));
            setCode(null); return true;
          case 4005: setReloading(true); setChatOnlyFlag(false); return false; // cambiaron sus permisos: reconecta y los recibe
        }
        return false;
      },
    });
    sock.current = s;
    const wake = () => { if (document.visibilityState === 'visible') s.wake(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      s.close();
      if (sock.current === s) sock.current = null;
    };
  }, [code, nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { try { sessionStorage.setItem(AREA_KEY, area); } catch { /* nada */ } }, [area]);
  useEffect(() => { if (!sentKey) return; const id = setTimeout(() => setSentKey(null), 900); return () => clearTimeout(id); }, [sentKey]);

  /** Manda un pedido; evita toques repetidos (lockMs) y muestra "Enviado: …". */
  const send = useCallback<Sender>((r, label, key, lockMs = 500) => {
    const now = Date.now();
    if (now < lock.current) return false;
    if (!sock.current?.send({ type: 'req', req: r })) { showToast(tr('Sem conexão com o Avivo', 'Sin conexión con Avivo'), true); return false; }
    lock.current = now + lockMs;
    showToast(`${tr('Enviado', 'Enviado')}: ${label}`);
    if (key) setSentKey(key);
    vibrate(12);
    return true;
  }, []);

  // Chat: el mensaje aparece al instante como "enviando…" y se confirma con el eco que trae su `cid`.
  const chatSend = useCallback((text: string): boolean => {
    const cid = newCid();
    sentCids.current.add(cid);
    const line: ChatLine = { id: `local-${cid}`, at: Date.now(), from: myNameRef.current || 'Celular', role: 'phone', text, cid, st: 'sending' };
    chatS.set(l => [...l, line].slice(-200));
    const fail = () => chatS.set(l => l.map(m => (m.cid === cid && m.st === 'sending' ? { ...m, st: 'failed' as const } : m)));
    if (!sock.current?.send({ type: 'chat.send', text, name: myNameRef.current, cid })) { fail(); showToast(tr('Sem conexão com o Avivo', 'Sin conexión con Avivo'), true); }
    else setTimeout(fail, 8000); // sin eco ni error en 8 s: se puede reintentar
    return true;
  }, [myNameRef]);
  const chatRetry = useCallback((m: ChatLine) => { chatS.set(l => l.filter(x => x !== m)); chatSend(m.text); }, [chatSend]);
  const mine = useCallback((m: ChatMsg) => (!!m.cid && sentCids.current.has(m.cid)) || (m.role === 'phone' && m.from === myNameRef.current), [myNameRef]);

  const P = perms ?? PROFILES.operador;
  const pk = P.join(',');
  const can = useMemo<Can>(() => {
    const has = (p: Perm) => P.includes(p);
    return { live: has('live'), songs: has('songs'), bible: has('bible'), media: has('media'), messages: has('messages'), culto: has('culto'), chat: IS_LAN && has('chat') };
  }, [pk]); // eslint-disable-line react-hooks/exhaustive-deps
  const tabs = useMemo(() => tabsFor(P).filter(x => IS_LAN || x !== 'chat'), [pk]); // eslint-disable-line react-hooks/exhaustive-deps
  const chatOnlyMode = IS_LAN && (chatOnlyFlag || (!!perms && isChatOnly(perms)));
  const curArea: PhoneTab = chatOnlyMode ? 'chat' : tabs.includes(area) ? area : tabs[0] ?? 'vivo';
  const mainUp = !!code && ready && !stopped && !pending && !reloading;
  visible.current = mainUp ? curArea : 'none';
  useEffect(() => { if (mainUp && curArea === 'chat') unreadS.set(0); }, [mainUp, curArea]);

  const saveName = (n: string) => { setName(n); try { localStorage.setItem(NAME_KEY, n); } catch { /* nada */ } };
  const leave = () => {
    forgetPin();
    setCode(null); setState(null); setPending(false); setStopped(null); setPerms(null); setChatOnlyFlag(false);
    setReady(false); setReloading(false); setMenu(false); setGateMsg(null); setDevName('');
    chatS.set([]); unreadS.set(0); sentCids.current.clear();
  };

  if (!code || (failures >= 6 && !ready)) {
    if (IS_LAN) {
      const msg = code ? tr('Não consegui falar com o Avivo. Ele está aberto e neste mesmo Wi-Fi?', 'No pude hablar con Avivo. ¿Está abierto y en este mismo Wi-Fi?') : gateMsg;
      return <LanGate name={name} msg={msg} onGo={(n, c) => { saveName(n); setGateMsg(null); setFailures(0); setCode(c); setNonce(x => x + 1); }} />;
    }
    return <NetGate wrong={!!code} onCode={c => { setFailures(0); setCode(c); setNonce(x => x + 1); }} />;
  }
  const exit = <button className="sr-out" onClick={leave}>{tr('Sair', 'Salir')}</button>;
  if (stopped === 'blocked') return <Screen title={tr('Celular bloqueado', 'Celular bloqueado')} sub={tr('O operador bloqueou este celular. Fale com ele se foi engano.', 'El operador bloqueó este celular. Habla con él si fue un error.')}>{exit}</Screen>;
  if (stopped === 'replaced') return (
    <Screen title={tr('Aberto em outra aba deste celular', 'Abierto en otra pestaña de este celular')} sub={tr('Só uma aba pode controlar por vez.', 'Solo una pestaña puede controlar a la vez.')}>
      <button className="sr-go" onClick={() => setNonce(x => x + 1)}>{tr('Usar aqui', 'Usar aquí')}</button>{exit}
    </Screen>
  );
  if (stopped === 'busy') return (
    <Screen title={tr('Muitos celulares esperando', 'Demasiados celulares esperando')} sub={tr('Tente em instantes.', 'Intenta en un momento.')}>
      <button className="sr-go" onClick={() => setNonce(x => x + 1)}>{tr('Tentar de novo', 'Intentar de nuevo')}</button>{exit}
    </Screen>
  );
  if (pending) return (
    <Screen title={tr('Aguardando o operador…', 'Esperando al operador…')}
      sub={`${name ? `${name}: ` : ''}${tr('o operador precisa aprovar este celular no Avivo. Não feche esta tela.', 'el operador tiene que aprobar este celular en Avivo. No cierres esta pantalla.')}`}>{exit}</Screen>
  );
  if (!ready || reloading) return (
    <Screen title={reloading ? tr('Reconectando…', 'Reconectando…') : tr('Conectando…', 'Conectando…')}
      sub={reloading ? tr('O operador mudou o que este celular pode fazer.', 'El operador cambió lo que este celular puede hacer.') : undefined}>{exit}</Screen>
  );

  const online = status === 'on';
  const dot = !online ? 'wait' : host || chatOnlyMode ? 'ok' : 'host';
  const dotLabel = !online ? tr('Sem conexão: reconectando…', 'Sin conexión: reconectando…') : host || chatOnlyMode ? tr('Conectado ao Avivo', 'Conectado a Avivo') : tr('O Avivo (operador) não está aberto', 'Avivo (operador) no está abierto');
  const header = (
    <header className="sr-top">
      <div className="sr-bar">
        <span className={`sr-dot ${dot}`} title={dotLabel} role="img" aria-label={dotLabel} />
        <b>{APP_NAME}</b>
        <span className="sr-who">{IS_LAN ? myName : code}</span>
        {dot !== 'ok' && <span className="sr-conn">{!online ? tr('reconectando…', 'reconectando…') : tr('Avivo fechado', 'Avivo cerrado')}</span>}
        <button className="sr-menu" onClick={() => setMenu(true)} aria-label={tr('Menu', 'Menú')} aria-haspopup="dialog">⋯</button>
      </div>
    </header>
  );
  const sheet = menu && <Sheet items={chatOnlyMode ? [] : menuFor(P)} state={state} can={can} send={send} sentKey={sentKey} onClose={() => setMenu(false)} onLeave={leave} />;
  const quick = can.live ? QUICK_PHONE : QUICK_GENERIC;

  // Só chat: la conversación a pantalla completa, sin barra.
  if (chatOnlyMode) return (
    <div className="sr">
      {header}
      <Toast />
      <main className="sr-chatmain solo"><AreaChat air={null} quick={quick} mine={mine} onSend={chatSend} onRetry={chatRetry} /></main>
      {sheet}
    </div>
  );

  const slides = state?.slides ?? [];
  const idx = state?.index ?? -1;
  const onAir = !!state?.title && slides.length > 0;
  const canNav = can.live || (can.bible && state?.kind === 'bible');
  const showNav = onAir && canNav && (curArea === 'vivo' || (curArea === 'biblia' && state?.kind === 'bible'));
  const showStrip = can.chat && curArea !== 'chat';
  const showBar = tabs.length > 1;
  const air = state?.title ? `${tr('no ar', 'al aire')}: ${state.title}${slides.length ? ` ${idx + 1}/${slides.length}` : ''}` : tr('nada no ar', 'nada al aire');

  return (
    <div className={`sr ${typing && curArea !== 'chat' ? 'typing' : ''}`}
      onFocus={e => { if (/^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) setTyping(true); }}
      onBlur={() => setTyping(false)}>
      {header}
      <Toast />
      {curArea === 'chat'
        ? <main className="sr-chatmain"><AreaChat air={air} quick={quick} mine={mine} onSend={chatSend} onRetry={chatRetry} /></main>
        : (
          <main className="sr-main">
            {curArea === 'vivo' && <AreaVivo state={state} can={can} send={send} sentKey={sentKey} />}
            {curArea === 'biblia' && <AreaBiblia state={state} can={can} send={send} />}
          </main>
        )}
      {(showStrip || showNav || showBar) && (
        <footer className="sr-bottom">
          {showStrip && <ChatStrip onOpen={() => setArea('chat')} />}
          {showNav && (
            <div className="sr-nav">
              <button onClick={() => send({ t: 'cmd', cmd: { t: 'prev' } }, tr('anterior', 'anterior'), undefined, 200)}><span>◀</span> {curArea === 'biblia' ? tr('Anterior', 'Anterior') : tr('Voltar', 'Atrás')}</button>
              <button className="next" onClick={() => send({ t: 'cmd', cmd: { t: 'next' } }, tr('próximo', 'siguiente'), undefined, 200)}>{curArea === 'biblia' ? tr('Próximo', 'Siguiente') : tr('PRÓXIMO', 'SIGUIENTE')} <span>▶</span></button>
            </div>
          )}
          {showBar && (
            <nav className="sr-tabs">
              {tabs.map(x => (
                <button key={x} className={curArea === x ? 'on' : ''} onClick={() => setArea(x)} aria-current={curArea === x}>
                  <Icon>{AREAS[x].icon}</Icon><span>{AREAS[x].label}</span>
                  {x === 'chat' && <UnreadBadge />}
                </button>
              ))}
            </nav>
          )}
        </footer>
      )}
      {sheet}
    </div>
  );
}
