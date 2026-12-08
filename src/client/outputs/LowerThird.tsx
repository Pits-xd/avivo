// Rótulo (lower third) para la transmisión: OBS, NDI y /livestream. No sale en el proyector de la iglesia.
// Estilos: "inj" (el de la Igreja: franja naranja→azul y cajas blancas inclinadas con los logos) y variantes.
import { useEffect, useState } from 'react';
import type { LowerThird as LT, LtLook } from '../../shared/types';
import { useStage } from './Stage1080';
import { BUILTIN_LOGOS, logoUrlOf, useSharedSettings } from './useSettings';

export const LT_STYLES: { id: string; name: string }[] = [
  { id: 'inj', name: 'INJ' },
  { id: 'inj-azul', name: 'INJ azul' },
  { id: 'faixa', name: 'Faixa' },
  { id: 'vidro', name: 'Vidro' },
  { id: 'minimo', name: 'Mínimo' },
  { id: 'pilula', name: 'Pílula' },
  { id: 'duas', name: 'Duas cores' },
  { id: 'jornal', name: 'Jornal' },
  { id: 'neon', name: 'Neon' },
  { id: 'tarja', name: 'Tarja lateral' },
  { id: 'gradiente', name: 'Gradiente' },
  { id: 'cartao', name: 'Cartão' },
  { id: 'centro', name: 'Centro' },
  { id: 'barra', name: 'Barra fina' },
];

const font = "Montserrat, 'Segoe UI', system-ui, sans-serif";

