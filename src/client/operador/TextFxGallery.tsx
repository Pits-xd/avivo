// Galería de los estilos animados de la letra: cada tarjeta es una vista previa en vivo con el tema elegido.
import { useMemo, useState } from 'react';
import { Screen } from '../outputs/Screen';
import { Stage1080 } from '../outputs/Stage1080';
import { initialState } from '../../shared/live';
import { DEFAULT_FX, type Theme, type ThemeFx } from '../../shared/theme';
import type { LiveItem, LiveState } from '../../shared/types';
import { TEXT_FX, FX_FAMILIES, type FxFamily } from '../outputs/textfx/catalog';
import { tr } from '../i18n';

const SAMPLE: LiveItem = { kind: 'song', title: 'Avivo', slides: [{ label: 'Coro', lines: ['Grandes coisas fez o Senhor', 'por isso estamos alegres'] }] };

export function TextFxGallery({ theme, onPick }: { theme: Theme; onPick: (fx: ThemeFx | undefined) => void }) {
  const [fam, setFam] = useState<FxFamily | 'todos'>('todos');
  const cur = theme.text.fx;
  const base: LiveState = useMemo(() => ({ ...initialState(), item: SAMPLE, index: 0, background: { type: 'color', value: '#0b1020' } }), []); // color liso: 43 fondos animados a la vez serían demasiados
  const list = TEXT_FX.filter(d => fam === 'todos' || d.family === fam);
  return (
    <div className="tfx-gal">
      <div className="gen-chips">
        <button className={`gen-chip ${fam === 'todos' ? 'on' : ''}`} onClick={() => setFam('todos')}>{tr('Todos', 'Todos')} <i>{TEXT_FX.length}</i></button>
        {FX_FAMILIES.map(f => <button key={f.id} className={`gen-chip ${fam === f.id ? 'on' : ''}`} onClick={() => setFam(f.id)}>{f.label} <i>{TEXT_FX.filter(d => d.family === f.id).length}</i></button>)}
        <span style={{ flex: 1 }} />
        <button className={`gen-chip ${!cur ? 'on' : ''}`} onClick={() => onPick(undefined)}>{tr('Sem estilo', 'Sin estilo')}</button>
      </div>
      <div className="tfx-grid">
        {list.map(d => {
          const fx: ThemeFx = { ...DEFAULT_FX, ...(cur ?? {}), id: d.id };
          const t: Theme = { ...theme, text: { ...theme.text, fx } };
          return (
            <button key={d.id} className={`tfx-card ${cur?.id === d.id ? 'on' : ''}`} onClick={() => onPick(fx)} title={d.name}>
              <Stage1080 className="tfx-prev"><Screen state={base} opts={{ theme: t, bgRes: 160, showMessage: false }} /></Stage1080>
              <span>{d.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
