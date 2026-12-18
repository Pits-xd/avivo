// Control de pantallas en la app de escritorio: avisa cuando Windows está duplicando la pantalla (y la extiende con un
// toque), pregunta para qué es un monitor nuevo y lo recuerda por su nombre, y deja ponerles nombres propios.
// La lógica pura está en shared/monitors.ts; el modo de Windows lo cambia el servidor (server/displays.ts).
import { useCallback, useEffect, useRef, useState } from 'react';
import { tr } from '../i18n';
import { useOp } from './ctx';
import { askConfirm } from './dialogs';
import { addedDisplays, displayName, monitorKey, planForNew, setMonitorPref, targetFor, type DisplayInfo, type DisplayMode, type MonitorPrefs, type MonitorRole } from '../../shared/monitors';
import './screens.css';

interface Status { supported: boolean; modes?: DisplayMode[]; screens: number; active: number | null; duplicating: boolean }

/** Abre la ventana de nombres y uso de las pantallas (desde el menú Janelas). */
export const openScreens = () => window.dispatchEvent(new Event('avivo-screens'));

const IS_MAC = /Mac/i.test(navigator.platform);
/** Cómo cambiarlo a mano si Avivo no pudo. */
const BY_HAND = () => (IS_MAC ? tr('Ajustes do Sistema → Telas', 'Ajustes del Sistema → Pantallas') : 'Windows + P');
const OUT_NAME = (k: 'proyector' | 'escenario') => (k === 'proyector' ? tr('Projeção', 'Proyección') : tr('Palco', 'Escenario'));

async function getStatus(force = false): Promise<Status | null> {
  try { const r = await fetch(`/api/displays/status${force ? '?force=1' : ''}`); return r.ok ? await r.json() : null; } catch { return null; }
}
export async function setDisplayMode(mode: DisplayMode): Promise<Status | null> {
  try { const r = await fetch('/api/displays/mode', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode }) }); return r.ok ? await r.json() : null; } catch { return null; }
}

