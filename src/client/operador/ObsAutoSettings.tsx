import { useOp } from './ctx';
import { useObs } from '../ws';
import { tr } from '../i18n';
import { type ObsAutoRule, type ObsAutoSettings as Cfg, type OnAirKind } from '../../shared/obsBridge';
import { rulesRows, liveObsAuto } from './obsRules';

export { rulesRows } from './obsRules';

const ptzKey = (p?: { camera: number; preset: number }) => (p ? `${p.camera}:${p.preset}` : '');

/** Ferramentas → OBS: qué escena y qué posición de cámara usar según lo que está al aire. Guarda en settings.obsAuto. */
export function ObsAutoSettings() {
  const op = useOp();
  const obs = useObs();
  const cfg: Cfg = liveObsAuto(op.settings.obsAuto, obs.autoOn);
  const scenes = obs.state?.scenes ?? [];
  const cams = obs.state?.ptz?.cameras ?? [];
  const hasPtz = cams.length > 0 || Object.values(cfg.rules).some(r => r?.ptz);
  const save = (patch: Partial<Cfg>) => op.saveSettings({ obsAuto: { ...cfg, ...patch } });
  const setRule = (k: OnAirKind, patch: Partial<ObsAutoRule>) => {
    const r: ObsAutoRule = { ...(cfg.rules[k] ?? {}), ...patch };
    if (!r.scene) delete r.scene;
    if (!r.ptz) delete r.ptz;
    const rules = { ...cfg.rules };
    if (r.scene || r.ptz) rules[k] = r; else delete rules[k];
    save({ rules });
  };
  const camName = (id: number) => cams.find(c => c.id === id)?.name ?? `${tr('Câmera', 'Cámara')} ${id}`;
  const presetName = (cam: number, p: number) => cams.find(c => c.id === cam)?.presets.find(x => x.id === p)?.name ?? `${tr('posição', 'posición')} ${p}`;

  return (
    <>
      <div className="row" style={{ gap: 8 }}>
        <label className="row" style={{ gap: 6, cursor: 'pointer' }} onClick={() => save({ on: !cfg.on })}>
          <span className={`switch ${cfg.on ? 'on' : ''}`}><i /></span>
          {tr('Cenas automáticas', 'Escenas automáticas')}
        </label>
        <span className="grow" />
        <span className="dim" style={{ fontSize: 11 }}>{tr('Espera', 'Espera')}</span>
        <input className="input xs" type="number" min={0} max={10000} step={100} style={{ width: 70 }} value={cfg.delayMs}
          onChange={e => save({ delayMs: Math.max(0, Math.min(10000, Math.round(+e.target.value || 0))) })} />
        <span className="dim" style={{ fontSize: 11 }}>ms</span>
      </div>
      {!obs.connected && <div className="dim" style={{ fontSize: 11 }}>{tr('OBS não conectado: as cenas aparecem quando o plugin conectar.', 'OBS no conectado: las escenas aparecen cuando el plugin se conecte.')}</div>}
      <table className="obs-rules">
        <tbody>
          {rulesRows(scenes, cfg).map(row => {
            const rule = cfg.rules[row.kind];
            const missing = row.missing && obs.connected;
            return (
              <tr key={row.kind}>
                <td className="obs-rules-k">{row.label}</td>
                <td>
                  <select className={`select xs ${missing ? 'obs-missing' : ''}`} value={row.scene} onChange={e => setRule(row.kind, { scene: e.target.value || undefined })}
                    title={missing ? tr('Esta cena não existe mais no OBS', 'Esta escena ya no existe en OBS') : undefined}>
                    <option value="">{tr('— não mudar —', '— no cambiar —')}</option>
                    {scenes.map(s => <option key={s} value={s}>{s}</option>)}
                    {row.scene && !scenes.includes(row.scene) && <option value={row.scene}>{row.scene}{obs.connected ? ` (${tr('não existe', 'no existe')})` : ''}</option>}
                  </select>
                </td>
                {hasPtz && (
                  <td>
                    <select className="select xs" value={ptzKey(rule?.ptz)} onChange={e => {
                      const [c, p] = e.target.value.split(':').map(Number);
                      setRule(row.kind, { ptz: e.target.value ? { camera: c, preset: p } : undefined });
                    }}>
                      <option value="">{tr('— não mover —', '— no mover —')}</option>
                      {cams.map(c => (
                        <optgroup key={c.id} label={c.name}>
                          {c.presets.map(p => <option key={p.id} value={`${c.id}:${p.id}`}>{p.name}</option>)}
                        </optgroup>
                      ))}
                      {rule?.ptz && !cams.some(c => c.id === rule.ptz!.camera && c.presets.some(p => p.id === rule.ptz!.preset)) && (
                        <option value={ptzKey(rule.ptz)}>{camName(rule.ptz.camera)} · {presetName(rule.ptz.camera, rule.ptz.preset)}</option>
                      )}
                    </select>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
