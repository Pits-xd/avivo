// Control remoto por internet (ruta /sala; dentro del portal: /area/avivo/sala). Pensado para el celular.
// Habla solo con la sala del portal (WebSocket role=remote, misma casa → login por cookie).
// Arriba: lo que está en vivo + modos de pantalla. Abajo: Anterior/Siguiente y las pestañas.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { APP_NAME } from '../../shared/brand';
import { CODE_RE, type FromRoom, type SalaRequest, type SalaState } from '../../shared/sala';
import { BOOKS } from '../../shared/bible/books';
import { parseReference } from '../../shared/bible/reference';
import type { ScreenMode } from '../../shared/types';
import { lang, t, tr, setLang, LANGS } from '../i18n';
import { norm } from './core';
import { openRoom, wsBase, type RoomSocket, type RoomStatus } from './socket';
import './sala.css';

const KEY = 'avivo.sala';
/** Remoto de la red local (/remoto): habla con este mismo Avivo; el "código" es el PIN y se recuerda en el celular. */
const IS_LAN = /\/remoto\/?$/.test(location.pathname);
const LAN_KEY = 'avivo.remoto.pin';
const PIN_RE = /^\d{4,8}$/;
const codeOk = (c: string) => (IS_LAN ? PIN_RE : CODE_RE).test(c);
const TAB_KEY = 'avivo.sala.tab';
const params = new URLSearchParams(location.search);
// ?p=https://otro-portal solo para probar contra una sala local (por defecto: este mismo origen).
const PORTAL = params.get('p') || location.origin;

type Tab = 'vivo' | 'canciones' | 'biblia' | 'medios' | 'temas' | 'avisos';
const bookName = (b: { pt: string; es: string }) => (lang === 'es' ? b.es : b.pt);
const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'vivo', label: tr('Ao vivo', 'En vivo'), icon: <path d="M4 5h16v11H4zM8 20h8M12 16v4" /> },
  { id: 'canciones', label: tr('Músicas', 'Canciones'), icon: <path d="M9 18V6l10-2v12M9 18a3 3 0 11-6 0 3 3 0 016 0zm10-2a3 3 0 11-6 0 3 3 0 016 0z" /> },
  { id: 'biblia', label: tr('Bíblia', 'Biblia'), icon: <path d="M6 3h12v18H6zM6 17h12M12 6v6M9.5 8.5h5" /> },
  { id: 'medios', label: tr('Mídias', 'Medios'), icon: <path d="M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6M15.5 9.5h.01" /> },
  { id: 'temas', label: tr('Temas', 'Temas'), icon: <path d="M12 3a9 9 0 100 18c1.6 0 2-1 1.4-2-.7-1.2 0-2.5 1.5-2.5H17a4 4 0 004-4c0-5-4-9.5-9-9.5zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01" /> },
  { id: 'avisos', label: tr('Avisos', 'Avisos'), icon: <path d="M4 10v4h3l6 4V6L7 10zM17 9a4 4 0 010 6" /> },
];

/** PT | ES: este celular guarda o idioma por conta própria (localStorage do navegador). */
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

/** Miniatura (solo en la red local, donde el celular puede abrir los archivos); si no hay, el ícono. */
function Thumb({ name, type }: { name: string; type: 'image' | 'video' }) {
  const [bad, setBad] = useState(false);
  if (!IS_LAN || bad) return <Icon size={20}>{KIND_ICON[type]}</Icon>;
  const src = type === 'image' ? `/media/${encodeURIComponent(name)}` : `/media-thumb/${encodeURIComponent(name)}`;
  return <img className="sr-thumb" src={src} alt="" loading="lazy" onError={() => setBad(true)} />;
}