export function ScreensWatch() {
  const op = useOp();
  const prefs = (op.settings as { monitors?: MonitorPrefs }).monitors;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const [displays, setDisplays] = useState<DisplayInfo[]>([]);
  const prevRef = useRef<DisplayInfo[] | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [dismissed, setDismissed] = useState<number | null>(null); // "Deixar assim": hasta que cambien los monitores
  const [ask, setAsk] = useState<DisplayInfo[]>([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const openOut = useCallback((kind: 'proyector' | 'escenario', d: DisplayInfo) => {
    void window.avivo?.openOutput(kind, d.id);
    op.toastMsg(`${OUT_NAME(kind)} → ${displayName(d, prefsRef.current)}`);
  }, [op]);

  // Pantallas: se miran cada 3 s (la app no avisa cuando se conecta un monitor).
  useEffect(() => {
    if (!window.avivo) return;
    let alive = true;
    const tick = async () => {
      const now = await window.avivo!.displays().catch(() => null);
      if (!alive || !now) return;
      const prev = prevRef.current;
      prevRef.current = now;
      if (JSON.stringify(prev) !== JSON.stringify(now)) { setDisplays(now); window.dispatchEvent(new Event('avivo-displays')); }
      if (!prev) return; // al abrir Avivo no se toca nada: la proyección ya abre sola donde estaba
      for (const d of addedDisplays(prev, now)) {
        const plan = planForNew(d, prefsRef.current);
        if (plan && 'open' in plan) openOut(plan.open, d);
        else if (plan) setAsk(a => (a.some(x => monitorKey(x) === monitorKey(d)) ? a : [...a, d]));
      }
      // El que se desconectó ya no pregunta.
      setAsk(a => a.filter(x => now.some(d => monitorKey(d) === monitorKey(x))));
    };
    void tick();
    const t = setInterval(tick, 3000);
    return () => { alive = false; clearInterval(t); };
  }, [openOut]);

  // ¿Duplicando? Solo hace falta mirarlo con una sola pantalla a la vista (cada 10 s; pregunta a Windows).
  useEffect(() => {
    if (!window.avivo) return;
    let alive = true;
    const check = async () => { const s = await getStatus(); if (alive && s) setStatus(s); };
    void check();
    const t = setInterval(() => { if ((prevRef.current?.length ?? 1) <= 1) void check(); else setStatus(s => (s?.duplicating ? { ...s, duplicating: false } : s)); }, 10_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  useEffect(() => { const h = () => setOpen(true); window.addEventListener('avivo-screens', h); return () => window.removeEventListener('avivo-screens', h); }, []);

  async function extendAndOpen() {
    setBusy(true);
    const s = await setDisplayMode('extend');
    if (s) setStatus(s);
    const now = await window.avivo?.displays().catch(() => null) ?? [];
    prevRef.current = now; // ya se decide aquí qué abrir: el aviso de "pantalla nueva" no se repite
    setDisplays(now);
    setBusy(false);
    const target = targetFor('proyector', now, prefsRef.current);
    if (target) openOut('proyector', target);
    else op.toastMsg(` ${BY_HAND()}.`);
    setAsk(a => a.filter(x => x.id !== target?.id));
  }

  async function choose(d: DisplayInfo, role: MonitorRole) {
    setAsk(a => a.filter(x => monitorKey(x) !== monitorKey(d)));
    await op.saveSettings({ monitors: setMonitorPref(prefsRef.current, d, { role }) });
    if (role === 'proyector' || role === 'escenario') openOut(role, d);
  }

  const showDup = !!status?.duplicating && dismissed !== status.active;
  return (
    <>
      {(showDup || ask.length > 0) && (
        <div className="scr-alerts">
          {showDup && (
            <div className="scr-alert">
              <b>{tr('O projetor está duplicando a sua tela.', 'El proyector está duplicando tu pantalla.')}</b>
              <span className="dim">{tr('No telão aparece o mesmo que no seu monitor.', 'En la pantalla grande sale lo mismo que en tu monitor.')}</span>
              <div className="scr-acts">
                <button className="btn sm primary" disabled={busy} onClick={extendAndOpen}>{busy ? tr('Estendendo…', 'Extendiendo…') : tr('Estender e abrir a projeção', 'Extender y abrir la proyección')}</button>
                <button className="btn sm" onClick={() => setDismissed(status!.active)}>{tr('Deixar assim', 'Dejar así')}</button>
              </div>
            </div>
          )}
          {ask.map(d => (
            <div className="scr-alert" key={monitorKey(d)}>
              <b>{tr('Tela nova', 'Pantalla nueva')}: {displayName(d, prefs)} <span className="dim">({d.width}×{d.height})</span></b>
              <span className="dim">{tr('Para que é? O Avivo lembra desta tela pelo nome.', '¿Para qué es? Avivo recuerda esta pantalla por su nombre.')}</span>
              <div className="scr-acts">
                <button className="btn sm primary" onClick={() => choose(d, 'proyector')}>{tr('Projeção', 'Proyección')}</button>
                <button className="btn sm" onClick={() => choose(d, 'escenario')}>{tr('Palco', 'Escenario')}</button>
                <button className="btn sm" onClick={() => choose(d, 'nada')}>{tr('Nada', 'Nada')}</button>
                <button className="btn sm ghost" onClick={() => setAsk(a => a.filter(x => x !== d))}>{tr('Depois', 'Después')}</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {open && <ScreensDialog displays={displays} prefs={prefs} status={status} onClose={() => setOpen(false)}
        onSave={p => op.saveSettings({ monitors: p })} onMode={async m => { const s = await setDisplayMode(m); if (s) setStatus(s); }} openOut={openOut} />}
    </>
  );
}

const MODES: [DisplayMode, string][] = [
  ['extend', tr('Estender', 'Extender')],
  ['clone', tr('Duplicar', 'Duplicar')],
  ['internal', tr('Só o PC', 'Solo el PC')],
  ['external', tr('Só o projetor', 'Solo el proyector')],
];

function ScreensDialog({ displays, prefs, status, onClose, onSave, onMode, openOut }: {
  displays: DisplayInfo[]; prefs: MonitorPrefs | undefined; status: Status | null; onClose: () => void;
  onSave: (p: MonitorPrefs) => void; onMode: (m: DisplayMode) => Promise<void>; openOut: (k: 'proyector' | 'escenario', d: DisplayInfo) => void;
}) {
  const [names, setNames] = useState<Record<string, string>>(() => Object.fromEntries(displays.map(d => [monitorKey(d), prefs?.[monitorKey(d)]?.name ?? ''])));
  const [busy, setBusy] = useState<DisplayMode | null>(null);
  const set = (d: DisplayInfo, patch: { name?: string; role?: MonitorRole }) => onSave(setMonitorPref(prefs, d, patch));
  async function mode(m: DisplayMode) {
    if (m === 'external' && !await askConfirm(tr('A tela do PC vai apagar e tudo passa para o projetor (inclusive esta janela). Para voltar: Windows + P → Estender. Continuar?', 'La pantalla del PC se apagará y todo pasa al proyector (también esta ventana). Para volver: Windows + P → Extender. ¿Seguir?'))) return;
    setBusy(m); await onMode(m); setBusy(null);
  }
  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal scr-dlg" onMouseDown={e => e.stopPropagation()}>
        <header>{tr('Telas', 'Pantallas')}<button className="btn sm ghost" onClick={onClose}>✕</button></header>
        <div className="body">
          {status?.supported && (
            <div className="scr-modes">
              <span className="dim">{IS_MAC ? tr('Modo das telas', 'Modo de las pantallas') : tr('Modo do Windows', 'Modo de Windows')}</span>
              {MODES.filter(([m]) => status.modes?.includes(m) ?? true).map(([m, label]) => <button key={m} className="btn sm" disabled={!!busy} onClick={() => mode(m)}>{busy === m ? '…' : label}</button>)}
              {status.duplicating && <span className="scr-warn">{tr('duplicando agora', 'duplicando ahora')}</span>}
            </div>
          )}
          <table className="scr-table">
            <thead><tr><th>{tr('Tela', 'Pantalla')}</th><th>{tr('Nome no Avivo', 'Nombre en Avivo')}</th><th>{tr('Uso', 'Uso')}</th><th /></tr></thead>
            <tbody>
              {displays.map(d => {
                const k = monitorKey(d);
                const role = prefs?.[k]?.role ?? '';
                return (
                  <tr key={k}>
                    <td>{d.label} <span className="dim">{d.width}×{d.height}{d.primary ? ` · ${tr('principal', 'principal')}` : ''}</span></td>
                    <td><input value={names[k] ?? ''} maxLength={40} placeholder={d.label} onChange={e => setNames(n => ({ ...n, [k]: e.target.value }))} onBlur={() => set(d, { name: names[k] ?? '' })} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></td>
                    <td>
                      <select value={role} onChange={e => set(d, { role: (e.target.value || undefined) as MonitorRole | undefined })}>
                        <option value="">{tr('Perguntar', 'Preguntar')}</option>
                        <option value="proyector">{tr('Projeção', 'Proyección')}</option>
                        <option value="escenario">{tr('Palco', 'Escenario')}</option>
                        <option value="nada">{tr('Nada', 'Nada')}</option>
                      </select>
                    </td>
                    <td className="scr-open">
                      <button className="btn sm" onClick={() => openOut('proyector', d)}>{tr('Abrir projeção', 'Abrir proyección')}</button>
                      <button className="btn sm" onClick={() => openOut('escenario', d)}>{tr('Abrir palco', 'Abrir escenario')}</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="dim scr-hint">{tr('O Avivo lembra cada tela pelo nome e resolução: ao reconectar o projetor, a projeção volta sozinha para ele.', 'Avivo recuerda cada pantalla por su nombre y resolución: al reconectar el proyector, la proyección vuelve sola a él.')}</p>
        </div>
      </div>
    </div>
  );
}
