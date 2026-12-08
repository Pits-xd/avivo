// Cuenta regresiva en pantalla con su diseño: Grande, Círculo, Dígitos, Barra o Mínimo; colores propios.
import { useNow, fmtMs } from '../ws';
import { timerDisplayMs } from '../../shared/live';
import type { LiveState } from '../../shared/types';
import { useStage } from './Stage1080';
import { Background } from './Background';
import { useSharedSettings } from './useSettings';
import type { Theme } from '../../shared/theme';

export const CD_STYLES: { id: string; name: string }[] = [
  { id: 'grande', name: 'Grande' },
  { id: 'circulo', name: 'Círculo' },
  { id: 'digitos', name: 'Dígitos' },
  { id: 'barra', name: 'Barra' },
  { id: 'minimo', name: 'Mínimo' },
];

const font = "Montserrat, 'Segoe UI', system-ui, sans-serif";

/**
 * Cuenta regresiva. Con tema propio (design.themeId) trae su fondo y su color de letra: no depende del fondo ni del
 * video que esté al aire. En modo chico (compact) va en una esquina sin fondo, para no tapar la letra.
 */
export function CountdownView(props: { state: LiveState; nowOverride?: number; compact?: boolean }) {
  const settings = useSharedSettings();
  const d = props.state.timer.design;
  const theme = d?.themeId ? ((settings?.themes ?? []) as Theme[]).find(t => t.id === d.themeId) : undefined;
  if (!theme || props.compact) return <CountdownInner {...props} />;
  const state: LiveState = { ...props.state, timer: { ...props.state.timer, design: { ...d!, color: d!.color || theme.text?.color } } };
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#000' }}>
      {theme.bg && <Background bg={theme.bg} />}
      <CountdownInner {...props} state={state} />
    </div>
  );
}

