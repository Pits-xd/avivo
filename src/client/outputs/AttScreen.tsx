import type { Slide } from '../../shared/types';
import { parseAttSlide } from '../../shared/attendance';
import { tr } from '../i18n';
import { useStage } from './Stage1080';
import { useSharedSettings, logoUrlOf } from './useSettings';

/**
 * Asistencia en el telão: diseño propio, fijo, que no usa ningún tema ni fondo (tapa lo que haya atrás).
 * Logo de la iglesia, título, cada grupo con su número (los que quedaron en 0 no salen) y el total.
 */
export function AttScreen({ slide }: { slide: Slide }) {
  const { w: W, h: H } = useStage();
  const projLogo = useSharedSettings().projLogo as string | undefined;
  const logo = logoUrlOf(projLogo && projLogo !== 'avivo' ? projLogo : 'igreja');
  const { title, rows, total } = parseAttSlide(slide.lines);
  const k = Math.min(W / 1920, H / 1080);
  // Con muchos grupos, en dos columnas y letra más chica.
  const cols = rows.length > 6 ? 2 : 1;
  const perCol = Math.ceil(rows.length / cols) || 1;
  const rowH = Math.min(78, 470 / perCol) * k;
  const font = rowH * 0.56;
  const colW = (cols === 2 ? 760 : 900) * k;
  const columns = Array.from({ length: cols }, (_, i) => rows.slice(i * perCol, (i + 1) * perCol));

  return (
    <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 0%, #1f4a73 0%, #10263d 55%, #0a1828 100%)', color: '#fff', fontFamily: 'Montserrat, "Segoe UI", system-ui, sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <img src={logo} alt="" style={{ height: 120 * k, maxWidth: 520 * k, objectFit: 'contain', marginTop: 50 * k, filter: 'drop-shadow(0 6px 18px rgba(0,0,0,.4))' }} />
      <div style={{ fontSize: 64 * k, fontWeight: 700, marginTop: 22 * k, textAlign: 'center', maxWidth: W - 200 * k, lineHeight: 1.1 }}>
        {title || tr('Assistência do culto', 'Asistencia del culto')}
      </div>
      <div style={{ display: 'flex', gap: 90 * k, marginTop: 34 * k, flex: 1, alignItems: 'flex-start' }}>
        {columns.map((col, i) => (
          <div key={i} style={{ width: colW }}>
            {col.map(r => (
              <div key={r.name} style={{ display: 'flex', alignItems: 'center', height: rowH, borderBottom: `${Math.max(1, 2 * k)}px solid rgba(255,255,255,.14)`, fontSize: font }}>
                <span style={{ flex: 1, opacity: 0.92, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</span>
                <span style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', marginLeft: 24 * k }}>{r.n}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 28 * k, background: 'rgba(255,255,255,.1)', border: `${Math.max(1, 2 * k)}px solid rgba(255,255,255,.22)`, borderRadius: 18 * k, padding: `${14 * k}px ${54 * k}px`, marginBottom: 60 * k }}>
        <span style={{ fontSize: 46 * k, fontWeight: 600, opacity: 0.9 }}>{tr('Total', 'Total')}</span>
        <span style={{ fontSize: 120 * k, fontWeight: 800, fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{total}</span>
        <span style={{ fontSize: 46 * k, fontWeight: 600, opacity: 0.9 }}>{tr('pessoas', 'personas')}</span>
      </div>
    </div>
  );
}
