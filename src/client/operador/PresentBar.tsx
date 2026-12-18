import { useCallback, useEffect, useRef, useState } from 'react';
import { stripKw } from '../../shared/theme';
import { useOp, sameItem } from './ctx';
import { api } from '../api';
import { songItem } from '../resolve';
import { tr } from '../i18n';
import { openMenu } from './ContextMenu';
import { moreItems, screenItems } from './menus';
import { fmtMs, useNow } from '../ws';
import { slideNumber, songToSlides, hasTitleSlide } from '../../shared/slides';
import { clampRows, editSongSlide, movePending, resolveGoto } from '../../shared/presentBar';
import { fullTheme } from '../../shared/theme';
import type { LiveItem, LiveState, ScreenMode } from '../../shared/types';
import { initialState } from '../../shared/live';
import { Stage1080 } from '../outputs/Stage1080';
import { Screen } from '../outputs/Screen';

const KEY = 'avivo.presentBar.min';
const SIZE_KEY = 'avivo.presentBar.size';
const VIEW_KEY = 'avivo.presentBar.view';
/** Tipo de arrastre que pone la columna Temas (el valor es el id del tema). */
export const THEME_DRAG = 'application/x-avivo-theme';
const readMin = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const readSize = () => { try { const v = Number(localStorage.getItem(SIZE_KEY)); return v >= 0.6 && v <= 2 ? v : 1; } catch { return 1; } };
const readView = (): 'text' | 'image' => { try { return localStorage.getItem(VIEW_KEY) === 'image' ? 'image' : 'text'; } catch { return 'text'; } };
const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

/**
 * Barra de presentación (como Holyrics): aparece abajo, a lo ancho, solo mientras algo está al aire.
 * Tiempo presentando, teclas que se encienden según el modo, tira de slides (clic = ir a ese), campo "Ir a",
 * 1–4 filas de miniaturas, Ctrl+flechas (selección pendiente que sale al soltar Ctrl), edición rápida del slide
 * al aire (lápiz) y tema arrastrado desde la columna Temas (temporal, no se guarda).
 */
