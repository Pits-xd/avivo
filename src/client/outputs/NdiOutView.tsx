import { useEffect, useMemo, useState } from 'react';
import { useLive } from '../ws';
import { streamView } from '../../shared/live';
import { applyCustom, linkState } from '../../shared/links';
import { parseNdiOutput, type NdiOutput } from '../../shared/ndiOutput';
import type { LiveState, ObsLyrics, ObsLyricsPreset } from '../../shared/types';
import type { Theme } from '../../shared/theme';
import { Stage1080 } from './Stage1080';
import { Screen } from './Screen';
import { screenContent } from '../../shared/screen';
import { StageView } from './StageView';
import { useDisplaySettings, useSharedSettings } from './useSettings';
import { startNdiAudio } from './ndiAudio';
import { LowerThirdLayer } from './LowerThird';

/** Lee la configuración de la salida (y la sigue en vivo: cambiar tema, fondo o área no corta el NDI). */
function useNdiOutput(id: string): NdiOutput | null | undefined {
  const [cfg, setCfg] = useState<NdiOutput | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/ndi-outputs').then(r => r.json()).then(d => {
      if (!alive) return;
      const o = (d?.list ?? []).find((x: { id: string }) => x.id === id);
      const next = o ? parseNdiOutput(o) : null;
      setCfg(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    }).catch(() => {});
    load();
    const i = setInterval(load, 1500);
    return () => { alive = false; clearInterval(i); };
  }, [id]);
  return cfg;
}

const MEDIA_ONLY = { song: false, bible: false, text: false, announcement: false } as const;
const TEXT_ONLY = { image: false, video: false } as const;

/**
 * Una salida NDI armada en el editor: contenido (proyección, palco, solo texto, medios, transmisión), fondo
 * (igual a la proyección, transparente, color o el del tema), tema propio, lo que deja pasar y el área donde va.
 * ?preview=1: la vista previa del editor (con la configuración que manda el editor por la URL).
 */
