import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Slide } from '../../shared/types';
import { textShadowCss, kwParts, stripKw, kineticBeats, type ThemeText, type ThemeFx, type EnterBy, type EnterId } from '../../shared/theme';
import { useTextFx } from './textfx/TextFx';
import './enter.css';

/** Pausa entre escalones y duración de cada entrada (segundos, a velocidad 1). */
const STEP: Record<EnterBy, number> = { line: 0.25, word: 0.12, char: 0.03 };
const DUR: Record<EnterId, number> = { fade: 0.8, fadeup: 0.9, pop: 0.55, blur: 1, slide: 0.5, type: 0.01, zoom: 0.7 };

export interface TextStyle { font?: string; uppercase?: boolean; color?: string; shadow?: boolean; weight?: number; /** Sin salto de línea automático: cada línea entera (la letra se achica). */ noWrap?: boolean }

/** Texto de la diapositiva con tamaño automático: busca la letra más grande que entra en la caja. */
/** Con `theme`, manda el tema (letra, color, sombra, contorno, alineación); si no, los ajustes de exhibición (`style`). */
export function SlideText({ slide, width, height, maxFont = 110, minFont = 26, style = {}, align = 'center', theme, cap, fx, anim }: {
  slide: Slide; width: number; height: number; maxFont?: number; minFont?: number; style?: TextStyle; align?: 'center' | 'left' | 'right'; theme?: ThemeText;
  /** Tamaño fijo máximo (la Biblia: todos los versículos iguales; el largo se achica). */ cap?: number;
  /** Estilo animado (solo el proyector lo pasa). */ fx?: ThemeFx;
  /** Entrada animada y palabra por palabra del tema (solo el proyector). */ anim?: boolean;
}) {
  if (theme) { maxFont = theme.maxSize; minFont = theme.minSize; align = theme.align; }
  if (cap) { maxFont = Math.min(maxFont, cap); minFont = Math.min(minFont, maxFont); }
  const ref = useRef<HTMLDivElement>(null);
  const two = slide.lines.length === 2 && slide.footer?.includes(' / ');
  // Palabra por palabra: golpes de 1 o 2 palabras que pasan solos y vuelven a empezar mientras la diapositiva sigue.
  const kin = anim && !two ? theme?.kinetic : undefined;
  // Depende de "hay o no hay" y no del objeto: el tema llega nuevo con cada estado y reiniciaría el ritmo cada segundo.
  const beats = useMemo(() => (kin ? kineticBeats(slide.lines) : []), [!!kin, slide.lines.join('\n')]); // eslint-disable-line react-hooks/exhaustive-deps
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    setBeat(0);
    if (!kin || beats.length < 2) return;
    const id = setInterval(() => setBeat(b => (b + 1) % (beats.length + 1)), Math.max(250, kin.beatMs));
    return () => clearInterval(id);
  }, [kin?.beatMs, beats]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = kin && beats.length ? beats[Math.min(beat, beats.length - 1)] : null;
  const lines = cur ? [cur.words] : slide.lines;
  const content = (cur ? (cur.kw ? `*${cur.words}*` : cur.words) : slide.lines.join('\n'));
  const themeKey = theme ? JSON.stringify(theme) : '';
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
    // El tema llega como objeto nuevo con cada estado (cada segundo con el reloj): se compara por su contenido,
    // si no se vuelve a medir sin parar y la entrada animada empieza de cero una y otra vez.
  }, [content, width, height, maxFont, minFont, style.font, style.uppercase, style.noWrap, themeKey, fontRev]);
  const def = useTextFx(ref, fx);
  const plain = stripKw(content);
  const enter = anim && !two && !kin ? theme?.enter : undefined;
  const kw = !!theme?.kw;
  let body: ReactNode;
  let units = 0;
  if (enter || kw) { const r = renderParts(lines, enter?.by ?? null, kw); body = r.nodes; units = r.units; }
  else body = def?.split && !two ? splitText(plain, def.split) : plain;
  // Escalón entre palabras/letras: los textos largos no tardan más de ~1,6 s en terminar de entrar.
  const sp = Math.max(0.3, enter?.speed ?? 1);
  const step = enter ? Math.min(STEP[enter.by], 1.6 / Math.max(1, units)) / sp : 0;
  const split = !!(kin && cur?.kw && kin.split);
  const cls = ['slide-fade', def ? `tfx ${def.cls ?? ''}` : '', enter ? `ent ent-${enter.id}` : '', kw ? `kw-${theme!.kw!.style}` : '', kin ? 'kin' : '', split ? 'kin-split' : ''].filter(Boolean).join(' ');
  const vars = {
    ...(enter ? { '--ent-s': `${step}s`, '--ent-d': `${DUR[enter.id] / sp}s` } : {}),
    ...(kw ? { '--kw-c': theme!.kw!.color, '--kw-f': theme!.kw!.font ? `${theme!.kw!.font}, ${theme!.font}, serif` : 'inherit' } : {}),
  } as React.CSSProperties;
  return (
    <div ref={ref} key={content} className={cls} data-text={def?.copies ? plain : undefined} style={theme ? {
      ...vars,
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
        ? slide.lines.map((l, i) => <div key={i} style={{ opacity: i ? 0.82 : 1, marginTop: i ? '0.6em' : 0, fontWeight: i ? 500 : undefined }}>{stripKw(l)}</div>)
        : split ? <span className="kin-t">{body}</span> : body}
    </div>
  );
}

/**
 * Letra con la palabra destacada (*así*) y, si hay entrada animada, partida en líneas, palabras o letras con --i
 * para escalonar. Devuelve también cuántas piezas animadas hay.
 */
function renderParts(lines: string[], by: EnterBy | null, kw: boolean): { nodes: ReactNode[]; units: number } {
  let n = 0;
  const out: ReactNode[] = [];
  const u = (k: string, child: ReactNode, isKw: boolean, extra = '') =>
    <span key={k} className={`ent-u${extra}${isKw && kw ? ' kw' : ''}`} style={{ '--i': n++ } as React.CSSProperties}>{child}</span>;
  lines.forEach((line, li) => {
    if (li) out.push('\n');
    const parts = kwParts(line);
    if (by === 'line') {
      out.push(<span key={`l${li}`} className="ent-u ent-l" style={{ '--i': n++ } as React.CSSProperties}>{parts.map((p, pi) => (p.kw && kw ? <span key={pi} className="kw">{p.text}</span> : p.text))}</span>);
      return;
    }
    parts.forEach((p, pi) => {
      if (!by) { out.push(p.kw && kw ? <span key={`${li}-${pi}`} className="kw">{p.text}</span> : p.text); return; }
      p.text.split(/(\s+)/).forEach((tok, ti) => {
        const k = `${li}-${pi}-${ti}`;
        if (!tok) return;
        if (/^\s+$/.test(tok)) { out.push(tok); return; }
        if (by === 'word') { out.push(u(k, tok, p.kw)); return; }
        out.push(<span key={k} className={`ent-wd${p.kw && kw ? ' kw' : ''}`}>{[...tok].map((ch, ci) => u(`${k}-${ci}`, ch, false))}</span>);
      });
    });
  });
  return { nodes: out, units: n };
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
