import { useEffect, useState } from 'react';
import { tr } from '../i18n';
import { useSharedSettings } from './useSettings';
import { linksOf } from '../../shared/links';
import { MV_LAYOUTS, multiviewOf } from '../../shared/multiview';

/**
 * Multiview: varias salidas a la vez en una sola pantalla (para la cabina o un monitor de control).
 * Cada cuadro es un link de red, sin sonido. La distribución y los cuadros se eligen en Janelas → Multiview.
 */
export function Multiview() {
  const settings = useSharedSettings();
  const mv = multiviewOf(settings);
  const links = linksOf(settings);
  const L = MV_LAYOUTS[mv.layout];
  const [now, setNow] = useState(Date.now());
  useEffect(() => { document.body.style.background = '#000'; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);
  return (
    <div style={{ position: 'fixed', inset: 0, display: 'grid', gap: 4, padding: 4, background: '#05070b', gridTemplateColumns: L.cols, gridTemplateRows: L.rows, gridTemplateAreas: L.areas }}>
      {L.cells.map((area, i) => {
        const slug = mv.cells[i];
        const link = links.find(l => l.slug === slug);
        return (
          <div key={i} style={{ gridArea: area, position: 'relative', background: '#000', border: '1px solid #1c2230', borderRadius: 4, overflow: 'hidden' }}>
            {link
              ? <iframe title={link.name} src={`${import.meta.env.BASE_URL}l/${encodeURIComponent(link.slug)}?mute=1`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
              : <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#3b4252', font: '600 14px Montserrat, sans-serif' }}>{tr('Vazio', 'Vacío')}</div>}
            <span style={{ position: 'absolute', left: 6, top: 6, background: 'rgba(0,0,0,.7)', color: '#cbd5e1', font: '700 12px Montserrat, sans-serif', padding: '2px 8px', borderRadius: 999, letterSpacing: '.04em' }}>{link?.name ?? '—'}</span>
          </div>
        );
      })}
      <span style={{ position: 'fixed', right: 10, bottom: 8, color: '#64748b', font: '700 13px Montserrat, sans-serif', fontVariantNumeric: 'tabular-nums' }}>{new Date(now).toLocaleTimeString()}</span>
    </div>
  );
}
