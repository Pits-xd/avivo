import { ThemePicker, ThemeThumb } from './ThemePicker';
import { keepTheme } from './Themes';
import { fullTheme, type Theme } from '../../shared/theme';
import { useLayoutEffect, useRef, useState } from 'react';
import { useOp } from './ctx';
import { Stage1080, useOutputAspect } from '../outputs/Stage1080';
import { Screen } from '../outputs/Screen';
import { t, tr } from '../i18n';
import { fmtMs, useNow } from '../ws';
import { streamView, timerDisplayMs } from '../../shared/live';
import { usePreviewState } from './previewState';
import { Icon } from './icons';
import type { ScreenMode } from '../../shared/types';
import { MediaPlayer } from './MediaPlayer';
import { api } from '../api';
import { openMenu, type MenuItem } from './ContextMenu';
import { moreItems, screenItems } from './menus';
import { openThemeEditor } from './themeEvents';
import { openOut } from './TopBar';
import type { OperatorCtx } from './ctx';

/** Menú de clic derecho de los monitores: pantalla, editar lo que está al aire, tema, abrir salidas. */
function liveMenu(op: OperatorCtx): MenuItem[] {
  const st = op.live.state;
  const item = st.item;
  const song = item?.kind === 'song' ? op.songs.find(x => x.id === item.refId) : undefined;
  const themable = !!item && item.kind !== 'image' && item.kind !== 'video' && item.kind !== 'presentation';
  const themes = ((op.settings.themes ?? []) as Theme[]).map(x => fullTheme(x));
  const applyTheme = (th: Theme) => {
    if (!st.item || !themable) return;
    op.live.send({ t: 'show', item: { ...st.item, theme: th }, index: st.index });
    if (th.bg) op.live.send({ t: 'background', bg: th.bg });
    keepTheme(op, th);
  };
  const edit = () => {
    if (!item) return;
    if (song) op.setEditing(song);
    else if (item.kind === 'text' && item.refId) op.setEditingText({ target: 'library', libraryId: item.refId, title: item.title, text: item.slides.map(x => x.lines.join('\n')).join('\n\n'), themeId: item.theme?.id });
    else if (item.kind === 'bible') op.setTab('bible');
  };
  const canEdit = !!song || (item?.kind === 'text' && !!item.refId) || item?.kind === 'bible';
  return [
    ...screenItems(op),
    'sep',
    { label: tr('Editar o que está no ar', 'Editar lo que está al aire'), disabled: !canEdit, run: edit },
    { label: tr('Trocar tema', 'Cambiar tema'), disabled: !themable || !themes.length, sub: themes.map(th => ({ label: th.name, checked: item?.theme?.id === th.id, run: () => applyTheme(th) })) },
    { label: tr('Editar tema atual', 'Editar tema actual'), disabled: !item?.theme?.id, run: () => openThemeEditor(item?.theme?.id) },
    'sep',
    { label: tr('Abrir projetor', 'Abrir proyector'), run: () => openOut('proyector') },
    { label: tr('Abrir tela do palco', 'Abrir pantalla del escenario'), run: () => openOut('escenario') },
    ...moreItems(op),
  ];
}

/** Menú del cronómetro: iniciar/pausar y reiniciar. */
function timerMenu(op: OperatorCtx): MenuItem[] {
  const running = op.live.state.timer.startedAt != null;
  return [
    { title: tr('Cronômetro', 'Cronómetro') },
    { label: running ? t.timer.pause : t.timer.start, run: () => op.live.send({ t: 'timer', action: running ? 'pause' : 'start' }) },
    { label: t.timer.reset, run: () => op.live.send({ t: 'timer', action: 'reset' }) },
    ...moreItems(op),
  ];
}

/** Menú de la mensagem rápida: mostrar/tirar. */
function messageMenu(op: OperatorCtx, text: string): MenuItem[] {
  const on = !!op.live.state.message;
  return [
    { title: tr('Mensagem', 'Mensaje') },
    { label: t.message.show, disabled: !text.trim(), run: () => op.live.send({ t: 'message', text: text.trim() }) },
    { label: tr('Tirar a mensagem', 'Quitar el mensaje'), disabled: !on, danger: true, run: () => op.live.send({ t: 'message', text: null }) },
    ...moreItems(op),
  ];
}

