import { useState } from 'react';
import { useOp } from './ctx';
import { AudioPlayer, useMusicDuck } from './AudioPlayer';
import { Icon } from './icons';
import { tr } from '../i18n';
import { openMenu } from './ContextMenu';
import { moreItems } from './menus';
import { serverNow, useNow } from '../ws';
import { onBase } from '../../shared/live';
import { fmtClock, idleMedia, mediaEndMs, mediaPosMs } from '../../shared/media';
import type { MediaAction, MediaEnd, MediaOpts, PlaylistEntry } from '../../shared/types';

/**
 * Reproductor arriba de la columna en vivo (como el panel del reproductor de video de Holyrics, sin VLC):
 * con un video en vivo controla el video y, debajo, sigue el reproductor de audio/YouTube; sin video, solo el de audio.
 */
export function MediaPlayer({ card = false }: { card?: boolean }) {
  const op = useOp();
  useMusicDuck();
  const s = op.live.state;
  const video = s.item?.kind === 'video' && !!s.item.mediaUrl;
  if (!video) {
    // Hay un video en loop tapado por otra cosa: Esc lo trae de vuelta.
    return (
      <>
        {s.base && (
          <div className="row" style={{ gap: 6, padding: '2px 8px' }}
            title={tr('Vídeo em loop de fundo: volta ao apertar Esc', 'Video en loop de base: vuelve al pulsar Esc')}>
            <span className="dim grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>⟲ {tr('Vídeo base', 'Video base')}: {s.base.item.title}</span>
            <button className="tbtn txt" onClick={() => op.live.send({ t: 'dropBase' })}>{tr('Tirar', 'Quitar')}</button>
          </div>
        )}
        <AudioPlayer card={card} />
      </>
    );
  }
  // Con un video al aire sigue la música debajo (audio o YouTube como fondo sonoro del video). Si el video
  // tiene sonido, la música baja sola (useMusicDuck); silenciando el video, la música queda a volumen normal.
  return (
    <>
      <VideoControls />
      <AudioPlayer card={card} />
    </>
  );
}

const END_LABEL: Record<MediaEnd, () => string> = {
  stop: () => tr('Parar no fim', 'Detener al final'),
  loop: () => tr('Repetir', 'Repetir'),
  next: () => tr('Próximo item do culto', 'Siguiente ítem del culto'),
};

function VideoControls() {
  const op = useOp();
  const s = op.live.state;
  const m = s.media ?? idleMedia();
  useNow(m.playing ? 200 : 1000);
  const send = (a: MediaAction) => op.live.send({ t: 'media', m: a });
  const pos = mediaPosMs(m, serverNow());
  const end = mediaEndMs(m);
  const left = end != null ? end - pos : null;

  return (
    <div className="audio-panel media-panel" onContextMenu={e => openMenu(e, [
      { title: tr('Vídeo', 'Video') },
      { label: m.playing ? tr('Pausar', 'Pausar') : tr('Tocar', 'Reproducir'), kbd: 'F3', run: () => send({ a: 'toggle' }) },
      { label: tr('Parar', 'Detener'), kbd: 'F4', run: () => send({ a: 'stop' }) },
      { label: tr('Repetir', 'Repetir'), checked: m.onEnd === 'loop', run: () => send({ a: 'onEnd', v: m.onEnd === 'loop' ? 'stop' : 'loop' }) },
      { label: tr('Silenciar', 'Silenciar'), kbd: 'Ctrl+M', checked: m.muted, run: () => send({ a: 'mute' }) },
      'sep',
      { label: '-10 s', run: () => send({ a: 'skip', ms: -10_000 }) },
      { label: '+10 s', run: () => send({ a: 'skip', ms: 10_000 }) },
      ...moreItems(op),
    ])}>
      <div className="ctrl-head">{tr('Vídeo', 'Video')}</div>
      <div className="audio-title" title={s.item!.title}>▶ {s.item!.title}
        {onBase(s) && <span className="dim" title={tr('Vídeo base: Esc não o tira; só ■ ou Shift+Esc. Volta sozinho depois de uma letra.', 'Video base: Esc no lo saca; solo ■ o Shift+Esc. Vuelve solo tras una letra.')}> · ⟲ base</span>}
      </div>
      <div className="row" style={{ gap: 6 }}>
        <span className="dim mono">{fmtClock(pos)}</span>
        <input type="range" className="grow" min={m.startMs} max={end ?? Math.max(pos, 1)} step={100} value={pos}
          disabled={end == null} onChange={e => send({ a: 'seek', ms: +e.target.value })} aria-label={tr('Posição', 'Posición')} />
        <span className={`dim mono ${left != null && left < 10_000 && m.playing ? 'warn' : ''}`} title={tr('Tempo restante', 'Tiempo restante')}>
          {left != null ? `-${fmtClock(left)}` : '--:--'}
        </span>
      </div>
      <div className="row" style={{ justifyContent: 'center', gap: 4 }}>
        <button className="tbtn" title="-30 s" onClick={() => send({ a: 'skip', ms: -30_000 })}>-30</button>
        <button className="tbtn" title="-10 s" onClick={() => send({ a: 'skip', ms: -10_000 })}>-10</button>
        <button className="tbtn big" title={`${tr('Tocar / pausar', 'Reproducir / pausar')} (F3)`} onClick={() => send({ a: 'toggle' })}>
          {m.playing ? '❚❚' : <Icon name="play" />}
        </button>
        <button className="tbtn" title={`${tr('Parar', 'Detener')} (F4)`} onClick={() => send({ a: 'stop' })}>■</button>
        <button className="tbtn" title="+10 s" onClick={() => send({ a: 'skip', ms: 10_000 })}>+10</button>
        <button className="tbtn" title="+30 s" onClick={() => send({ a: 'skip', ms: 30_000 })}>+30</button>
      </div>
      <div className="row" style={{ gap: 6 }}>
        <button className={`tbtn txt ${m.onEnd === 'loop' ? 'on' : ''}`} title={tr('Repetir o vídeo sem parar', 'Repetir el video sin parar')}
          onClick={() => send({ a: 'onEnd', v: m.onEnd === 'loop' ? 'stop' : 'loop' })}>⟲ Loop</button>
        <button className={`tbtn txt ${m.onEnd === 'next' ? 'on' : ''}`} title={END_LABEL.next()}
          onClick={() => send({ a: 'onEnd', v: m.onEnd === 'next' ? 'stop' : 'next' })}>⏭ {tr('Próximo', 'Siguiente')}</button>
        <span className="grow" />
        <button className={`tbtn ${m.muted ? 'on' : ''}`} title={`${m.muted ? tr('Ativar som', 'Activar sonido') : tr('Silenciar', 'Silenciar')} (Ctrl+M)`}
          onClick={() => send({ a: 'mute' })}>{m.muted ? '🔇' : '🔊'}</button>
        <input type="range" min={0} max={1} step={0.05} value={m.volume} style={{ width: 80 }} title={tr('Volume', 'Volumen')}
          onChange={e => send({ a: 'volume', v: +e.target.value })} />
      </div>
    </div>
  );
}