function CountdownInner({ state, nowOverride, compact }: { state: LiveState; nowOverride?: number; compact?: boolean }) {
  const live = useNow(250);
  const now = nowOverride ?? live;
  const { w: W, h: H } = useStage();
  const k = Math.min(W / 1920, H / 1080) * (W < H ? 1.6 : 1); // en pantalla vertical, más grande
  const t = state.timer;
  const d = t.design ?? { style: 'grande' };
  const color = d.color || '#ffffff';
  const accent = d.accent || '#fdb913';
  const ms = timerDisplayMs(state, now);
  const shown = Math.max(ms, t.mode === 'down' ? 0 : ms);
  const text = fmtMs(shown);
  const frac = t.mode === 'down' && t.durationMs > 0 ? Math.max(0, Math.min(1, shown / t.durationMs)) : 1;
  const late = ms < 0;
  // Chica, arriba a la derecha: cuando hay letra, Biblia o logo al aire la cuenta sigue sin taparlos.
  if (compact) {
    return (
      <div className="cd-compact" style={{ position: 'absolute', top: 36 * k, right: 40 * k, display: 'flex', alignItems: 'center', gap: 16 * k, padding: `${12 * k}px ${22 * k}px ${12 * k}px ${18 * k}px`, borderRadius: 16 * k,
        background: 'rgba(8,10,16,.62)', backdropFilter: 'blur(10px)', border: `${1.5 * k}px solid rgba(255,255,255,.14)`, boxShadow: `0 ${10 * k}px ${30 * k}px rgba(0,0,0,.35)`, fontFamily: 'Montserrat, sans-serif', color }}>
        <svg width={44 * k} height={44 * k} viewBox="0 0 44 44" style={{ flex: 'none' }}>
          <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="5" />
          <circle cx="22" cy="22" r="18" fill="none" stroke={late ? '#e5484d' : accent} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${113.1 * frac} 113.1`} transform="rotate(-90 22 22)" />
        </svg>
        <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.05 }}>
          {t.label && <span style={{ fontSize: 17 * k, fontWeight: 600, opacity: 0.8, maxWidth: 420 * k, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.label}</span>}
          <span style={{ fontSize: 46 * k, fontWeight: 800, fontVariantNumeric: 'tabular-nums', letterSpacing: '.01em', color: late ? '#ff6b6b' : color }}>{text}</span>
        </div>
      </div>
    );
  }
  const label = t.label ? <div style={{ fontSize: 64 * k, fontWeight: 600, color, opacity: 0.92, marginBottom: 14 * k, textAlign: 'center', padding: `0 ${60 * k}px` }}>{t.label}</div> : null;
  const shadow = '0 4px 24px rgba(0,0,0,.55)';
  const box = { position: 'absolute' as const, inset: 0, display: 'flex', flexDirection: 'column' as const, alignItems: 'center', justifyContent: 'center', fontFamily: font, textShadow: shadow };

  if (d.style === 'circulo') {
    const R = 300 * k, sw = 26 * k, C = 2 * Math.PI * R;
    return (
      <div style={box}>
        {label}
        <div style={{ position: 'relative', width: R * 2 + sw * 2, height: R * 2 + sw * 2 }}>
          <svg width="100%" height="100%" viewBox={`0 0 ${R * 2 + sw * 2} ${R * 2 + sw * 2}`} style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
            <circle cx={R + sw} cy={R + sw} r={R} fill="none" stroke="rgba(255,255,255,.15)" strokeWidth={sw} />
            <circle cx={R + sw} cy={R + sw} r={R} fill="none" stroke={accent} strokeWidth={sw} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: 'stroke-dashoffset .3s linear' }} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontSize: 190 * k, fontWeight: 800, color: late ? '#ff6b6b' : color, fontVariantNumeric: 'tabular-nums' }}>{text}</div>
        </div>
      </div>
    );
  }

  if (d.style === 'digitos') {
    return (
      <div style={box}>
        {label}
        <div style={{ display: 'flex', gap: 18 * k, alignItems: 'center' }}>
          {text.split('').map((ch, i) => ch === ':'
            ? <div key={i} style={{ fontSize: 200 * k, fontWeight: 800, color: accent }}>:</div>
            : <div key={i} style={{ width: 190 * k, height: 270 * k, borderRadius: 24 * k, background: 'rgba(0,0,0,.45)', border: `${4 * k}px solid ${accent}55`, display: 'grid', placeItems: 'center', fontSize: 210 * k, fontWeight: 800, color: late ? '#ff6b6b' : color, fontVariantNumeric: 'tabular-nums', textShadow: 'none' }}>{ch}</div>)}
        </div>
      </div>
    );
  }

  if (d.style === 'barra') {
    return (
      <div style={box}>
        {label}
        <div style={{ fontSize: 260 * k, fontWeight: 800, lineHeight: 1, color: late ? '#ff6b6b' : color, fontVariantNumeric: 'tabular-nums' }}>{text}</div>
        <div style={{ width: 1100 * k, height: 22 * k, borderRadius: 999, background: 'rgba(255,255,255,.18)', marginTop: 40 * k, overflow: 'hidden' }}>
          <div style={{ width: `${frac * 100}%`, height: '100%', background: accent, borderRadius: 999, transition: 'width .3s linear' }} />
        </div>
      </div>
    );
  }

  if (d.style === 'minimo') {
    return (
      <div style={{ ...box, justifyContent: 'flex-end', paddingBottom: 110 * k }}>
        {t.label && <div style={{ fontSize: 40 * k, fontWeight: 700, color: accent, letterSpacing: '.12em', textTransform: 'uppercase' }}>{t.label}</div>}
        <div style={{ fontSize: 150 * k, fontWeight: 700, color: late ? '#ff6b6b' : color, fontVariantNumeric: 'tabular-nums' }}>{text}</div>
      </div>
    );
  }

  // grande
  return (
    <div style={box}>
      {label}
      <div style={{ fontSize: 300 * k, fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1, color: late ? '#ff6b6b' : color }}>{text}</div>
    </div>
  );
}
