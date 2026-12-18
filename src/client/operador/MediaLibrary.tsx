import { askConfirm } from './dialogs';
import { useEffect, useMemo, useRef, useState, Fragment } from 'react';
import { useOp, sameItem } from './ctx';
import { api, type MediaFile } from '../api';
import { tr } from '../i18n';
import type { LiveItem } from '../../shared/types';
import { audio, music } from './audio';
import { PL_DRAG } from './Playlist';
import { useVideoOpt, OptOverlay } from './videoOpt';
import { acceptFor, fmtBytes, fmtDuration, mediaKind } from '../../shared/mediaFormats';
import './presentations.css';
import './media-lib.css';
import { toPage, pageW, pageH } from '../perf';

type Kind = 'video' | 'image' | 'audio';
const VIEW_KEY = (k: Kind) => `avivo.mediaView.${k}`;
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const extOf = (n: string) => (n.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toUpperCase();
const baseOf = (n: string) => n.replace(/\.[a-z0-9]+$/i, '');

/**
 * Biblioteca de medios (Vídeo / Imagem / Áudio) como en Holyrics, pero mejor: listado con miniatura, nombre,
 * duración y tamaño; buscador; clic derecho (proyectar, agregar al culto, loop, renombrar, borrar); teclado
 * (↑↓, Enter, Supr, F2); arrastrar archivos para subirlos. Acepta todos los formatos (los raros se convierten).
 */
export function MediaLibrary({ kind }: { kind: Kind }) {
  const op = useOp();
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; f: MediaFile } | null>(null);
  const [renaming, setRenaming] = useState<{ name: string; value: string } | null>(null);
  const [grid, setGrid] = useState(() => localStorage.getItem(VIEW_KEY(kind)) === 'grid');
  const [busy, setBusy] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  const reload = () => api.media().then(l => setFiles(l.filter(f => f.type === kind))).catch(() => {});
  useEffect(() => { setQ(''); setSel(null); setGrid(localStorage.getItem(VIEW_KEY(kind)) === 'grid'); reload(); }, [kind]);
  // Las miniaturas y duraciones de los videos se arman en segundo plano: se vuelve a pedir la lista un rato.
  useEffect(() => {
    if (kind === 'image' || !files.some(f => !f.durationMs || (kind === 'video' && !f.thumb))) return;
    const t = setTimeout(reload, 2500);
    return () => clearTimeout(t);
  }, [files, kind]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('blur', close);
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('blur', close); };
  }, [menu]);

  const vopt = useVideoOpt(reload);
  // Los videos van en loop por defecto; aquí solo se guardan los que el operador le quitó el loop.
  const noLoop: string[] = op.settings.videoNoLoop ?? [];
  const isLoop = (url: string) => !noLoop.includes(url);
  const toggleLoop = (url: string) => op.saveSettings({ videoNoLoop: isLoop(url) ? [...noLoop, url] : noLoop.filter(u => u !== url) });

  const shown = useMemo(() => {
    const n = norm(q.trim());
    const list = n ? files.filter(f => norm(f.name).includes(n)) : files;
    // Videos en dos grupos: primero los de presentar (se ven a pantalla completa y terminan), después los de loop (fondos).
    return kind === 'video' ? [...list.filter(f => noLoop.includes(f.url)), ...list.filter(f => !noLoop.includes(f.url))] : list;
  }, [files, q, kind, noLoop]);
  const GROUP_DRAG = 'application/x-avivo-video-group';
  const moveTo = (url: string, present: boolean) => { if (present !== noLoop.includes(url)) toggleLoop(url); };
  const firstLoop = kind === 'video' ? shown.findIndex(f => !noLoop.includes(f.url)) : -1;
  const presentCount = kind === 'video' ? shown.filter(f => noLoop.includes(f.url)).length : 0;
  const groupHead = (present: boolean, count: number) => (
    <div key={present ? 'g-present' : 'g-loop'} className={`ml-group ${present ? 'present' : 'loop'}`}
      onDragOver={e => { if (e.dataTransfer.types.includes(GROUP_DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } }}
      onDrop={e => { const u = e.dataTransfer.getData(GROUP_DRAG); if (u) { e.preventDefault(); moveTo(u, present); } }}
      title={present ? tr('Vídeos para apresentar: tocam uma vez e terminam. No palco aparecem em tela cheia. Arraste um vídeo para cá.', 'Videos para presentar: se reproducen una vez y terminan. En el escenario salen a pantalla completa. Arrastra un video aquí.') : tr('Vídeos de loop / fundo: repetem sozinhos atrás das letras. Arraste um vídeo para cá.', 'Videos de loop / fondo: se repiten solos detrás de las letras. Arrastra un video aquí.')}>
      <span>{present ? `▶ ${tr('Para apresentar', 'Para presentar')}` : `⟲ ${tr('Loop / fundo', 'Loop / fondo')}`}</span><i>{count}</i>
    </div>
  );

  const itemOf = (f: MediaFile): LiveItem => {
    const looped = kind === 'video' && isLoop(f.url);
    return { kind: kind as 'video' | 'image', title: f.name, slides: [{ label: f.name, lines: [] }], mediaUrl: f.url, refId: f.url, ...(kind === 'video' ? { media: { onEnd: looped ? 'loop' as const : 'stop' as const } } : {}) };
  };
  const preview = (f: MediaFile) => { setSel(f.name); if (kind !== 'audio') op.setPreview({ item: itemOf(f), index: 0 }); };
  const goLive = (f: MediaFile) => {
    setSel(f.name);
    if (kind === 'audio') { audio.load(f.url, f.name); op.toastMsg(`${tr('Reproduzindo', 'Reproduciendo')}: ${baseOf(f.name)}`); }
    else op.goLive(itemOf(f), 0);
  };
  const addToCulto = (f: MediaFile) => { if (kind !== 'audio') op.addToPlaylist({ kind, title: f.name, data: { url: f.url } }); };
  const remove = async (f: MediaFile) => {
    if (!await askConfirm(`${tr('Apagar definitivamente', 'Borrar definitivamente')} "${f.name}"?\n${tr('O arquivo sai do computador e não volta.', 'El archivo se borra del computador y no vuelve.')}`)) return;
    audio.release(f.url);
    await api.deleteMedia(f.name).catch(e => op.toastMsg(String(e.message ?? e)));
    if (noLoop.includes(f.url)) op.saveSettings({ videoNoLoop: noLoop.filter(u => u !== f.url) });
    if (sel === f.name) setSel(null);
    reload();
  };
  const commitRename = async () => {
    if (!renaming) return;
    const { name, value } = renaming;
    setRenaming(null);
    if (!value.trim() || value.trim() === baseOf(name)) return;
    try {
      const cur = files.find(f => f.name === name);
      if (cur) audio.release(cur.url);
      const r = await api.renameMedia(name, value.trim());
      const old = files.find(f => f.name === name);
      if (old && noLoop.includes(old.url)) op.saveSettings({ videoNoLoop: noLoop.map(u => (u === old.url ? r.url : u)) });
      setSel(r.name);
      reload();
    } catch (e: any) { op.toastMsg(String(e?.message ?? e)); }
  };

  const upload = async (list: File[]) => {
    const ok = list.filter(f => mediaKind(f.name));
    const bad = list.length - ok.length;
    let i = 0;
    for (const f of ok) {
      i++;
      setBusy(`${tr('Enviando', 'Subiendo')} ${i}/${ok.length}: ${f.name}`);
      try { await api.upload(f); } catch (e: any) { op.toastMsg(`${f.name}: ${String(e?.message ?? e)}`); }
    }
    setBusy(null);
    if (bad) op.toastMsg(tr(`${bad} arquivo(s) com formato desconhecido`, `${bad} archivo(s) con formato desconocido`));
    reload();
    vopt.refresh();
  };

  const key = (e: React.KeyboardEvent) => {
    if (renaming || (e.target as HTMLElement).tagName === 'INPUT') return;
    const i = shown.findIndex(f => f.name === sel);
    const cur = shown[i];
    const step = grid ? 3 : 1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); const f = shown[Math.min(i + (e.key === 'ArrowRight' ? 1 : step), shown.length - 1)]; if (f) preview(f); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); const f = shown[Math.max(i - (e.key === 'ArrowLeft' ? 1 : step), 0)]; if (f) preview(f); }
    else if (e.key === 'Enter' && cur) { e.preventDefault(); goLive(cur); }
    else if (e.key === 'Delete' && cur) { e.preventDefault(); void remove(cur); }
    else if (e.key === 'F2' && cur) { e.preventDefault(); setRenaming({ name: cur.name, value: baseOf(cur.name) }); }
  };
  useEffect(() => { listRef.current?.querySelector<HTMLElement>('.ml-row.sel')?.scrollIntoView({ block: 'nearest' }); }, [sel]);

  const label = kind === 'video' ? tr('vídeos', 'videos') : kind === 'image' ? tr('imagens', 'imágenes') : tr('áudios', 'audios');
  const menuF = menu?.f;
  const looped = (f: MediaFile) => kind === 'video' && isLoop(f.url);

  return (
    <div className={`ml ${drag ? 'drag' : ''}`}
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }}
      onDrop={e => { e.preventDefault(); setDrag(false); void upload([...e.dataTransfer.files]); }}>
      <div className="ml-bar">
        <input className="input xs grow" placeholder={`${tr('Buscar', 'Buscar')} ${label}…`} value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); if (shown[0]) preview(shown[0]); listRef.current?.focus(); } if (e.key === 'Escape') setQ(''); }} />
        <button className={`ml-view ${!grid ? 'on' : ''}`} title={tr('Lista', 'Lista')} onClick={() => { setGrid(false); localStorage.setItem(VIEW_KEY(kind), 'list'); }}>☰</button>
        <button className={`ml-view ${grid ? 'on' : ''}`} title={tr('Grade', 'Cuadrícula')} onClick={() => { setGrid(true); localStorage.setItem(VIEW_KEY(kind), 'grid'); }}>▦</button>
      </div>
      <div ref={listRef} tabIndex={0} className={`lib-list ml-list ${grid ? 'grid' : ''}`} onKeyDown={key}>
        {!files.length && <div className="empty">{tr('Sem', 'Sin')} {label}. {tr('Arraste arquivos aqui ou use + Enviar. Aceita todos os formatos.', 'Arrastra archivos aquí o usa + Subir. Acepta todos los formatos.')}</div>}
        {!!files.length && !shown.length && <div className="empty">{tr('Nada encontrado', 'Nada encontrado')}</div>}
        {kind === 'video' && !!shown.length && groupHead(true, presentCount)}
        {kind === 'video' && !!shown.length && !presentCount && <div className="ml-group-empty">{tr('Arraste aqui os vídeos que são para apresentar (avisos, testemunhos, abertura…).', 'Arrastra aquí los videos que son para presentar (anuncios, testimonios, apertura…).')}</div>}
        {shown.map((f, idx) => {
          const isSel = sel === f.name || (kind !== 'audio' && sameItem(op.preview.item, itemOf(f)));
          const live = kind === 'audio' ? audio.title() === f.name : op.live.state.item?.mediaUrl === f.url;
          const job = vopt.jobs[f.name];
          return (
            <Fragment key={f.name}>
            {kind === 'video' && idx === firstLoop && groupHead(false, shown.length - presentCount)}
            <div className={`ml-row ${isSel ? 'sel' : ''} ${live ? 'live' : ''}`}
              title={`${f.name}\n${kind === 'audio' ? tr('Duplo clique: tocar', 'Doble clic: reproducir') : tr('Clique: ver · Duplo clique: ao vivo', 'Clic: ver · Doble clic: al vivo')}`}
              onClick={() => preview(f)} onDoubleClick={() => goLive(f)}
              // Arrastrar a la lista del culto (pestaña Mídias) lo agrega ahí.
              draggable
              onDragStart={e => { if (kind === 'audio') { e.dataTransfer.setData('application/x-avivo-audio', JSON.stringify({ url: f.url, name: f.name })); e.dataTransfer.effectAllowed = 'copy'; return; }e.dataTransfer.setData(PL_DRAG, JSON.stringify({ kind, title: f.name, data: { url: f.url } })); if (kind === 'video') e.dataTransfer.setData(GROUP_DRAG, f.url); e.dataTransfer.effectAllowed = 'copyMove'; }}
              onContextMenu={e => { e.preventDefault(); e.stopPropagation(); preview(f); setMenu({ x: toPage(e.clientX), y: toPage(e.clientY), f }); }}>
              <div className="ml-thumb">
                {kind === 'audio' ? <span className="ml-note">♪</span>
                  : kind === 'image' ? <img src={f.thumb ?? f.url} alt="" loading="lazy" decoding="async" />
                  : f.thumb ? <img src={f.thumb} alt="" loading="lazy" decoding="async" />
                  : <video src={`${f.url}#t=1`} muted preload="metadata" />}
                {kind === 'video' && <OptOverlay job={job} />}
                {f.durationMs ? <i className="ml-dur">{fmtDuration(f.durationMs)}</i> : null}
                {looped(f) && <i className="ml-loop" title={tr('Loop ligado', 'Loop activado')}>⟲</i>}
              </div>
              <div className="ml-txt">
                {renaming?.name === f.name
                  ? <input autoFocus className="input xs" value={renaming.value} onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
                    onChange={e => setRenaming({ name: f.name, value: e.target.value })} onBlur={commitRename}
                    onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') void commitRename(); if (e.key === 'Escape') setRenaming(null); }} />
                  : <b>{baseOf(f.name)}</b>}
                <span>{[extOf(f.name), f.durationMs ? fmtDuration(f.durationMs) : '', f.size ? fmtBytes(f.size) : ''].filter(Boolean).join(' · ')}</span>
              </div>
            </div>
            </Fragment>
          );
        })}
      </div>
      <div className="lib-foot">
        <label className="btn xs">+ {tr('Enviar', 'Subir')}
          <input type="file" multiple hidden accept={acceptFor(kind)} onChange={e => { const l = [...(e.target.files ?? [])]; e.target.value = ''; void upload(l); }} />
        </label>
        <span className="ml-count">{busy ?? `${shown.length}${q ? ` / ${files.length}` : ''} ${label}`}</span>
      </div>
      {menu && menuF && (
        <div className="pres-menu ml-menu" style={{ left: Math.min(menu.x, pageW() - 220), top: Math.min(menu.y, pageH() - 260) }} onMouseDown={e => e.stopPropagation()}>
          <div onClick={() => { goLive(menuF); setMenu(null); }}>{kind === 'audio' ? `▶ ${tr('Tocar', 'Reproducir')}` : `▶ ${tr('Ao vivo', 'Al vivo')}`}<kbd>Enter</kbd></div>
          {kind === 'audio' && <div onClick={() => { music.add({ kind: 'file', url: menuF.url, title: menuF.name, mode: 'audio' }, !music.source()); op.toastMsg(tr('Adicionado à fila', 'Agregado a la lista')); setMenu(null); }}>{tr('Adicionar à fila', 'Agregar a la lista')}</div>}
          {kind !== 'audio' && <div onClick={() => { preview(menuF); setMenu(null); }}>{tr('Ver na prévia', 'Ver en vista previa')}</div>}
          {kind !== 'audio' && <div onClick={() => { addToCulto(menuF); setMenu(null); }}>{tr('Adicionar ao culto', 'Agregar al culto')}</div>}
          {kind === 'video' && <div onClick={() => { toggleLoop(menuF.url); setMenu(null); }}>{looped(menuF) ? `▶ ${tr('Mover para «Para apresentar»', 'Mover a «Para presentar»')}` : `⟲ ${tr('Mover para «Loop / fundo»', 'Mover a «Loop / fondo»')}`}</div>}
          {kind === 'video' && vopt.available && <div onClick={() => { vopt.start(menuF.name); setMenu(null); }}>{tr('Otimizar vídeo (H.264)', 'Optimizar video (H.264)')}</div>}
          <hr />
          <div onClick={() => { setRenaming({ name: menuF.name, value: baseOf(menuF.name) }); setMenu(null); }}>{tr('Renomear', 'Renombrar')}<kbd>F2</kbd></div>
          <div className="danger" onClick={() => { const f = menuF; setMenu(null); void remove(f); }}>{tr('Apagar…', 'Borrar…')}<kbd>Del</kbd></div>
        </div>
      )}
      {drag && <div className="ml-drop">{tr('Solte para enviar', 'Suelta para subir')}</div>}
    </div>
  );
}