function Gate({ onCode, wrong }: { onCode: (c: string) => void; wrong: boolean }) {
  const [v, setV] = useState('');
  if (IS_LAN) {
    return (
      <div className="sr-gate">
        <div className="sr-gate-in">
          <img src={`${import.meta.env.BASE_URL}avivo-mark.svg`} alt="" style={{ width: 96 }} />
          <LangToggle />
          <h2>{tr('Controle remoto', 'Control remoto')}</h2>
          <div className="sr-sub">{tr('Digite o PIN que aparece no Avivo (Janelas → Controle remoto). Este celular vai lembrar.', 'Escribe el PIN que aparece en Avivo (Ventanas → Control remoto). Este celular lo va a recordar.')}</div>
          <input className="sr-code" inputMode="numeric" maxLength={8} value={v} autoFocus placeholder="····"
            onChange={e => setV(e.target.value.replace(/\D/g, ''))} onKeyDown={e => { if (e.key === 'Enter' && PIN_RE.test(v)) onCode(v); }} />
          {wrong && <div className="sr-bad">{tr('PIN incorreto ou o Avivo está fechado.', 'PIN incorrecto o Avivo está cerrado.')}</div>}
          <button className="sr-go" disabled={!PIN_RE.test(v)} onClick={() => onCode(v)}>{t.remote.enter}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="sr-gate">
      <div className="sr-gate-in">
        <img src={`${import.meta.env.BASE_URL}avivo-mark.svg`} alt="" style={{ width: 96 }} />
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

/** Fila tocable de una lista: título, subtítulo opcional, marca de "en vivo" y de "enviado". */
const Row = memo(function Row({ id, title, sub, lead, on, sent, disabled, onTap, extra }: {
  id: string; title: string; sub?: string; lead?: ReactNode; on?: boolean; sent?: boolean; disabled?: boolean; onTap: (id: string) => void;
  /** Botones al costado (agregar al culto, mover, quitar). */
  extra?: ReactNode;
}) {
  const row = (
    <button className={`sr-row ${on ? 'on' : ''} ${sent ? 'sent' : ''}`} disabled={disabled} onClick={() => onTap(id)}>
      {lead && <span className="sr-lead">{lead}</span>}
      <span className="sr-rt"><span className="sr-t">{title}</span>{sub && <span className="sr-s">{sub}</span>}</span>
      {sent ? <span className="sr-tag ok">{tr('enviado', 'enviado')}</span> : on ? <span className="sr-tag">{tr('ao vivo', 'en vivo')}</span> : null}
    </button>
  );
  return extra ? <div className="sr-rw">{row}<span className="sr-acts">{extra}</span></div> : row;
});

/** Botoncito al costado de una fila. */
const Act = ({ label, onClick, children, danger }: { label: string; onClick: () => void; children: ReactNode; danger?: boolean }) => (
  <button className={`sr-act ${danger ? 'danger' : ''}`} aria-label={label} title={label} onClick={onClick}>{children}</button>
);

/** Lista del culto de hoy; con "Editar" se mueve y se quita (el operador guarda). */
function CultoList({ state, send, sentKey, onTap }: { state: SalaState; send: Sender; sentKey: string | null; onTap: (id: string) => void }) {
  const [edit, setEdit] = useState(false);
  const pl = state.playlist;
  return (
    <>
      <Head right={<span className="sr-dim">{pl.length} · <button className="sr-link" onClick={() => setEdit(v => !v)}>{edit ? tr('Pronto', 'Listo') : tr('Editar', 'Editar')}</button></span>}>{tr('Culto de hoje', 'Culto de hoy')}</Head>
      <div className="sr-list">
        {pl.map((e, i) => (
          <Row key={e.id} id={e.id} title={e.title} sub={e.kind === 'song' ? undefined : e.kind} lead={i + 1} on={state.title === e.title} sent={sentKey === `entry:${e.id}`} onTap={onTap}
            extra={edit ? (
              <>
                <Act label={tr('Subir', 'Subir')} onClick={() => i > 0 && send({ t: 'cultoMove', id: e.id, to: i - 1 }, e.title, `mv:${e.id}`, 150)}>▲</Act>
                <Act label={tr('Descer', 'Bajar')} onClick={() => i < pl.length - 1 && send({ t: 'cultoMove', id: e.id, to: i + 1 }, e.title, `mv:${e.id}`, 150)}>▼</Act>
                <Act label={tr('Tirar do culto', 'Quitar del culto')} danger onClick={() => send({ t: 'cultoRemove', id: e.id }, e.title, `rm:${e.id}`)}>✕</Act>
              </>
            ) : undefined} />
        ))}
      </div>
    </>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <div className="sr-empty">{children}</div>;
const Head = ({ children, right }: { children: ReactNode; right?: ReactNode }) => <div className="sr-head"><span>{children}</span>{right}</div>;

/* ---------- Pestañas ---------- */

function TabVivo({ state, send, sentKey }: { state: SalaState | null; send: Sender; sentKey: string | null }) {
  const slides = state?.slides ?? [];
  const idx = state?.index ?? -1;
  const act = useRef<HTMLButtonElement | null>(null);
  useEffect(() => { act.current?.scrollIntoView({ block: 'nearest' }); }, [idx, state?.title]);
  const tapEntry = useCallback((id: string) => send({ t: 'entry', id }, state?.playlist.find(x => x.id === id)?.title ?? tr('item', 'ítem'), `entry:${id}`), [state?.playlist, send]);
  if (!slides.length) {
    return (
      <>
        <Empty>{tr('Não há nada ao vivo. Comece pelo culto de hoje ou escolha uma música, um versículo ou uma foto nas abas de baixo.', 'No hay nada en vivo. Empieza con el culto de hoy o elige una canción, un versículo o una foto en las pestañas de abajo.')}</Empty>
        {!!state?.playlist.length && <CultoList state={state} send={send} sentKey={sentKey} onTap={tapEntry} />}
      </>
    );
  }
  return (
    <div className="sr-slides">
      {slides.map((s, i) => (
        <button key={i} ref={i === idx ? act : undefined} className={`sr-slide ${i === idx ? 'on' : ''}`}
          onClick={() => send({ t: 'cmd', cmd: { t: 'goto', index: i } }, s.label || `${i + 1}`, `s${i}`, 250)}>
          <span className="sr-n">{s.label || i + 1}</span><span className="sr-st">{s.text || '—'}</span>
        </button>
      ))}
    </div>
  );
}

const MAX_SHOWN = 60;
function TabCanciones({ state, send, sentKey }: { state: SalaState | null; send: Sender; sentKey: string | null }) {
  const [q, setQ] = useState('');
  const [letter, setLetter] = useState('');
  const songs = state?.songs;
  const idx = useMemo(() => (songs ?? []).map(s => ({ s, n: norm(`${s.title} ${s.author ?? ''}`), tn: norm(s.title) })), [songs]);
  const letters = useMemo(() => [...new Set(idx.map(x => (/[a-z]/.test(x.tn[0] ?? '') ? x.tn[0].toUpperCase() : '#')))].sort(), [idx]);
  const found = useMemo(() => {
    const words = norm(q).split(' ').filter(Boolean);
    let list = idx;
    if (words.length) list = idx.filter(x => words.every(w => x.n.includes(w)));
    else if (letter) list = idx.filter(x => (/[a-z]/.test(x.tn[0] ?? '') ? x.tn[0].toUpperCase() : '#') === letter);
    if (words.length) {
      const first = words[0];
      list = [...list].sort((a, b) => Number(b.tn.startsWith(first)) - Number(a.tn.startsWith(first)));
    }
    return list;
  }, [idx, q, letter]);
  const tap = useCallback((id: string) => {
    const s = songs?.find(x => x.id === id);
    send({ t: 'song', query: id }, s?.title ?? tr('música', 'canción'), `song:${id}`);
  }, [songs, send]);
  const tapEntry = useCallback((id: string) => {
    const e = state?.playlist.find(x => x.id === id);
    send({ t: 'entry', id }, e?.title ?? tr('item', 'ítem'), `entry:${id}`);
  }, [state?.playlist, send]);
  const searching = !!q.trim();
  const liveSong = state?.kind === 'song' ? state.title : null;
  return (
    <>
      <div className="sr-search">
        <Icon size={18}><path d="M11 4a7 7 0 105 12l4 4M11 4a7 7 0 010 14" /></Icon>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={songs?.length ? tr(`Buscar entre ${songs.length} músicas…`, `Buscar entre ${songs.length} canciones…`) : tr('Buscar música…', 'Buscar canción…')} autoCorrect="off" autoCapitalize="none" spellCheck={false} />
        {q && <button className="sr-x" onClick={() => setQ('')} aria-label={tr('Apagar', 'Borrar')}>✕</button>}
      </div>
      {!searching && !!state?.playlist.length && <CultoList state={state} send={send} sentKey={sentKey} onTap={tapEntry} />}
      {songs === undefined
        ? <Empty>{tr('Este Avivo não compartilha a lista de músicas. Digite o título acima e a busca será feita lá.', 'Este Avivo no comparte su lista de canciones. Escribe el título arriba y se buscará allá.')}
          {q.trim() && <button className="sr-go sm" onClick={() => send({ t: 'song', query: q.trim() }, q.trim(), 'q')}>{tr('Projetar', 'Proyectar')} “{q.trim()}”</button>}</Empty>
        : (
          <>
            {!searching && (
              <div className="sr-letters">
                <button className={!letter ? 'on' : ''} onClick={() => setLetter('')}>{tr('Todas', 'Todas')}</button>
                {letters.map(l => <button key={l} className={letter === l ? 'on' : ''} onClick={() => setLetter(l)}>{l}</button>)}
              </div>
            )}
            <Head right={<span className="sr-dim">{found.length}</span>}>{searching ? tr('Resultados', 'Resultados') : letter ? tr(`Com ${letter}`, `Con ${letter}`) : tr('Biblioteca', 'Biblioteca')}</Head>
            <div className="sr-list">
              {found.slice(0, MAX_SHOWN).map(x => <Row key={x.s.id} id={x.s.id} title={x.s.title} sub={x.s.author} on={liveSong === x.s.title} sent={sentKey === `song:${x.s.id}` || sentKey === `add:${x.s.id}`} onTap={tap}
                extra={<Act label={tr('Adicionar ao culto', 'Agregar al culto')} onClick={() => send({ t: 'cultoAdd', song: x.s.id }, `+ ${x.s.title}`, `add:${x.s.id}`)}>＋</Act>} />)}
            </div>
            {found.length > MAX_SHOWN && <div className="sr-more">{tr('Mostrando', 'Mostrando')} {MAX_SHOWN} {tr('de', 'de')} {found.length}. {tr('Continue digitando para refinar.', 'Sigue escribiendo para afinar.')}</div>}
            {!found.length && <Empty>{tr('Nenhuma música parece com', 'Ninguna canción se parece a')} “{q}”.</Empty>}
          </>
        )}
    </>
  );
}

function TabBiblia({ state, send }: { state: SalaState | null; send: Sender }) {
  const [ref, setRef] = useState('');
  const [book, setBook] = useState<number | null>(null);
  const cur = state?.kind === 'bible' && state.title ? parseReference(state.title) : null;
  const go = (text: string, key: string) => send({ t: 'verse', ref: text }, text, key);
  const info = book ? BOOKS[book - 1] : null;
  const chap = (d: number) => cur && go(`${bookName(BOOKS[cur.book - 1])} ${cur.chapter + d}`, `ch${d}`);
  return (
    <>
      <form className="sr-search gold" onSubmit={e => { e.preventDefault(); if (ref.trim()) { if (go(ref.trim(), 'ref')) setRef(''); } }}>
        <input value={ref} onChange={e => setRef(e.target.value)} placeholder={tr('jo 3 16', 'jn 3 16')} autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" />
        <button className="sr-go sm" disabled={!ref.trim()}>{tr('Projetar', 'Proyectar')}</button>
        <button type="button" className="sr-go sm ghost" disabled={!ref.trim()} onClick={() => { if (send({ t: 'cultoAdd', verse: ref.trim() }, `+ ${ref.trim()}`, 'addref')) setRef(''); }}>＋ {tr('Culto', 'Culto')}</button>
      </form>
      <div className="sr-hint">{tr('Livro, capítulo e versículo: “sl 23”, “1 co 13 4”, “jo 3 16-18”.', 'Libro, capítulo y versículo: “sal 23”, “1 co 13 4”, “jn 3 16-18”.')}</div>
      {cur && state && (
        <div className="sr-chap">
          <button disabled={cur.chapter <= 1} onClick={() => chap(-1)}>◀ {tr('Cap.', 'Cap.')} {cur.chapter - 1}</button>
          <b>{state.title}</b>
          <button disabled={cur.chapter >= BOOKS[cur.book - 1].chapters} onClick={() => chap(1)}>{tr('Cap.', 'Cap.')} {cur.chapter + 1} ▶</button>
        </div>
      )}
      {info ? (
        <>
          <Head right={<button className="sr-link" onClick={() => setBook(null)}>{tr('← Livros', '← Libros')}</button>}>{bookName(info)} · {info.chapters} {tr('cap.', 'cap.')}</Head>
          <div className="sr-nums">
            {Array.from({ length: info.chapters }, (_, i) => i + 1).map(n => (
              <button key={n} className={cur?.book === info.n && cur.chapter === n ? 'on' : ''} onClick={() => go(`${bookName(info)} ${n}`, `c${n}`)}>{n}</button>
            ))}
          </div>
        </>
      ) : (
        <>
          {[[tr('Antigo Testamento', 'Antiguo Testamento'), 0, 39], [tr('Novo Testamento', 'Nuevo Testamento'), 39, 66]].map(([name, a, b]) => (
            <div key={name as string}>
              <Head>{name}</Head>
              <div className="sr-books">
                {BOOKS.slice(a as number, b as number).map(bk => <button key={bk.n} className={cur?.book === bk.n ? 'on' : ''} onClick={() => setBook(bk.n)}>{bookName(bk)}</button>)}
              </div>
            </div>
          ))}
        </>
      )}
    </>
  );
}

function TabMedios({ state, send, sentKey }: { state: SalaState | null; send: Sender; sentKey: string | null }) {
  const [asBg, setAsBg] = useState(false);
  const [q, setQ] = useState('');
  const media = state?.media;
  const bgs = state?.backgrounds ?? [];
  const nq = norm(q);
  const list = useMemo(() => (media ?? []).filter(m => !nq || norm(m.name).includes(nq)), [media, nq]);
  const label = (n: string) => n.replace(/\.[^.]+$/, '');
  const tapMedia = useCallback((name: string) => send(asBg ? { t: 'background', id: `media:${name}` } : { t: 'media', name }, label(name), `m:${name}`), [asBg, send]);
  const tapBg = useCallback((id: string) => send({ t: 'background', id }, bgs.find(b => b.id === id)?.name ?? tr('fundo', 'fondo'), `b:${id}`), [bgs, send]);
  return (
    <>
      <div className="sr-seg">
        <button className={!asBg ? 'on' : ''} onClick={() => setAsBg(false)}>{tr('Projetar', 'Proyectar')}</button>
        <button className={asBg ? 'on' : ''} onClick={() => setAsBg(true)}>{tr('Como fundo', 'Como fondo')}</button>
      </div>
      {asBg && !!bgs.length && (
        <>
          <Head>{tr('Fundos animados', 'Fondos animados')}</Head>
          <div className="sr-list">{bgs.map(b => <Row key={b.id} id={b.id} title={b.name} lead={<i className="sr-swatch" />} sent={sentKey === `b:${b.id}`} onTap={tapBg} />)}</div>
        </>
      )}
      <Head right={<span className="sr-dim">{list.length}</span>}>{asBg ? tr('Fotos e vídeos como fundo', 'Fotos y videos como fondo') : tr('Fotos e vídeos', 'Fotos y videos')}</Head>
      {!!media?.length && (
        <div className="sr-search">
          <Icon size={18}><path d="M11 4a7 7 0 105 12l4 4M11 4a7 7 0 010 14" /></Icon>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder={tr('Filtrar por nome…', 'Filtrar por nombre…')} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          {q && <button className="sr-x" onClick={() => setQ('')} aria-label={tr('Apagar', 'Borrar')}>✕</button>}
        </div>
      )}
      <div className="sr-list">
        {list.map(m => <Row key={m.name} id={m.name} title={label(m.name)} sub={m.type === 'video' ? tr('Vídeo', 'Video') : tr('Foto', 'Foto')} lead={<Thumb name={m.name} type={m.type} />}
          on={!asBg && (state?.kind === 'image' || state?.kind === 'video') && state.title === label(m.name)} sent={sentKey === `m:${m.name}` || sentKey === `addm:${m.name}`} onTap={tapMedia}
          extra={asBg ? undefined : <Act label={tr('Adicionar ao culto', 'Agregar al culto')} onClick={() => send({ t: 'cultoAdd', media: m.name }, `+ ${label(m.name)}`, `addm:${m.name}`)}>＋</Act>} />)}
      </div>
      {!list.length && <Empty>{media === undefined ? tr('Este Avivo não compartilha fotos nem vídeos.', 'Este Avivo no comparte fotos ni videos.') : media.length ? tr(`Nada parece com “${q}”.`, `Nada se parece a “${q}”.`) : tr('O perfil ainda não tem fotos nem vídeos.', 'El perfil no tiene fotos ni videos todavía.')}</Empty>}
    </>
  );
}

function TabTemas({ state, send, sentKey }: { state: SalaState | null; send: Sender; sentKey: string | null }) {
  const themes = state?.themes;
  const tap = useCallback((id: string) => send({ t: 'theme', id }, themes?.find(x => x.id === id)?.name ?? tr('tema', 'tema'), `t:${id}`), [themes, send]);
  if (!themes) return <Empty>{tr('Este Avivo não compartilha seus temas.', 'Este Avivo no comparte sus temas.')}</Empty>;
  if (!themes.length) return <Empty>{tr('Não há temas salvos. Eles são criados no Avivo, no computador (coluna Temas).', 'No hay temas guardados. Se crean desde Avivo en la compu (columna Temas).')}</Empty>;
  return (
    <>
      {!state?.title && <div className="sr-hint warn">{tr('Não há nada ao vivo: coloque uma música ou um versículo e depois escolha o tema.', 'No hay nada en vivo: pon una canción o un versículo y luego elige el tema.')}</div>}
      <Head right={<span className="sr-dim">{themes.length}</span>}>{tr('Tema do que está ao vivo', 'Tema de lo que está en vivo')}</Head>
      <div className="sr-list">
        {themes.map(th => <Row key={th.id} id={th.id} title={th.name} lead={<Icon size={20}><path d="M12 3a9 9 0 100 18c1.6 0 2-1 1.4-2-.7-1.2 0-2.5 1.5-2.5H17a4 4 0 004-4c0-5-4-9.5-9-9.5z" /></Icon>}
          on={state?.themeId === th.id} sent={sentKey === `t:${th.id}`} disabled={!state?.title} onTap={tap} />)}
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

/* ---------- Pantalla principal ---------- */

export function SalaRemote() {
  const [code, setCode] = useState<string | null>(() => {
    const c = params.get(IS_LAN ? 'pin' : 'c');
    if (c && codeOk(c)) return c;
    try { return IS_LAN ? localStorage.getItem(LAN_KEY) : sessionStorage.getItem(KEY); } catch { return null; }
  });
  const [state, setState] = useState<SalaState | null>(null);
  const [status, setStatus] = useState<RoomStatus>('off');
  const [peers, setPeers] = useState({ host: false, remotes: 0 });
  const [failures, setFailures] = useState(0);
  const [tab, setTab] = useState<Tab>(() => {
    try { const v = sessionStorage.getItem(TAB_KEY) as Tab | null; if (v && TABS.some(x => x.id === v)) return v; } catch { /* sin almacenamiento */ }
    return 'vivo';
  });
  const [toast, setToast] = useState<{ msg: string; bad: boolean } | null>(null);
  const [sentKey, setSentKey] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const sock = useRef<RoomSocket | null>(null);
  const lock = useRef(0);

  useEffect(() => {
    if (!code) return;
    if (!IS_LAN) { try { sessionStorage.setItem(KEY, code); } catch { /* sin almacenamiento */ } }
    // El PIN viene en el QR: se saca de la dirección (que no quede a la vista) y se recuerda al entrar bien.
    if (IS_LAN && params.has('pin')) history.replaceState(null, '', location.pathname);
    let fails = 0;
    sock.current = openRoom({
      url: () => IS_LAN
        ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=sala&pin=${encodeURIComponent(code)}`
        : `${wsBase(PORTAL)}/area/api/avivo/sala/${code}/ws?role=remote`,
      onMessage: (m: FromRoom) => {
        if (m.type === 'state') setState(m.state);
        else if (m.type === 'peers') setPeers({ host: m.host, remotes: m.remotes });
        else if (m.type === 'error') setToast({ msg: m.error, bad: true });
      },
      onStatus: s => {
        setStatus(s);
        if (s === 'on') { fails = 0; setFailures(0); if (IS_LAN) { try { localStorage.setItem(LAN_KEY, code); } catch { /* nada */ } } }
        else if (s === 'connecting' && ++fails >= 3) setFailures(fails);
      },
    });
    return () => { sock.current?.close(); sock.current = null; };
  }, [code]);

  useEffect(() => { try { sessionStorage.setItem(TAB_KEY, tab); } catch { /* nada */ } }, [tab]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), toast.bad ? 3800 : 1800);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => { if (!sentKey) return; const id = setTimeout(() => setSentKey(null), 900); return () => clearTimeout(id); }, [sentKey]);

  /** Manda un pedido; evita toques repetidos (lockMs) y muestra "Enviado: …". */
  const send = useCallback<Sender>((r, label, key, lockMs = 500) => {
    const now = Date.now();
    if (now < lock.current) return false;
    if (!sock.current?.send({ type: 'req', req: r })) { setToast({ msg: tr('Sem conexão com a sala', 'Sin conexión con la sala'), bad: true }); return false; }
    lock.current = now + lockMs;
    setToast({ msg: `${tr('Enviado', 'Enviado')}: ${label}`, bad: false });
    if (key) setSentKey(key);
    try { navigator.vibrate?.(12); } catch { /* sin vibración */ }
    return true;
  }, []);

  if (!code || failures >= 6) return <Gate wrong={!!code} onCode={c => { setFailures(0); setCode(c); }} />;

  const slides = state?.slides ?? [];
  const idx = state?.index ?? -1;
  const cur = slides[idx];
  const next = slides[idx + 1];
  const mode: ScreenMode = state?.mode ?? 'normal';
  const setMode = (m: ScreenMode) => send({ t: 'cmd', cmd: { t: 'mode', mode: mode === m ? 'normal' : m } }, t.modes[mode === m ? 'normal' : m].toLowerCase(), `mode:${m}`, 250);
  const online = status === 'on';
  const state3 = !online ? 'wait' : peers.host ? 'ok' : 'host';
  const label = !online ? tr('Conectando…', 'Conectando…') : peers.host ? `${tr('Avivo conectado', 'Avivo conectado')} · ${peers.remotes} ${peers.remotes === 1 ? tr('controle', 'control') : tr('controles', 'controles')}` : tr('Aguardando o Avivo (anfitrião)', 'Esperando a Avivo (anfitrión)');

  return (
    <div className={`sr ${typing ? 'typing' : ''}`}
      onFocus={e => { if (/^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) setTyping(true); }}
      onBlur={() => setTyping(false)}>
      <header className="sr-top">
        <div className="sr-bar">
          <img src={`${import.meta.env.BASE_URL}avivo-mark.svg`} alt="" />
          <b>{APP_NAME}</b><span className="sr-codechip">{IS_LAN ? location.hostname : code}</span>
          <span className={`sr-dot ${state3}`} title={label} />
          <span className="sr-conn">{label}</span>
          <LangToggle />
          <button className="sr-out" onClick={() => { try { sessionStorage.removeItem(KEY); localStorage.removeItem(LAN_KEY); } catch { /* nada */ } setCode(null); setState(null); }}>{tr('Sair', 'Salir')}</button>
        </div>
        <div className={`sr-now ${mode !== 'normal' ? 'muted' : ''}`}>
          <div className="sr-now-h">
            <span className="sr-now-t">{state?.title ?? t.panes.nothingLive}</span>
            {state?.title && <span className="sr-count">{idx + 1}/{slides.length}</span>}
          </div>
          <div className="sr-text">{cur?.text || (state?.title ? '—' : tr('Nada na tela', 'Nada en pantalla'))}</div>
          {next && <div className="sr-next"><span>{tr('Segue', 'Sigue')}</span>{next.text}</div>}
        </div>
        <div className="sr-modes">
          {(['black', 'clear', 'logo'] as const).map(m => <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{t.modes[m]}</button>)}
          <button className="quit" disabled={mode === 'normal'} onClick={() => send({ t: 'cmd', cmd: { t: 'mode', mode: 'normal' } }, tr('tirar tela especial', 'quitar pantalla especial'), 'mode:n', 250)}>{t.modes.normal}</button>
          <button className="end" disabled={!state?.title} onClick={() => send({ t: 'cmd', cmd: { t: 'end' } }, tr('tirar da tela', 'quitar de la pantalla'), 'end', 300)}>{tr('Encerrar', 'Terminar')}</button>
        </div>
        {state?.kind === 'video' && (
          <div className="sr-modes sr-video">
            <button onClick={() => send({ t: 'cmd', cmd: { t: 'media', m: { a: 'play' } } }, tr('tocar vídeo', 'reproducir video'), 'vplay', 250)}>▶ {tr('Tocar', 'Reproducir')}</button>
            <button onClick={() => send({ t: 'cmd', cmd: { t: 'media', m: { a: 'pause' } } }, tr('pausar vídeo', 'pausar video'), 'vpause', 250)}>⏸ {tr('Pausar', 'Pausar')}</button>
            <button onClick={() => send({ t: 'cmd', cmd: { t: 'media', m: { a: 'stop' } } }, tr('parar vídeo', 'parar video'), 'vstop', 250)}>■ {tr('Parar', 'Parar')}</button>
          </div>
        )}
      </header>

      {toast && <div className={`sr-toast ${toast.bad ? 'bad' : ''}`} role="status">{toast.msg}</div>}

      <main className="sr-main">
        {tab === 'vivo' && <TabVivo state={state} send={send} sentKey={sentKey} />}
        {tab === 'canciones' && <TabCanciones state={state} send={send} sentKey={sentKey} />}
        {tab === 'biblia' && <TabBiblia state={state} send={send} />}
        {tab === 'medios' && <TabMedios state={state} send={send} sentKey={sentKey} />}
        {tab === 'temas' && <TabTemas state={state} send={send} sentKey={sentKey} />}
        {tab === 'avisos' && <TabAvisos state={state} send={send} />}
      </main>

      <footer className="sr-bottom">
        <div className="sr-nav">
          <button onClick={() => send({ t: 'cmd', cmd: { t: 'prev' } }, tr('anterior', 'anterior'), undefined, 200)}><span>◀</span> {tr('Anterior', 'Anterior')}</button>
          <button className="next" onClick={() => send({ t: 'cmd', cmd: { t: 'next' } }, tr('próximo', 'siguiente'), undefined, 200)}>{tr('Próximo', 'Siguiente')} <span>▶</span></button>
        </div>
        <nav className="sr-tabs">
          {TABS.map(x => (
            <button key={x.id} className={tab === x.id ? 'on' : ''} onClick={() => setTab(x.id)} aria-current={tab === x.id}>
              <Icon>{x.icon}</Icon><span>{x.label}</span>
              {x.id === 'avisos' && state?.announcing && <i className="sr-badge" />}
            </button>
          ))}
        </nav>
      </footer>
    </div>
  );
}