const hex = (c: string) => { const n = parseInt(c.replace('#', '').padEnd(6, '0').slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (r: number[]) => '#' + r.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** Color del medio del degradé (algo más vivo, para que no se ensucie entre naranja y azul). */
const mix = (a: string, b: string) => { const x = hex(a), y = hex(b); return toHex([x[0] * 0.5 + y[0] * 0.5 + 10, x[1] * 0.3 + y[1] * 0.7, x[2] * 0.3 + y[2] * 0.7 + 18]); };
const shade = (a: string) => toHex(hex(a).map(v => v * 0.7));
const rgba = (c: string, a: number) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };

type CSS = React.CSSProperties;

/**
 * Texto del rótulo con los ajustes de `lt.tx` (fuente, tamaños, negrita, itálica, mayúsculas, espacio entre líneas,
 * alineación). `name` = la línea grande (el nombre, line2); `top` = la línea chica (line1).
 */
function textKit(lt: LT, k: number) {
  const tx = lt.tx ?? {};
  const L: LtLook = lt.lk ?? {};
  const tshadow = L.ts === undefined ? undefined : L.ts <= 0 ? 'none' : `0 ${2 * k}px ${(L.ts > 1 ? 16 : 10) * k}px rgba(0,0,0,${L.ts > 1 ? 0.85 : 0.55})`;
  const ff = tx.font ? `'${tx.font}', ${font}` : font;
  const line = (which: 1 | 2) => (size: number, weight: number, extra: CSS = {}): CSS => {
    const s = (which === 1 ? tx.s1 : tx.s2) ?? 100;
    const b = which === 1 ? tx.b1 : tx.b2;
    const i = which === 1 ? tx.i1 : tx.i2;
    const u = which === 1 ? tx.u1 : tx.u2;
    return {
      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.08, ...extra,
      fontSize: size * k * (s / 100), fontWeight: b === undefined ? weight : b ? 800 : 500,
      ...(i ? { fontStyle: 'italic' } : {}), ...(u ? { textTransform: 'uppercase' } : {}),
      ...((which === 1 ? L.t1 : L.t2) ? { color: which === 1 ? L.t1 : L.t2 } : {}),
      ...(tshadow ? { textShadow: tshadow } : {}),
      ...(which === 2 && L.ls ? { letterSpacing: `${L.ls / 100}em` } : {}),
    };
  };
  const gap = (base: number) => Math.max(-40, base + (tx.gap ?? 0)) * k;
  const align = tx.align;
  const items = align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';
  return { ff, top: line(1), name: line(2), gap, align, items, tx };
}

/** El rótulo dibujado (con el corrimiento fino del texto: tx.dx / tx.dy). */
export function LowerThirdView({ lt }: { lt: LT }) {
  const { w: W } = useStage();
  const k = W / 1920;
  const { h: H } = useStage();
  const L = lt.lk ?? {};
  const dx = (lt.tx?.dx ?? 0) * k, dy = (lt.tx?.dy ?? 0) * k;
  const sc = (L.scale ?? 100) / 100;
  const anim = L.anim ?? 'auto';
  const cls = [L.sh === false ? 'lt-nosh' : '', L.acc === false ? 'lt-noacc' : '', anim !== 'auto' ? `lt-a lt-a-${anim}` : ''].filter(Boolean).join(' ');
  if (!dx && !dy && sc === 1 && !cls && !L.spd) return <LtBody lt={lt} />;
  // El tamaño crece desde la esquina de abajo a la izquierda (o desde el centro en los estilos centrados).
  const centered = lt.style === 'centro' || lt.style === 'pilula';
  const origin = `${centered ? W / 2 : 90 * k}px ${H - 70 * k}px`;
  return (
    <div className={cls || undefined} style={{ position: 'absolute', inset: 0, transform: `translate(${dx}px, ${dy}px)${sc !== 1 ? ` scale(${sc})` : ''}`, transformOrigin: origin, pointerEvents: 'none', ['--lts' as string]: String(1 / (L.spd || 1)) }}>
      <LtBody lt={lt} />
    </div>
  );
}

function LtBody({ lt }: { lt: LT }) {
  const { w: W, h: H } = useStage();
  const k = W / 1920; // todo está pensado en 1920 de ancho
  const st = lt.style || 'inj';
  const left = lt.logoL === '' ? undefined : logoUrlOf(lt.logoL ?? 'igreja');
  const right = lt.logoR || undefined;
  const c1 = lt.c1 || (st === 'inj-azul' ? '#0a6fd6' : '#f26a1b');
  const c2 = lt.c2 || '#0b1f4a';
  const bottom = H - 70 * k;
  const T = textKit(lt, k);
  const L: LtLook = lt.lk ?? {};
  const op = L.op ?? 1;
  /** Fondo con la opacidad elegida; `box` usa el color de caja propio si hay. */
  const A = (c: string, a: number) => rgba(c, Math.max(0, Math.min(1, a * op)));
  const box = (def: string, a = 1) => A(L.c3 || def, a);
  const R = (def: number) => (L.r ?? def) * k;
  const name = lt.line2 || '';
  const top = lt.line1 || '';
  /** Bloque de dos líneas: arriba la chica (line1) y abajo el nombre; si solo hay una, va grande. */
  const twoLines = (topCss: CSS, nameCss: CSS, onlyCss: CSS = nameCss, baseGap = 4, topFirst = true) => {
    const a = top && name ? <div style={topCss}>{top}</div> : null;
    const b = name ? <div style={nameCss}>{name}</div> : top ? <div style={onlyCss}>{top}</div> : null;
    const g = a && b ? <i style={{ display: 'block', height: T.gap(baseGap), flex: 'none' }} /> : null;
    return topFirst ? <>{a}{g}{b}</> : <>{b}{g}{a}</>;
  };
  const textBox = (extra: CSS = {}): CSS => ({ display: 'flex', flexDirection: 'column', alignItems: T.items, textAlign: T.align, fontFamily: T.ff, minWidth: 0, ...extra });

  if (st === 'inj' || st === 'inj-azul') {
    // Diseño INJ, todo vectorial (nítido a cualquier tamaño): caja blanca inclinada con el logo, franja con degradé
    // naranja → azul marino, línea de acento y la tira negra del lugar. Entra por partes (caja, franja, texto, tira).
    const sk = L.skew ?? 14;
    const S = `skewX(${-sk}deg)`, U = `skewX(${sk}deg)`;
    const bh = 132 * k, cardW = 300 * k, x0 = 80 * k, y0 = bottom - bh - (lt.place ? 30 * k : 0);
    const hasR = !!right;
    const card = { background: L.c3 || op < 1 ? box('#ffffff') : 'linear-gradient(180deg, #ffffff 0%, #f1f3f8 100%)', borderRadius: R(5), boxShadow: `0 ${12 * k}px ${34 * k}px rgba(0,0,0,.42), inset 0 -${3 * k}px 0 rgba(0,0,0,.06)` } as const;
    return (
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', fontFamily: T.ff }}>
        {/* franja */}
        <div className="lt2-band" style={{ position: 'absolute', left: x0 + cardW - 34 * k, minWidth: 760 * k, maxWidth: W - (x0 + cardW - 34 * k) - (hasR ? 360 : 110) * k, top: y0 + 16 * k, height: bh - 16 * k, transform: S, transformOrigin: 'left bottom',
          background: `linear-gradient(90deg, ${A(c1, 1)} 0%, ${A(c1, 1)} 16%, ${A(mix(c1, c2), 1)} 34%, ${A(c2, 1)} 56%, ${A(shade(c2), 1)} 100%)`, borderRadius: R(0), boxShadow: `0 ${14 * k}px ${40 * k}px rgba(0,0,0,.45)`, overflow: 'hidden' }}>
          <i className="lt-acc" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 2 * k, background: 'rgba(255,255,255,.38)' }} />
          <i className="lt-acc" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 7 * k, background: `linear-gradient(90deg, #ffc23a, ${c1} 35%, rgba(255,255,255,0) 85%)` }} />
          {/* Texto centrado en la franja (sin la línea de acento): las dos líneas juntas, al medio. */}
          <div className="lt2-text" style={textBox({ position: 'relative', height: bh - 16 * k - 7 * k, padding: `0 ${110 * k}px 0 ${78 * k}px`, transform: U, transformOrigin: 'left bottom', justifyContent: 'center', color: '#fff', textShadow: `0 ${2 * k}px ${10 * k}px rgba(0,0,0,.28)` })}>
            {twoLines(
              T.top(31, 600, { letterSpacing: '.02em', opacity: 0.94, lineHeight: 1 }),
              T.name(56, 800, { letterSpacing: '-.01em', lineHeight: 1 }),
              T.name(50, 800, { letterSpacing: '-.01em', lineHeight: 1 }),
              6,
            )}
          </div>
        </div>
        {/* caja blanca con el logo */}
        <div className="lt2-card" style={{ position: 'absolute', left: x0, top: y0, width: cardW, height: bh, transform: S, transformOrigin: 'left bottom', display: 'grid', placeItems: 'center', ...card }}>
          {left && <img src={left} alt="" style={{ transform: U, maxWidth: cardW * 0.7, maxHeight: bh * 0.84, objectFit: 'contain' }} />}
        </div>
        {/* tira del lugar */}
        {lt.place && (
          <div className="lt2-place" style={{ position: 'absolute', left: x0 + 14 * k, top: y0 + bh + 8 * k, height: 40 * k, padding: `0 ${26 * k}px`, transform: S, transformOrigin: 'left top', background: '#0b0d12', boxShadow: `0 ${8 * k}px ${20 * k}px rgba(0,0,0,.35)`, display: 'flex', alignItems: 'center', gap: 12 * k }}>
            <i style={{ width: 10 * k, height: 10 * k, background: c1, transform: U }} />
            <span style={{ transform: U, color: '#fff', fontSize: 21 * k, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>{lt.place}</span>
          </div>
        )}
        {/* logo de la derecha (opcional) */}
        {hasR && (
          <div className="lt2-card r" style={{ position: 'absolute', right: 110 * k, top: y0 + 16 * k, width: 230 * k, height: bh - 16 * k, transform: S, transformOrigin: 'left bottom', display: 'grid', placeItems: 'center', ...card }}>
            <img src={right} alt="" style={{ transform: U, maxWidth: 230 * k * 0.7, maxHeight: (bh - 16 * k) * 0.74, objectFit: 'contain' }} />
          </div>
        )}
      </div>
    );
  }

  const placeTxt = lt.place ? ` · ${lt.place}` : '';
  const wrap = (css: CSS, kids: React.ReactNode) => <div className="lt-in" style={{ position: 'absolute', pointerEvents: 'none', fontFamily: T.ff, ...css }}>{kids}</div>;

  if (st === 'faixa') {
    const bh = 120 * k;
    return wrap({ left: 0, right: 0, top: bottom - bh, height: bh, display: 'flex', alignItems: 'stretch' }, <>
      <div className="lt-acc" style={{ width: 16 * k, background: c1 }} />
      <div style={{ flex: 1, background: `linear-gradient(90deg, ${A(c2, 0.95)}, ${A(c2, 0.8)} 70%, transparent)`, display: 'flex', alignItems: 'center', gap: 28 * k, padding: `0 ${40 * k}px` }}>
        {left && <img src={left} alt="" style={{ height: bh * 0.66, objectFit: 'contain', filter: 'drop-shadow(0 2px 6px rgba(0,0,0,.4))' }} />}
        <div style={textBox({ color: '#fff' })}>
          {twoLines(T.top(34, 500, { opacity: 0.9 }), T.name(48, 800), T.name(46, 800), 2, false)}
          {lt.place && <div style={T.top(24, 600, { opacity: 0.8, marginTop: 2 * k })}>{lt.place}</div>}
        </div>
      </div>
    </>);
  }

  if (st === 'vidro') {
    return wrap({ left: 90 * k, bottom: 70 * k, display: 'flex', alignItems: 'center', gap: 24 * k, padding: `${18 * k}px ${36 * k}px`, borderRadius: R(22),
      background: box('#0f1423', 0.55), backdropFilter: 'blur(14px)', border: `${2 * k}px solid rgba(255,255,255,.18)`, boxShadow: '0 10px 40px rgba(0,0,0,.35)' }, <>
      {left && <img src={left} alt="" style={{ height: 86 * k, objectFit: 'contain' }} />}
      <div className="lt-acc" style={{ width: 4 * k, alignSelf: 'stretch', background: c1, borderRadius: 4 * k }} />
      <div style={textBox({ color: '#fff' })}>
        {twoLines(T.top(32, 500, { opacity: 0.88 }), T.name(46, 800), T.name(44, 800), 2, false)}
        {lt.place && <div style={{ fontSize: 22 * k, fontWeight: 700, color: c1, marginTop: 4 * k, letterSpacing: '.06em', textTransform: 'uppercase' }}>{lt.place}</div>}
      </div>
    </>);
  }

  if (st === 'pilula') {
    return wrap({ left: 0, right: 0, bottom: 70 * k, display: 'flex', justifyContent: 'center' },
      <div style={{ display: 'flex', alignItems: 'center', gap: 22 * k, padding: `${14 * k}px ${40 * k}px ${14 * k}px ${14 * k}px`, borderRadius: L.r === undefined ? 999 : R(0), background: box('#ffffff'), boxShadow: '0 10px 30px rgba(0,0,0,.3)' }}>
        {left && <div style={{ width: 84 * k, height: 84 * k, borderRadius: '50%', background: c2, display: 'grid', placeItems: 'center' }}><img src={left} alt="" style={{ width: 64 * k, height: 64 * k, objectFit: 'contain' }} /></div>}
        <div style={textBox()}>
          {twoLines(T.top(30, 600, { color: c1 }), T.name(42, 800, { color: c2 }), T.name(40, 800, { color: c2 }), 2, false)}
          {lt.place && <div style={T.top(22, 600, { color: c1, opacity: 0.8 })}>{lt.place}</div>}
        </div>
      </div>);
  }

  if (st === 'duas') {
    // Dos cajas de color: el nombre en una, la línea de arriba en otra (debajo, más angosta).
    return wrap({ left: 90 * k, bottom: 80 * k, display: 'flex', flexDirection: 'column', alignItems: T.items, gap: T.gap(0) }, <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 * k, background: A(c1, 1), borderRadius: R(0), padding: `${12 * k}px ${30 * k}px`, boxShadow: '0 10px 30px rgba(0,0,0,.35)' }}>
        {left && <span style={{ width: 64 * k, height: 64 * k, borderRadius: '50%', background: '#fff', display: 'grid', placeItems: 'center', flex: 'none' }}><img src={left} alt="" style={{ width: 52 * k, height: 52 * k, objectFit: 'contain' }} /></span>}
        <div style={T.name(50, 800, { color: '#fff' })}>{name || top}</div>
      </div>
      {name && (top || lt.place) && <div style={{ ...T.top(28, 600, { color: '#fff' }), background: A(c2, 1), borderRadius: R(0), padding: `${8 * k}px ${30 * k}px`, boxShadow: '0 8px 22px rgba(0,0,0,.3)' }}>{top}{top ? placeTxt : lt.place}</div>}
    </>);
  }

  if (st === 'jornal') {
    // Telejornal: bloque de color con el logo, barra blanca con el nombre y tira de color con la línea de arriba.
    const bh = 92 * k;
    return wrap({ left: 70 * k, right: 70 * k, top: bottom - bh - 44 * k, display: 'flex', borderRadius: R(0), overflow: 'hidden', boxShadow: '0 12px 34px rgba(0,0,0,.4)' }, <>
      <div style={{ width: 150 * k, background: box('#ffffff'), borderRight: `${10 * k}px solid ${c1}`, display: 'grid', placeItems: 'center' }}>{left && <img src={left} alt="" style={{ maxWidth: 110 * k, maxHeight: 110 * k, objectFit: 'contain' }} />}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={textBox({ height: bh, justifyContent: 'center', background: box('#ffffff'), padding: `0 ${32 * k}px` })}><div style={T.name(52, 800, { color: c2 })}>{name || top}</div></div>
        <div style={textBox({ height: 44 * k, justifyContent: 'center', background: A(c2, 1), padding: `0 ${32 * k}px` })}><div style={T.top(26, 600, { color: '#fff', letterSpacing: '.02em' })}>{name ? top : ''}{lt.place ? `${name && top ? ' · ' : ''}${lt.place}` : ''}</div></div>
      </div>
    </>);
  }

  if (st === 'neon') {
    return wrap({ left: 90 * k, bottom: 80 * k, padding: `${18 * k}px ${36 * k}px`, borderRadius: R(14), background: box('#060810', 0.72),
      border: `${2 * k}px solid ${c1}`, boxShadow: `0 0 ${18 * k}px ${rgba(c1, 0.7)}, inset 0 0 ${16 * k}px ${rgba(c1, 0.35)}` },
      <div style={textBox({ color: '#fff' })}>
        {twoLines(T.top(30, 600, { color: c1, letterSpacing: '.08em', textTransform: lt.tx?.u1 === false ? undefined : 'uppercase' }), T.name(52, 800, { textShadow: `0 0 ${14 * k}px ${rgba(c1, 0.9)}` }), undefined, 4)}
        {lt.place && <div style={T.top(22, 600, { opacity: 0.75, marginTop: 4 * k })}>{lt.place}</div>}
      </div>);
  }

  if (st === 'tarja') {
    // Barra de color al costado y texto con sombra, sin caja.
    return wrap({ left: 90 * k, bottom: 80 * k, display: 'flex', alignItems: 'stretch', gap: 22 * k, color: '#fff', textShadow: '0 3px 14px rgba(0,0,0,.75)' }, <>
      <div className="lt-acc" style={{ width: 12 * k, background: `linear-gradient(180deg, ${c1}, ${c2})`, borderRadius: 3 * k, boxShadow: '0 4px 14px rgba(0,0,0,.4)' }} />
      <div style={textBox({ justifyContent: 'center' })}>
        {twoLines(T.top(32, 600, { opacity: 0.92 }), T.name(58, 800), undefined, 4)}
        {lt.place && <div style={T.top(22, 700, { color: c1, letterSpacing: '.1em', textTransform: 'uppercase', marginTop: 6 * k })}>{lt.place}</div>}
      </div>
    </>);
  }

  if (st === 'gradiente') {
    const bh = 140 * k;
    return wrap({ left: 0, width: W * 0.62, top: bottom - bh, height: bh, display: 'flex', alignItems: 'center', gap: 26 * k, padding: `0 ${90 * k}px`,
      borderRadius: R(0), background: `linear-gradient(90deg, ${A(c2, 0.95)} 0%, ${A(c1, 0.85)} 55%, ${rgba(c1, 0)} 100%)` }, <>
      {left && <img src={left} alt="" style={{ height: 80 * k, objectFit: 'contain', filter: 'drop-shadow(0 2px 8px rgba(0,0,0,.4))' }} />}
      <div style={textBox({ color: '#fff', textShadow: '0 2px 10px rgba(0,0,0,.35)' })}>
        {twoLines(T.top(30, 600, { opacity: 0.92 }), T.name(54, 800), undefined, 4)}
        {lt.place && <div style={T.top(22, 600, { opacity: 0.8, marginTop: 4 * k })}>{lt.place}</div>}
      </div>
    </>);
  }

  if (st === 'cartao') {
    return wrap({ left: 90 * k, bottom: 76 * k, display: 'flex', alignItems: 'center', gap: 24 * k, padding: `${18 * k}px ${40 * k}px ${18 * k}px ${22 * k}px`, borderRadius: R(14),
      background: box('#ffffff'), borderTop: L.acc === false ? undefined : `${6 * k}px solid ${c1}`, boxShadow: '0 14px 40px rgba(0,0,0,.38)' }, <>
      {left && <img src={left} alt="" style={{ height: 84 * k, objectFit: 'contain' }} />}
      <div style={textBox()}>
        {twoLines(T.top(28, 700, { color: c1, letterSpacing: '.04em' }), T.name(48, 800, { color: c2 }), undefined, 4)}
        {lt.place && <div style={T.top(22, 600, { color: '#555', marginTop: 4 * k })}>{lt.place}</div>}
      </div>
    </>);
  }

  if (st === 'centro') {
    return wrap({ left: 0, right: 0, bottom: 80 * k, display: 'flex', flexDirection: 'column', alignItems: T.align === 'left' ? 'flex-start' : T.align === 'right' ? 'flex-end' : 'center',
      padding: `0 ${100 * k}px`, textAlign: T.align ?? 'center', color: '#fff', textShadow: '0 3px 14px rgba(0,0,0,.75)' }, <>
      {name && <div style={T.name(60, 800)}>{name}</div>}
      <div className="lt-acc" style={{ width: 160 * k, height: 5 * k, background: c1, margin: `${T.gap(10)}px 0`, borderRadius: 3 * k }} />
      <div style={T.top(32, 500, { opacity: 0.92 })}>{name ? top : top}{placeTxt}</div>
    </>);
  }

  if (st === 'barra') {
    // Una sola línea fina: "Nombre — línea de arriba".
    const bh = 58 * k;
    return wrap({ left: 0, right: 0, top: bottom - bh, height: bh, display: 'flex', alignItems: 'center', gap: 18 * k, padding: `0 ${70 * k}px`, borderRadius: R(0), background: A(c2, 0.9), color: '#fff',
      justifyContent: T.items }, <>
      <i className="lt-acc" style={{ width: 10 * k, height: 26 * k, background: c1, flex: 'none' }} />
      <span style={T.name(32, 800)}>{name || top}</span>
      {name && top && <span style={T.top(28, 500, { opacity: 0.85 })}>— {top}</span>}
      {lt.place && <span style={T.top(22, 700, { color: c1, letterSpacing: '.1em', textTransform: 'uppercase' })}>{lt.place}</span>}
    </>);
  }

  // mínimo
  return wrap({ left: 100 * k, bottom: 80 * k, color: '#fff', textShadow: '0 3px 12px rgba(0,0,0,.7)', display: 'flex', flexDirection: 'column', alignItems: T.items, textAlign: T.align }, <>
    {name && <div style={T.name(54, 800, { lineHeight: 1.05 })}>{name}</div>}
    <div className="lt-acc" style={{ height: 5 * k, width: 120 * k, background: c1, margin: `${T.gap(10)}px 0` }} />
    <div style={T.top(34, 500)}>{top}{placeTxt}</div>
  </>);
}

