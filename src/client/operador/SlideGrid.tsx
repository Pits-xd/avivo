import { askConfirm, askText } from './dialogs';
import { stripKw } from '../../shared/theme';
import { useEffect, useRef, useState } from 'react';
import { useOp, sameItem } from './ctx';
import { t, tr, lang } from '../i18n';
import { Icon } from './icons';
import { PanelHandle } from './PanelHandle';
import './presentations.css';
import { api } from '../api';
import { slideNumber } from '../../shared/slides';
import { askRemoveFromBank } from './bankAdmin';
import { openMenu } from './ContextMenu';
import { slideMenu, songMenu } from './menus';
import { ytIdOf, ytThumb } from '../../shared/youtube';

function kindColor(label: string) {
  const l = label.toLowerCase();
  if (l.startsWith('coro') || l.startsWith('pre') || l.startsWith('pré') || l.startsWith('refr')) return 'var(--gold)';
  if (l.startsWith('puente') || l.startsWith('ponte') || l.startsWith('final')) return 'var(--green)';
  return 'var(--blue)';
}

/** Columna 2 (Holyrics): barra de íconos, historial y las diapositivas como filas de texto. Clic = seleccionar (vista previa), doble clic = al vivo desde ese slide (como Holyrics). */
export function SlideGrid() {
  const op = useOp();
  const item = op.preview.item;
  const isLive = sameItem(item, op.live.state.item);
  const [grid, setGrid] = useState(false);
  const [showHist, setShowHist] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const focusIdx = isLive ? op.live.state.index : op.preview.index;
  useEffect(() => {
    if (focusIdx >= 0) listRef.current?.children[focusIdx]?.scrollIntoView({ block: item?.kind === 'bible' ? 'center' : 'nearest', behavior: 'smooth' });
  }, [focusIdx, item]);

  const song = item?.kind === 'song' ? op.songs.find(s => s.id === item.refId) : undefined;
  // Historial como Holyrics: cuándo se proyectó esta canción.
  const [plays, setPlays] = useState<{ at: number }[]>([]);
  useEffect(() => { if (song) api.plays(song.id).then(setPlays).catch(() => setPlays([])); else setPlays([]); }, [song?.id, op.live.state.item?.refId]);
  const auto = op.live.state.auto;
  /** Clic = solo seleccionar (azul). Con "un clic manda al vivo" activado en Ajustes, también proyecta. */
  const click = (i: number) => {
    if (!item) return;
    op.setPreview({ item, index: i });
    if (op.settings.clickLive === true) op.goLive(item, i);
  };
  /** Doble clic = proyectar desde este slide. */
  const dbl = (i: number) => { if (item) { op.setPreview({ item, index: i }); op.goLive(item, i); } };
  const num = (i: number) => String(slideNumber(item!, i)).padStart(2, '0');
  const body = (s: { lines: string[]; role?: string }) => s.role === 'blank' ? <em className="dim">{tr('— vazio (fundo) —', '— vacío (fondo) —')}</em> : null;
  const live = (i: number) => isLive && op.live.state.index === i;

  return (
    <div className="col2">
      <div className="toolrow" onContextMenu={e => { if (song) openMenu(e, songMenu(op, song)); }}>
        {/* Proyectar */}
        <div className="tr-group">
          <button className="tr-main" title={tr('Apresentar desde o início (F5)', 'Presentar desde el inicio (F5)')} disabled={!item} onClick={() => item && op.goLive(item, 0)}><Icon name="play" /></button>
          <button title={tr('Próximo (→)', 'Siguiente (→)')} onClick={() => op.live.send({ t: 'next' })}><Icon name="next" /></button>
          <button title={auto.running ? tr('Parar apresentação automática', 'Detener presentación automática') : tr('Apresentação automática (avança sozinha)', 'Presentación automática (avanza sola)')} className={auto.running ? 'on' : ''}
            onClick={async () => {
              if (auto.running) return op.live.send({ t: 'auto', action: 'stop' });
              const sec = Number(await askText(tr('Segundos por slide', 'Segundos por diapositiva'), String(auto.intervalMs / 1000)));
              if (sec > 0) op.live.send({ t: 'auto', action: 'start', intervalMs: sec * 1000 });
            }}><Icon name="timer" /></button>
        </div>
        {/* La canción */}
        <div className="tr-group">
          <button title={t.songs.addToPlaylist} disabled={!item} onClick={() => item && op.addToPlaylist(item.kind === 'song' ? { kind: 'song', title: item.title, refId: item.refId } : { kind: 'announcement', title: item.title, data: item })}><Icon name="addList" /></button>
          <button title={song?.favorite ? tr('Remover das favoritas', 'Quitar de favoritas') : tr('Marcar como favorita', 'Marcar como favorita')} disabled={!song} className={song?.favorite ? 'fav' : ''}
            onClick={async () => { if (!song) return; await api.saveSong({ ...song, favorite: !song.favorite }); op.reloadSongs(); }}><Icon name="heart" /></button>
          <button title={t.songs.edit} disabled={!song} onClick={() => song && op.setEditing(song)}><Icon name="edit" /></button>
          <button title={t.songs.delete} disabled={!song} onClick={async () => { if (song && await askRemoveFromBank(song, op.toastMsg)) { await op.reloadSongs(); op.setPreview({ item: null, index: 0 }); return; } if (song && await askConfirm(t.songs.confirmDelete(song.title))) { await api.deleteSong(song.id); op.reloadSongs(); op.setPreview({ item: null, index: 0 }); } }}><Icon name="trash" /></button>
        </div>
        {/* Vista y nueva */}
        <div className="tr-group">
          <button title={grid ? tr('Ver em linhas', 'Ver en filas') : tr('Ver em grade', 'Ver en cuadrícula')} onClick={() => setGrid(g => !g)}><Icon name={grid ? 'rows' : 'grid'} /></button>
          <button title={t.songs.new} onClick={() => op.setEditing('new')}><Icon name="plus" /></button>
        </div>
        <span className="grow" />
        <PanelHandle id="slides" />
      </div>
      {/* Como Holyrics: el Histórico es de la canción (cuándo se tocó) y se abre encima, sin empujar los slides. */}
      {song && (
        <div className="hist-wrap">
          <div className="hist-head" onClick={() => setShowHist(v => !v)}>{t.bible.history} ({plays.length}) <span>{showHist ? '▴' : '▾'}</span></div>
          {showHist && plays.length > 0 && (
            <div className="hist-pop" onMouseLeave={() => setShowHist(false)}>
              {plays.slice(0, 12).map((p, i) => {
                const d = new Date(p.at);
                const days = Math.floor((Date.now() - p.at) / 86400000);
                const ago = days < 1 ? tr('hoje', 'hoy') : days < 30 ? tr(`há ${days} dia${days > 1 ? 's' : ''}`, `hace ${days} día${days > 1 ? 's' : ''}`) : tr(`há ${Math.round(days / 30)} ${Math.round(days / 30) > 1 ? 'meses' : 'mês'}`, `hace ${Math.round(days / 30)} mes${Math.round(days / 30) > 1 ? 'es' : ''}`);
                return (
                  <div key={i} className="hist-item">
                    <b>{d.toLocaleDateString(lang === 'es' ? 'es' : 'pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })}</b>
                    <span>{d.toLocaleDateString(lang === 'es' ? 'es' : 'pt-BR', { weekday: 'short' })} {d.toLocaleTimeString(lang === 'es' ? 'es' : 'pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                    <span className="dim">{ago}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {!item ? <div className="empty" style={{ marginTop: 40 }}>{t.panes.noSelection}</div> : (
        <div ref={listRef} className={grid ? 'slide-grid' : 'slide-rows'}>
          {item.slides.map((s, i) => grid ? (
            <div key={i} className={`card ${op.preview.index === i ? 'sel' : ''} ${live(i) ? 'live' : ''}`} onClick={() => click(i)} onDoubleClick={() => dbl(i)} onContextMenu={e => { click(i); openMenu(e, slideMenu(op, item, i)); }}>
              <div className="lab" style={{ color: kindColor(s.label) }}><span>{s.label}</span><span className="num">{num(i)}</span></div>
              <div className="txt">{s.img ? <img className="pres-img" src={s.thumb ?? s.img} alt="" loading="lazy" /> : body(s) ?? stripKw(s.lines.join('\n'))}</div>
            </div>
          ) : (
            <div key={i} className={`srow ${op.preview.index === i ? 'sel' : ''} ${live(i) ? 'live' : ''} ${s.role ?? ''}`} onClick={() => click(i)} onDoubleClick={() => dbl(i)} onContextMenu={e => { click(i); openMenu(e, slideMenu(op, item, i)); }}>
              {(i === 0 || item.slides[i - 1].label !== s.label) && item.kind !== 'bible' && <div className="srow-lab" style={{ color: kindColor(s.label) }}>{s.label}</div>}
              {item.kind === 'bible' && <span className="vn">{s.label}</span>}
              {isLive && item.kind !== 'bible' && <span className="snum">{num(i)}</span>}
              <div className="srow-txt">
                {s.img ? <img className="pres-img" src={s.thumb ?? s.img} alt="" loading="lazy" /> : item.mediaUrl && !s.lines.length
                  ? (item.kind === 'video' ? (ytIdOf(item.mediaUrl) ? <img src={ytThumb(ytIdOf(item.mediaUrl)!)} alt="" style={{ width: '100%', borderRadius: 4 }} /> : <video src={item.mediaUrl} muted style={{ width: '100%', borderRadius: 4 }} />) : <img src={item.mediaUrl} alt="" style={{ width: '100%', borderRadius: 4 }} />)
                  : body(s) ?? s.lines.map((l, k) => <div key={k} className={k && item.kind === 'bible' ? 'v2' : ''}>{stripKw(l)}</div>)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
