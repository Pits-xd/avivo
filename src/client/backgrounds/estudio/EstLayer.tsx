// Capa encima del fondo del Estudio (debajo de la letra): el logo de la iglesia (el mismo del F8).
import { useProjLogo } from '../../outputs/useSettings';

export function EstLayer({ params }: { params?: Record<string, number | string> }) {
  const layer = String(params?.layer ?? 'none');
  const a = Math.min(1, Math.max(0.05, Number(params?.layerA ?? 0.35) || 0.35));
  const logo = useProjLogo();
  if (layer !== 'logo') return null;
  const box: React.CSSProperties = { position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', opacity: a, mixBlendMode: 'screen' };
  return (
    <div style={box}>
      <img src={logo} alt="" style={{ height: '46%', maxWidth: '60%', objectFit: 'contain', filter: 'grayscale(1) brightness(1.6) drop-shadow(0 0 2vmin rgba(255,255,255,.35))' }} />
    </div>
  );
}
