import { useEffect, useState } from 'react';
import { APP_VERSION, RELEASE_NOTES } from '../version';
import { tr, lang } from '../i18n';
import { IS_WEB, reloadApp, useNewVersion } from '../updates';
import { api } from '../api';
import './whats-new.css';

const SEEN = 'avivo.seenVersion';

/** 1.5.10 > 1.5.9 (compara número por número). */
export function cmpVersion(a: string, b: string): number {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d; }
  return 0;
}

/** Notas que no vio: todas las versiones más nuevas que la última que vio (la más nueva primero). */
export function unseenNotes(notes: { version: string; date: string; items: string[] }[], seen: string | null, current: string) {
  const sorted = [...notes].sort((a, b) => cmpVersion(b.version, a.version)).filter(n => cmpVersion(n.version, current) <= 0);
  if (!seen) return sorted.slice(0, 1);
  return sorted.filter(n => cmpVersion(n.version, seen) > 0);
}

/**
 * Ventana "Novedades" al abrir Avivo después de una actualización: qué se mejoró y qué se corrigió en cada versión
 * nueva desde la última que vio esta compu (si saltó varias, las muestra todas).
 */
export function WhatsNew() {
  const [notes, setNotes] = useState<ReturnType<typeof unseenNotes>>([]);
  useEffect(() => {
    if (APP_VERSION === 'dev') return;
    let local: string | null = null;
    try { local = localStorage.getItem(SEEN); } catch { /* nada */ }
    // También se guarda en los ajustes del servidor: al reiniciar para actualizar justo después de "Entendi", el
    // navegador de la app a veces no alcanza a guardar y la ventana volvía a salir (o salía en cada apertura).
    let alive = true;
    api.settings().catch(() => ({})).then((st: any) => {
      if (!alive) return;
      const srv = typeof st?.seenVersion === 'string' ? st.seenVersion : null;
      const seen = [local, srv].filter((x): x is string => !!x).sort((a, b) => cmpVersion(b, a))[0] ?? null;
      if (seen && cmpVersion(seen, APP_VERSION) >= 0) return;
      setNotes(unseenNotes(RELEASE_NOTES, seen, APP_VERSION));
    });
    return () => { alive = false; };
  }, []);
  const close = () => {
    try { localStorage.setItem(SEEN, APP_VERSION); } catch { /* nada */ }
    api.saveSettings({ seenVersion: APP_VERSION }).catch(() => {});
    setNotes([]);
  };
  if (!notes.length) return null;
  const fmt = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(lang === 'es' ? 'es' : 'pt-BR', { day: 'numeric', month: 'long' });
  return (
    <div className="modal-bg wn-bg" onMouseDown={close}>
      <div className="wn" onMouseDown={e => e.stopPropagation()} role="dialog">
        <header className="wn-head">
          <img src={`${import.meta.env.BASE_URL}avivo-mark.svg`} alt="" />
          <div>
            <b>{tr('Novidades do Avivo', 'Novedades de Avivo')}</b>
            <span>{tr('Você está na versão', 'Estás en la versión')} {APP_VERSION}{notes.length > 1 ? ` · ${notes.length} ${tr('atualizações novas', 'actualizaciones nuevas')}` : ''}</span>
          </div>
        </header>
        <div className="wn-body">
          {notes.map(n => (
            <section key={n.version}>
              <h4>{tr('Versão', 'Versión')} {n.version} <span>{fmt(n.date)}</span></h4>
              <ul>{n.items.map((it, i) => <li key={i}>{it}</li>)}</ul>
            </section>
          ))}
        </div>
        <footer className="wn-foot">
          <span className="dim">{tr('Todas as novidades: Ajuda → Novidades e versão.', 'Todas las novedades: Ayuda → Novedades y versión.')}</span>
          <button className="btn primary" autoFocus onClick={close}>{tr('Entendi', 'Entendido')}</button>
        </footer>
      </div>
    </div>
  );
}

/** Puente de actualización de la app de escritorio (electron/preload.ts). */
type Desk = { updateStatus?(): Promise<{ ready: boolean; version?: string } | null>; checkUpdate?(): Promise<unknown> | undefined; restart?(): Promise<void>; onUpdateReady?(cb: (i: { version: string }) => void): () => void };
const desk = () => (window as unknown as { avivo?: Desk }).avivo;

/** Reiniciar para actualizar: antes busca otra vez, así entra la versión más nueva (no una pendiente más vieja). */
export async function restartToUpdate() {
  const a = desk();
  try { await Promise.race([a?.checkUpdate?.(), new Promise(r => setTimeout(r, 20_000))]); } catch { /* sin internet: se usa la que ya bajó */ }
  await a?.restart?.();
}

/** Aviso abajo: hay una actualización lista (escritorio) o una versión nueva (web). */
export function UpdateNotice() {
  const webNext = useNewVersion();
  const [ready, setReady] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const a = desk();
    if (!a?.onUpdateReady) return;
    a.updateStatus?.().then(s => { if (s?.ready) setReady(s.version ?? ''); }).catch(() => {});
    // Busca seguido (cada 30 min): siempre baja la última publicada, no espera horas.
    const t = setInterval(() => { a.checkUpdate?.()?.catch?.(() => {}); }, 30 * 60_000);
    const off = a.onUpdateReady(i => { setReady(i.version); setHidden(false); });
    return () => { clearInterval(t); off(); };
  }, []);
  const next = IS_WEB ? webNext : ready;
  if (next === null || hidden) return null;
  return (
    <div className="toast wn-toast">
      <span>✨ {tr('Nova versão do Avivo pronta', 'Nueva versión de Avivo lista')}{next ? ` (${next})` : ''}</span>
      <button className="btn sm primary" disabled={busy} onClick={() => { if (IS_WEB) return reloadApp(); setBusy(true); restartToUpdate().catch(() => setBusy(false)); }}>
        {busy ? tr('Atualizando…', 'Actualizando…') : tr('Atualizar agora', 'Actualizar ahora')}
      </button>
      <button className="btn sm ghost" onClick={() => setHidden(true)} title={tr('Mais tarde (atualiza ao abrir de novo)', 'Más tarde (se actualiza al volver a abrir)')}>{tr('Depois', 'Después')}</button>
    </div>
  );
}
