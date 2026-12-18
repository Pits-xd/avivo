import { useEffect, useState } from 'react';
import { api } from '../api';
import { thumbUrl } from '../../shared/presentation';
import { useOp } from './ctx';
import { t, tr } from '../i18n';
import { Icon } from './icons';
import { PanelHandle } from './PanelHandle';
import { MediaOptsEditor } from './MediaPlayer';
import './media-lib.css';
import { openMenu } from './ContextMenu';
import { removeEntry, playlistMenu, moreItems } from './menus';
import { RotulosDock } from './RotulosDock';
import { ObsPanel, ObsStrip } from './ObsPanel';
import { useObs } from '../ws';
import { ChatPanel, OPEN_CHAT_EVENT, useChatUnread } from '../chat/ChatDock';
import { ThemesColumn } from './Themes';
import { useColumns } from './columnsStore';
import { EscalarBanner } from '../escalar/EscalarWatch';
import { entryKey } from '../../shared/escalar';
import '../escalar/escalar.css';

/** Tipo de dato al arrastrar una letra (u otro ítem) desde la biblioteca a la lista del culto. */
export const PL_DRAG = 'application/x-avivo-entry';

const TAB_KEY = 'avivo.col4.tab';

const HAS_CHAT = import.meta.env.MODE !== 'web';
type Col4Tab = 'culto' | 'rotulos' | 'obs' | 'temas' | 'chat';
const TABS: Col4Tab[] = ['culto', 'rotulos', 'obs', 'temas', 'chat'];

/**
 * Columna 4: una pestaña a la vez, a toda la altura: Culto | Rótulos | OBS (con el plugin conectado) |
 * Temas (si la columna "Temas" está oculta, para no tenerlos dos veces) | Chat (no en la versión web).
 * Con OBS conectado, arriba queda fija una tira con el estado (al aire, REC, escena).
 */
export function PlaylistPanel() {
  const cols = useColumns();
  const obs = useObs();
  const unread = useChatUnread();
  const themesCol = !cols.hidden.includes('themes');
  const [tab, setTab] = useState<Col4Tab>(() => { try { const v = localStorage.getItem(TAB_KEY) as Col4Tab; return TABS.includes(v) ? v : 'culto'; } catch { return 'culto'; } });
  const go = (k: Col4Tab) => { setTab(k); try { localStorage.setItem(TAB_KEY, k); } catch { /* sin almacenamiento */ } };
  // La pestaña guardada puede no estar disponible ahora (OBS desconectado, columna Temas visible): se muestra Culto
  // sin borrar la elección, así vuelve sola cuando OBS se conecte.
  const ok = (k: Col4Tab) => (k === 'obs' ? obs.connected : k === 'temas' ? !themesCol : k === 'chat' ? HAS_CHAT : true);
  const cur: Col4Tab = ok(tab) ? tab : 'culto';
  // Abrir el editor de temas (menú, atajos) muestra la pestaña Temas, que es donde vive el editor.
  useEffect(() => {
    const h = () => { if (!themesCol) go('temas'); };
    window.addEventListener('avivo:open-themes', h);
    return () => window.removeEventListener('avivo:open-themes', h);
  }, [themesCol]);
  // Un clic en la alerta del chat abre la pestaña Chat.
  useEffect(() => {
    if (!HAS_CHAT) return;
    const h = () => go('chat');
    window.addEventListener(OPEN_CHAT_EVENT, h);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, h);
  }, []);
  const btn = (k: Col4Tab, label: string) => ok(k) && (
    <button className={cur === k ? 'on' : ''} onClick={() => go(k)}>{label}{k === 'chat' && cur !== 'chat' && unread > 0 && <span className="col4-badge">{unread}</span>}</button>
  );
  return (
    <div className="col4">
      <ObsStrip onOpen={() => go('obs')} />
      <div className="col4-tabs">
        {btn('culto', tr('Culto', 'Culto'))}
        {btn('rotulos', tr('Rótulos', 'Rótulos'))}
        {btn('obs', 'OBS')}
        {btn('temas', tr('Temas', 'Temas'))}
        {btn('chat', tr('Chat', 'Chat'))}
        <span className="grow" />
        <PanelHandle id="playlist" />
      </div>
      {cur === 'culto' && <div className="col4-pane"><CultoList /></div>}
      {cur === 'rotulos' && <RotulosDock embedded />}
      {cur === 'obs' && <ObsPanel embedded />}
      {cur === 'temas' && <ThemesColumn embedded />}
      {cur === 'chat' && <ChatPanel />}
    </div>
  );
}

