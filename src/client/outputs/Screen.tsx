import { useEffect, useRef, useState, type RefObject } from 'react';
import { VideoStill } from './VideoStill';
import { CountdownView } from './CountdownView';
import { LowerThirdLayer } from './LowerThird';
import type { LiveState, MediaAction } from '../../shared/types';
import { hasOnAir, screenContent } from '../../shared/screen';
import { Background } from './Background';
import { MediaVideo } from './MediaVideo';
import { idleMedia } from '../../shared/media';
import { WordWall } from './textfx/TextFx';
import { SlideText, type TextStyle } from './SlideText';
import { useStage } from './Stage1080';
import { useProjLogo } from './useSettings';
import { timerDisplayMs } from '../../shared/live';
import { useNow, fmtMs } from '../ws';
import { hexToRgba, type Theme } from '../../shared/theme';
import type { ObsLyrics } from '../../shared/types';
import { ObsLyricsText } from './ObsLyricsText';
import { messageVisible } from '../../shared/alert';
import { AlertBar, FullMessage, useAlertStyle } from './AlertBar';
import { AttScreen } from './AttScreen';
import { ATT_REF } from '../../shared/attendance';

export interface ScreenOpts {
  variant?: 'projector' | 'obs';
  obsBg?: 'transparent' | 'green';
  obsLayout?: 'lower' | 'center';
  /** Franja oscura detrás del texto en el modo "abajo" (OBS / Texto alfa). Por defecto sí. */
  obsBand?: boolean;
  /** Estilo propio de las letras en OBS (pestaña "Letras no OBS"); manda sobre obsLayout/obsBand. */
  obsLyrics?: ObsLyrics;
  /** Muestra el rótulo (lower third) de la transmisión. OBS y /livestream sí; el proyector de la iglesia no. */
  lowerThird?: boolean;
  /**
   * Rótulo y letra en la misma franja de abajo (link /obs): el rótulo a la izquierda y la letra a su lado,
   * sin subir. La franja no crece: si la letra no cabe, se achica.
   */
  ltSide?: boolean;
  textStyle?: TextStyle;
  /** Fuerza un tema (vista previa del editor de temas); si no, el del ítem en vivo. */
  theme?: Theme;
  bgRes?: number;
  showMessage?: boolean;
  /** Esta pantalla suena cuando hay un video en vivo (solo el proyector). */
  mediaSound?: boolean;
  /** Esta pantalla avisa la duración del video al reproductor (el monitor del operador). */
  mediaReport?: (a: MediaAction) => void;
  /** Sin nada al aire la pantalla queda negra (proyector y su monitor); sin esto se ve el fondo. */
  idleBlack?: boolean;
  /**
   * Solo una parte (el proyector las dibuja por separado): 'bg' = fondo o video; 'fg' = letra, logo, contador y avisos
   * sobre fondo transparente. Así el fondo sigue corriendo al cambiar de canción y solo la letra hace el fundido.
   */
  part?: 'bg' | 'fg';
}