/** Columna 3 (Holyrics): panel de control arriba, salida en vivo en el medio, ajustes de exhibición abajo. */
export function RightPanel() {
  const op = useOp();
  const s = op.live.state;
  const [msg, setMsg] = useState('');
  // Lo que está al aire en la salida que se controla (proyector o transmisión).
  const cs = !op.synced && op.target === 'transmision' ? streamView(s) : s;
  const mode = (m: ScreenMode) => op.live.send({ t: 'mode', mode: cs.mode === m ? 'normal' : m });
  // El monitor en vivo copia la forma del proyector (4:3, vertical…), sin pasar de una altura cómoda.
  const outAspect = useOutputAspect();
  return (
    <div className="col3">
      <OutputMonitors outAspect={outAspect} />
      <div className="ctrl-panel">
        <div className="row ctrl-bar">
          <button className="tbtn" title={tr('Anterior (←)', 'Anterior (←)')} onClick={() => op.live.send({ t: 'prev' })}><Icon name="prev" /></button>
          <button className="tbtn big" title={tr('Próximo (→)', 'Siguiente (→)')} onClick={() => op.live.send({ t: 'next' })}><Icon name="next" /></button>
          <span className="sep" />
          {(['black', 'clear', 'logo'] as const).map(m => (
            <button key={m} className={`tbtn txt ${cs.mode === m ? 'on' : ''}`} title={`${t.modes[m]} (${m === 'black' ? 'B' : m === 'clear' ? 'L' : 'G'})`} onClick={() => mode(m)}>{t.modes[m]}</button>
          ))}
          <button className="tbtn txt" title={tr('Encerrar a apresentação (Esc)', 'Terminar la presentación (Esc)')} onClick={() => op.live.send({ t: 'end' })}>{tr('Encerrar', 'Terminar')} <span className="kbd" style={{ padding: '1px 4px', fontSize: 9, marginLeft: 3 }}>Esc</span></button>
          <span className="grow" />
          <span className="timer-box" title={t.timer.title} onContextMenu={e => openMenu(e, timerMenu(op))}>
            <span className="dim">⏱</span>
            <TimerMid />
            {s.timer.startedAt == null
              ? <button className="btn xs" onClick={() => op.live.send({ t: 'timer', action: 'start' })}>{t.timer.start}</button>
              : <button className="btn xs" onClick={() => op.live.send({ t: 'timer', action: 'pause' })}>{t.timer.pause}</button>}
            <button className="btn xs ghost" title={t.timer.reset} onClick={() => op.live.send({ t: 'timer', action: 'reset' })}>↺</button>
          </span>
        </div>
        <div className="row" style={{ gap: 6 }} onContextMenu={e => { if ((e.target as HTMLElement).tagName !== 'INPUT') openMenu(e, messageMenu(op, msg)); }}>
          <input id="quick-msg" className="input xs grow" placeholder={t.message.placeholder} value={msg} onChange={e => setMsg(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && msg.trim()) op.live.send({ t: 'message', text: msg.trim() }); }} />
          {s.message
            ? <button className="btn xs on" onClick={() => op.live.send({ t: 'message', text: null })}>{t.message.hide}</button>
            : <button className="btn xs" disabled={!msg.trim()} onClick={() => op.live.send({ t: 'message', text: msg.trim() })}>{t.message.show}</button>}
        </div>
      </div>
      <div className="col3-foot">
        <SongTheme />
        <span className="grow" />
        <button className="btn xs" onClick={() => op.setModal('media')}>{tr('Fundos…', 'Fondos…')}</button>
        <button className="btn xs" onClick={() => op.setModal('tools')}>{tr('Configurações de exibição', 'Configuraciones de exhibición')}</button>
      </div>
    </div>
  );
}

/**
 * Reloj del cronómetro. Va aparte: así solo él se redibuja 4 veces por segundo, no todo el panel con los monitores
 * (antes el panel entero, con las vistas previas, se volvía a armar cada 250 ms).
 */
function TimerMid() {
  const op = useOp();
  const now = useNow(op.live.state.timer.startedAt == null ? 2000 : 250);
  const tms = timerDisplayMs(op.live.state, now);
  return <span className={`timer-mid ${tms < 0 ? 'neg' : ''}`}>{fmtMs(tms)}</span>;
}

/**
 * "Guardar tema para canción" + miniatura del tema en vivo con ▾ (como Holyrics abajo del en vivo).
 * El ▾ abre la ventana de temas: el elegido se aplica ya al aire; si la canción tiene el interruptor
 * encendido, también queda guardado en ella (tema + fondo) para la próxima vez.
 */
