import { useEffect } from 'react';
import { useOp } from './ctx';
import { useMics, useMicMeter } from '../voice/devices';
import { tr } from '../i18n';
import './setup-wizard.css';
import { micLabel, resolveMic, type SavedMic } from '../../shared/setup';

/** Elegir micrófono (se guarda en el perfil: settings.voiceDevice). Con `meter`, muestra el nivel en vivo. */
export function MicSelect({ meter = false, compact = false, onChange }: { meter?: boolean; compact?: boolean; onChange?: (id: string | undefined) => void }) {
  const op = useOp();
  const saved: SavedMic | null = op.settings.voiceDevice ?? null;
  const { devices, loaded } = useMics(true);
  const r = resolveMic(devices, saved);
  const missing = loaded && r.fellBack;
  const { level, error } = useMicMeter(meter, r.deviceId);
  useEffect(() => { onChange?.(r.deviceId); }, [r.deviceId]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (id: string) => {
    if (!id) return op.saveSettings({ voiceDevice: null });
    const d = devices.find(x => x.deviceId === id);
    op.saveSettings({ voiceDevice: { id, label: d?.label ?? '' } });
  };
  return (
    <div className="mic-sel">
      <div className="mic-sel-row">
        <select className={`select ${compact ? 'xs' : ''}`} value={missing ? '' : (saved?.id ?? '')} onChange={e => pick(e.target.value)} title={tr('Microfone para a voz', 'Micrófono para la voz')}>
          <option value="">{tr('Padrão do sistema', 'Predeterminado del sistema')}</option>
          {devices.filter(d => d.deviceId && d.deviceId !== 'default').map((d, i) => <option key={d.deviceId} value={d.deviceId}>{micLabel(d, i)}</option>)}
        </select>
        {meter && <span className="mic-meter" title={tr('Nível do microfone', 'Nivel del micrófono')}><i style={{ width: `${Math.round(level * 100)}%` }} /></span>}
      </div>
      {missing && !compact && <div className="mic-note">«{saved?.label || tr('O microfone salvo', 'El micrófono guardado')}» {tr('não está conectado: usa-se o padrão.', 'no está conectado: se usa el predeterminado.')}</div>}
      {meter && error && <div className="mic-note err">{error}</div>}
    </div>
  );
}