/** Lo que se proyecta, dibujado en el lienzo del Stage (1920×1080 o la forma de la pantalla). Lo usan el proyector, OBS y las vistas previas del operador. */
export function Screen({ state, opts = {} }: { state: LiveState; opts?: ScreenOpts }) {
  const { w: W, h: H } = useStage();
  const logo = useProjLogo();
  const content = screenContent(state);
  const { slide, background, isMedia } = content;
  const theme = opts.theme ?? content.theme;
  const obs = opts.variant === 'obs';
  const mode = state.mode;
  const lower = obs && opts.obsLayout !== 'center';
  const ly = obs ? opts.obsLyrics : undefined;
  const box = lower ? { w: W - 300, h: 250, top: H - 330 } : { w: W - 240, h: H - 220, top: 90 };
  const countdown = !!state.timer.onScreen && mode !== 'black';
  // La asistencia sale con su propio diseño (sin tema ni fondo) en el proyector; OBS la muestra como texto.
  const att = state.item?.refId === ATT_REF && !obs;
  const showText = mode === 'normal' && slide && !isMedia && !att;
  // Cuenta regresiva independiente: grande sobre el fondo (o el video), o chica arriba si hay letra o logo al aire.
  const cdCompact = countdown && (!!showText || mode === 'logo');
  // Con tema propio la cuenta grande tapa el fondo y el video que estén al aire (no los usa).
  // Video del ítem en vivo (no el fondo animado de un tema): lo maneja el reproductor.
  const liveVideo = isMedia && background.type === 'video';
  // Nada presentado (sin ítem, anuncios, cuenta regresiva, mensaje ni logo): negro, sin fondo ni tema.
  const idle = !!opts.idleBlack && !hasOnAir(state);
  const bgOnly = opts.part === 'bg', fgOnly = opts.part === 'fg';
  // Una imagen proyectada (no el fondo de un tema) sale en su propio formato, entera y sin recortar, como los videos.
  const mediaBg = isMedia && background.type === 'image' ? { ...background, params: { ...(background.params ?? {}), fit: 'contain' } } : background;
  const alertStyle = useAlertStyle(opts.showMessage === false ? '' : state.message?.text ?? '');
  // Rótulo al lado de la letra: se mide cuánto ocupa el rótulo (cada estilo tiene otro ancho) y la letra va a su derecha.
  const withLt = opts.lowerThird ?? obs;
  const side = obs && !!opts.ltSide && withLt && !!state.lowerThird && (ly ? (ly.pos ?? 'lower') === 'lower' : lower);
  const ltRef = useRef<HTMLDivElement>(null);
  const ltRight = useLtRight(ltRef, side ? state.lowerThird : null, W);
  const kk = W / 1920;
  const maxR = W * 0.46; // el rótulo nunca pasa de casi la mitad: si es más ancho, se achica
  const ltScale = side && ltRight > maxR ? maxR / ltRight : 1;
  const area = side ? { left: Math.round((ltRight ? Math.min(ltRight, maxR) : W * 0.36) + 40 * kk), right: Math.round(W - 60 * kk) } : undefined;
  const sideBox = area && { w: area.right - area.left, h: 200 * kk, top: H - 70 * kk - 200 * kk, left: area.left };

  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', background: obs ? (opts.obsBg === 'green' ? '#00b140' : 'transparent') : fgOnly ? 'transparent' : '#000' }}>
      {!fgOnly && (liveVideo
        ? (!obs || mode === 'normal') && mode !== 'black' && (
          (opts.bgRes ?? 960) <= 320 && !opts.mediaReport
            ? <VideoStill url={background.value} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
            : <MediaVideo url={background.value} media={state.media ?? idleMedia()} sound={!!opts.mediaSound} report={opts.mediaReport} />
        )
        : <>
          {!obs && mode !== 'black' && !idle && <Background bg={mediaBg} res={opts.bgRes} beat={`${state.item?.title ?? ''}|${state.index}`} />}
          {obs && isMedia && mode === 'normal' && <Background bg={mediaBg} res={opts.bgRes} />}
        </>)}
      {bgOnly ? null : <>
      {mode === 'logo' && (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: obs ? 'transparent' : 'rgba(0,0,0,.25)' }}>
          <img src={logo} alt="" style={{ width: Math.min(640, W * 0.6), maxHeight: H * 0.6, objectFit: 'contain', filter: 'drop-shadow(0 10px 40px rgba(0,0,0,.5))' }} />
        </div>
      )}
      {showText && ly && ly.on !== false && <ObsLyricsText slide={slide!} ly={ly} lift={!!state.lowerThird && withLt && !opts.ltSide} area={area} />}
      {showText && !ly && theme && !lower && <ThemedText slide={slide!} theme={theme} steady={state.item?.kind === 'bible'} style={opts.textStyle} />}
      {showText && !ly && !(theme && !lower) && (
        <div style={sideBox
          ? { position: 'absolute', left: sideBox.left, top: sideBox.top, width: sideBox.w, height: sideBox.h, display: 'flex', alignItems: 'center', justifyContent: 'center' }
          : { position: 'absolute', left: (W - box.w) / 2, top: box.top, width: box.w, height: box.h, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {lower && opts.obsBand !== false && <div style={{ position: 'absolute', inset: '-20px -40px', background: 'linear-gradient(transparent, rgba(0,0,0,.55) 25%, rgba(0,0,0,.55) 75%, transparent)', borderRadius: 24 }} />}
          <div style={{ position: 'relative' }}>
            <SlideText slide={slide!} width={(sideBox ?? box).w} height={(sideBox ?? box).h - (slide!.footer ? (lower ? 50 : 70) : 0)} maxFont={lower ? 72 : state.item?.kind === 'bible' ? Math.round(Math.min(W, H) * 0.068) : 110} style={opts.textStyle} />
            {slide!.footer && (
              <div style={{ marginTop: lower ? 6 : 14, textAlign: 'center', fontSize: lower ? 30 : 36, fontWeight: 600, color: '#fff', opacity: 0.9, textShadow: '0 2px 8px rgba(0,0,0,.7)', fontFamily: 'Montserrat, sans-serif' }}>{slide!.footer}</div>
            )}
          </div>
        </div>
      )}
      {att && mode === 'normal' && slide && <AttScreen slide={slide} />}
      {countdown && <Countdown state={state} compact={cdCompact} />}
      {withLt && (opts.ltSide
        ? <div ref={ltRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', transform: ltScale !== 1 ? `scale(${ltScale})` : undefined, transformOrigin: `0 ${H - 70 * kk}px` }}><LowerThirdLayer lt={state.lowerThird} /></div>
        : <LowerThirdLayer lt={state.lowerThird} />)}
      {opts.showMessage !== false && mode !== 'black' && messageVisible(state.message, alertStyle, obs ? 'obs' : 'projector', liveVideo) && (
        state.message!.mode === 'full'
          ? <FullMessage text={state.message!.text} style={alertStyle} />
          // Alerta: una sola línea (corre si es larga), encima de todo —también del video— y sin tapar la letra.
          : <div className="msg-in" style={{ position: 'absolute', left: 0, right: 0, [alertStyle.position]: 0 }}>
            <AlertBar text={state.message!.text} style={alertStyle} fontSize={alertStyle.size} />
          </div>
      )}
      </>}
    </div>
  );
}

