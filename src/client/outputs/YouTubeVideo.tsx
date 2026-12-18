import { useEffect, useRef, useState } from 'react';
import type { MediaAction, MediaState } from '../../shared/types';
import { ytIdOf } from '../../shared/youtube';
import { serverNow } from '../ws';
import { tr } from '../i18n';
import { loadYouTube, YT_HOST, YT_VARS, type YTPlayer } from '../youtubeApi';
import { ytSyncPlan } from './ytSync';

/**
 * Video de YouTube en vivo ('yt:<id>' en el mediaUrl). Sigue al mismo reproductor que los videos del PC:
 * play, pausa, posición y volumen vienen del estado; el fin lo decide el servidor con la duración que avisa `report`.
 */
export function YouTubeVideo({ url, media, sound, report }: { url: string; media: MediaState; sound: boolean; report?: (a: MediaAction) => void }) {
  const id = ytIdOf(url)!;
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const mediaRef = useRef(media); mediaRef.current = media;
  const reportRef = useRef(report); reportRef.current = report;
  const soundRef = useRef(sound); soundRef.current = sound;
  const [err, setErr] = useState('');

  useEffect(() => {
    let dead = false;
    let told = false;
    let lastSeekAt: number | undefined;
    setErr('');
    if (host.current) host.current.style.opacity = '0'; // otro video: vuelve a entrar con fundido
    const box = document.createElement('div');
    host.current?.appendChild(box);
    let timer: ReturnType<typeof setInterval> | null = null;
    loadYouTube().then(YT => {
      if (dead) return;
      const p = new YT.Player(box, {
        videoId: id, host: YT_HOST, width: '100%', height: '100%',
        playerVars: { ...YT_VARS, start: Math.floor(mediaRef.current.startMs / 1000) },
        events: {
          onReady: () => {
            if (dead) return;
            player.current = p;
            timer = setInterval(() => {
              const m = mediaRef.current;
              p.setVolume(Math.round(m.volume * 100));
              if (!soundRef.current || m.muted) p.mute(); else p.unMute();
              const d = p.getDuration();
              if (!told && d > 0 && m.durationMs == null && reportRef.current) { told = true; reportRef.current({ a: 'duration', ms: Math.round(d * 1000) }); }
              const st = p.getPlayerState();
              const now = serverNow();
              const buffering = st === YT.PlayerState.BUFFERING;
              // Fundido de entrada: el video aparece recién cuando ya está sonando (sin la carga ni el logo de YouTube).
              if (st === YT.PlayerState.PLAYING && host.current && host.current.style.opacity !== '1') host.current.style.opacity = '1';
              const plan = ytSyncPlan(m, now, p.getCurrentTime(), st === YT.PlayerState.PLAYING || buffering, { buffering, lastSeekAt, tight: m.volume === 0 });
              if (plan.seekS != null) { p.seekTo(plan.seekS, true); lastSeekAt = now; }
              if (plan.play) p.playVideo();
              if (plan.pause) p.pauseVideo();
            }, 250);
          },
          onError: () => setErr(tr('Este vídeo não pode ser exibido fora do YouTube', 'Este video no se puede mostrar fuera de YouTube')),
        },
      });
    }).catch(() => setErr(tr('Sem internet para o YouTube', 'Sin internet para YouTube')));
    return () => {
      dead = true;
      if (timer) clearInterval(timer);
      try { player.current?.destroy(); } catch { /* ya cerrado */ }
      player.current = null;
      box.remove();
    };
  }, [id]);

  return (
    <div style={{ position: 'absolute', inset: 0, background: '#000' }}>
      <div ref={host} className="yt-host" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: 0, transition: 'opacity .8s ease' }} />
      {/* El aviso solo en el monitor del operador (el que avisa la duración): el telão queda en negro. */}
      {err && report && <div style={{ position: 'absolute', left: 0, right: 0, bottom: 40, textAlign: 'center', color: '#fff', font: '600 28px system-ui', textShadow: '0 2px 6px #000' }}>{err}</div>}
    </div>
  );
}
