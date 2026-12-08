import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type OptJob } from '../api';
import { tr } from '../i18n';
import './video-opt.css';

/**
 * Estado de la optimización de videos (el servidor los convierte a H.264 1080p en segundo plano).
 * Sin ffmpeg (versión web) `available` queda en false y no se consulta más.
 */
export function useVideoOpt(onChange: () => void) {
  const [available, setAvailable] = useState(false);
  const [jobs, setJobs] = useState<Record<string, OptJob>>({});
  const prev = useRef<Record<string, OptJob>>({});
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    let off = false, timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      let busy = false;
      try {
        const r = await api.videoOpt();
        if (off) return;
        if (typeof r?.available !== 'boolean') { setAvailable(false); return; }
        setAvailable(r.available);
        const next = Object.fromEntries(r.jobs.map(j => [j.name, j]));
        // Terminó una conversión (o el archivo cambió de nombre): se recarga la lista.
        if (r.jobs.some(j => j.state === 'done' && prev.current[j.name]?.state !== 'done' && prev.current[j.name]) ) cb.current();
        prev.current = next;
        setJobs(next);
        busy = r.jobs.some(j => j.state === 'running' || j.state === 'checking');
        if (!r.available) return; // sin ffmpeg no hay nada que seguir
      } catch { return; }
      if (!off) timer = setTimeout(tick, busy ? 1200 : 4000);
    };
    tick();
    return () => { off = true; if (timer) clearTimeout(timer); };
  }, []);

  /** Acelera la consulta (después de subir un video o de pedir "Otimizar vídeo"). */
  const refresh = useCallback(() => { api.videoOpt().then(r => { if (typeof r?.available === 'boolean') { setAvailable(r.available); setJobs(Object.fromEntries(r.jobs.map(j => [j.name, j]))); } }).catch(() => {}); }, []);

  const start = useCallback(async (name: string) => {
    try { const j = await api.optimizeVideo(name); setJobs(x => ({ ...x, [name]: j })); } catch { /* sin ffmpeg */ }
  }, []);

  return { available, jobs, start, refresh };
}

/** Capa sobre la miniatura: "Otimizando vídeo… N%" mientras convierte. */
export function OptOverlay({ job }: { job?: OptJob }) {
  if (!job || (job.state !== 'running' && job.state !== 'checking')) return null;
  return (
    <div className="opt-over" title={tr('O vídeo é convertido para H.264 1080p para nunca ficar preto. O original fica até terminar.', 'El video se convierte a H.264 1080p para que nunca salga negro. El original queda hasta terminar.')}>
      <div className="opt-bar" style={{ width: `${job.state === 'running' ? job.pct : 0}%` }} />
      <b>{job.state === 'running' ? `${tr('Otimizando vídeo…', 'Optimizando video…')} ${job.pct}%` : tr('Verificando vídeo…', 'Verificando video…')}</b>
    </div>
  );
}