/** El culto de hoy con pestañas Letras | Medios. */
function CultoList() {
  const op = useOp();
  const [drag, setDrag] = useState<number | null>(null);
  const [filter, setFilter] = useState<'letras' | 'medios'>('letras');
  const [showNotes, setShowNotes] = useState(false);
  const [optsFor, setOptsFor] = useState<string | null>(null);
  // Selección múltiple (Ctrl = alternar, Shift = rango) para "▶ Selecionadas".
  const [sel, setSel] = useState<string[]>([]);
  const [anchor, setAnchor] = useState<number | null>(null);
  const items = op.playlist.items;
  // Miniaturas de los videos (las arma el servidor): url del video → url de la miniatura.
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const hasVideo = items.some(e => e.kind === 'video');
  useEffect(() => {
    if (!hasVideo) return;
    api.media().then(l => setThumbs(Object.fromEntries(l.filter(f => f.thumb).map(f => [f.url, f.thumb!])))).catch(() => {});
  }, [hasVideo, items.length]);
  const isMedia = (k: string) => k === 'image' || k === 'video' || k === 'announcement' || k === 'presentation';
  const shown = items.map((e, i) => ({ e, i })).filter(({ e }) => (filter === 'medios' ? isMedia(e.kind) : !isMedia(e.kind)));

  /** Algo arrastrado desde la biblioteca: se inserta en `at` (o al final). */
  function dropNew(ev: React.DragEvent, at?: number): boolean {
    const raw = ev.dataTransfer.getData(PL_DRAG);
    if (!raw) return false;
    ev.preventDefault();
    try {
      const e = JSON.parse(raw);
      const entry = { ...e, id: Math.random().toString(36).slice(2, 10) };
      const next = [...items];
      next.splice(at ?? next.length, 0, entry);
      op.savePlaylist({ ...op.playlist, items: next });
      op.toastMsg(`${tr('Adicionado ao culto', 'Agregado al culto')}: ${e.title}`);
      // Al soltar un video o imagen se muestra la pestaña Mídias (y una letra, la de Letras).
      setFilter(isMedia(e.kind) ? 'medios' : 'letras');
    } catch { /* dato inválido */ }
    return true;
  }
  function move(from: number, to: number) {
    if (from === to) return;
    const next = [...items];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    op.savePlaylist({ ...op.playlist, items: next });
  }
  const authorOf = (id?: string) => op.songs.find(x => x.id === id)?.author;
  function pick(ev: React.MouseEvent, i: number, id: string) {
    if (ev.shiftKey && anchor != null) {
      const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)];
      setSel(items.slice(a, b + 1).filter(x => x.kind === 'song').map(x => x.id));
    } else if (ev.ctrlKey || ev.metaKey) {
      setSel(cur => (cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]));
      setAnchor(i);
    } else {
      setSel([id]);
      setAnchor(i);
    }
    // Clic simple = cargar en el centro sin proyectar (con Ctrl/Shift solo se arma la selección).
    if (!ev.shiftKey && !ev.ctrlKey && !ev.metaKey) op.selectEntry(i);
  }
  const songEntries = items.filter(x => x.kind === 'song');
  const chosen = items.filter(x => x.kind === 'song' && sel.includes(x.id));
  function choose(id: string) {
    const p = op.playlists.find(x => x.id === id);
    if (p) { op.setPlaylist(p); op.setPlIndex(-1); }
  }
  // Clic derecho en la cabecera/barras del culto (las filas tienen su propio menú y cortan la propagación).
  const headMenu = (e: React.MouseEvent) => openMenu(e, [
    { title: tr('Culto', 'Culto') },
    { label: tr('Apresentar todas', 'Presentar todas'), disabled: !songEntries.length, run: () => op.presentSongs(songEntries) },
    { label: tr('Apresentar selecionadas', 'Presentar seleccionadas'), disabled: !chosen.length, run: () => op.presentSongs(chosen) },
    { label: tr('Adicionar texto…', 'Agregar texto…'), run: () => op.setEditingText({ title: '', text: '' }) },
    { label: tr('Trocar de culto', 'Cambiar de culto'), sub: op.playlists.map(p => ({ label: p.name, checked: p.id === op.playlist.id, run: () => choose(p.id) })) },
    { label: tr('Mostrar anotações', 'Mostrar anotaciones'), checked: showNotes, run: () => setShowNotes(v => !v) },
    ...moreItems(op),
  ]);
  return (
    <>
      <div className="col4-head" onContextMenu={headMenu}>
        <select className="select xs" value={op.playlist.id || ''} onChange={e => choose(e.target.value)} title={tr('Culto', 'Culto')}>
          {!op.playlist.id && <option value="">{op.playlist.name}</option>}
          {op.playlists.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </div>
      <EscalarBanner />
      <div className="notes-head" onClick={() => setShowNotes(v => !v)}>✎ {tr('Anotações', 'Anotaciones')} {op.playlist.notes ? '•' : ''}</div>
      {showNotes && (
        <textarea className="notes" placeholder={tr('Notas do culto (ordem, avisos, quem prega…)', 'Notas del culto (orden, avisos, quién predica…)')} defaultValue={op.playlist.notes ?? ''}
          onBlur={e => op.savePlaylist({ ...op.playlist, notes: e.target.value })} />
      )}
      <div className="ltabs">
        <div className={`ltab ${filter === 'letras' ? 'on' : ''}`} onClick={() => setFilter('letras')}>{tr('Letras', 'Letras')}</div>
        <div className={`ltab ${filter === 'medios' ? 'on' : ''}`} onClick={() => setFilter('medios')}>{tr('Mídias', 'Medios')}</div>
      </div>
      {/* tabIndex: al hacer clic en una fila la lista toma el foco y Del tira ese item (con Desfazer). */}
      <div className="lib-list" tabIndex={-1} style={{ outline: 'none' }}
        onKeyDown={ev => { if (ev.key === 'Delete' && op.plIndex >= 0 && op.plIndex < items.length) { ev.preventDefault(); removeEntry(op, op.plIndex); } }}
        onDragOver={ev => { if (ev.dataTransfer.types.includes(PL_DRAG)) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; } }}
        onDrop={ev => { dropNew(ev); }}>
        {!shown.length && <div className="empty" style={{ fontSize: 11.5 }}>{t.playlist.empty}</div>}
        {shown.map(({ e, i }) => (<div key={e.id}>
          <div draggable onDragStart={() => setDrag(i)} onDragOver={ev => ev.preventDefault()}
            onDrop={ev => { if (dropNew(ev, i)) { ev.stopPropagation(); return; } if (drag != null) move(drag, i); setDrag(null); }}
            style={e.kind === 'header' && e.data?.esc?.color ? ({ '--esc-color': e.data.esc.color } as React.CSSProperties) : undefined}
            className={`lib-row ${e.kind === 'header' ? 'pl-header' : e.kind === 'marker' ? 'pl-marker' : ''} ${op.plIndex === i ? 'sel' : ''} ${sel.includes(e.id) && sel.length > 1 ? 'msel' : ''} ${op.live.state.item?.title === e.title ? 'live' : ''}`}
            onContextMenu={ev => openMenu(ev, playlistMenu(op, i, { selected: chosen, onVideoOpts: e.kind === 'video' ? () => setOptsFor(e.id) : undefined }))}
            onClick={ev => pick(ev, i, e.id)} title={e.kind === 'text' ? `${e.title} (${tr('duplo clique para editar', 'doble clic para editar')})` : tr('Clique: ver · Duplo clique: apresentar', 'Clic: ver · Doble clic: presentar')}
            onDoubleClick={() => { if (e.kind === 'text') op.setEditingText({ entryId: e.id, title: e.title, text: e.data?.text ?? '', themeId: e.data?.themeId }); else op.presentEntry(i); }}>
            <PlThumb kind={e.kind} url={e.data?.url} thumb={e.kind === 'video' ? thumbs[e.data?.url] : e.kind === 'presentation' && e.refId ? thumbUrl(e.refId, 1) : undefined} />
            <span className="r-main">
              <span>{e.kind === 'bible' ? '📖 ' : e.kind === 'countdown' ? '⏱ ' : ''}{e.title}{e.kind === 'countdown' && e.data?.minutes != null ? ` · ${e.data.minutes} min` : ''}</span>
              {e.kind === 'song' && authorOf(e.refId) && <span className="r-sub">{authorOf(e.refId)}</span>}
            </span>
            {entryKey(e) && <span className="pl-key" title={tr('Tom neste culto', 'Tono en este culto')}>{entryKey(e)}</span>}
            {e.data?.esc && e.kind !== 'header' && (e.data.esc.who || (e.data.esc.minutes != null && e.kind !== 'countdown')) && (
              <span className="pl-meta" title={e.data.esc.note ?? undefined}>{[e.data.esc.who, e.data.esc.minutes != null && e.kind !== 'countdown' ? `${e.data.esc.minutes}'` : null].filter(Boolean).join(' · ')}</span>
            )}
            {e.kind === 'video' && (
              <span className={`row-x ${e.data?.media ? 'set' : ''}`} title={tr('Ajustes do vídeo (início, fim, volume, no fim)', 'Ajustes del video (inicio, fin, volumen, al terminar)')}
                onClick={ev => { ev.stopPropagation(); setOptsFor(optsFor === e.id ? null : e.id); }}>⚙</span>
            )}
            <span className="row-x" onClick={ev => { ev.stopPropagation(); op.savePlaylist({ ...op.playlist, items: items.filter((_, k) => k !== i) }); }}>✕</span>
          </div>
          {optsFor === e.id && <MediaOptsEditor entry={e} onClose={() => setOptsFor(null)} />}
        </div>))}
      </div>
      {filter === 'letras' && (
        <div className="play-row" onContextMenu={headMenu}>
          <button className="btn xs" disabled={!songEntries.length} title={tr('Apresentar todas as músicas da lista em sequência', 'Presentar todas las canciones de la lista en secuencia')} onClick={() => op.presentSongs(songEntries)}>▶ {tr('Todos', 'Todos')}</button>
          <button className="btn xs" disabled={!chosen.length} title={tr('Apresentar as músicas selecionadas (Ctrl/Shift+clique) em sequência', 'Presentar las canciones seleccionadas (Ctrl/Shift+clic) en secuencia')} onClick={() => op.presentSongs(chosen)}>▶ {tr('Selecionadas', 'Seleccionadas')}</button>
        </div>
      )}
      <div className="lib-foot" onContextMenu={headMenu}>
        <button className="btn xs" title={t.playlist.addText} onClick={() => op.setEditingText({ title: '', text: '' })}><Icon name="plus" size={12} /> {tr('Texto', 'Texto')}</button>
        <span className="grow" />
        <span className="dim">{items.length}</span>
      </div>
    </>
  );
}

/** Miniatura en la lista del culto (videos, imágenes y presentaciones), como en Holyrics. */
function PlThumb({ kind, url, thumb }: { kind: string; url?: string; thumb?: string }) {
  if (kind !== 'video' && kind !== 'image' && kind !== 'presentation') return null;
  return (
    <span className="pl-thumb">
      {thumb ? <img src={thumb} alt="" loading="lazy" />
        : kind === 'image' && url ? <img src={url} alt="" loading="lazy" />
        : kind === 'video' && url ? <video src={`${url}#t=1`} muted preload="metadata" />
        : null}
    </span>
  );
}