export function PresentBar() {
  const op = useOp();
  const s = op.live.state;
  const item = s.item;
  const now = useNow(1000);
  const [min, setMin] = useState(readMin);
  const toggleMin = () => setMin(v => { try { localStorage.setItem(KEY, v ? '0' : '1'); } catch { /* sin almacenamiento */ } return !v; });
  // Como Holyrics: una sola fila; − / + cambian el tamaño de las tarjetas; Tt = texto, ▣ = cómo se vería (imagen).
  const [size, setSizeState] = useState(readSize);
  const setSize = (d: number) => setSizeState(v => { const n = Math.round(Math.min(2, Math.max(0.6, v + d)) * 10) / 10; store(SIZE_KEY, String(n)); return n; });
  const [view, setViewState] = useState(readView);
  const setView = (v: 'text' | 'image') => { store(VIEW_KEY, v); setViewState(v); };
  const rows = 1;

  // Estado fresco para los oyentes de teclado y los awaits.
  const latest = useRef(s);
  latest.current = s;

  // Tiempo desde que el ítem salió al vivo (cambiar de slide no lo reinicia).
  const itemKey = item ? `${item.kind}|${item.refId ?? item.title}` : '';
  const started = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  if (itemKey && started.current.key !== itemKey) started.current = { key: itemKey, at: Date.now() };
  if (!itemKey) started.current = { key: '', at: 0 };

  // Selección pendiente (Ctrl+flechas): se mueve sin tocar la pantalla; al soltar Ctrl sale al aire.
  const [pending, setPendingState] = useState<number | null>(null);
  const pendingRef = useRef<number | null>(null);
  const setPending = (v: number | null) => { pendingRef.current = v; setPendingState(v); };
  useEffect(() => { setPending(null); setEditing(null); }, [itemKey]);
  const send = op.live.send;
  useEffect(() => {
    const typingIn = (t: EventTarget | null) => { const el = t as HTMLElement | null; return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable); };
    const down = (e: KeyboardEvent) => {
      const st = latest.current;
      if (!st.item || !e.ctrlKey || e.altKey || e.shiftKey || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') || typingIn(e.target)) return;
      e.preventDefault();
      setPending(movePending(st.item.slides.length, st.index, pendingRef.current, e.key === 'ArrowRight' ? 1 : -1));
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== 'Control') return;
      const p = pendingRef.current;
      setPending(null);
      if (p != null && p !== latest.current.index) send({ t: 'goto', index: p });
    };
    const drop = () => setPending(null); // perder el foco = cancelar, no salir al aire
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', drop);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', drop); };
  }, [send]);

  // La tira sigue al slide al aire (y a la selección pendiente).
  const strip = useRef<HTMLDivElement>(null);
  const follow = pending ?? s.index;
  useEffect(() => {
    const box = strip.current;
    const el = box?.children[follow] as HTMLElement | undefined;
    if (!box || !el) return;
    if (rows === 1) box.scrollTo({ left: el.offsetLeft - box.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
    else el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [follow, itemKey, min, rows]);

  // Campo "Ir a".
  const [goVal, setGoVal] = useState('');
  const [goErr, setGoErr] = useState(false);
  const goKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { e.stopPropagation(); setGoVal(''); e.currentTarget.blur(); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const i = resolveGoto(latest.current.item, goVal, latest.current.index);
    if (i < 0) { setGoErr(true); setTimeout(() => setGoErr(false), 700); return; }
    send({ t: 'goto', index: i });
    setGoVal('');
    e.currentTarget.blur();
  };

  /** Reemplaza el ítem al aire (misma posición y modo, el fondo no cambia). */
  const push = useCallback((next: LiveItem, index: number) => {
    const st = latest.current;
    send({ t: 'show', item: next, index });
    if (st.mode !== 'normal') send({ t: 'mode', mode: st.mode });
  }, [send]);

  // Edición rápida del slide al aire.
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const songOf = (it: LiveItem) => {
    if (it.kind !== 'song' || !it.refId || it.refId.startsWith('multi:') || !hasTitleSlide(it)) return undefined;
    const song = op.songs.find(x => x.id === it.refId);
    // Solo si el ítem sigue siendo la canción tal cual (título + letra + vacío final).
    return song && songToSlides(song, op.settings.maxLines).length + 2 === it.slides.length ? song : undefined;
  };
  const startEdit = (i: number) => { if (!item) return; setDraft(item.slides[i].lines.join('\n')); setEditing(i); };
  const saveEdit = async () => {
    if (!item || editing == null) return;
    const idx = editing;
    const lines = draft.split('\n').map(l => l.trimEnd()).filter(l => l.trim() !== '');
    setEditing(null);
    const { chordLines: _c, ...rest } = item.slides[idx];
    const patched: LiveItem = { ...item, slides: item.slides.map((sl, i) => (i === idx ? { ...rest, lines } : sl)) };
    push(patched, latest.current.index);
    const song = songOf(item);
    if (!song) return;
    // Canción: también se guarda en la música (misma API del editor).
    const updated = editSongSlide(song, idx - 1, lines, op.settings.maxLines);
    if (!updated) return;
    try {
      const saved = await api.saveSong(updated);
      await op.reloadSongs();
      op.toastMsg(tr('Música salva', 'Canción guardada'));
      const cur = latest.current;
      if (!sameItem(cur.item, item)) return;
      // Se rehace desde lo guardado por si el texto nuevo se reparte en otros slides.
      const rebuilt: LiveItem = { ...songItem(saved, op.settings.maxLines), ...(cur.item?.theme ? { theme: cur.item.theme } : {}) };
      if (JSON.stringify(rebuilt.slides) !== JSON.stringify(cur.item?.slides)) push(rebuilt, Math.min(cur.index, rebuilt.slides.length - 1));
    } catch {
      op.toastMsg(tr('Não foi possível salvar a música (a tela já foi atualizada)', 'No se pudo guardar la canción (la pantalla ya se actualizó)'));
    }
  };

  // Tema arrastrado desde la columna Temas: se aplica al ítem al aire, sin guardarlo.
  const [dropOn, setDropOn] = useState(false);
  const dropProps = {
    onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes(THEME_DRAG)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDropOn(true); } },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropOn(false); },
    onDrop: (e: React.DragEvent) => {
      setDropOn(false);
      const id = e.dataTransfer.getData(THEME_DRAG);
      const t = ((op.settings.themes ?? []) as { id: string; name: string }[]).find(x => x.id === id);
      const st = latest.current;
      if (!t || !st.item) return;
      e.preventDefault();
      const theme = fullTheme(t);
      push({ ...st.item, theme }, st.index);
      if (theme.bg) send({ t: 'background', bg: theme.bg });
      op.toastMsg(`${tr('Tema aplicado só nesta apresentação', 'Tema aplicado solo en esta presentación')}: ${theme.name}`);
    },
  };

  if (!item) return null;
  const elapsed = fmtMs(Math.max(0, now - started.current.at));
  const toggleMode = (m: ScreenMode) => send({ t: 'mode', mode: s.mode === m ? 'normal' : m });
  const hint = (cls: string, key: string, label: string, on: boolean, act: () => void) => (
    <button className={`pb-key ${on ? 'on' : ''} ${cls}`} onClick={act} title={`${key} ${label}`}><b>{key}</b> {label}</button>
  );

  if (min) {
    return (
      <div className={`pbar min ${dropOn ? 'drop' : ''}`} {...dropProps}>
        <span className="pb-time">{elapsed}</span>
        <span className="pb-title">{item.title}</span>
        <span className="grow" />
        <button className="pb-key" onClick={toggleMin}>{tr('Clique para expandir', 'Clic para expandir')} ▴</button>
      </div>
    );
  }
  const isSong = !!songOf(item);
  return (
    <div className={`pbar ${dropOn ? 'drop' : ''}`} {...dropProps}>
      <div className="pb-head">
        <span className="pb-time" title={tr('Tempo apresentando', 'Tiempo presentando')}>{elapsed}</span>
        <span className="pb-title">{item.title}</span>
        <input className={`pb-go ${goErr ? 'err' : ''}`} value={goVal} onChange={e => setGoVal(e.target.value)} onKeyDown={goKey}
          placeholder={tr('Ir para…', 'Ir a…')} spellCheck={false} autoComplete="off"
          title={tr('Número do slide + Enter. Letra: C coro, V/E estrofe, P ponte', 'Número de slide + Enter. Letra: C coro, V/E estrofa, P puente')} />
        <span className="grow" />
        {hint('', 'F8', 'logo', s.mode === 'logo', () => toggleMode('logo'))}
        {hint('', 'F9', tr('sem letra', 'sin letra'), s.mode === 'clear', () => toggleMode('clear'))}
        {hint('', 'F10', tr('tela preta', 'pantalla negra'), s.mode === 'black', () => toggleMode('black'))}
        {hint('', 'ESC', tr('sair', 'salir'), false, () => send({ t: 'end' }))}
        {hint('', '◄', tr('anterior', 'anterior'), false, () => send({ t: 'prev' }))}
        {hint('', '►', tr('próximo', 'siguiente'), false, () => send({ t: 'next' }))}
        <button className="pb-key" onClick={toggleMin} title={tr('Minimizar a barra', 'Minimizar la barra')}>{tr('minimizar', 'minimizar')} ▾</button>
      </div>
      {editing != null && item.slides[editing] && (
        <div className="pb-edit">
          <div className="pb-edit-h">{tr('Editar slide', 'Editar slide')} {String(slideNumber(item, editing)).padStart(2, '0')} · {item.slides[editing].label}</div>
          <textarea autoFocus value={draft} rows={5} spellCheck={false} onChange={e => setDraft(e.target.value)}
            onKeyDown={e => {
              e.stopPropagation();
              if (e.key === 'Escape') { setEditing(null); return; }
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void saveEdit(); }
            }} />
          <div className="pb-edit-f">
            <span className="pb-edit-n">{isSong ? tr('Também salva na música', 'También guarda en la canción') : tr('Só altera o que está no ar', 'Solo cambia lo que está al aire')}</span>
            <span className="grow" />
            <button className="pb-key" onClick={() => setEditing(null)}>{tr('Cancelar', 'Cancelar')}</button>
            <button className="pb-key on" onClick={() => void saveEdit()}>{tr('Salvar', 'Guardar')} · Ctrl+↵</button>
          </div>
        </div>
      )}
      <div className="pb-body">
        <div className="pb-side">
          <div className="row" style={{ gap: 2 }}>
            <button className="pb-mini" onClick={() => setSize(-0.1)} title={tr('Diminuir', 'Achicar')}>−</button>
            <button className="pb-mini" onClick={() => setSize(0.1)} title={tr('Aumentar', 'Agrandar')}>+</button>
          </div>
          <div className="row" style={{ gap: 2 }}>
            <button className={`pb-mini ${view === 'text' ? 'on' : ''}`} onClick={() => setView('text')} title={tr('Mostrar como texto', 'Mostrar como texto')}>Tt</button>
            <button className={`pb-mini ${view === 'image' ? 'on' : ''}`} onClick={() => setView('image')} title={tr('Mostrar como ficaria na tela', 'Mostrar como se vería en pantalla')}>▣</button>
          </div>
        </div>
        <div className={`pb-strip one ${view}`} ref={strip} style={{ ['--pbs' as string]: String(size) }}>
          {item.slides.map((sl, i) => (
            <div key={i} className={`pb-thumb ${i === s.index ? 'live' : ''} ${i === pending ? 'pending' : ''} ${sl.role ?? ''}`} onClick={() => send({ t: 'goto', index: i })} title={sl.label}
              onContextMenu={e => openMenu(e, [
                { title: sl.label || `${i + 1}` },
                { label: tr('Ir para este slide', 'Ir a esta diapositiva'), run: () => send({ t: 'goto', index: i }) },
                { label: tr('Editar texto', 'Editar texto'), disabled: !!sl.role || !!sl.img, run: () => startEdit(i) },
                'sep',
                ...screenItems(op),
                ...moreItems(op),
              ])}>
              {sl.img ? <img className="pb-img" src={sl.thumb ?? sl.img} alt="" loading="lazy" />
                : view === 'image' ? <SlidePreview item={item} index={i} />
                  : <span className="pb-t">{sl.role === 'blank' ? '' : sl.lines.map((l, k) => <span key={k}>{stripKw(l)}<br /></span>)}</span>}
              <span className="pb-n">{slideNumber(item, i)}</span>
              {i === s.index && !sl.role && !sl.img && (
                <button className="pb-pen" title={tr('Editar o texto deste slide', 'Editar el texto de este slide')}
                  onClick={e => { e.stopPropagation(); startEdit(i); }}>✎</button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Cómo se vería el slide (modo imagen): la letra con el tema, sobre su color o negro (sin fondos animados: serían muchos). */
function SlidePreview({ item, index }: { item: LiveItem; index: number }) {
  const st = { ...initialState(), item, index, background: { type: 'none' as const, value: '' } } as LiveState;
  const bgCol = item.theme?.bg?.type === 'color' ? item.theme.bg.value : '#000';
  return (
    <div className="pb-prev" style={{ background: bgCol }}>
      <Stage1080 className="pb-stage" style={{ position: 'absolute', inset: 0 }}><Screen state={st} opts={{ bgRes: 64, showMessage: false }} /></Stage1080>
    </div>
  );
}
