import { useEffect, useRef, useState } from 'react';
import { pinFetch } from '../api';
import { tr } from '../i18n';
import { useOp, songItem } from './ctx';
import type { Song } from '../../shared/types';

interface Hit { artist: string; title: string; dns: string; url: string; genre?: string; img?: string }
interface Lyric { title: string; artist: string; stanzas: string[][]; source: string }

const getJson = async <T,>(r: Response): Promise<T> => {
  const b = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(b?.error ?? `Error ${r.status}`);
  return b as T;
};

/**
 * Buscar en internet (letras.mus.br): escribir, elegir un resultado, ver la letra a la derecha e importarla.
 * La letra importada queda como canción propia (con el coro detectado) y se abre en el centro.
 */
export function WebLyrics({ initial, onClose }: { initial: string; onClose: () => void }) {
  const op = useOp();
  const [q, setQ] = useState(initial);
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sel, setSel] = useState(0);
  const [lyric, setLyric] = useState<Lyric | null>(null);
  const [loadingLyric, setLoadingLyric] = useState(false);
  const [importing, setImporting] = useState(false);
  const reqId = useRef(0);
  const input = useRef<HTMLInputElement>(null);

  // Búsqueda mientras se escribe (pausa de 350 ms).
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setHits([]); setErr(''); return; }
    const id = ++reqId.current;
    const h = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await getJson<Hit[]>(await pinFetch(`/api/weblyrics/search?q=${encodeURIComponent(text)}`));
        if (id !== reqId.current) return;
        setHits(r); setSel(0); setErr(r.length ? '' : tr('Nada encontrado.', 'No se encontró nada.'));
      } catch (e: any) { if (id === reqId.current) { setHits([]); setErr(String(e?.message ?? e)); } }
      finally { if (id === reqId.current) setBusy(false); }
    }, 350);
    return () => clearTimeout(h);
  }, [q]);

  // Letra del resultado elegido.
  const hit = hits[sel];
  useEffect(() => {
    setLyric(null);
    if (!hit) return;
    let alive = true;
    setLoadingLyric(true);
    const h = setTimeout(async () => {
      try {
        const l = await getJson<Lyric>(await pinFetch(`/api/weblyrics/lyric?dns=${encodeURIComponent(hit.dns)}&url=${encodeURIComponent(hit.url)}`));
        if (alive) setLyric(l);
      } catch (e: any) { if (alive) setErr(String(e?.message ?? e)); }
      finally { if (alive) setLoadingLyric(false); }
    }, 200);
    return () => { alive = false; clearTimeout(h); };
  }, [hit?.dns, hit?.url]);

  const doImport = async (edit: boolean) => {
    if (!hit || importing) return;
    setImporting(true);
    try {
      const song = await getJson<Song>(await pinFetch('/api/weblyrics/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dns: hit.dns, url: hit.url }) }));
      await op.reloadSongs();
      op.toastMsg(tr(`"${song.title}" importada`, `"${song.title}" importada`));
      onClose();
      if (edit) op.setEditing(song);
      else op.setPreview({ item: songItem(song, op.settings.maxLines), index: -1 });
    } catch (e: any) { setErr(String(e?.message ?? e)); }
    finally { setImporting(false); }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setSel(s => Math.max(0, Math.min(hits.length - 1, s + (e.key === 'ArrowDown' ? 1 : -1))));
    } else if (e.key === 'Enter') { e.preventDefault(); doImport(e.ctrlKey); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
  };

  useEffect(() => { document.querySelector('.wl-row.on')?.scrollIntoView({ block: 'nearest' }); }, [sel]);

  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal wl" onMouseDown={e => e.stopPropagation()} onKeyDown={onKey}>
        <header>
          {tr('Buscar letra na internet', 'Buscar letra en internet')}
          <span className="dim wl-src">letras.mus.br</span>
          <button className="btn ghost icon" onClick={onClose}>✕</button>
        </header>
        <div className="wl-bar">
          <input ref={input} className="input" autoFocus value={q} onChange={e => setQ(e.target.value)}
            placeholder={tr('Nome da música ou do cantor…', 'Nombre de la canción o del cantante…')} />
          {busy && <span className="dim wl-busy">…</span>}
        </div>
        <div className="wl-body">
          <div className="wl-list">
            {hits.map((h, i) => (
              <div key={`${h.dns}/${h.url}`} className={`wl-row ${i === sel ? 'on' : ''}`} onClick={() => setSel(i)} onDoubleClick={() => doImport(false)}>
                {h.img ? <img src={h.img} alt="" loading="lazy" /> : <span className="wl-noimg" />}
                <div className="wl-txt"><b>{h.title}</b><span>{h.artist}{h.genre ? ` · ${h.genre}` : ''}</span></div>
              </div>
            ))}
            {!hits.length && <div className="empty">{err || (q.trim().length < 2 ? tr('Escreva para buscar.', 'Escribe para buscar.') : busy ? tr('Buscando…', 'Buscando…') : '')}</div>}
          </div>
          <div className="wl-prev">
            {lyric ? (
              <>
                <div className="wl-prev-h"><b>{lyric.title}</b><span className="dim">{lyric.artist}</span></div>
                <div className="wl-lyric">{lyric.stanzas.map((s, i) => <p key={i}>{s.map((l, k) => <span key={k}>{l}<br /></span>)}</p>)}</div>
              </>
            ) : <div className="empty">{hit ? (loadingLyric ? tr('Carregando letra…', 'Cargando letra…') : err) : ''}</div>}
          </div>
        </div>
        <footer className="wl-foot">
          <span className="dim">{tr('↑↓ escolher · Enter importar · Ctrl+Enter importar e editar', '↑↓ elegir · Enter importar · Ctrl+Enter importar y editar')}</span>
          <button className="btn" disabled={!lyric || importing} onClick={() => doImport(true)}>{tr('Importar e editar', 'Importar y editar')}</button>
          <button className="btn primary" disabled={!lyric || importing} onClick={() => doImport(false)}>{importing ? '…' : tr('Importar', 'Importar')}</button>
        </footer>
      </div>
    </div>
  );
}