const toMs = (txt: string): number | undefined => {
  const p = txt.trim();
  if (!p) return undefined;
  const parts = p.split(':').map(Number);
  if (parts.some(n => !Number.isFinite(n) || n < 0)) return undefined;
  const sec = parts.reduce((acc, n) => acc * 60 + n, 0);
  return Math.round(sec * 1000);
};

/** Ajustes de un video del culto: inicio, fin, volumen y qué hacer al terminar. Se guardan en la entrada. */
export function MediaOptsEditor({ entry, onClose }: { entry: PlaylistEntry; onClose: () => void }) {
  const op = useOp();
  const cur: MediaOpts = entry.data?.media ?? {};
  const [start, setStart] = useState(cur.startMs ? fmtClock(cur.startMs) : '');
  const [end, setEnd] = useState(cur.endMs ? fmtClock(cur.endMs) : '');
  const [volume, setVolume] = useState(cur.volume ?? 1);
  const [onEnd, setOnEnd] = useState<MediaEnd>(cur.onEnd ?? 'stop');
  const save = () => {
    const media: MediaOpts = { startMs: toMs(start), endMs: toMs(end), volume, onEnd };
    op.savePlaylist({ ...op.playlist, items: op.playlist.items.map(e => (e.id === entry.id ? { ...e, data: { ...e.data, media } } : e)) });
    onClose();
  };
  return (
    <div className="media-opts" onClick={e => e.stopPropagation()}>
      <div className="row" style={{ gap: 6 }}>
        <label className="dim">{tr('Início', 'Inicio')}</label>
        <input className="input xs mono" style={{ width: 64 }} placeholder="0:00" value={start} onChange={e => setStart(e.target.value)} />
        <label className="dim">{tr('Fim', 'Fin')}</label>
        <input className="input xs mono" style={{ width: 64 }} placeholder={tr('até o fim', 'hasta el final')} value={end} onChange={e => setEnd(e.target.value)} />
      </div>
      <div className="row" style={{ gap: 6 }}>
        <label className="dim">{tr('Volume', 'Volumen')}</label>
        <input type="range" className="grow" min={0} max={1} step={0.05} value={volume} onChange={e => setVolume(+e.target.value)} />
        <span className="dim mono">{Math.round(volume * 100)}%</span>
      </div>
      <div className="row" style={{ gap: 6 }}>
        <label className="dim">{tr('No fim', 'Al terminar')}</label>
        <select className="select xs grow" value={onEnd} onChange={e => setOnEnd(e.target.value as MediaEnd)}>
          {(['stop', 'loop', 'next'] as const).map(k => <option key={k} value={k}>{END_LABEL[k]()}</option>)}
        </select>
      </div>
      <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
        <button className="btn xs" onClick={onClose}>{tr('Cancelar', 'Cancelar')}</button>
        <button className="btn xs on" onClick={save}>{tr('Salvar', 'Guardar')}</button>
      </div>
    </div>
  );
}
