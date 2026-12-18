import { useEffect, useRef, useState } from 'react';
import { useOp } from './ctx';
import { tr } from '../i18n';
import { openRotulosWindow } from './LowerThirdsPanel';
import { OBS_LYRICS_STYLES, ObsLyricsText } from '../outputs/ObsLyricsText';
import { askConfirm } from './dialogs';
import { openMenu } from './ContextMenu';
import { moreItems } from './menus';
import { LT_STYLES, LowerThirdView } from '../outputs/LowerThird';
import { Stage1080 } from '../outputs/Stage1080';
import type { LowerThird, ObsLyrics, Slide } from '../../shared/types';

type Saved = LowerThird & { id: string; name?: string };
const RATIO_KEY = 'avivo.rotulosDock.ratio';
const TAB_KEY = 'avivo.rotulosDock.tab';
const SAMPLE: Slide = { lines: ['Tu és fiel, Senhor'] } as Slide;
const OPEN_KEY = 'avivo.rotulosDock.open';
const read = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
const same = (a: LowerThird | null | undefined, b: LowerThird) => !!a && a.line1 === b.line1 && (a.line2 ?? '') === (b.line2 ?? '') && a.style === b.style;
const strip = ({ id: _i, name: _n, ...lt }: Saved): LowerThird => lt;

/**
 * Rótulos a mano, arriba de la columna del culto (la columna queda dividida: rótulos arriba, culto abajo).
 * Un clic muestra el rótulo; clic en el que está al aire lo quita. Ahí mismo se edita, se borra y se elige el estilo.
 */
