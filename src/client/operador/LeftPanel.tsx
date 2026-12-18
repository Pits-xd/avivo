import { useEffect, useMemo, useRef, useState } from 'react';
import './search-ui.css';
import { searchSongs, highlightParts } from '../../shared/songSearch';
import { songBoost } from './songUsage';
import { readLyricsPref, writeLyricsPref, SONG_SAVED_EVENT } from './songSearchUi';
import { useOp, songItem, sameItem, textItem, type Tab } from './ctx';
import { api } from '../api';
import { t, tr } from '../i18n';
import type { BankLang, LiveItem } from '../../shared/types';
import { audio } from './audio';
import { PanelHandle } from './PanelHandle';
import { PresentationsPanel } from './PresentationsPanel';
import { BankRowAction } from './BankAdminMenu';
import { api as api2 } from '../api';
import { MediaLibrary } from './MediaLibrary';
import { PL_DRAG } from './Playlist';
import { WebLyrics } from './WebLyrics';
import { IS_WEB } from '../updates';
import { openMenu } from './ContextMenu';
import { songMenu, textMenu } from './menus';
import { useVirtual } from './virtual';

const ROW_H = 24, ROW_H2 = 38; // px; iguales a .lib-list.virt .lib-row en theme.css

type Media = Awaited<ReturnType<typeof api.media>>[number];

const BANK_VIEW_KEY = 'avivo.bankView';
const readBankView = (): BankLang => { try { return localStorage.getItem(BANK_VIEW_KEY) === 'es' ? 'es' : 'pt'; } catch { return 'pt'; } };
const writeBankView = (v: BankLang) => { try { localStorage.setItem(BANK_VIEW_KEY, v); } catch { /* sin almacenamiento */ } };

