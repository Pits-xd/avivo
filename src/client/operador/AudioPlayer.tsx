import { useEffect, useRef, useState } from 'react';
import { music, useMusic } from './audio';
import { Icon } from './icons';
import { tr } from '../i18n';
import { openMenu } from './ContextMenu';
import { moreItems } from './menus';
import { useOp } from './ctx';
import { ytIdOf } from '../../shared/youtube';
import { mediaPosMs } from '../../shared/media';
import { serverNow } from '../ws';

const fmt = (s: number) => (Number.isFinite(s) && s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
const DRAG = 'application/x-avivo-musica';

/**
 * Música: lista con audios del PC y links de YouTube, arriba de la columna en vivo. Sin nada en la lista queda en una
 * sola línea. `card` = casilla de la grilla de monitores.
 */
export function AudioPlayer({ card = false }: { card?: boolean }) {
  const op = useOp();
  useMusic();
  const q = music.state();
  const cur = music.current();
  const src = music.source();
  const on = music.playing();
  const slot = useRef<HTMLDivElement>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const [drop, setDrop] = useState(false);

  useEffect(() => { music.mountYt(slot.current); return () => music.mountYt(null); });
  const live = op.live.state.item;
  const onAir = !!live && !!ytIdOf(live.mediaUrl) && live.mediaUrl === `yt:${cur?.video}`;
  // Proyectada desde aquí: el video del telão sigue a la música (pausa, play y saltos), el audio sale del panel.
  const onAirRef = useRef(onAir); onAirRef.current = onAir;
  useEffect(() => { if (onAirRef.current) op.live.send({ t: 'media', m: { a: on ? 'play' : 'pause' } }); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  // El reloj del telão lo marca el audio del panel: si el panel se atrasa (carga, internet lento), el telão lo sigue.
  const mediaRef = useRef(op.live.state.media); mediaRef.current = op.live.state.media;
  useEffect(() => {
    if (!onAir || !on) return;
    const id = setInterval(() => {
      const m = mediaRef.current;
      if (!m || !m.playing || music.source() !== 'yt' || !music.playing()) return;
      const panelMs = music.pos() * 1000;
      if (Math.abs(mediaPosMs(m, serverNow()) - panelMs) > 200) op.live.send({ t: 'media', m: { a: 'seek', ms: Math.round(panelMs) } });
    }, 1000);
    return () => clearInterval(id);
  }, [onAir, on]); // eslint-disable-line react-hooks/exhaustive-deps

  const addLink = (text: string) => {
    if (music.addLink(text, !music.source())) { setLink(''); setLinkOpen(false); op.toastMsg(tr('Adicionado à fila', 'Agregado a la lista')); }
    else op.toastMsg(tr('Link do YouTube inválido', 'Link de YouTube inválido'));
  };
  const pasteLink = async () => {
    try { const t = await navigator.clipboard.readText(); if (t && music.addLink(t, !music.source())) { op.toastMsg(tr('Adicionado à fila', 'Agregado a la lista')); return; } } catch { /* sin permiso */ }
    setLinkOpen(true);
  };
  const onDrop = (e: React.DragEvent) => {
    setDrop(false);
    const from = e.dataTransfer.getData(DRAG);
    if (from) return;
    const f = e.dataTransfer.getData('application/x-avivo-audio');
    if (f) { e.preventDefault(); const { url, name } = JSON.parse(f); music.add({ kind: 'file', url, title: name, mode: 'audio' }, !music.source()); return; }
    const t = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (t) { e.preventDefault(); addLink(t); }
  };

  const linkBox = linkOpen && (
    <div className="row" style={{ gap: 4 }}>
      <input className="input xs grow" autoFocus placeholder={tr('Cole o link do YouTube', 'Pega el link de YouTube')} value={link}
        onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addLink(link); if (e.key === 'Escape') setLinkOpen(false); }} />
      <button className="tbtn txt" onClick={() => addLink(link)}>{tr('Adicionar', 'Agregar')}</button>
    </div>
  );

  if (!q.items.length && !card) {
    return (
      <div className={`audio-panel idle ${drop ? 'drop' : ''}`} onDragOver={e => { e.preventDefault(); setDrop(true); }} onDragLeave={() => setDrop(false)} onDrop={onDrop}>
        <span className="dim">♪ {tr('Música', 'Música')}</span>
        {linkBox || <>
          <span className="dim grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tr('Escolha um áudio na aba Áudio ou cole um link do YouTube', 'Elige un audio en la pestaña Audio o pega un link de YouTube')}</span>
          <button className="tbtn txt" onClick={pasteLink}>+ YouTube</button>
        </>}
      </div>
    );
  }

  const isYt = src === 'yt';
  const video = isYt && cur?.mode === 'video';
  const pos = music.pos(), dur = music.dur();

  return (
    <div className={`audio-panel music ${card ? 'card' : ''} ${drop ? 'drop' : ''}`}
      onDragOver={e => { e.preventDefault(); setDrop(true); }} onDragLeave={() => setDrop(false)} onDrop={onDrop}
      onContextMenu={e => openMenu(e, [
        { title: tr('Música', 'Música') },
        { label: on ? tr('Pausar', 'Pausar') : tr('Tocar', 'Reproducir'), run: () => music.toggle() },
        { label: tr('Fundir e parar', 'Fundir y detener'), disabled: !src, run: () => music.fadeStop() },
        { label: tr('Colar link do YouTube', 'Pegar link de YouTube'), run: pasteLink },
        { label: tr('Limpar fila', 'Vaciar lista'), disabled: !q.items.length, run: () => music.clear() },
        // Solo en la app de escritorio (el servidor corre dentro de Electron); en el navegador sirve su propia extensión.
        { label: tr('Bloquear anúncios do YouTube (app)', 'Bloquear anuncios de YouTube (app)'), checked: (op.settings as { adblock?: boolean }).adblock !== false,
          run: () => op.saveSettings({ adblock: (op.settings as { adblock?: boolean }).adblock === false } as never) },
        'sep',
        ...moreItems(op),
      ])}>
      <div className="ctrl-head">{tr('Música', 'Música')}</div>
      <div className="music-top">
        {/* Lugar del reproductor de YouTube del panel (flota encima; las reglas de YouTube no dejan esconderlo). */}
        <div ref={slot} className={`music-yt ${isYt ? '' : 'off'} ${video ? '' : 'mini'}`} />
        <div className="music-main">
          <div className="audio-title" style={{ textAlign: 'left' }}>♪ {music.title() || cur?.title || '—'}</div>
          <div className="row" style={{ gap: 6 }}>
            <span className="dim mono">{fmt(pos)}</span>
            <input type="range" className="grow" min={0} max={dur || 0} step={0.1} value={Math.min(pos, dur || 0)} disabled={!src} onChange={e => { music.seek(+e.target.value); if (onAir) op.live.send({ t: 'media', m: { a: 'seek', ms: Math.round(+e.target.value * 1000) } }); }} />
            <span className="dim mono">{fmt(dur)}</span>
          </div>
          <div className="row" style={{ gap: 4 }}>
            <button className="tbtn" title={tr('Anterior', 'Anterior')} onClick={() => music.prev()}>◄◄</button>
            <button className="tbtn big" onClick={() => music.toggle()}>{on ? '❚❚' : <Icon name="play" />}</button>
            <button className="tbtn" title={tr('Próxima', 'Siguiente')} onClick={() => music.next()}>►►</button>
            <button className="tbtn txt" disabled={!src} onClick={() => music.fadeStop()} title={tr('Baixa em 3 s e para', 'Baja en 3 s y se detiene')}>{tr('Fundir e parar', 'Fundir y detener')}</button>
            <span className="grow" />
            <input type="range" min={0} max={1} step={0.05} value={q.volume} style={{ width: 64 }} onChange={e => music.setVolume(+e.target.value)} title={tr('Volume', 'Volumen')} />
          </div>
          {video && (
            <div className="row" style={{ gap: 4 }}>
              <button className={`tbtn txt ${onAir ? 'on' : ''}`} disabled={onAir} onClick={() => { const it = music.projectCurrent(); if (it) op.goLive(it, 0); }}
                title={tr('O vídeo entra no telão sem som; o áudio continua daqui, sem cortar', 'El video entra al telão sin sonido; el audio sigue desde aquí, sin cortes')}>
                {onAir ? tr('✓ No telão', '✓ En el telão') : tr('Projetar no telão', 'Proyectar en el telão')}
              </button>
              {onAir && (
                <button className="tbtn txt" onClick={() => op.live.send({ t: 'end' })}
                  title={tr('Tira o vídeo do telão e a música continua tocando', 'Quita el video del telão y la música sigue sonando')}>
                  {tr('Tirar do telão (som continua)', 'Quitar del telão (sigue el sonido)')}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="row music-opts">
        <label><input type="checkbox" checked={q.repeat} onChange={() => music.toggleRepeat()} /> {tr('Repetir lista', 'Repetir lista')}</label>
        <label><input type="checkbox" checked={q.shuffle} onChange={() => music.toggleShuffle()} /> {tr('Aleatório', 'Aleatorio')}</label>
        <label title={tr('Se um vídeo com som for projetado, a música baixa para 20 %', 'Si se proyecta un video con sonido, la música baja al 20 %')}>
          <input type="checkbox" checked={q.duck} onChange={() => music.toggleDuck()} /> {tr('Baixar com vídeo', 'Bajar con video')}</label>
        <span className="grow" />
        <button className="tbtn txt" onClick={pasteLink}>+ YouTube</button>
      </div>
      {linkBox}
      <div className="music-list">
        {q.items.map((it, i) => (
          <div key={it.id} className={`music-row ${i === q.cur && src ? 'cur' : ''} ${it.error ? 'err' : ''}`} draggable
            onDragStart={e => e.dataTransfer.setData(DRAG, String(i))}
            onDragOver={e => { if (e.dataTransfer.types.includes(DRAG)) e.preventDefault(); }}
            onDrop={e => { const from = e.dataTransfer.getData(DRAG); if (from !== '') { e.preventDefault(); e.stopPropagation(); music.move(+from, i); } }}
            onDoubleClick={() => music.play(i)}
            title={it.error ? tr('Não foi possível tocar', 'No se pudo reproducir') : tr('Duplo clique para tocar', 'Doble clic para reproducir')}>
            <span className="dim mono">{i === q.cur && src ? (on ? '►' : '❚❚') : i + 1}</span>
            <span className="grow name">{it.title}</span>
            {it.kind === 'yt' ? (
              <button className="tbtn xs" title={tr('Vídeo ou só áudio', 'Video o solo audio')} onClick={() => music.setMode(it.id, it.mode === 'video' ? 'audio' : 'video')}>
                {it.mode === 'video' ? tr('Vídeo', 'Video') : tr('Só áudio', 'Solo audio')}
              </button>
            ) : <span className="dim">{tr('áudio', 'audio')}</span>}
            <button className="tbtn xs" title={tr('Tirar da fila', 'Quitar de la lista')} onClick={() => music.remove(it.id)}>✗</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Bajar la música cuando un video con sonido está al aire, y callar el panel si su video de YouTube está en el telão. */
export function useMusicDuck() {
  const op = useOp();
  const s = op.live.state;
  const it = s.item;
  const m = s.media;
  const videoSound = it?.kind === 'video' && !!it.mediaUrl && s.mode !== 'black' && !!m?.playing && !m.muted && (m.volume ?? 1) > 0;
  const yt = ytIdOf(it?.mediaUrl);
  const same = !!yt && music.source() === 'yt' && music.current()?.video === yt;
  // La misma pista en el telão: si el telão la toca con sonido, el panel calla (no duplicar); si va en silencio
  // (Projetar desde la música), el audio sigue saliendo del panel sin cortes.
  useEffect(() => { music.setDucked(videoSound && !same); }, [videoSound, same]);
  useEffect(() => { music.setSilenced(same && videoSound); }, [same, videoSound]);
}
