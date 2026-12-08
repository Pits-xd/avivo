import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Slide } from '../../shared/types';
import { textShadowCss, type ThemeText, type ThemeFx } from '../../shared/theme';
import { useTextFx } from './textfx/TextFx';

export interface TextStyle { font?: string; uppercase?: boolean; color?: string; shadow?: boolean; weight?: number; /** Sin salto de línea automático: cada línea entera (la letra se achica). */ noWrap?: boolean }

/** Texto de la diapositiva con tamaño automático: busca la letra más grande que entra en la caja. */
/** Con `theme`, manda el tema (letra, color, sombra, contorno, alineación); si no, los ajustes de exhibición (`style`). */
export function SlideText({ slide, width, height, maxFont = 110, minFont = 26, style = {}, align = 'center', theme, cap, fx }: {
  slide: Slide; width: number; height: number; maxFont?: number; minFont?: number; style?: TextStyle; align?: 'center' | 'left' | 'right'; theme?: ThemeText;
  /** Tamaño fijo máximo (la Biblia: todos los versículos iguales; el largo se achica). */ cap?: number;
  /** Estilo animado (solo el proyector lo pasa). */ fx?: ThemeFx;
}) {
  if (theme) { maxFont = theme.maxSize; minFont = theme.minSize; align = theme.align; }
  if (cap) { maxFont = Math.min(maxFont, cap); minFont = Math.min(minFont, maxFont); }
  const ref = useRef<HTMLDivElement>(null);
  const content = slide.lines.join('\n');
  // Si la tipografía termina de cargar después de medir, la letra cambia de tamaño: se vuelve a medir.
  const [fontRev, setFontRev] = useState(0);
  useEffect(() => {
    const f = (document as any).fonts;
    if (!f?.addEventListener) return;
    const h = () => setFontRev(r => r + 1);
    f.addEventListener('loadingdone', h);
    return () => f.removeEventListener('loadingdone', h);
  }, []);
  useLayoutEffect(() => {
    const el = ref.current!;
    const fits = (px: number) => { el.style.fontSize = `${px}px`; return el.scrollHeight <= height + 1 && el.scrollWidth <= Math.ceil(width) + 1; };
    // El tamaño mínimo del tema se respeta mientras el texto entre; si un versículo muy largo no entra ni así
    // (pantalla vertical, por ejemplo), se sigue achicando: nunca queda cortado.
    // Mientras se mide, las copias y movimientos del estilo animado no cuentan (si no, la letra se achica de más).
    el.classList.add('tfx-m');
    let lo = fits(minFont) ? minFont : 6, hi = maxFont;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (fits(mid)) lo = mid; else hi = mid;
    }
    el.style.fontSize = `${lo}px`;
    el.classList.remove('tfx-m');
  }, [content, width, height, maxFont, minFont, style.font, style.uppercase, style.noWrap, theme, fontRev]);
  const two = slide.lines.length === 2 && slide.footer?.includes(' / ');
  const def = useTextFx(ref, fx);
  const split = def?.split && !two ? splitText(content, def.split) : null;
  return (
    <div ref={ref} key={content} className={def ? `slide-fade tfx ${def.cls ?? ''}` : 'slide-fade'} data-text={def?.copies ? content : undefined} style={theme ? {
      width, maxHeight: 'none', fontFamily: `${theme.font}, Montserrat, system-ui, sans-serif`, fontWeight: theme.weight,
      fontStyle: theme.italic ? 'italic' : 'normal', lineHeight: theme.lineHeight, letterSpacing: `${theme.letterSpacing}em`,
      textAlign: align, whiteSpace: style.noWrap ? 'pre' : 'pre-wrap', overflowWrap: style.noWrap ? 'normal' : 'break-word', color: theme.color,
      textTransform: theme.uppercase || style.uppercase ? 'uppercase' : 'none', textShadow: textShadowCss(theme),
      // Líneas parejas: sin una palabra sola en la última línea (sobre todo en versículos largos).
      textWrap: cap && !style.noWrap ? 'balance' : undefined,
    } as React.CSSProperties : {
      width, maxHeight: 'none', fontFamily: `${style.font ?? 'Montserrat'}, system-ui, sans-serif`,
      fontWeight: style.weight ?? 700, lineHeight: 1.22, textAlign: align, whiteSpace: style.noWrap ? 'pre' : 'pre-wrap', overflowWrap: style.noWrap ? 'normal' : 'break-word',
      color: style.color ?? '#fff', textTransform: style.uppercase ? 'uppercase' : 'none',
      textShadow: style.shadow === false ? 'none' : '0 3px 12px rgba(0,0,0,.65), 0 1px 2px rgba(0,0,0,.8)',
    }}>
      {two
        ? slide.lines.map((l, i) => <div key={i} style={{ opacity: i ? 0.82 : 1, marginTop: i ? '0.6em' : 0, fontWeight: i ? 500 : undefined }}>{l}</div>)
        : split ?? content}
    </div>
  );
}

/** Parte el texto en palabras (y cada palabra en letras si se pide), con --i para escalonar la animación. */
function splitText(content: string, by: 'char' | 'word') {
  let n = 0;
  return content.split(/(\s+)/).map((tok, k) => {
    if (/^\s+$/.test(tok) || !tok) return tok;
    if (by === 'word') return <span key={k} className="tfx-w" style={{ '--i': n++ } as React.CSSProperties}>{tok}</span>;
    return <span key={k} style={{ display: 'inline-block', whiteSpace: 'pre' }}>{[...tok].map((ch, j) => <span key={j} className="tfx-ch" style={{ '--i': n++ } as React.CSSProperties}>{ch}</span>)}</span>;
  });
}
