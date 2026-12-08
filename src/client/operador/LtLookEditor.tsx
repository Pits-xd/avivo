// Estilo editable del rótulo (lt.lk + colores) y "Mis estilos": guardar el estilo actual con nombre y aplicarlo a
// cualquier rótulo. Lo mismo sirve para las letras en OBS (PresetBar genérico).
import type { LowerThird, LtLook } from '../../shared/types';
import { tr } from '../i18n';
import { askConfirm, askText } from './dialogs';

const ANIMS: { id: NonNullable<LtLook['anim']>; pt: string; es: string }[] = [
  { id: 'auto', pt: 'Do estilo', es: 'Del estilo' },
  { id: 'fade', pt: 'Aparecer', es: 'Aparecer' },
  { id: 'slide', pt: 'Deslizar', es: 'Deslizar' },
  { id: 'up', pt: 'Subir', es: 'Subir' },
  { id: 'zoom', pt: 'Zoom', es: 'Zoom' },
  { id: 'none', pt: 'Sem', es: 'Sin' },
];

/** Color (cuadro con nombre abajo); la × vuelve al color del estilo. */
export function ColorPick({ label, value, def, onChange }: { label: string; value?: string; def: string; onChange: (c: string | undefined) => void }) {
  return (
    <label className={`lk-sw ${value ? 'set' : ''}`} title={label}>
      <input type="color" value={value || def} onChange={e => onChange(e.target.value)} />
      <span>{label}</span>
      {value && <i onClick={e => { e.preventDefault(); onChange(undefined); }} title={tr('Voltar ao do estilo', 'Volver al del estilo')}>×</i>}
    </label>
  );
}

/** Control en celda: nombre y valor arriba, barra abajo (van en una grilla .lk-grid). Doble clic = valor del estilo. */
export function Slider({ label, value, def, min, max, step = 1, fmt, onChange }: { label: string; value?: number; def: number; min: number; max: number; step?: number; fmt?: (v: number) => string; onChange: (v: number | undefined) => void }) {
  const v = value ?? def;
  return (
    <div className="lk-cell">
      <div className="lk-cell-h"><span>{label}</span><b>{fmt ? fmt(v) : v}</b></div>
      <input type="range" min={min} max={max} step={step} value={v} onChange={e => onChange(+e.target.value === def ? undefined : +e.target.value)} onDoubleClick={() => onChange(undefined)} />
    </div>
  );
}

