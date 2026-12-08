import { useState } from 'react';
import { useOp } from './ctx';
import { tr } from '../i18n';
import type { LiveItem } from '../../shared/types';
import './announce.css';

interface AnnPrefs { auto: boolean; secs: number; repeat: boolean; random: boolean }
const DEFAULT_PREFS: AnnPrefs = { auto: true, secs: 7, repeat: true, random: false };

/** Diálogo "Apresentar avisos" (Ctrl+Shift+A, como Holyrics): casillas Todos + cada aviso, pase automático cada N s, Repetir, Aleatório. */
export function AnnounceDialog() {
  const op = useOp();
  const anns: LiveItem[] = op.settings.announcements ?? [];
  const live = op.live.state.announcements;
  const [prefs, setPrefs] = useState<AnnPrefs>({ ...DEFAULT_PREFS, ...(op.settings.annPrefs ?? {}) });
  const [sel, setSel] = useState<boolean[]>(() => anns.map(() => true));
  const chosen = anns.filter((_, i) => sel[i]);
  const all = anns.length > 0 && sel.length === anns.length && sel.every(Boolean);
  const set = (p: Partial<AnnPrefs>) => setPrefs(x => ({ ...x, ...p }));

  function present() {
    if (!chosen.length) return;
    op.saveSettings({ annPrefs: prefs });
    op.live.send({ t: 'announcements', action: 'start', items: chosen, intervalMs: Math.max(2, prefs.secs) * 1000, repeat: prefs.repeat, random: prefs.random, auto: prefs.auto });
    op.setModal(null);
  }

  return (
    <div className="body ann-dlg">
      {!anns.length && <div className="muted">{tr('Ainda não há avisos. Crie em Ferramentas → Avisos (texto ou imagem).', 'Todavía no hay anuncios. Créalos en Herramientas → Anuncios (texto o imagen).')}</div>}
      {anns.length > 0 && (
        <div className="ann-list">
          <label className="ann-row all">
            <input type="checkbox" checked={all} onChange={e => setSel(anns.map(() => e.target.checked))} />
            <b>{tr('Todos', 'Todos')}</b>
            <span className="dim">{chosen.length}/{anns.length}</span>
          </label>
          {anns.map((a, i) => (
            <label key={i} className="ann-row">
              <input type="checkbox" checked={!!sel[i]} onChange={e => setSel(s => s.map((v, k) => (k === i ? e.target.checked : v)))} />
              {a.mediaUrl && /\.(mp4|webm|mov|m4v)$/i.test(a.mediaUrl)
                ? <span className="ann-thumb vid">▶</span>
                : a.mediaUrl ? <img className="ann-thumb" src={a.mediaUrl} alt="" /> : null}
              <span className="grow ann-title">{a.title}</span>
              {a.slides[0]?.lines.length > 1 && <span className="dim">{a.slides[0].lines.length} {tr('linhas', 'líneas')}</span>}
            </label>
          ))}
        </div>
      )}
      <div className="ann-opts">
        <label className="row">
          <input type="checkbox" checked={prefs.auto} onChange={e => set({ auto: e.target.checked })} />
          <span>{tr('Apresentação de slides automática', 'Presentación de diapositivas automática')}</span>
          <span className="grow" />
          <input className="input xs" type="number" min={2} max={600} style={{ width: 64 }} disabled={!prefs.auto} value={prefs.secs} onChange={e => set({ secs: Math.max(2, +e.target.value || 7) })} />
          <span className="muted">{tr('segundos', 'segundos')}</span>
        </label>
        <label className="row"><input type="checkbox" checked={prefs.repeat} onChange={e => set({ repeat: e.target.checked })} /><span>{tr('Repetir', 'Repetir')}</span></label>
        <label className="row"><input type="checkbox" checked={prefs.random} onChange={e => set({ random: e.target.checked })} /><span>{tr('Aleatório', 'Aleatorio')}</span></label>
        {!prefs.auto && <div className="dim" style={{ fontSize: 11 }}>{tr('Sem automática: use → / ← para passar os avisos.', 'Sin automática: usa → / ← para pasar los anuncios.')}</div>}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button className="btn sm ghost" onClick={() => op.setModal('tools')}>{tr('Gerenciar avisos…', 'Administrar anuncios…')}</button>
        <span className="grow" />
        {live.running && <button className="btn on" onClick={() => op.live.send({ t: 'announcements', action: 'stop' })}>{tr('Parar', 'Detener')}</button>}
        <button className="btn primary" disabled={!chosen.length} onClick={present}>{tr('Apresentar', 'Presentar')}</button>
      </div>
    </div>
  );
}
