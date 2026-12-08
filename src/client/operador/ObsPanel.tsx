import { useEffect, useRef, useState } from 'react';
import { useOp } from './ctx';
import { tr } from '../i18n';
import { fmtMs, useObs } from '../ws';
import { askConfirm } from './dialogs';
import { liveObsAuto } from './obsRules';
import { createPtzHold, type PtzHold, type PtzMotion } from './ptzHold';
import { type ObsAutoRule, type ObsAutoSettings, type ObsCmd, type OnAirKind, type PtzCamera } from '../../shared/obsBridge';
import { openMenu, type MenuItem } from './ContextMenu';
import { moreItems } from './menus';
import type { OperatorCtx } from './ctx';

/** Tipos de contenido al aire para las reglas automáticas. */
const AUTO_KINDS: [OnAirKind, () => string][] = [
  ['song', () => tr('Letra', 'Letra')], ['bible', () => tr('Bíblia', 'Biblia')], ['text', () => tr('Texto', 'Texto')], ['media', () => tr('Mídia', 'Medios')],
  ['logo', () => tr('Logo', 'Logo')], ['black', () => tr('Preto', 'Negro')], ['countdown', () => tr('Contagem regressiva', 'Cuenta regresiva')],
];
/** Submenú "Usar automaticamente para": marca el tipo que ya usa esta escena/posición; al repetir lo quita. */
function autoSub(op: OperatorCtx, cfg: ObsAutoSettings, field: keyof ObsAutoRule, val: unknown, same: (r: ObsAutoRule) => boolean): MenuItem[] {
  return AUTO_KINDS.map(([k, name]) => {
    const r = cfg.rules[k] ?? {};
    const on = same(r);
    return {
      label: name(), checked: on, run: () => {
        const next: ObsAutoRule = { ...r };
        if (on) delete next[field]; else (next as Record<string, unknown>)[field] = val;
        const rules = { ...cfg.rules };
        if (Object.keys(next).length) rules[k] = next; else delete rules[k];
        op.saveSettings({ obsAuto: { ...cfg, rules } });
      },
    };
  });
}

const OPEN_KEY = 'avivo.obsPanel.open';
/** Velocidad fija desde el panel (el control fino de cámara es otra pieza). */
const PAN_SPEED = 12;
const ZOOM_SPEED = 4;

/**
 * OBS arriba de la columna del culto: escenas, transmitir, grabar, escenas automáticas y cámaras PTZ.
 * Solo aparece con el plugin de OBS conectado.
 */
export function ObsPanel() {
  const op = useOp();
  const obs = useObs();
  const st = obs.state;
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(OPEN_KEY) !== '0'; } catch { return true; } });
  const [err, setErr] = useState('');
  useEffect(() => { try { localStorage.setItem(OPEN_KEY, open ? '1' : '0'); } catch { /* sin almacenamiento */ } }, [open]);
  useEffect(() => { if (!err) return; const tm = setTimeout(() => setErr(''), 6000); return () => clearTimeout(tm); }, [err]);
  if (!obs.connected) return null;

  const run = async (cmd: ObsCmd) => {
    const r = await op.sendObs(cmd);
    if (r.ok) setErr(''); else setErr(r.error || tr('O OBS não respondeu', 'OBS no respondió'));
  };
  const stream = async () => {
    if (!st) return;
    if (!st.streaming) return run({ t: 'stream', on: true });
    if (!(await askConfirm(tr('Parar a transmissão ao vivo?', '¿Detener la transmisión en directo?'), { ok: tr('Parar', 'Detener'), danger: true }))) return;
    return run({ t: 'stream', on: false, confirm: true });
  };
  const cfg: ObsAutoSettings = liveObsAuto(op.settings.obsAuto, obs.autoOn);
  const toggleAuto = () => op.saveSettings({ obsAuto: { ...cfg, on: !obs.autoOn } });
  const ptz = obs.caps.includes('ptz') ? st?.ptz?.cameras ?? [] : [];
  const rec = () => void run({ t: 'record', on: !st?.recording });
  const common = (): MenuItem[] => [
    { label: st?.streaming ? tr('Parar transmissão', 'Detener transmisión') : tr('Iniciar transmissão', 'Iniciar transmisión'), disabled: !st, run: () => void stream() },
    { label: st?.recording ? tr('Parar gravação', 'Detener grabación') : tr('Iniciar gravação', 'Iniciar grabación'), disabled: !st, run: rec },
    { label: tr('Cenas automáticas', 'Escenas automáticas'), checked: obs.autoOn, run: toggleAuto },
    { label: tr('Configurar OBS…', 'Configurar OBS…'), run: () => op.setModal('tools') },
    ...moreItems(op),
  ];
  // Clic derecho: en una escena, en transmitir, en grabar o en el resto del panel.
  const sceneMenu = (e: React.MouseEvent, s: string) => openMenu(e, [
    { title: s },
    { label: tr('Trocar para esta cena', 'Cambiar a esta escena'), disabled: s === st?.current, run: () => void run({ t: 'scene', name: s }) },
    { label: tr('Usar automaticamente para', 'Usar automáticamente para'), sub: autoSub(op, cfg, 'scene', s, r => r.scene === s) },
    'sep',
    ...common(),
  ]);
  const ctlMenu = (e: React.MouseEvent, title: string) => openMenu(e, [{ title }, ...common()]);

  return (
    <div className={`obsp ${open ? '' : 'closed'}`} onContextMenu={e => ctlMenu(e, 'OBS')}>
      <div className="rdock-head">
        <span className="rdock-caret" onClick={() => setOpen(v => !v)}>{open ? '▾' : '▸'}</span>
        <b className="obsp-title" onClick={() => setOpen(v => !v)}>OBS</b>
        <span className="grow" onClick={() => setOpen(v => !v)} />
        {st?.streaming && <span className="rdock-onair" title={tr('Transmitindo', 'Transmitiendo')}>● {fmtMs(st.streamTimeMs)}</span>}
        {st?.recording && <span className="obsp-rec" title={tr('Gravando', 'Grabando')}>● REC {fmtMs(st.recordTimeMs)}</span>}
      </div>
      {open && (
        <div className="obsp-body">
          {!st && <div className="dim obsp-line">{tr('Esperando o estado do OBS…', 'Esperando el estado de OBS…')}</div>}
          {st && (
            <>
              <div className="obsp-scenes">
                {st.scenes.map(s => (
                  <button key={s} className={`obsp-scene ${s === st.current ? 'on' : ''} ${s === st.preview && s !== st.current ? 'pv' : ''}`} onClick={() => { if (s !== st.current) void run({ t: 'scene', name: s }); }} onContextMenu={e => sceneMenu(e, s)} title={s}>{s}</button>
                ))}
              </div>
              <div className="obsp-ctl">
                <button className={`btn xs ${st.streaming ? 'danger' : ''}`} onClick={() => void stream()}>
                  {st.streaming ? `■ ${tr('Parar', 'Detener')} ${fmtMs(st.streamTimeMs)}` : `● ${tr('Transmitir', 'Transmitir')}`}
                </button>
                <button className={`btn xs ${st.recording ? 'danger' : ''}`} onClick={() => void run({ t: 'record', on: !st.recording })}>
                  {st.recording ? `■ ${tr('Gravação', 'Grabación')} ${fmtMs(st.recordTimeMs)}` : `● ${tr('Gravar', 'Grabar')}`}
                </button>
                <span className="grow" />
                <label className="obsp-auto" onClick={toggleAuto} title={tr('Troca a cena e a câmera conforme o que está no ar (ajustes: Ferramentas → Mensagem, temporizador… → OBS)', 'Cambia la escena y la cámara según lo que está al aire (ajustes: Herramientas → Mensaje, temporizador… → OBS)')}>
                  <span className={`switch ${obs.autoOn ? 'on' : ''}`}><i /></span>
                  {tr('Cenas automáticas', 'Escenas automáticas')}
                </label>
              </div>
              {ptz.map(c => <PtzRow key={c.id} cam={c} run={run} cfg={cfg} extra={common} />)}
            </>
          )}
          {err && <div className="obsp-err">{err}</div>}
        </div>
      )}
    </div>
  );
}

