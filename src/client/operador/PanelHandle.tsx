// Asa + botón de ocultar para el encabezado de una columna del operador.
// El asa se arrastra a otra columna; con clic abre "Mover a la izquierda / derecha".
import { useEffect, useRef, useState } from 'react';
import { columnActions, useColumns } from './columnsStore';
import { COL_LABEL, visibleOrder, type ColId } from './columns';
import './layout.css';
import { tr } from '../i18n';
import { pageW, toPage } from '../perf';

export const DRAG_TYPE = 'application/x-avivo-col';

export function PanelHandle({ id, canHide = true }: { id: ColId; canHide?: boolean }) {
  const cols = useColumns();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.ph-menu') && !ref.current?.contains(e.target as Node)) setMenu(null); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [menu]);
  const vis = visibleOrder(cols);
  const i = vis.indexOf(id);
  return (
    <span className="ph" ref={ref}>
      <span className="ph-grip" draggable title={tr(`Arraste para mover «${COL_LABEL[id]}» · clique para mais opções`, `Arrastra para mover «${COL_LABEL[id]}» · clic para más opciones`)}
        onDragStart={e => { e.dataTransfer.setData(DRAG_TYPE, id); e.dataTransfer.effectAllowed = 'move'; }}
        onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu(m => (m ? null : { x: toPage(r.right), y: toPage(r.bottom) })); }}>⠿</span>
      {canHide && <span className="ph-x" title={tr(`Ocultar «${COL_LABEL[id]}» (Janelas → Mostrar painéis)`, `Ocultar «${COL_LABEL[id]}» (Ventanas → Mostrar paneles)`)} onClick={() => columnActions.hide(id)}>✕</span>}
      {menu && (
        <div className="ph-menu" style={{ top: menu.y + 2, right: pageW() - menu.x }}>
          <div className={i <= 0 ? 'dis' : ''} onClick={() => { columnActions.shift(id, -1); setMenu(null); }}>◀ {tr('Mover para a esquerda', 'Mover a la izquierda')}</div>
          <div className={i >= vis.length - 1 ? 'dis' : ''} onClick={() => { columnActions.shift(id, 1); setMenu(null); }}>{tr('Mover para a direita', 'Mover a la derecha')} ▶</div>
          {canHide && <div onClick={() => { columnActions.hide(id); setMenu(null); }}>{tr('Ocultar painel', 'Ocultar panel')}</div>}
        </div>
      )}
    </span>
  );
}
