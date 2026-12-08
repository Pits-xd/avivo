import { audio, useAudio } from './audio';
import { Icon } from './icons';
import { tr } from '../i18n';
import { openMenu } from './ContextMenu';
import { moreItems } from './menus';
import { useOp } from './ctx';

const fmt = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

/** Panel de audio arriba de la columna en vivo (posición del reproductor en Holyrics). */
/** Reproductor de audio. Sin audio cargado queda en una sola línea (no ocupa alto); `card` = casilla de la grilla de monitores. */
export function AudioPlayer({ card = false }: { card?: boolean }) {
  const op = useOp();
  const el = useAudio();
  const has = !!el?.src;
  if (!has && !card) {
    return (
      <div className="audio-panel idle">
        <span className="dim">♪ {tr('Áudio', 'Audio')}</span>
        <span className="dim grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tr('Escolha um áudio na aba Áudio', 'Elige un audio en la pestaña Audio')}</span>
      </div>
    );
  }
  return (
    <div className={`audio-panel ${card ? 'card' : ''}`} onContextMenu={e => openMenu(e, [
      { title: tr('Áudio', 'Audio') },
      { label: el?.paused !== false ? tr('Tocar', 'Reproducir') : tr('Pausar', 'Pausar'), disabled: !has, run: () => audio.toggle() },
      { label: tr('Parar', 'Detener'), disabled: !has, run: () => audio.stop() },
      { label: tr('Repetir', 'Repetir'), checked: !!el?.loop, disabled: !has, run: () => { if (el) el.loop = !el.loop; } },
      'sep',
      { label: '-10 s', disabled: !has, run: () => audio.seek((el?.currentTime ?? 0) - 10) },
      { label: '+10 s', disabled: !has, run: () => audio.seek((el?.currentTime ?? 0) + 10) },
      ...moreItems(op),
    ])}>
      <div className="ctrl-head">{tr('Áudio', 'Audio')}</div>
      <div className="audio-title">♪ {has ? audio.title() : tr('Escolha um áudio na aba Áudio', 'Elige un audio en la pestaña Audio')}</div>
      <div className="row" style={{ gap: 6 }}>
        <span className="dim mono">{fmt(el?.currentTime ?? 0)}</span>
        <input type="range" className="grow" min={0} max={el?.duration || 0} step={0.1} value={el?.currentTime ?? 0} disabled={!has} onChange={e => audio.seek(+e.target.value)} />
        <span className="dim mono">{fmt(el?.duration ?? 0)}</span>
      </div>
      <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
        <button className="tbtn" disabled={!has} onClick={() => audio.seek((el?.currentTime ?? 0) - 10)}>-10</button>
        <button className="tbtn big" disabled={!has} onClick={() => audio.toggle()}>{el?.paused !== false ? <Icon name="play" /> : '❚❚'}</button>
        <button className="tbtn" disabled={!has} onClick={() => audio.stop()}>■</button>
        <button className="tbtn" disabled={!has} onClick={() => audio.seek((el?.currentTime ?? 0) + 10)}>+10</button>
        <button className={`tbtn ${el?.loop ? 'on' : ''}`} title={tr('Repetir', 'Repetir')} onClick={() => { if (el) el.loop = !el.loop; }}>⟲</button>
        <input type="range" min={0} max={1} step={0.05} value={el?.volume ?? 1} style={{ width: 70 }} onChange={e => { if (el) el.volume = +e.target.value; }} title={tr('Volume', 'Volumen')} />
      </div>
    </div>
  );
}
