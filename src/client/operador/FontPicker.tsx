import { useEffect, useMemo, useRef, useState } from 'react';
import { FONTS } from '../../shared/theme';
import { api } from '../api';
import { tr } from '../i18n';

/**
 * Fuentes instaladas en este computador. Primero las pide al servidor de Avivo (lee las carpetas de fuentes del
 * sistema, sin permisos). En la versión web sin servidor usa queryLocalFonts del navegador (Chrome/Edge lo
 * preguntan una vez). Se guarda la lista para no volver a leerla cada vez que se abre el selector.
 */
let cached: string[] | null = null;
async function loadFonts(refresh = false): Promise<string[]> {
  if (cached && !refresh) return cached;
  let list: string[] = [];
  try { list = await api.fonts(refresh); } catch { /* sin servidor (versión web) */ }
  if (!list.length && typeof (window as any).queryLocalFonts === 'function') {
    try {
      const all: { family: string }[] = await (window as any).queryLocalFonts();
      list = [...new Set(all.map(f => f.family))].sort((a, b) => a.localeCompare(b, 'pt', { sensitivity: 'base' }));
    } catch { /* permiso negado */ }
  }
  cached = list;
  return list;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Selector de fuente: las del Avivo + las instaladas en el computador, con búsqueda y cada nombre en su fuente. */
export function FontPicker({ value, onChange }: { value: string; onChange: (font: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [installed, setInstalled] = useState<string[] | null>(cached);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (!installed) loadFonts().then(setInstalled);
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open, installed]);

  const rows = useMemo(() => {
    const n = norm(q.trim());
    const match = (f: string) => !n || norm(f).includes(n);
    const own = FONTS.filter(match);
    const ownSet = new Set(FONTS.map(norm));
    const sys = (installed ?? []).filter(f => !ownSet.has(norm(f)) && match(f));
    const out: ({ kind: 'head'; label: string } | { kind: 'font'; font: string } | { kind: 'custom'; font: string })[] = [];
    if (own.length) out.push({ kind: 'head', label: tr('Do Avivo', 'Del Avivo') }, ...own.map(font => ({ kind: 'font' as const, font })));
    if (sys.length) out.push({ kind: 'head', label: tr(`Instaladas neste computador (${sys.length})`, `Instaladas en este computador (${sys.length})`) }, ...sys.map(font => ({ kind: 'font' as const, font })));
    const exact = [...own, ...sys].some(f => norm(f) === n);
    if (q.trim() && !exact) out.push({ kind: 'custom', font: q.trim() });
    return out;
  }, [q, installed]);
  const picks = rows.filter(r => r.kind !== 'head') as { kind: 'font' | 'custom'; font: string }[];

  useEffect(() => { setHi(0); }, [q]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('.fp-opt.hi')?.scrollIntoView({ block: 'nearest' });
  }, [hi]);

  const pick = (f: string) => { onChange(f); setOpen(false); setQ(''); };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(h + 1, picks.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (picks[hi]) pick(picks[hi].font); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };

  let idx = -1;
  return (
    <div className="fp" ref={box}>
      <button type="button" className="fp-btn" style={{ fontFamily: `"${value}", sans-serif` }} onClick={() => setOpen(o => !o)} title={value}>
        <span>{value || tr('(padrão)', '(predeterminada)')}</span><i>▾</i>
      </button>
      {open && (
        <div className="fp-pop">
          <div className="fp-search">
            <input autoFocus value={q} onChange={e => setQ(e.target.value)} onKeyDown={key} placeholder={tr('Buscar fonte…', 'Buscar fuente…')} />
            <button type="button" title={tr('Ler de novo as fontes do computador (depois de instalar uma)', 'Volver a leer las fuentes del computador (después de instalar una)')}
              onClick={() => { setInstalled(null); loadFonts(true).then(setInstalled); }}>↻</button>
          </div>
          <div className="fp-list" ref={listRef}>
            {!installed && <div className="fp-note">{tr('Lendo as fontes do computador…', 'Leyendo las fuentes del computador…')}</div>}
            {rows.map((r, i) => {
              if (r.kind === 'head') return <div key={`h${i}`} className="fp-head">{r.label}</div>;
              idx++;
              const my = idx;
              return (
                <div key={`${r.kind}:${r.font}`} className={`fp-opt${my === hi ? ' hi' : ''}${r.font === value ? ' on' : ''}`}
                  onMouseEnter={() => setHi(my)} onMouseDown={e => { e.preventDefault(); pick(r.font); }}>
                  {r.kind === 'custom'
                    ? <span>{tr('Usar', 'Usar')} «<b style={{ fontFamily: `"${r.font}", sans-serif` }}>{r.font}</b>»</span>
                    : <span style={{ fontFamily: `"${r.font}", sans-serif` }}>{r.font}</span>}
                </div>
              );
            })}
            {installed && !rows.length && <div className="fp-note">{tr('Nenhuma fonte encontrada', 'Ninguna fuente encontrada')}</div>}
          </div>
          <div className="fp-foot">{tr('A fonte precisa estar instalada no computador que projeta.', 'La fuente tiene que estar instalada en el computador que proyecta.')}</div>
        </div>
      )}
    </div>
  );
}