/**
 * La capa del rótulo: entra con su animación y, al quitarlo, sale suave (se queda medio segundo con .lt-out)
 * en vez de desaparecer de golpe. Cambiar de rótulo vuelve a animar la entrada.
 */
export function LowerThirdLayer({ lt }: { lt: LT | null | undefined }) {
  const [shown, setShown] = useState<{ lt: LT; out: boolean } | null>(lt ? { lt, out: false } : null);
  useEffect(() => {
    if (lt) { setShown({ lt, out: false }); return; }
    setShown(s => (s && !s.out ? { ...s, out: true } : s));
    const t = setTimeout(() => setShown(null), 480);
    return () => clearTimeout(t);
  }, [lt?.line1, lt?.line2, lt?.style, lt?.place, lt?.c1, lt?.c2, lt?.logoL, lt?.logoR, JSON.stringify(lt?.tx ?? null), JSON.stringify(lt?.lk ?? null)]); // eslint-disable-line react-hooks/exhaustive-deps
  const bug = useSharedSettings()?.ltBug as { on?: boolean; pos?: string; size?: string } | undefined;
  if (!shown) return bug?.on ? <LogoBug pos={bug.pos} size={bug.size} /> : null;
  const x = shown.lt;
  return (
    <div className={shown.out ? 'lt-out' : undefined} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
      <LowerThirdView key={`${x.line1}|${x.line2}|${x.style}|${x.place}`} lt={x} />
    </div>
  );
}

/** Logo blanco de la iglesia en una esquina (como el de un canal de TV): aparece suave cuando se va el rótulo. */
function LogoBug({ pos = 'tr', size = 'm' }: { pos?: string; size?: string }) {
  const { w: W } = useStage();
  const k = W / 1920;
  const w = (size === 's' ? 150 : size === 'l' ? 260 : 200) * k;
  const m = 48 * k;
  const side = pos === 'tl' ? { left: m } : { right: m };
  const vert = pos === 'br' ? { bottom: m } : { top: m };
  return (
    <img className="lt-bug-in" src={BUILTIN_LOGOS.igreja.replace('logo-inj.png', 'logo-inj-blanco.png')} alt=""
      style={{ position: 'absolute', ...side, ...vert, width: w, opacity: 0.9, filter: `drop-shadow(0 ${3 * k}px ${12 * k}px rgba(0,0,0,.45))`, pointerEvents: 'none' }} />
  );
}
