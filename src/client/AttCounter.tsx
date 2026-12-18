import { attTotal, MAX_COUNT, type AttCount } from '../shared/attendance';
import { tr } from './i18n';
import './att.css';

/** Filas de la asistencia: − número + por grupo y el total. Lo usan el celular de quien cuenta y el operador. */
export function AttCounter({ count, onSet, big }: { count: AttCount; onSet: (id: string, n: number) => void; big?: boolean }) {
  return (
    <div className={`att-rows${big ? ' big' : ''}`}>
      {count.groups.map(g => (
        <div key={g.id} className="att-row">
          <span className="att-name">{g.name}</span>
          <button type="button" className="att-step" aria-label={`${tr('Menos', 'Menos')} ${g.name}`} onClick={() => onSet(g.id, g.n - 1)} disabled={g.n <= 0}>−</button>
          <input className="att-n" inputMode="numeric" value={g.n} aria-label={g.name}
            onFocus={e => e.currentTarget.select()}
            onChange={e => { const v = e.currentTarget.value.replace(/\D/g, ''); onSet(g.id, v ? Math.min(MAX_COUNT, Number(v)) : 0); }} />
          <button type="button" className="att-step plus" aria-label={`${tr('Mais', 'Más')} ${g.name}`} onClick={() => onSet(g.id, g.n + 1)}>+</button>
        </div>
      ))}
      {!!count.named && (
        <div className="att-row total" title={tr('Marcados por nome na lista da Secretaria', 'Marcados por nombre en la lista de la Secretaría')}>
          <span className="att-name dim">{tr('Com nome na lista', 'Con nombre en la lista')}</span>
          <span>{count.named}</span>
        </div>
      )}
      <div className="att-row total">
        <span className="att-name">{tr('Total', 'Total')}</span>
        <span className="att-total">{attTotal(count)}</span>
      </div>
    </div>
  );
}
