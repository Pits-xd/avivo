// Texto del rótulo: fuente, tamaños de cada línea, negrita / itálica / mayúsculas, espacio entre líneas, alineación
// y ajuste fino de la posición. Todo queda dentro del rótulo (lt.tx) y se ve al instante en la vista previa.
import type { LtText } from '../../shared/types';
import { tr } from '../i18n';
import { FontPicker } from './FontPicker';
import { toPage } from '../perf';

const STEP = 4;

export function LtTextEditor({ value, onChange }: { value: LtText | undefined; onChange: (tx: LtText) => void }) {
  const tx = value ?? {};
  const set = (p: Partial<LtText>) => onChange({ ...tx, ...p });
  const flag = (k: 'b1' | 'b2' | 'i1' | 'i2' | 'u1' | 'u2', label: string, title: string, style?: React.CSSProperties) => (
    <button className={`ltx-flag ${tx[k] ? 'on' : ''}`} title={title} style={style} onClick={() => set({ [k]: tx[k] ? undefined : true })}>{label}</button>
  );
  const size = (k: 's1' | 's2', label: string, b: 'b1' | 'b2', i: 'i1' | 'i2', u: 'u1' | 'u2') => (
    <div className="lk-cell">
      <div className="lk-cell-h"><span>{label}</span><b>{tx[k] ?? 100}%</b></div>
      <div className="row" style={{ gap: 4, alignItems: 'center' }}>
        <input type="range" className="grow" min={50} max={170} step={5} value={tx[k] ?? 100} onChange={e => set({ [k]: +e.target.value === 100 ? undefined : +e.target.value })} onDoubleClick={() => set({ [k]: undefined })} />
        {flag(b, 'B', tr('Negrito', 'Negrita'), { fontWeight: 800 })}
        {flag(i, 'I', tr('Itálico', 'Itálica'), { fontStyle: 'italic' })}
        {flag(u, 'AA', tr('Maiúsculas', 'Mayúsculas'))}
      </div>
    </div>
  );
  const nudge = (dx: number, dy: number) => set({ dx: (tx.dx ?? 0) + dx || undefined, dy: (tx.dy ?? 0) + dy || undefined });
  return (
    <div className="lk">
      <div className="ltx-row">
        <span className="ltx-lab" style={{ width: 'auto' }}>{tr('Fonte', 'Fuente')}</span>
        <div className="grow"><FontPicker value={tx.font ?? 'Montserrat'} onChange={f => set({ font: f === 'Montserrat' ? undefined : f })} /></div>
      </div>
      <div className="lk-grid">
        {size('s2', tr('Nome', 'Nombre'), 'b2', 'i2', 'u2')}
        {size('s1', tr('Linha de cima', 'Línea de arriba'), 'b1', 'i1', 'u1')}
        <div className="lk-cell">
          <div className="lk-cell-h"><span>{tr('Entre linhas', 'Entre líneas')}</span><b>{tx.gap ?? 0}</b></div>
          <input type="range" min={-30} max={40} step={1} value={tx.gap ?? 0} onChange={e => set({ gap: +e.target.value || undefined })} onDoubleClick={() => set({ gap: undefined })} />
        </div>
        <div className="lk-cell">
          <div className="lk-cell-h"><span>{tr('Alinhar', 'Alinear')}</span></div>
          <span className="ltx-seg">
            {(['left', 'center', 'right'] as const).map(a => (
              <button key={a} className={(tx.align ?? 'left') === a ? 'on' : ''} title={a === 'left' ? tr('Esquerda', 'Izquierda') : a === 'center' ? tr('Centro', 'Centro') : tr('Direita', 'Derecha')}
                onClick={() => set({ align: a === 'left' ? undefined : a })}>{a === 'left' ? '⇤' : a === 'center' ? '↔' : '⇥'}</button>
            ))}
          </span>
        </div>
      </div>
      <div className="lk-foot">
        <span className="ltx-lab" style={{ width: 'auto' }}>{tr('Posição', 'Posición')}</span>
        <span className="ltx-pad">
          <button onClick={() => nudge(0, -STEP)} title={tr('Subir', 'Subir')}>▲</button>
          <button onClick={() => nudge(-STEP, 0)} title={tr('Esquerda', 'Izquierda')}>◀</button>
          <button onClick={() => nudge(STEP, 0)} title={tr('Direita', 'Derecha')}>▶</button>
          <button onClick={() => nudge(0, STEP)} title={tr('Descer', 'Bajar')}>▼</button>
        </span>
        <span className="ltx-val" style={{ width: 'auto' }}>{tx.dx ?? 0}, {tx.dy ?? 0}</span>
        <span className="dim" style={{ fontSize: 10.5 }}>{tr('ou arraste na prévia', 'o arrastra en la vista previa')}</span>
        <span className="grow" />
        <button className="btn xs ghost" onClick={() => onChange({})} title={tr('Voltar ao texto do estilo', 'Volver al texto del estilo')}>↺ {tr('Padrão', 'Por defecto')}</button>
      </div>
    </div>
  );
}

/** Arrastrar la vista previa mueve el rótulo (tx.dx / tx.dy en píxeles de 1920). */
export function dragMove(e: React.PointerEvent<HTMLElement>, tx: LtText | undefined, onChange: (tx: LtText) => void) {
  const el = e.currentTarget;
  const k = 1920 / el.getBoundingClientRect().width;
  const x0 = e.clientX, y0 = e.clientY, dx0 = tx?.dx ?? 0, dy0 = tx?.dy ?? 0;
  e.preventDefault();
  const move = (ev: PointerEvent) => {
    const dx = Math.round(dx0 + toPage(ev.clientX - x0) * k), dy = Math.round(dy0 + toPage(ev.clientY - y0) * k);
    onChange({ ...(tx ?? {}), dx: dx || undefined, dy: dy || undefined });
  };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.classList.remove('float-dragging'); };
  document.body.classList.add('float-dragging');
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}