/**
 * Una cámara: posiciones guardadas y, al mantener presionado, mover/zoom. Mientras se mantiene,
 * el movimiento se repite (el plugin para la cámara solo si deja de recibirlo); al soltar, ptzStop.
 */
function PtzRow({ cam, run, cfg, extra }: { cam: PtzCamera; run: (c: ObsCmd) => Promise<void>; cfg: ObsAutoSettings; extra: () => MenuItem[] }) {
  const op = useOp();
  const runRef = useRef(run);
  runRef.current = run;
  const holdRef = useRef<PtzHold | null>(null);
  if (!holdRef.current) holdRef.current = createPtzHold(c => { void runRef.current(c); });
  const ptz = holdRef.current;
  // Si el panel desaparece con un botón apretado (OBS se desconecta, cambia la lista), se para igual.
  useEffect(() => () => ptz.release(), [ptz]);
  const press = (cmd: PtzMotion) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    ptz.press(cmd);
  };
  const release = () => ptz.release();
  const mv = (pan: -1 | 0 | 1, tilt: -1 | 0 | 1): PtzMotion => ({ t: 'ptzMove', camera: cam.id, pan, tilt, speed: PAN_SPEED });
  const zm = (dir: -1 | 1): PtzMotion => ({ t: 'ptzZoom', camera: cam.id, dir, speed: ZOOM_SPEED });
  const hold = (area: string, cmd: PtzMotion, label: string, title: string) => (
    <button className="obsp-pad" style={{ gridArea: area }} title={title} onPointerDown={press(cmd)} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>{label}</button>
  );
  return (
    <div className="obsp-cam">
      <div className="obsp-cam-name dim">{cam.name}</div>
      <div className="obsp-cam-body">
        <div className="obsp-pads">
          {hold('u', mv(0, 1), '▲', tr('Para cima', 'Arriba'))}
          {hold('l', mv(-1, 0), '◀', tr('Esquerda', 'Izquierda'))}
          {hold('r', mv(1, 0), '▶', tr('Direita', 'Derecha'))}
          {hold('d', mv(0, -1), '▼', tr('Para baixo', 'Abajo'))}
          {hold('zi', zm(1), '+', tr('Aproximar', 'Acercar'))}
          {hold('zo', zm(-1), '−', tr('Afastar', 'Alejar'))}
        </div>
        <div className="obsp-presets">
          {cam.presets.map(p => (
            <button key={p.id} className="obsp-preset" onClick={() => void run({ t: 'ptzPreset', camera: cam.id, preset: p.id })}
              onContextMenu={e => openMenu(e, [
                { title: `${cam.name} · ${p.name}` },
                { label: tr('Ir para esta posição', 'Ir a esta posición'), run: () => void run({ t: 'ptzPreset', camera: cam.id, preset: p.id }) },
                { label: tr('Usar automaticamente para', 'Usar automáticamente para'), sub: autoSub(op, cfg, 'ptz', { camera: cam.id, preset: p.id }, r => r.ptz?.camera === cam.id && r.ptz.preset === p.id) },
                'sep',
                ...extra(),
              ])} title={`${cam.name} · ${p.name}`}>{p.name}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
