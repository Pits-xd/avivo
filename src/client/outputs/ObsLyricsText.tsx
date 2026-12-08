// Letras en OBS / NDI Texto con su propio estilo (pestaña "Letras no OBS" de la ventana de rótulos).
// Fondo transparente: la letra va abajo, al centro o arriba, con franja, caja, franja INJ o solo texto con sombra.
// Todo el aspecto se puede ajustar (colores, contorno, sombra, redondeo, relleno, ancho, alto, acentos).
import { fullTheme, hexToRgba, type ThemeText } from '../../shared/theme';
import type { ObsLyrics, Slide } from '../../shared/types';
import { SlideText } from './SlideText';
import { useStage } from './Stage1080';

export const OBS_LYRICS_STYLES: { id: NonNullable<ObsLyrics['style']>; pt: string; es: string }[] = [
  { id: 'faixa', pt: 'Faixa', es: 'Franja' },
  { id: 'caixa', pt: 'Caixa', es: 'Caja' },
  { id: 'inj', pt: 'INJ', es: 'INJ' },
  { id: 'texto', pt: 'Só texto', es: 'Solo texto' },
];

/**
 * `lift`: hay un rótulo al aire y la letra va abajo: sube para no taparlo.
 * `area`: la letra va al lado del rótulo, entre estas x (px del lienzo), sin subir y con alto fijo (link /obs).
 */
export function ObsLyricsText({ slide, ly, lift = false, area }: { slide: Slide; ly: ObsLyrics; lift?: boolean; area?: { left: number; right: number } }) {
  const { w: W, h: H } = useStage();
  const k = H / 1080;
  const style = ly.style ?? 'faixa';
  const pos = ly.pos ?? 'lower';
  const align = ly.align ?? 'center';
  const ref = ly.ref !== false && slide.footer ? slide.footer : '';
  const fSize = Math.round(30 * k);
  const side = !!area && pos === 'lower';
  const boxW = side ? area!.right - area!.left : Math.round(W * Math.max(30, Math.min(100, ly.width ?? 84)) / 100);
  const boxH = (pos === 'center' ? 520 : side ? Math.min(ly.height ?? 230, 200) : ly.height ?? 230) * k;
  const footer = ref ? fSize * 1.5 : 0;
  const dy = (ly.dy ?? 0) * k - (lift && !side && pos === 'lower' ? 250 * k : 0);
  const top = (pos === 'upper' ? 60 * k : pos === 'center' ? (H - boxH) / 2 : H - 70 * k - boxH) + dy;
  const color = ly.color || '#ffffff';
  const band = ly.band || (style === 'inj' ? '#0b1f4a' : '#000000');
  const op = ly.bandOpacity ?? (style === 'caixa' ? 0.7 : 0.6);
  const acc = ly.accent || '#f26a1b';
  const acc2 = ly.accent2 || '#ffc23a';
  const shadowLv = ly.shadow ?? 1;
  const isBox = style === 'caixa';
  const pad = (ly.pad ?? (isBox ? 36 : 0)) * k;
  const base = fullTheme({ id: 'obs', name: 'obs' }).text;
  const theme: ThemeText = {
    ...base, font: ly.font || 'Montserrat', maxSize: Math.round((ly.size ?? 64) * k), minSize: Math.round(22 * k), color,
    weight: ly.bold === false ? 500 : 700, italic: !!ly.italic, uppercase: !!ly.upper, align, lineHeight: ly.lineHeight ?? 1.15, letterSpacing: (ly.ls ?? 0) / 100,
    shadow: { on: shadowLv > 0, color: '#000000', blur: (style === 'texto' ? 14 : 8) * (shadowLv > 1 ? 1.8 : 1) * k, x: 0, y: 2 * k },
    outline: { ...base.outline, on: (ly.outline ?? 0) > 0, color: ly.outlineColor || '#000000', width: (ly.outline ?? 0) * k },
  };
  const justify = align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center';
  const radius = (ly.radius ?? (isBox ? 18 : style === 'inj' ? 4 : 0)) * k;
  const inner = (
    <div style={{ position: 'relative', padding: isBox ? `${pad * 0.45}px ${pad}px` : `0 ${pad}px`, borderRadius: radius, background: isBox ? hexToRgba(band, op) : 'transparent',
      border: isBox && ly.border ? `${ly.border * k}px solid ${acc}` : undefined }}>
      <SlideText slide={slide} width={boxW - pad * 2} height={boxH - footer - (isBox ? pad * 0.9 : 0)} theme={theme} />
      {ref && <div style={{ marginTop: fSize * 0.3, textAlign: align, fontSize: fSize, fontWeight: 600, color, opacity: 0.88, textShadow: shadowLv > 0 ? '0 2px 8px rgba(0,0,0,.7)' : 'none', fontFamily: `${theme.font}, Montserrat, sans-serif` }}>{ref}</div>}
    </div>
  );
  const soft = ly.soft !== false;
  return (
    <div style={{ position: 'absolute', left: side ? area!.left : (W - boxW) / 2, top, width: boxW, height: boxH, display: 'flex', alignItems: 'center', justifyContent: justify }}>
      {style === 'faixa' && (
        <div style={{ position: 'absolute', inset: `${-20 * k}px ${(side ? -24 : -150) * k}px`, borderRadius: radius,
          background: soft ? `linear-gradient(transparent, ${hexToRgba(band, op)} 22%, ${hexToRgba(band, op)} 78%, transparent)` : hexToRgba(band, op) }} />
      )}
      {style === 'inj' && (
        <div style={{ position: 'absolute', inset: `${-10 * k}px ${(side ? -20 : -60) * k}px`, transform: 'skewX(-12deg)', borderRadius: radius, overflow: 'hidden',
          background: `linear-gradient(90deg, ${hexToRgba(acc, Math.min(1, op + 0.25))} 0%, ${hexToRgba(band, Math.min(1, op + 0.2))} 40%, ${hexToRgba(band, op)} 100%)`, boxShadow: shadowLv > 0 ? `0 ${10 * k}px ${30 * k}px rgba(0,0,0,.35)` : undefined }}>
          <i style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 6 * k, background: `linear-gradient(90deg, ${acc2}, ${acc} 40%, transparent 90%)` }} />
        </div>
      )}
      {inner}
    </div>
  );
}