export function NdiOutView({ id }: { id: string }) {
  const q = new URLSearchParams(location.search);
  const preview = q.get('cfg');
  const saved = useNdiOutput(id);
  const cfg = preview ? parseNdiOutput(JSON.parse(preview)) : saved;
  const { state: raw } = useLive('obs');
  const settings = useSharedSettings();
  const textStyle = useDisplaySettings();
  const isNdi = q.get('ndi') === '1';
  const transparent = cfg?.bg === 'transparent';
  // Sonido: solo si esta salida lo tiene prendido (cada salida decide por su cuenta).
  const sound = isNdi && !!cfg?.sound;
  useEffect(() => {
    document.documentElement.style.background = transparent ? 'transparent' : '#000';
    // La vista previa va dentro del editor (oscuro): con otro color-scheme el iframe se pinta blanco en vez de transparente.
    document.documentElement.style.colorScheme = transparent && !preview ? 'light' : 'dark';
    document.body.style.background = transparent ? 'transparent' : '#000';
    document.body.style.cursor = 'none';
    if (sound) startNdiAudio(id);
  }, [transparent, sound, preview, id]);

  const theme = useMemo(() => (cfg?.themeId ? ((settings?.themes ?? []) as Theme[]).find(t => t.id === cfg.themeId) ?? null : null), [cfg?.themeId, settings?.themes]);
  const view = useMemo(() => {
    if (!cfg) return null;
    const base: LiveState = cfg.content === 'livestream' ? streamView(raw) : raw;
    const show = { ...(cfg.content === 'media' ? MEDIA_ONLY : cfg.content === 'text' ? TEXT_ONLY : {}), ...(cfg.show ?? {}) };
    const th = theme ? (cfg.bg === 'theme' ? theme : { ...theme, bg: undefined }) : null;
    let s = applyCustom(base, { show, theme: th, bg: 'transparent' });
    if (cfg.content === 'text' || cfg.content === 'textlt') s = linkState('text', s);
    // Fondo "igual a la proyección": el de la proyección, aunque el tema propio tenga otro.
    const bgState: LiveState = cfg.bg === 'same' ? { ...s, background: base.background } : s;
    return { s, bgState, base };
  }, [cfg, raw, theme]);
  // Estilo de las letras (Letras y Rótulo + letras): uno guardado de "Letras no OBS" o el actual.
  const ly = useMemo((): ObsLyrics => {
    const presets = (settings?.obsLyricsPresets ?? []) as ObsLyricsPreset[];
    const p = cfg?.lyPreset ? presets.find(x => x.id === cfg.lyPreset) : undefined;
    return { ...((p?.ly ?? settings?.obsLyrics ?? {}) as ObsLyrics), on: true };
  }, [cfg?.lyPreset, settings?.obsLyricsPresets, settings?.obsLyrics]);

  if (cfg === undefined) return null;
  if (!cfg || !view) return <div style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', color: '#555', font: '16px system-ui', background: '#000' }}>Saída NDI não encontrada</div>;
  if (cfg.content === 'link') { location.replace(`/l/${encodeURIComponent(cfg.slug)}${location.search}`); return null; }
  // Tipos que no dibujan el video pero igual pueden mandar su sonido: el video va invisible (solo para el audio).
  // (Si el fondo "igual a la proyección" ya muestra ese video, ya suena: no se duplica.)
  const bgShowsVideo = (() => { if (cfg.content === 'stage' || (cfg.bg !== 'same' && cfg.bg !== 'theme')) return false; const c = screenContent(view.bgState); return c.isMedia && c.background.type === 'video'; })();
  const hiddenAudio = sound && view.base.item?.kind === 'video' && !bgShowsVideo && (cfg.content === 'stage' || cfg.content === 'text' || cfg.content === 'textlt' || cfg.content === 'lowerthird');
  const audioOnly = hiddenAudio && (
    <div style={{ position: 'fixed', inset: 0, opacity: 0, pointerEvents: 'none' }}>
      <Stage1080 aspect="fit" style={{ position: 'absolute', inset: 0 }}>
        <Screen state={view.base} opts={{ variant: 'projector', part: 'bg', idleBlack: false, mediaSound: true }} />
      </Stage1080>
    </div>
  );
  if (cfg.content === 'stage') return <>{audioOnly}<StageView /></>;

  const { s, bgState } = view;
  const a = cfg.area;
  const kind = s.item?.kind;
  const isMedia = kind === 'image' || kind === 'video';
  const showBgLayer = cfg.bg === 'same' || cfg.bg === 'theme';
  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: cfg.bg === 'color' ? cfg.bgColor : transparent ? 'transparent' : '#000' }}>
      {audioOnly}
      {/* Fondo: el de la proyección o el del tema (los videos/fotos al aire también van aquí, a pantalla completa). */}
      {showBgLayer && (
        <Stage1080 aspect="fit" style={{ position: 'absolute', inset: 0 }}>
          <Screen state={bgState} opts={{ variant: 'projector', textStyle, part: 'bg', idleBlack: false, mediaSound: sound }} />
        </Stage1080>
      )}
      {/* Contenido dentro del área elegida. */}
      <div style={{ position: 'absolute', left: `${a.x}%`, top: `${a.y}%`, width: `${a.w}%`, height: `${a.h}%` }}>
        <Stage1080 aspect="fit" style={{ position: 'absolute', inset: 0 }}>
          {cfg.content === 'lowerthird'
            ? <LowerThirdLayer lt={raw.lowerThird} />
            : cfg.content === 'textlt'
            // Rótulo a un lado y letra al otro en la franja de abajo (como el link /obs), con el estilo elegido.
            ? <Screen state={s} opts={{ variant: 'obs', obsBg: 'transparent', obsLayout: 'lower', obsLyrics: ly, textStyle, lowerThird: true, ltSide: true }} />
            : cfg.content === 'text' && !theme
            // Letras con el estilo de "Letras no OBS" (o uno guardado): igual que el link /letras.
            ? <Screen state={s} opts={{ variant: 'obs', obsBg: 'transparent', obsLayout: 'lower', obsLyrics: ly, textStyle, lowerThird: false }} />
            : cfg.content === 'text'
            ? <Screen state={s} opts={{ variant: 'obs', obsBg: 'transparent', obsLayout: 'center', obsBand: cfg.band, textStyle, lowerThird: false }} />
            : (
              <>
                {/* Medios dentro del área cuando el fondo no los muestra ya. */}
                {isMedia && !showBgLayer && <Screen state={s} opts={{ variant: 'projector', textStyle, part: 'bg', idleBlack: false, mediaSound: sound }} />}
                {cfg.content === 'media'
                  ? null
                  : <Screen state={s} opts={{ variant: 'projector', textStyle, part: 'fg', idleBlack: false, showMessage: cfg.show?.alert !== false, lowerThird: false }} />}
              </>
            )}
        </Stage1080>
      </div>
    </div>
  );
}