function SongTheme() {
  const op = useOp();
  const [open, setOpen] = useState(false);
  const item = op.live.state.item;
  const song = item?.kind === 'song' ? op.songs.find(s => s.id === item.refId) : undefined;
  const on = !!(song?.bg || song?.themeId);
  const liveTheme = item?.theme ? fullTheme(item.theme) : undefined;
  async function saveFor(th: Theme | undefined, bg = op.live.state.background) {
    if (!song) return;
    await api.saveSong({ ...song, bg, ...(th ? { themeId: th.id } : {}) });
    op.reloadSongs();
  }
  async function toggle() {
    if (!song) return;
    if (on) {
      const { bg: _bg, themeId: _t, ...rest } = song;
      await api.saveSong(rest);
      op.reloadSongs();
      op.toastMsg(tr('Tema removido da música', 'Tema quitado de la canción'));
    } else {
      await saveFor(liveTheme);
      op.toastMsg(tr(`Tema salvo para "${song.title}"`, `Tema guardado para "${song.title}"`));
    }
  }
  const pick = (th: Theme | null) => {
    if (!th) return;
    const st = op.live.state;
    if (st.item && st.item.kind !== 'image' && st.item.kind !== 'video' && st.item.kind !== 'presentation') op.live.send({ t: 'show', item: { ...st.item, theme: th }, index: st.index });
    if (th.bg) op.live.send({ t: 'background', bg: th.bg });
    if (song && on) void saveFor(th, th.bg ?? op.live.state.background);
    keepTheme(op, th);
  };
  return (
    <div className="row song-theme" style={{ gap: 8 }}>
      <label className="row" style={{ gap: 6, fontSize: 11, opacity: song ? 1 : 0.4 }} title={tr('Da próxima vez que esta música aparecer, usa este tema', 'La próxima vez que salga esta canción, usa este tema')}>
        <span className={`switch ${on ? 'on' : ''}`} onClick={toggle}><i /></span>{tr('Salvar tema para a música', 'Guardar tema para canción')}
      </label>
      <button className="tp-chip" title={tr('Trocar o tema do que está ao vivo', 'Cambiar el tema de lo que está al vivo')} onClick={() => setOpen(true)}>
        {liveTheme ? <ThemeThumb theme={liveTheme} /> : <span>{tr('Tema', 'Tema')}</span>}
        <span>{liveTheme?.name ?? ''} ▾</span>
      </button>
      {open && <ThemePicker title={tr('Tema ao vivo', 'Tema al vivo')} value={liveTheme?.id} onPick={pick} onClose={() => setOpen(false)} />}
    </div>
  );
}

/**
 * Vista en vivo del proyector y de la transmisión (OBS, NDI, links que siguen la transmisión), más la vista previa.
 * Sync: las dos iguales. Sin Sync: clic en una vista = los comandos (proyectar, →, negro, limpiar…) van a esa;
 * "Las dos" manda a ambas. Las vistas van en grilla: se elige 1 o 2 columnas según lo que dé monitores más grandes.
 * Con 2 columnas y un número impar de vistas, el reproductor (audio/video) ocupa la casilla que sobra.
 */
