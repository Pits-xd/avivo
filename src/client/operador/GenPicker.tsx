import { GenColors } from './GenColors';
import { randomizeGen } from '../backgrounds/randomize';
import { useState } from 'react';
import { tr } from '../i18n';
import { GENERATORS, GEN_CATEGORIES, defaultsFor, findGenerator, type GenCategory, type GenValues } from '../backgrounds/generators';
import '../backgrounds/generators.css';
import { AUDIO_TARGET_LABELS } from '../backgrounds/clasicos';
import type { Background as Bg } from '../../shared/types';
import { LevelMeter } from './MediaPanel';
import { EstudioFondos } from './lazy';
import { ESTUDIO_COUNT } from '../backgrounds/generators';

/** Ajustes del generador elegido (velocidad, densidad, colores…). Cada cambio se aplica al instante. */
export function GenParams({ value, onChange }: { value: Bg; onChange: (bg: Bg) => void }) {
  if (value.type !== 'generated') return null;
  const g = findGenerator(value.value);
  if (g.estudio) return <EstudioParams value={value} onChange={onChange} />;
  const vals: GenValues = { ...defaultsFor(g), ...(value.params ?? {}) };
  const set = (k: string, v: number | string) => onChange({ ...value, params: { ...vals, [k]: v } });
  const own = g.params.filter(p => !['speed', 'scale', 'intensity', 'dim'].includes(p.key));
  const target = Number(vals.audioTarget ?? 0);
  return (
    <div className="genparams">
      {g.description && <div className="gen-desc">{g.description}</div>}
      {g.params.map(p => (
        <label key={p.key} className="te-row">
          <span title={p.label}>{p.label}</span>
          <input type="range" min={p.min} max={p.max} step={p.step} value={Number(vals[p.key] ?? p.default)} onChange={e => set(p.key, +e.target.value)} />
        </label>
      ))}
      {g.shader && (
        <label className="te-row">
          <span>{tr('Áudio-reativo', 'Audio-reactivo')}</span>
          <select value={target} onChange={e => set('audioTarget', +e.target.value)}>
            {AUDIO_TARGET_LABELS.map((lab, n) => (n < 4 || own[n - 4]) ? <option key={n} value={n}>{n >= 4 ? `${lab}: ${own[n - 4].label}` : lab}</option> : null)}
          </select>
        </label>
      )}
      {g.shader && target > 0 && (
        <label className="te-row">
          <span>{tr('Efeito', 'Efecto')}</span>
          <input type="range" min={0} max={1} step={0.05} value={Number(vals.audioAmount ?? 0.5)} onChange={e => set('audioAmount', +e.target.value)} />
          <LevelMeter />
        </label>
      )}
      <div className="genparams-colors">
        <GenColors g={g} vals={vals} set={set} remove3={() => { const { c3: _d, ...rest } = vals; onChange({ ...value, params: rest }); }} />
        <span style={{ flex: 1 }} />
        <button className="te-mini" onClick={() => onChange({ ...value, params: defaultsFor(g) })}>{tr('Original', 'Original')}</button>
      </div>
      <div className="gen-dice">
        <button className="btn sm gold" title={tr('Tudo ao acaso: movimento e cores', 'Todo al azar: movimiento y colores')} onClick={() => onChange({ ...value, params: randomizeGen(g, vals, 'all') })}>🎲 {tr('Aleatório', 'Aleatorio')}</button>
        <button className="btn sm" title={tr('Velocidade, escala, intensidade… ao acaso', 'Velocidad, escala, intensidad… al azar')} onClick={() => onChange({ ...value, params: randomizeGen(g, vals, 'motion') })}>{tr('Movimento', 'Movimiento')}</button>
        <button className="btn sm" title={tr('Cores ao acaso que combinam', 'Colores al azar que combinan')} onClick={() => onChange({ ...value, params: randomizeGen(g, vals, 'colors') })}>{tr('Cores', 'Colores')}</button>
      </div>
    </div>
  );
}

/** Botón grande que abre el Estudio de fondos (arriba de cada galería de fondos). */
export function EstudioButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="est-open" onClick={onClick}>
      {tr('Estúdio de fundos', 'Estudio de fondos')}
      <small>{tr(`${ESTUDIO_COUNT + GENERATORS.length} fundos animados, acabamentos e cores`, `${ESTUDIO_COUNT + GENERATORS.length} fondos animados, acabados y colores`)}</small>
    </button>
  );
}

/** Ajustes rápidos de un fondo del Estudio, con el botón para abrirlo completo. */
function EstudioParams({ value, onChange }: { value: Bg; onChange: (bg: Bg) => void }) {
  const [open, setOpen] = useState(false);
  const g = findGenerator(value.value);
  const vals: GenValues = { ...defaultsFor(g), ...(value.params ?? {}) };
  const set = (k: string, v: number | string) => onChange({ ...value, params: { ...vals, [k]: v } });
  return (
    <div className="genparams">
      <button className="est-open" onClick={() => setOpen(true)}>{tr('Editar no Estúdio', 'Editar en el Estudio')} <small>{g.name}</small></button>
      {open && <EstudioFondos value={value} applyLabel={tr('Aplicar', 'Aplicar')} onApply={onChange} onClose={() => setOpen(false)} />}
      {g.params.map(p => (
        <label key={p.key} className="te-row">
          <span title={p.label}>{p.label}</span>
          <input type="range" min={p.min} max={p.max} step={p.step} value={Number(vals[p.key] ?? p.default)} onChange={e => set(p.key, +e.target.value)} />
        </label>
      ))}
    </div>
  );
}