function Songs() {
  const op = useOp();
  const [q, setQ] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  // Por defecto solo título/autor; la letra es opcional y se recuerda.
  const [inLyrics, setInLyrics] = useState(readLyricsPref);
  // Resaltado con el teclado (↑/↓) mientras el foco sigue en el campo.
  const [hi, setHi] = useState(0);
  // Ventana "Buscar en internet" (letras.mus.br), con lo escrito en el buscador.
  const [web, setWeb] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // Origen: todas, solo el banco central o solo las letras propias de esta iglesia.
  const [src, setSrc] = useState<'all' | 'bank' | 'mine'>('all');
  const hasBank = op.songs.some(s => s.bank || s.fromBank);
  // Con los dos bancos activos (INJ y español), cada uno en su pestaña: nunca se mezclan en la misma lista.
  // Las letras propias de la iglesia salen en las dos.
  const bothBanks = useMemo(() => op.songs.some(s => s.bankLang === 'es') && op.songs.some(s => (s.bank || s.fromBank) && s.bankLang !== 'es'), [op.songs]);
  const [bankView, setBankView] = useState<BankLang>(readBankView);
  const pickBankView = (v: BankLang) => { setBankView(v); writeBankView(v); };
  const list = useMemo(() => {
    const byBank = bothBanks ? op.songs.filter(s => !(s.bank || s.fromBank) || (s.bankLang === 'es' ? 'es' : 'pt') === bankView) : op.songs;
    const bySrc = src === 'bank' ? byBank.filter(s => s.bank || s.fromBank) : src === 'mine' ? byBank.filter(s => !s.bank) : byBank;
    const base = favOnly ? bySrc.filter(s => s.favorite) : bySrc;
    // Las del culto de hoy y las que más se proyectan suben dentro de cada escalón.
    const inCulto = new Set(op.playlist.items.filter(x => x.kind === 'song' && x.refId).map(x => x.refId!));
    return searchSongs(base, q, { lyrics: inLyrics, boost: songBoost(inCulto) });
  }, [op.songs, q, favOnly, src, inLyrics, op.playlist.items, bothBanks, bankView]);
  const cur = Math.min(hi, Math.max(0, list.length - 1));
  useEffect(() => { setHi(0); }, [q, favOnly, src, inLyrics, bankView]);
  // Tras guardar o crear una canción se vacía la búsqueda: la lista no queda filtrada por lo que se escribió antes.
  useEffect(() => {
    const clear = () => { setQ(''); setHi(0); };
    window.addEventListener(SONG_SAVED_EVENT, clear);
    return () => window.removeEventListener(SONG_SAVED_EVENT, clear);
  }, []);
  // Solo se dibujan las filas visibles; el alto de cada una sale del CSS (.lib-list.virt .lib-row / .two).
  const heights = useMemo(() => list.map(x => (x.line ? ROW_H2 : ROW_H)), [list]);
  const v = useVirtual(listRef, heights);
  useEffect(() => { if (q.trim()) v.scrollToIndex(cur); }, [cur, list]); // eslint-disable-line react-hooks/exhaustive-deps
  const selId = op.preview.item?.kind === 'song' ? op.preview.item.refId : undefined;
  const liveId = op.live.state.item?.kind === 'song' ? op.live.state.item.refId : undefined;
  const toggleLyrics = (v: boolean) => { setInLyrics(v); writeLyricsPref(v); };
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const hit = list[cur];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setHi(Math.max(0, Math.min(list.length - 1, cur + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!hit) return;
      // Alt+Enter: al culto. Enter: solo se carga en el centro (selección azul), nunca al vivo.
      if (e.altKey) op.addToPlaylist({ kind: 'song', title: hit.song.title, refId: hit.song.id });
      else op.setPreview({ item: songItem(hit.song, op.settings.maxLines), index: -1 });
    } else if (e.key === 'Escape' && q) {
      // Primer Esc vacía el campo; el segundo sigue su camino (quita el foco).
      e.preventDefault(); e.stopPropagation(); setQ('');
    }
  };
  return (
    <>
      <div className="search-row row" style={{ gap: 4 }}>
        <button className={`fav-toggle ${favOnly ? 'on' : ''}`} title={tr('Só favoritas', 'Solo favoritas')} onClick={() => setFavOnly(v => !v)}>{favOnly ? '♥' : '♡'}</button>
        <input id="song-search" className="input xs" placeholder={tr('Buscar… (Ctrl+F)', 'Buscar… (Ctrl+F)')} value={q} onChange={e => setQ(e.target.value)} onKeyDown={onKey}
          title={tr('↑↓ escolher · Enter ver no centro · Alt+Enter adicionar ao culto · Esc limpar', '↑↓ elegir · Enter ver en el centro · Alt+Enter agregar al culto · Esc limpiar')} />
        {!IS_WEB && <button className="btn xs web-btn" title={tr('Buscar letra na internet (letras.mus.br)', 'Buscar letra en internet (letras.mus.br)')} onClick={() => setWeb(q)}>{tr('Internet', 'Internet')}</button>}
      </div>
      <label className="song-lyr-toggle" title={tr('Por padrão busca só no título e no autor', 'Por defecto busca solo en el título y el autor')}>
        <input type="checkbox" checked={inLyrics} onChange={e => toggleLyrics(e.target.checked)} />
        <span>{tr('buscar também na letra', 'buscar también en la letra')}</span>
      </label>
      {bothBanks && (
        <div className="src-chips bank-tabs" role="tablist">
          {([['pt', tr('Banco INJ', 'Banco INJ')], ['es', tr('Banco em espanhol', 'Banco en español')]] as const).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={bankView === k} className={`chip ${bankView === k ? 'on' : ''}`} onClick={() => pickBankView(k)}>{label}</button>
          ))}
        </div>
      )}
      {hasBank && (
        <div className="src-chips">
          {([['all', tr('Todas', 'Todas')], ['bank', tr('Banco', 'Banco')], ['mine', tr('Minhas', 'Mis letras')]] as const).map(([k, label]) => (
            <button key={k} className={`chip ${src === k ? 'on' : ''}`} onClick={() => setSrc(k)}>{label}</button>
          ))}
        </div>
      )}
      <div className="lib-list virt" ref={listRef}>
        {!op.songs.length && (
          <div className="empty">
            {t.songs.empty}
            {/* Vazio com saída: importar (Holyrics, ProPresenter, OpenLP, TXT) ou escrever a primeira. */}
            <div className="row" style={{ gap: 6, justifyContent: 'center', marginTop: 8 }}>
              <button className="btn xs primary" onClick={() => window.dispatchEvent(new Event('avivo:import-songs'))}>{tr('Importar músicas…', 'Importar canciones…')}</button>
              <button className="btn xs" onClick={() => op.setEditing('new')}>+ {t.songs.new}</button>
            </div>
          </div>
        )}
        {!IS_WEB && q.trim().length >= 2 && !list.length && (
          <button className="lib-web" onClick={() => setWeb(q)}>{tr(`Buscar "${q.trim()}" na internet`, `Buscar "${q.trim()}" en internet`)} <span className="dim">letras.mus.br</span></button>
        )}
        {v.top > 0 && <div style={{ height: v.top }} />}
        {list.slice(v.start, v.end).map(({ song: s, line }, j) => {
          const i = v.start + j;
          // La diapositiva se arma solo al hacer clic (armarla en cada fila era lo más lento con 1000+ canciones).
          const item = () => songItem(s, op.settings.maxLines);
          return (
            <div key={s.id} className={`lib-row ${line ? 'two' : ''} ${selId === s.id ? 'sel' : ''} ${liveId === s.id ? 'live' : ''} ${q.trim() && i === cur ? 'kb' : ''}`}
              onClick={() => op.setPreview({ item: item(), index: -1 })}
              // Doble clic = proyectar (como en Holyrics). Para armar el culto se arrastra a la lista de Letras.
              onDoubleClick={() => { const it = item(); op.setPreview({ item: it, index: 0 }); op.goLive(it, 0); }}
              onContextMenu={e => { op.setPreview({ item: item(), index: -1 }); openMenu(e, songMenu(op, s)); }}
              draggable onDragStart={ev => { ev.dataTransfer.setData(PL_DRAG, JSON.stringify({ kind: 'song', title: s.title, refId: s.id })); ev.dataTransfer.effectAllowed = 'copy'; }}
              title={tr('Clique: ver slides · Duplo clique: apresentar · Arraste para o culto', 'Clic: ver diapositivas · Doble clic: presentar · Arrastra al culto')}>
              {s.favorite && <span style={{ color: '#ff6b81' }}>♥</span>}
              <span className={line ? 'r-main' : 'grow'}>
                <span><Marked text={s.title} q={q} /></span>
                {line && <span className="r-sub"><Marked text={line} q={q} /></span>}
              </span>
              {s.bank && <span className="src-tag" title={s.bankLang === 'es' ? tr('Do banco de músicas em espanhol', 'Del banco de canciones en español') : tr('Do banco de letras', 'Del banco de letras')}>{s.bankLang === 'es' ? 'ES' : 'B'}</span>}
              {s.fromBank && <span className="src-tag mine" title={tr('Sua cópia de uma letra do banco', 'Tu copia de una letra del banco')}>B✎</span>}
              <BankRowAction song={s} />
            </div>
          );
        })}
        {v.bottom > 0 && <div style={{ height: v.bottom }} />}
      </div>
      <div className="lib-foot">
        <button className="btn xs" onClick={() => op.setEditing('new')}>+ {t.songs.new}</button>
        <span className="grow" /><span className="dim">{list.length} {tr('músicas', 'canciones')}</span>
      </div>
      {web !== null && <WebLyrics initial={web} onClose={() => setWeb(null)} />}
    </>
  );
}

