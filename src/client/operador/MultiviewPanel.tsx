import { useOp } from './ctx';
import { tr } from '../i18n';
import { linksOf } from '../../shared/links';
import { MV_LAYOUTS, multiviewOf, type MvLayout } from '../../shared/multiview';

/** Janelas → Multiview: distribución y qué link va en cada cuadro; abrir como ventana o en el navegador. */
export function MultiviewPanel() {
  const op = useOp();
  const mv = multiviewOf(op.settings);
  const links = linksOf(op.settings).filter(l => !l.off);
  const L = MV_LAYOUTS[mv.layout];
  const save = (p: Partial<typeof mv>) => op.saveSettings({ multiview: { ...mv, ...p } });
  const open = async () => {
    const r = await fetch('/api/desktop/window', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path: '/multiview', title: 'Multiview' }) }).then(x => x.json()).catch(() => null);
    if (!r?.ok) window.open('/multiview', '_blank');
  };
  return (
    <div className="body mv-panel">
      <div className="mv-layouts">
        {(Object.keys(MV_LAYOUTS) as MvLayout[]).map(k => {
          const l = MV_LAYOUTS[k];
          return (
            <button key={k} className={`mv-layout ${mv.layout === k ? 'on' : ''}`} onClick={() => save({ layout: k })} title={l.name}>
              <div style={{ display: 'grid', gridTemplateColumns: l.cols, gridTemplateRows: l.rows, gridTemplateAreas: l.areas, gap: 2, width: 64, height: 36 }}>
                {l.cells.map(a => <i key={a} style={{ gridArea: a }} />)}
              </div>
              <span>{l.name}</span>
            </button>
          );
        })}
      </div>
      <div className="mv-cells" style={{ display: 'grid', gridTemplateColumns: L.cols, gridTemplateRows: L.rows, gridTemplateAreas: L.areas }}>
        {L.cells.map((a, i) => (
          <div key={a} style={{ gridArea: a }} className="mv-cell">
            <span>{i + 1}</span>
            <select className="select xs" value={mv.cells[i] ?? ''} onChange={e => { const cells = [...mv.cells]; cells[i] = e.target.value; save({ cells }); }}>
              <option value="">{tr('Vazio', 'Vacío')}</option>
              {links.map(l => <option key={l.id} value={l.slug}>{l.name}</option>)}
            </select>
          </div>
        ))}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <span className="dim grow" style={{ fontSize: 11.5 }}>{tr('Cada quadro é um link de rede (sem som). Também abre em qualquer navegador da rede: /multiview', 'Cada cuadro es un link de red (sin sonido). También se abre en cualquier navegador de la red: /multiview')}</span>
        <button className="btn primary" onClick={() => void open()}>{tr('Abrir Multiview', 'Abrir Multiview')}</button>
      </div>
    </div>
  );
}