export function RotulosDock({ embedded }: { embedded?: boolean } = {}) {
  const op = useOp();
  const list: Saved[] = op.settings.lowerThirds ?? [];
  const live = op.live.state.lowerThird;
  // `embedded`: pestaña Rótulos de la columna 4, a toda la altura; sin plegar ni divisor.
  const [openState, setOpen] = useState(read(OPEN_KEY, '1') === '1');
  const open = embedded || openState;
  const [ratio, setRatio] = useState(() => Math.min(0.8, Math.max(0.15, Number(read(RATIO_KEY, '0.5')) || 0.5)));
  const [l1, setL1] = useState('');
  const [l2, setL2] = useState('');
  const [style, setStyle] = useState<string>(() => list[list.length - 1]?.style ?? 'inj');
  const [editing, setEditing] = useState<Saved | null>(null);
  const [tab, setTab] = useState<'rotulos' | 'letras'>(() => (read(TAB_KEY, 'rotulos') === 'letras' ? 'letras' : 'rotulos'));
  const goTab = (t: 'rotulos' | 'letras') => { setTab(t); write(TAB_KEY, t); if (!open) setOpen(true); };
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!embedded) write(OPEN_KEY, openState ? '1' : '0'); }, [openState, embedded]);
  useEffect(() => write(RATIO_KEY, String(ratio)), [ratio]);
  const secs: number = op.settings.lowerThirdSecs ?? 0;
  const liveSaved = list.find(x => same(live, x));

  const send = (x: Saved) => op.sendRaw({ t: 'lowerThird', lt: strip(x), durationMs: secs > 0 ? secs * 1000 : undefined });
  const show = (x: Saved) => { if (same(live, x)) op.sendRaw({ t: 'lowerThird', lt: null }); else send(x); };
  const saveOne = (x: Saved) => op.saveSettings({ lowerThirds: list.some(y => y.id === x.id) ? list.map(y => (y.id === x.id ? x : y)) : [...list, x] });

  /** Estilo: vale para el próximo rótulo rápido; si hay uno al aire, también lo cambia en vivo. */
  const pickStyle = (s: string) => {
    setStyle(s);
    if (liveSaved && liveSaved.style !== s) { const x = { ...liveSaved, style: s }; saveOne(x); send(x); }
  };
  /** Rótulo rápido: escribir y Enter lo guarda y lo muestra (con el estilo elegido y el lugar del último). */
  const quick = () => {
    if (!l1.trim() && !l2.trim()) return;
    const last = list[list.length - 1];
    const x: Saved = { id: Math.random().toString(36).slice(2, 10), line1: l1.trim(), line2: l2.trim(), style, place: last?.place ?? '', logoL: last?.logoL, logoR: last?.logoR, c1: last?.c1, c2: last?.c2, tx: last?.tx, lk: last?.lk };
    saveOne(x);
    send(x);
    setL1(''); setL2('');
  };
  const remove = async (x: Saved) => {
    if (!(await askConfirm(tr(`Apagar o rótulo "${x.line2 || x.line1}"?`, `¿Borrar el rótulo "${x.line2 || x.line1}"?`)))) return;
    if (same(live, x)) op.sendRaw({ t: 'lowerThird', lt: null });
    op.saveSettings({ lowerThirds: list.filter(y => y.id !== x.id) });
  };
  const dup = (x: Saved) => {
    const c: Saved = { ...x, id: Math.random().toString(36).slice(2, 10), name: x.name ? `${x.name} ${tr('(cópia)', '(copia)')}` : x.name };
    const i = list.findIndex(y => y.id === x.id);
    op.saveSettings({ lowerThirds: [...list.slice(0, i + 1), c, ...list.slice(i + 1)] });
  };
  // Clic derecho en un rótulo de la lista.
  const menuFor = (e: React.MouseEvent, x: Saved) => {
    const on = same(live, x);
    const by = (s: number) => op.sendRaw({ t: 'lowerThird', lt: strip(x), durationMs: s * 1000 });
    openMenu(e, [
      { title: x.line2 || x.line1 || '—' },
      { label: on ? tr('Tirar do ar', 'Quitar del aire') : tr('Mostrar no ar', 'Mostrar al aire'), run: () => show(x) },
      { label: tr('Mostrar por', 'Mostrar por'), sub: [5, 10, 20, 30].map(s => ({ label: `${s} s`, run: () => by(s) })) },
      'sep',
      { label: tr('Editar texto', 'Editar texto'), run: () => setEditing(x) },
      { label: tr('Editar estilo', 'Editar estilo'), run: () => openRotulosWindow('rotulos') },
      { label: tr('Duplicar', 'Duplicar'), run: () => dup(x) },
      { label: tr('Apagar', 'Borrar'), danger: true, run: () => void remove(x) },
      'sep',
      { label: tr('Abrir janela de rótulos', 'Abrir ventana de rótulos'), run: () => openRotulosWindow('rotulos') },
      ...moreItems(op),
    ]);
  };
  const commitEdit = () => {
    if (!editing) return;
    const before = list.find(y => y.id === editing.id);
    saveOne(editing);
    if (before && same(live, before)) send(editing); // el que está al aire se actualiza en vivo
    setEditing(null);
  };
  // Divisor: arrastrar cambia cuánto ocupan los rótulos y cuánto el culto.
  const drag = (e: React.PointerEvent) => {
    e.preventDefault();
    const col = box.current?.parentElement;
    if (!col) return;
    const r = col.getBoundingClientRect();
    const move = (ev: PointerEvent) => setRatio(Math.min(0.8, Math.max(0.15, (ev.clientY - r.top) / r.height)));
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.classList.remove('float-dragging'); };
    document.body.classList.add('float-dragging');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const keys = (e: React.KeyboardEvent, enter: () => void) => { if (e.key === 'Enter') enter(); if (e.key === 'Escape') setEditing(null); e.stopPropagation(); };

  return (
    <>
      <div ref={box} className={`rdock ${open ? '' : 'closed'} ${embedded ? 'embedded' : ''}`} style={open && !embedded ? { flex: `0 0 ${ratio * 100}%` } : undefined}>
        <div className="rdock-head">
          {!embedded && <span className="rdock-caret" onClick={() => setOpen(v => !v)} title={open ? tr('Recolher', 'Recoger') : tr('Mostrar', 'Mostrar')}>{open ? '▾' : '▸'}</span>}
          <button className={`rdock-tab ${tab === 'rotulos' ? 'on' : ''}`} onClick={() => goTab('rotulos')}>{tr('Rótulos', 'Rótulos')}</button>
          <button className={`rdock-tab ${tab === 'letras' ? 'on' : ''}`} onClick={() => goTab('letras')}>{tr('Letras OBS', 'Letras OBS')}</button>
          <span className="grow" onClick={embedded ? undefined : () => setOpen(v => !v)} />
          {live && <span className="rdock-onair" title={live.line2 || live.line1}>● {tr('NO AR', 'AL AIRE')}</span>}
          <button className="btn ghost xs" title={tab === 'letras' ? tr('Mais ajustes das letras no OBS', 'Más ajustes de las letras en OBS') : tr('Editor completo (texto, logos, cores, lugar…)', 'Editor completo (texto, logos, colores, lugar…)')} onClick={() => openRotulosWindow(tab)}>⚙</button>
        </div>
        {open && tab === 'letras' && <LyricsQuick />}
        {open && tab === 'rotulos' && (
          <>
            <div className="rdock-styles" title={tr('Estilo (se houver um no ar, muda na hora)', 'Estilo (si hay uno al aire, cambia al instante)')}>
              {LT_STYLES.map(s => (
                <button key={s.id} className={`rdock-style ${(liveSaved?.style ?? style) === s.id ? 'on' : ''}`} onClick={() => pickStyle(s.id)}>
                  <div className="rdock-mini"><Stage1080 style={{ position: 'absolute', left: '-4%', width: '175%', bottom: '-6%', aspectRatio: '16 / 9' }}><LowerThirdView lt={{ line1: 'Escola Dominical', line2: 'Pr. João', style: s.id }} /></Stage1080></div>
                  <span>{s.name}</span>
                </button>
              ))}
            </div>
            <div className="rdock-list">
              {list.map(x => {
                const on = same(live, x);
                if (editing?.id === x.id) {
                  return (
                    <div key={x.id} className="rdock-edit">
                      <input className="input xs" autoFocus value={editing.line2 ?? ''} placeholder={tr('Nome', 'Nombre')} onChange={e => setEditing({ ...editing, line2: e.target.value })} onKeyDown={e => keys(e, commitEdit)} />
                      <input className="input xs" value={editing.line1} placeholder={tr('Linha de cima', 'Línea de arriba')} onChange={e => setEditing({ ...editing, line1: e.target.value })} onKeyDown={e => keys(e, commitEdit)} />
                      <input className="input xs" value={editing.place ?? ''} placeholder={tr('Local (faixa preta)', 'Lugar (tira negra)')} onChange={e => setEditing({ ...editing, place: e.target.value })} onKeyDown={e => keys(e, commitEdit)} />
                      <div className="row" style={{ gap: 4 }}>
                        <select className="select xs grow" value={editing.style} onChange={e => setEditing({ ...editing, style: e.target.value })}>
                          {LT_STYLES.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                        <button className="btn xs ghost" onClick={() => setEditing(null)}>✕</button>
                        <button className="btn xs primary" onClick={commitEdit}>{tr('Salvar', 'Guardar')}</button>
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={x.id} className={`rdock-row ${on ? 'on' : ''}`} onClick={() => show(x)} onDoubleClick={e => { e.stopPropagation(); setEditing(x); }} onContextMenu={e => menuFor(e, x)}
                    title={on ? tr('Clique para tirar · duplo clique para editar', 'Clic para quitar · doble clic para editar') : tr('Clique para mostrar · duplo clique para editar', 'Clic para mostrar · doble clic para editar')}>
                    <span className="rdock-ic">{on ? '■' : '▶'}</span>
                    <span className="rdock-txt"><b>{x.line2 || x.line1 || '—'}</b>{x.line2 && x.line1 ? <i>{x.line1}</i> : null}</span>
                    <span className="rdock-acts">
                      <button title={tr('Editar', 'Editar')} onClick={e => { e.stopPropagation(); setEditing(x); }}>✎</button>
                      <button title={tr('Apagar', 'Borrar')} className="del" onClick={e => { e.stopPropagation(); void remove(x); }}>🗑</button>
                    </span>
                  </div>
                );
              })}
              {!list.length && <div className="empty" style={{ fontSize: 11 }}>{tr('Nenhum rótulo. Escreva abaixo e Enter.', 'Ningún rótulo. Escribe abajo y Enter.')}</div>}
            </div>
            <div className="rdock-quick">
              <input className="input xs" value={l2} placeholder={tr('Nome (ex.: Pr. João)', 'Nombre (ej.: Pr. Juan)')} onChange={e => setL2(e.target.value)} onKeyDown={e => keys(e, quick)} />
              <input className="input xs" value={l1} placeholder={tr('Linha de cima (opcional)', 'Línea de arriba (opcional)')} onChange={e => setL1(e.target.value)} onKeyDown={e => keys(e, quick)} />
              <div className="row" style={{ gap: 4 }}>
                <select className="select xs grow" value={secs} title={tr('Some sozinho depois de', 'Se quita solo después de')} onChange={e => op.saveSettings({ lowerThirdSecs: +e.target.value })}>
                  {[0, 5, 8, 10, 15, 20, 30].map(n => <option key={n} value={n}>{n ? `⏱ ${n} s` : tr('⏱ fica', '⏱ queda')}</option>)}
                </select>
                {live && !l1.trim() && !l2.trim()
                  ? <button className="btn xs danger" onClick={() => op.sendRaw({ t: 'lowerThird', lt: null })}>{tr('Tirar', 'Quitar')}</button>
                  : <button className="btn xs primary" onClick={quick} disabled={!l1.trim() && !l2.trim()}>{tr('Mostrar', 'Mostrar')}</button>}
                <button className="btn xs" title={tr('Fonte, tamanhos, espaço entre linhas, alinhamento e posição', 'Fuente, tamaños, espacio entre líneas, alineación y posición')} onClick={() => openRotulosWindow('rotulos')}>Aa ✎</button>
              </div>
            </div>
          </>
        )}
      </div>
      {open && !embedded && <div className="rdock-split" onPointerDown={drag} onDoubleClick={() => setRatio(0.5)} title={tr('Arraste para dividir (duplo clique: metade)', 'Arrastra para dividir (doble clic: mitad)')} />}
    </>
  );
}

/** Letras en OBS, versión corta: prender/apagar, estilo, tamaño y posición (lo demás en la ventana ⚙). */
function LyricsQuick() {
  const op = useOp();
  const ly: ObsLyrics = op.settings.obsLyrics ?? {};
  const set = (p: Partial<ObsLyrics>) => op.saveSettings({ obsLyrics: { ...ly, ...p } });
  const on = ly.on !== false;
  return (
    <div className="rdock-ly" onContextMenu={e => openMenu(e, [
      { title: tr('Letras no OBS', 'Letras en OBS') },
      { label: on ? tr('Desligar letras no OBS', 'Apagar letras en OBS') : tr('Ligar letras no OBS', 'Encender letras en OBS'), run: () => set({ on: !on }) },
      { label: tr('Editar estilo das letras', 'Editar estilo de las letras'), run: () => openRotulosWindow('letras') },
      ...moreItems(op),
    ])}>
      <label className="row" style={{ gap: 8, alignItems: 'center', fontSize: 12 }}>
        <span className={`switch ${on ? 'on' : ''}`} onClick={() => set({ on: !on })}><i /></span>
        {on ? tr('Letras saem no OBS', 'Las letras salen en OBS') : tr('Só rótulos no OBS', 'Solo rótulos en OBS')}
      </label>
      <div className="rdock-styles ly">
        {OBS_LYRICS_STYLES.map(s => (
          <button key={s.id} className={`rdock-style ${(ly.style ?? 'faixa') === s.id ? 'on' : ''}`} onClick={() => set({ style: s.id })}>
            <div className="rdock-mini"><Stage1080 style={{ position: 'absolute', inset: 0 }}><ObsLyricsText slide={SAMPLE} ly={{ ...ly, style: s.id, pos: 'center', size: 110 }} /></Stage1080></div>
            <span>{tr(s.pt, s.es)}</span>
          </button>
        ))}
      </div>
      <div className="row" style={{ gap: 6, alignItems: 'center', fontSize: 11.5 }}>
        <span className="dim">{tr('Tamanho', 'Tamaño')}</span>
        <input className="grow" type="range" min={36} max={110} step={2} value={ly.size ?? 64} onChange={e => set({ size: +e.target.value })} />
        <span className="ltx-seg">
          {(['upper', 'center', 'lower'] as const).map(p => (
            <button key={p} className={(ly.pos ?? 'lower') === p ? 'on' : ''} onClick={() => set({ pos: p })} title={p === 'upper' ? tr('Em cima', 'Arriba') : p === 'center' ? tr('Centro', 'Centro') : tr('Embaixo', 'Abajo')}>{p === 'upper' ? '▔' : p === 'center' ? '▬' : '▁'}</button>
          ))}
        </span>
      </div>
    </div>
  );
}