/** Texto con lo buscado resaltado (sin acentos ni mayúsculas). */
function Marked({ text, q }: { text: string; q: string }) {
  return <>{highlightParts(text, q).map((p, i) => (p.hit ? <mark key={i} className="song-hit">{p.text}</mark> : <span key={i}>{p.text}</span>))}</>;
}

function Texts() {
  const op = useOp();
  const texts: { id: string; title: string; text: string; themeId?: string }[] = op.settings.texts ?? [];
  const edit = (x?: typeof texts[number]) => op.setEditingText({ target: 'library', libraryId: x?.id, title: x?.title ?? '', text: x?.text ?? '', themeId: x?.themeId });
  return (
    <>
      <div className="lib-list">
        {!texts.length && <div className="empty">{tr('Textos livres (avisos, orações, letras sem música).', 'Textos libres (avisos, oraciones, letras sin música).')}</div>}
        {texts.map(x => {
          const item = { ...textItem(x.title, x.text, x.themeId), refId: x.id };
          return (
            <div key={x.id} className={`lib-row ${sameItem(op.preview.item, item) ? 'sel' : ''}`} onClick={() => op.setPreview({ item, index: -1 })}
              onDoubleClick={() => edit(x)} onContextMenu={e => openMenu(e, textMenu(op, x, texts))} title={tr('Clique: ver · Duplo clique: editar', 'Clic: ver · Doble clic: editar')}>
              <span className="grow">{x.title}</span>
              <span className="row-x" title={t.songs.addToPlaylist} onClick={e => { e.stopPropagation(); op.addToPlaylist({ kind: 'text', title: x.title, data: { text: x.text, ...(x.themeId ? { themeId: x.themeId } : {}) } }); }}>＋</span>
              <span className="row-x" title={t.songs.edit} onClick={e => { e.stopPropagation(); edit(x); }}>✎</span>
              <span className="row-x" onClick={e => { e.stopPropagation(); op.saveSettings({ texts: texts.filter(y => y.id !== x.id) }); }}>✕</span>
            </div>
          );
        })}
      </div>
      <div className="lib-foot"><button className="btn xs" onClick={() => edit()}>+ {tr('Novo texto', 'Nuevo texto')}</button></div>
    </>
  );
}