/** Texto con tema: caja según márgenes, alineación vertical, franja detrás si el tema la tiene. */
function ThemedText({ slide, theme, steady, style }: { slide: NonNullable<ReturnType<typeof screenContent>['slide']>; theme: Theme; steady?: boolean; style?: TextStyle }) {
  const { w: W, h: H } = useStage();
  const t = theme.text;
  // La cita (libro capítulo:versículo y versión) va al final del texto, pegada a él, no suelta abajo de la pantalla.
  const ref = slide.footer && theme.footer.show ? slide.footer : '';
  // Biblia: la cita (João 3:16 · NAA) bien legible desde lejos, aunque el tema la tenga chica.
  const fSize = steady ? Math.max(theme.footer.size, Math.round(Math.min(W, H) * 0.05)) : theme.footer.size;
  const footerSpace = ref ? Math.round(fSize * 1.6) : 0;
  const w = W - t.margin.x * 2;
  const h = H - t.margin.top - t.margin.bottom;
  const justify = t.align === 'left' ? 'flex-start' : t.align === 'right' ? 'flex-end' : 'center';
  const items = t.valign === 'top' ? 'flex-start' : t.valign === 'bottom' ? 'flex-end' : 'center';
  return (<>
    {t.fx && <WordWall slide={slide} text={t} W={W} H={H} />}
    <div style={{ position: 'absolute', left: t.margin.x, top: t.margin.top, width: w, height: h, display: 'flex', alignItems: items, justifyContent: justify }}>
      <div style={{ position: 'relative', padding: t.band.on ? '18px 36px' : 0, borderRadius: t.band.radius, background: t.band.on ? hexToRgba(t.band.color, t.band.opacity) : 'transparent' }}>
        {/* Biblia: tamaño parejo entre versículos (como Holyrics); solo se achica el que no entra. */}
        <SlideText slide={slide} width={w - (t.band.on ? 72 : 0)} height={h - (t.band.on ? 36 : 0) - footerSpace} theme={t} style={style} fx={t.fx} anim cap={steady ? Math.round(Math.min(W, H) * 0.1) : undefined} />
        {ref && (
          <div style={{ marginTop: Math.round(fSize * 0.45), textAlign: t.align, fontSize: fSize, fontWeight: 700, lineHeight: 1.1, color: theme.footer.color,
            opacity: 0.92, textShadow: '0 2px 8px rgba(0,0,0,.7)', fontFamily: `${t.font}, Montserrat, sans-serif` }}>{ref}</div>
        )}
      </div>
    </div>
  </>);
}

function Countdown({ state, compact }: { state: LiveState; compact?: boolean }) {
  return <CountdownView state={state} compact={compact} />;
}

/**
 * Borde derecho del rótulo (px del lienzo, sin la escala que se le aplique): se mide en pantalla porque cada estilo
 * tiene otro ancho. Se espera a que termine la animación de entrada (dos lecturas iguales seguidas).
 */
function useLtRight(ref: RefObject<HTMLDivElement | null>, lt: unknown, W: number): number {
  const [right, setRight] = useState(0);
  const key = lt ? JSON.stringify(lt) : '';
  useEffect(() => {
    if (!key) { setRight(0); return; }
    let last = -1, same = 0, n = 0;
    const id = window.setInterval(() => {
      const el = ref.current;
      if (++n > 50) { window.clearInterval(id); return; }
      if (!el) return;
      const box = el.getBoundingClientRect();
      if (!box.width) return;
      let r = 0;
      // Las capas que cubren todo el lienzo (contenedores) no cuentan: solo las piezas del rótulo.
      el.querySelectorAll('*').forEach(c => { const b = c.getBoundingClientRect(); if (b.width > 0 && b.height > 0 && b.height < box.height * 0.9) r = Math.max(r, b.right); });
      const x = Math.round((r - box.left) / box.width * W);
      if (x === last) same++; else { same = 0; last = x; }
      if (same >= 2 && x > 0) { setRight(x); window.clearInterval(id); }
    }, 60);
    return () => window.clearInterval(id);
  }, [ref, key, W]);
  return right;
}
