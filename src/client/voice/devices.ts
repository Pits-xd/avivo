// Micrófonos: lista, permiso y medidor de nivel (lo usan el panel de voz, Herramientas y la configuración inicial).
import { useCallback, useEffect, useRef, useState } from 'react';
import { rmsLevel, type MicDevice } from '../../shared/setup';

/** Lista las entradas de audio. Con `ask`, pide permiso una vez si el navegador todavía no da los nombres. */
export async function listMics(ask: boolean): Promise<MicDevice[]> {
  const md = navigator.mediaDevices;
  if (!md?.enumerateDevices) return [];
  let all = await md.enumerateDevices();
  if (ask && all.some(d => d.kind === 'audioinput' && !d.label)) {
    try { (await md.getUserMedia({ audio: true })).getTracks().forEach(t => t.stop()); } catch { /* sin permiso: se muestra sin nombres */ }
    all = await md.enumerateDevices();
  }
  return all.filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications').map(d => ({ deviceId: d.deviceId, label: d.label }));
}

/** Lista de micrófonos que se actualiza al conectar o desconectar uno. */
export function useMics(ask: boolean) {
  const [devices, setDevices] = useState<MicDevice[]>([]);
  const [loaded, setLoaded] = useState(false);
  const refresh = useCallback(() => listMics(ask).then(d => { setDevices(d); setLoaded(true); }).catch(() => setLoaded(true)), [ask]);
  useEffect(() => {
    refresh();
    const md = navigator.mediaDevices;
    md?.addEventListener?.('devicechange', refresh);
    return () => md?.removeEventListener?.('devicechange', refresh);
  }, [refresh]);
  return { devices, loaded, refresh };
}

/** Medidor en vivo del micrófono elegido (nivel 0 a 1). Abre su propio flujo solo mientras `on`. */
export function useMicMeter(on: boolean, deviceId?: string) {
  const [level, setLevel] = useState(0);
  const [error, setError] = useState('');
  const peak = useRef(0);
  useEffect(() => {
    if (!on) { setLevel(0); return; }
    let dead = false;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;
    let timer = 0;
    setError('');
    (async () => {
      try {
        try { stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: deviceId ? { exact: deviceId } : undefined } }); }
        catch (e: any) {
          if (deviceId && (e?.name === 'OverconstrainedError' || e?.name === 'NotFoundError')) stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          else throw e;
        }
        if (dead) { stream.getTracks().forEach(t => t.stop()); return; }
        ctx = new AudioContext();
        const an = ctx.createAnalyser();
        an.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(an);
        const buf = new Float32Array(an.fftSize);
        timer = window.setInterval(() => {
          an.getFloatTimeDomainData(buf);
          const l = rmsLevel(buf);
          if (l > peak.current) peak.current = l;
          setLevel(l);
        }, 80);
      } catch (e: any) {
        setError(e?.name === 'NotAllowedError' ? 'Sin permiso para usar el micrófono.' : e?.name === 'NotFoundError' ? 'No hay micrófono conectado.' : 'No se pudo abrir el micrófono.');
      }
    })();
    return () => { dead = true; clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); ctx?.close().catch(() => {}); setLevel(0); };
  }, [on, deviceId]);
  /** Nivel más alto desde la última vez que se reinició. */
  const resetPeak = useCallback(() => { peak.current = 0; }, []);
  return { level, error, peak, resetPeak };
}