/** Celda con botones (uno elegido). */
export function Seg<T>({ label, value, options, onChange }: { label: string; value: T; options: { v: T; t: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="lk-cell">
      <div className="lk-cell-h"><span>{label}</span></div>
      <span className="ltx-seg">{options.map(o => <button key={String(o.v)} className={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>{o.t}</button>)}</span>
    </div>
  );
}

export function LtLookEditor({ lt, onChange }: { lt: LowerThird; onChange: (p: Partial<LowerThird>) => void }) {
  const lk: LtLook = lt.lk ?? {};
  const set = (p: Partial<LtLook>) => {
    const next: LtLook = { ...lk, ...p };
    (Object.keys(next) as (keyof LtLook)[]).forEach(k => next[k] === undefined && delete next[k]);
    onChange({ lk: Object.keys(next).length ? next : undefined });
  };
  const inj = lt.style === 'inj' || lt.style === 'inj-azul';
  return (
    <div className="lk">
      <div className="lk-colors">
        <ColorPick label={tr('Destaque', 'Acento')} value={lt.c1} def={lt.style === 'inj-azul' ? '#0a6fd6' : '#f26a1b'} onChange={c => onChange({ c1: c })} />
        <ColorPick label={tr('Fundo', 'Fondo')} value={lt.c2} def="#0b1f4a" onChange={c => onChange({ c2: c })} />
        <ColorPick label={tr('Caixa', 'Caja')} value={lk.c3} def="#ffffff" onChange={c => set({ c3: c })} />
        <ColorPick label={tr('Nome', 'Nombre')} value={lk.t2} def="#ffffff" onChange={c => set({ t2: c })} />
        <ColorPick label={tr('Linha', 'Línea')} value={lk.t1} def="#ffffff" onChange={c => set({ t1: c })} />
      </div>
      <div className="lk-grid">
        <Slider label={tr('Fundo', 'Fondo')} value={lk.op} def={1} min={0} max={1} step={0.05} fmt={v => `${Math.round(v * 100)}%`} onChange={v => set({ op: v })} />
        <Slider label={tr('Tamanho', 'Tamaño')} value={lk.scale} def={100} min={50} max={160} step={5} fmt={v => `${v}%`} onChange={v => set({ scale: v })} />
        <Slider label={tr('Cantos', 'Esquinas')} value={lk.r} def={-1} min={-1} max={60} fmt={v => (v < 0 ? tr('estilo', 'estilo') : `${v}px`)} onChange={v => set({ r: v === undefined || v < 0 ? undefined : v })} />
        <Slider label={tr('Letras do nome', 'Letras del nombre')} value={lk.ls} def={0} min={-6} max={30} fmt={v => (v > 0 ? `+${v}` : String(v))} onChange={v => set({ ls: v })} />
        {inj && <Slider label={tr('Inclinação', 'Inclinación')} value={lk.skew} def={14} min={0} max={30} fmt={v => `${v}°`} onChange={v => set({ skew: v })} />}
        <Seg label={tr('Sombra do texto', 'Sombra del texto')} value={lk.ts} onChange={v => set({ ts: v })}
          options={[{ v: undefined, t: tr('Estilo', 'Estilo') }, { v: 0, t: tr('Sem', 'Sin') }, { v: 1, t: tr('Normal', 'Normal') }, { v: 2, t: tr('Forte', 'Fuerte') }]} />
        <div className="lk-cell">
          <div className="lk-cell-h"><span>{tr('Entrada', 'Entrada')}</span></div>
          <select className="select xs" value={lk.anim ?? 'auto'} onChange={e => set({ anim: e.target.value === 'auto' ? undefined : e.target.value as LtLook['anim'] })}>
            {ANIMS.map(a => <option key={a.id} value={a.id}>{tr(a.pt, a.es)}</option>)}
          </select>
        </div>
        <Seg label={tr('Velocidade', 'Velocidad')} value={lk.spd ?? 1} onChange={v => set({ spd: v === 1 ? undefined : v })}
          options={[{ v: 0.6, t: tr('Lenta', 'Lenta') }, { v: 1, t: tr('Normal', 'Normal') }, { v: 1.7, t: tr('Rápida', 'Rápida') }]} />
      </div>
      <div className="lk-foot">
        <label className="lk-chk"><input type="checkbox" checked={lk.sh !== false} onChange={e => set({ sh: e.target.checked ? undefined : false })} />{tr('Sombra da caixa', 'Sombra de la caja')}</label>
        <label className="lk-chk"><input type="checkbox" checked={lk.acc !== false} onChange={e => set({ acc: e.target.checked ? undefined : false })} />{tr('Linhas de destaque', 'Líneas de acento')}</label>
        <span className="grow" />
        <button className="btn xs ghost" onClick={() => onChange({ lk: undefined, c1: undefined, c2: undefined })} title={tr('Voltar ao aspecto do estilo', 'Volver al aspecto del estilo')}>↺ {tr('Padrão', 'Por defecto')}</button>
      </div>
    </div>
  );
}

/** "Meus estilos": chips con los estilos guardados (clic = aplicar) y botón para guardar el actual. */
export function PresetBar<T extends { id: string; name: string }>({ list, current, onApply, onSave, onRemove }: {
  list: T[]; current?: string; onApply: (p: T) => void; onSave: (name: string) => void; onRemove: (p: T) => void;
}) {
  const save = async () => {
    const name = (await askText(tr('Nome do estilo', 'Nombre del estilo'), '', { ok: tr('Salvar', 'Guardar') }))?.trim();
    if (name) onSave(name);
  };
  return (
    <div className="lk-presets">
      <b>{tr('Meus estilos', 'Mis estilos')}</b>
      {list.map(p => (
        <span key={p.id} className={`lk-preset ${current === p.id ? 'on' : ''}`} onClick={() => onApply(p)} title={tr('Aplicar', 'Aplicar')}>
          {p.name}
          <i onClick={async e => { e.stopPropagation(); if (await askConfirm(tr(`Apagar o estilo "${p.name}"?`, `¿Borrar el estilo "${p.name}"?`), { danger: true })) onRemove(p); }}>×</i>
        </span>
      ))}
      {!list.length && <span className="dim" style={{ fontSize: 11 }}>{tr('Ajuste e salve para usar de novo', 'Ajusta y guarda para usarlo otra vez')}</span>}
      <button className="btn xs" onClick={() => void save()}>+ {tr('Salvar estilo atual', 'Guardar estilo actual')}</button>
    </div>
  );
}

export const newPresetId = () => Math.random().toString(36).slice(2, 10);