const TOP: [Tab, string][] = [['audio', tr('Áudio', 'Audio')], ['video', tr('Vídeo', 'Video')], ['imagen', tr('Imagem', 'Imagen')], ['present', tr('Apres.', 'Present.')]];
const SUB: [Tab, string][] = [['letras', tr('Letras', 'Letras')], ['texto', tr('Texto', 'Texto')]];

/** Columna izquierda como en Holyrics: Video | Imagen arriba, Letras | Texto abajo, búsqueda y lista. */
export function LeftPanel() {
  const op = useOp();
  return (
    <div className="col1">
      <div className="ltabs">{TOP.map(([k, l]) => <div key={k} className={`ltab ${op.tab === k ? 'on' : ''}`} onClick={() => op.setTab(k)}>{l}</div>)}</div>
      <div className="ltabs">{SUB.map(([k, l]) => <div key={k} className={`ltab ${op.tab === k ? 'on' : ''}`} onClick={() => op.setTab(k)}>{l}</div>)}<PanelHandle id="left" /></div>
      {op.tab === 'letras' && <Songs />}
      {op.tab === 'texto' && <Texts />}
      {op.tab === 'video' && <MediaLibrary kind="video" />}
      {op.tab === 'imagen' && <MediaLibrary kind="image" />}
      {op.tab === 'audio' && <MediaLibrary kind="audio" />}
      {op.tab === 'present' && <PresentationsPanel />}
      <QuickText />
    </div>
  );
}

/** Texto rápido abajo (como el campo "PIX" de Holyrics): se muestra en pantalla con el check. */
function QuickText() {
  const op = useOp();
  const [text, setText] = useState<string>(op.settings.quickText ?? '');
  useEffect(() => { setText(op.settings.quickText ?? ''); }, [op.settings.quickText]);
  const on = !!op.live.state.message && op.live.state.message.text === text && !!text;
  return (
    <div className="quick-text">
      <input type="checkbox" checked={on} title={tr('Mostrar no telão', 'Mostrar en pantalla')} onChange={e => op.live.send({ t: 'message', text: e.target.checked && text.trim() ? text.trim() : null })} />
      <input className="input xs grow" placeholder={tr('Texto rápido (ex.: PIX da igreja)', 'Texto rápido (ej: PIX de la iglesia)')} value={text}
        onChange={e => setText(e.target.value)} onBlur={() => op.saveSettings({ quickText: text })}
        onKeyDown={e => { if (e.key === 'Enter') { op.saveSettings({ quickText: text }); op.live.send({ t: 'message', text: text.trim() || null }); } }} />
    </div>
  );
}