function OutputMonitors({ outAspect }: { outAspect: number | undefined }) {
  const op = useOp();
  const s = op.live.state;
  const textStyle = { font: op.settings.fontFamily, uppercase: op.settings.uppercase, noWrap: op.settings.lineWrap === false };
  const toggleSync = () => {
    op.live.send({ t: 'streamSync', on: !op.synced });
    // Al separar, se sigue controlando el proyector; la transmisión queda como estaba.
    if (op.synced) op.setTarget('proyector');
  };
  const label = (st: typeof s) => (st.announcements.running ? t.announcements.title : st.item ? `${st.item.title} · ${st.index + 1}/${st.item.slides.length}` : t.panes.nothingLive);
  const two = !op.synced;
  // Vista previa: lo seleccionado en azul, con el tema y el fondo que va a tener al proyectarlo.
  const pv = op.preview;
  const pvState = usePreviewState();
  const ctrl = (k: 'proyector' | 'transmision') => two && (op.target === k || op.target === 'ambos');
  const stream = two ? streamView(s) : s;
  const n = (pvState ? 1 : 0) + 1 + (two ? 1 : 0);
  const grid = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(1);
  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    const a = outAspect ?? 16 / 9;
    // 1 o 2 columnas: la que deja los monitores más anchos en el espacio que hay.
    const pick = () => {
      const W = el.clientWidth, H = el.clientHeight;
      let best = 1, bestW = 0;
      for (const c of [1, 2]) {
        if (c > n) break;
        const rows = Math.ceil((n + (c === 2 && n % 2 ? 1 : 0)) / c);
        const w = Math.min(W / c - 6, ((H - rows * 6) / rows - 22) * a);
        if (w > bestW + 4) { best = c; bestW = w; }
      }
      setCols(best);
    };
    pick();
    const ro = new ResizeObserver(pick);
    ro.observe(el);
    return () => ro.disconnect();
  }, [n, outAspect]);
  const mediaCell = cols === 2 && n % 2 === 1;
  const box = (aspect: number | undefined): React.CSSProperties => {
    const a = aspect ?? 16 / 9;
    const maxH = n > 1 ? '100cqh' : 'min(100cqh, 42vh)';
    return { aspectRatio: String(a), width: `min(100cqw, calc(${maxH} * ${a}))`, height: 'auto', margin: 'auto', flex: 'none' };
  };
  return (
    <>
      <div ref={grid} className={`live-wrap live-grid ${two ? 'two' : ''}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {pvState && (
          <div className="mcell">
            <div className="live-label pv">
              <span className="pvdot">{tr('PRÉVIA', 'VISTA PREVIA')}</span>
              <span className="dim grow">{pv.item!.title} · {pv.index + 1}/{pv.item!.slides.length}</span>
              <span className="dim hint" style={{ fontSize: 10.5 }}>{tr('Enter / duplo clique', 'Enter / doble clic')}</span>
            </div>
            <div className="mon pv" onContextMenu={e => openMenu(e, liveMenu(op))} onDoubleClick={() => op.goLive(pv.item!, pv.index)} title={tr('Duplo clique: projetar', 'Doble clic: proyectar')}>
              <Stage1080 className="screen preview" aspect={outAspect} style={box(outAspect)}><Screen state={pvState} opts={{ bgRes: 480, idleBlack: true, textStyle, showMessage: false }} /></Stage1080>
            </div>
          </div>
        )}
        <div className="mcell">
          <div className={`live-label ${ctrl('proyector') ? 'ctrl' : ''}`} onClick={() => two && op.setTarget('proyector')}>
            <span className="livedot">{two ? tr('TELÃO', 'PROYECTOR') : t.panes.live.toUpperCase()}</span>
            <span className="dim grow">{label(s)}</span>
            <button className={`sync-btn ${op.synced ? 'on' : ''}`} onClick={e => { e.stopPropagation(); toggleSync(); }}
              title={op.synced ? tr('Transmissão igual ao telão. Clique para separar e controlar cada uma.', 'Transmisión igual al proyector. Clic para separarlas y controlar cada una.') : tr('Clique para a transmissão voltar a ser igual ao telão.', 'Clic para que la transmisión vuelva a ser igual al proyector.')}>
              {op.synced ? '⇆ Sync' : tr('⇆ Sync desligado', '⇆ Sync apagado')}
            </button>
          </div>
          <div className={`mon ${ctrl('proyector') ? 'ctrl' : ''}`} onClick={() => two && op.setTarget('proyector')} onContextMenu={e => openMenu(e, liveMenu(op))}>
            <Stage1080 className="screen live" aspect={outAspect} style={box(outAspect)}><Screen state={s} opts={{ bgRes: 640, idleBlack: true, textStyle, mediaReport: m => op.sendRaw({ t: 'media', m }) }} /></Stage1080>
          </div>
        </div>
        {two && (
          <div className="mcell">
            <div className={`live-label stream ${ctrl('transmision') ? 'ctrl' : ''}`} onClick={() => op.setTarget('transmision')}>
              <span className="livedot stream">{tr('TRANSMISSÃO', 'TRANSMISIÓN')}</span>
              <span className="dim grow">{label(stream)}</span>
            </div>
            <div className={`mon ${ctrl('transmision') ? 'ctrl' : ''}`} onClick={() => op.setTarget('transmision')} onContextMenu={e => openMenu(e, liveMenu(op))}>
              <Stage1080 className="screen live stream" aspect={16 / 9} style={box(16 / 9)}><Screen state={stream} opts={{ bgRes: 640, idleBlack: true, textStyle, mediaReport: m => op.sendRaw({ t: 'stream', cmd: { t: 'media', m } }) }} /></Stage1080>
            </div>
          </div>
        )}
        {mediaCell && <div className="mcell media-cell"><MediaPlayer card /></div>}
      </div>
      {two && (
        <div className="tgt-row">
          <span className="dim">{tr('Comandos vão para', 'Los comandos van a')}</span>
          <span className="tgt">
            {(['proyector', 'ambos', 'transmision'] as const).map(k => (
              <button key={k} className={op.target === k ? 'on' : ''} onClick={() => op.setTarget(k)}>
                {k === 'proyector' ? tr('Telão', 'Proyector') : k === 'ambos' ? tr('As duas', 'Las dos') : tr('Transmissão', 'Transmisión')}
              </button>
            ))}
          </span>
        </div>
      )}
      {!mediaCell && <MediaPlayer />}
    </>
  );
}
