import { useEffect, useState } from 'react';
import { tr } from '../i18n';
import { versionLine } from '../version';
import { restartToUpdate } from './WhatsNew';

/** Puente de auto-actualización que expone electron/preload.ts (solo existe en la app de escritorio). */
interface UpdateApi {
  updateStatus(): Promise<{ ready: boolean; version?: string } | null>;
  checkUpdate(): Promise<{ state: 'ready' | 'none' | 'shell' | 'error'; version?: string } | null>;
  restart(): Promise<void>;
  onUpdateProgress(cb: (p: { done: number; total: number }) => void): () => void;
  onUpdateReady(cb: (i: { build: number; version: string }) => void): () => void;
}
const api = () => (window as unknown as { avivo?: Partial<UpdateApi> }).avivo as Partial<UpdateApi> | undefined;

type St = { k: 'idle' } | { k: 'checking' } | { k: 'downloading'; pct: number } | { k: 'none' } | { k: 'ready'; version?: string } | { k: 'shell' } | { k: 'error' };

/** Sección "Actualizaciones" de Herramientas. En el navegador / versión web solo muestra la versión. */
export function UpdateBox() {
  const a = api();
  const desktop = !!a?.checkUpdate;
  const [st, setSt] = useState<St>({ k: 'idle' });

  useEffect(() => {
    const w = api();
    if (!w?.checkUpdate) return;
    let live = true;
    // Puede que ya se haya bajado una versión en segundo plano antes de abrir este panel.
    w.updateStatus?.().then(s => { if (live && s?.ready) setSt({ k: 'ready', version: s.version }); }).catch(() => {});
    const off = [
      w.onUpdateProgress?.(p => { if (live && p.total) setSt({ k: 'downloading', pct: Math.min(100, Math.round((p.done / p.total) * 100)) }); }),
      w.onUpdateReady?.(i => { if (live) setSt({ k: 'ready', version: i.version }); }),
    ];
    return () => { live = false; off.forEach(f => f?.()); };
  }, []);

  async function check() {
    setSt({ k: 'checking' });
    try {
      const r = await a!.checkUpdate!();
      setSt(!r || r.state === 'error' ? { k: 'error' } : r.state === 'none' ? { k: 'none' } : r.state === 'shell' ? { k: 'shell' } : { k: 'ready', version: r.version });
    } catch { setSt({ k: 'error' }); }
  }

  const note =
    st.k === 'checking' ? tr('Procurando…', 'Buscando…')
    : st.k === 'downloading' ? `${tr('Baixando', 'Descargando')} ${st.pct}%`
    : st.k === 'none' ? tr('Você está em dia', 'Estás al día')
    : st.k === 'ready' ? `${tr('Atualização pronta', 'Actualización lista')}${st.version ? ` (v${st.version})` : ''}`
    : st.k === 'shell' ? tr('Esta versão precisa de um instalador novo', 'Esta versión necesita un instalador nuevo')
    : st.k === 'error' ? tr('Não foi possível verificar', 'No se pudo verificar')
    : null;

  return (
    <>
      <div className="row">
        <span className="grow">{versionLine()}</span>
      </div>
      {desktop && (
        <div className="row">
          <span className="grow dim">{note}</span>
          {st.k === 'ready'
            ? <button className="btn sm primary" onClick={() => { restartToUpdate().catch(() => {}); }}>{tr('Reiniciar', 'Reiniciar')}</button>
            : <button className="btn sm" disabled={st.k === 'checking' || st.k === 'downloading'} onClick={check}>{tr('Procurar atualizações', 'Buscar actualizaciones')}</button>}
        </div>
      )}
    </>
  );
}
