import { useEffect } from 'react';
import { useLive } from '../ws';
import { Stage1080 } from './Stage1080';
import { LowerThirdLayer } from './LowerThird';

/**
 * Solo el rótulo, con fondo transparente: para una Fuente de navegador en OBS (1920×1080).
 * ?bg=green para croma. No muestra letras, Biblia ni medios: solo el rótulo cuando está al aire.
 */
export function Rotulo() {
  const { state } = useLive('obs');
  const green = new URLSearchParams(location.search).get('bg') === 'green';
  useEffect(() => {
    document.documentElement.style.background = 'transparent';
    document.documentElement.style.colorScheme = 'light';
    document.body.style.background = green ? '#00b140' : 'transparent';
    document.body.style.cursor = 'none';
  }, [green]);
  return (
    <Stage1080 style={{ width: '100vw', height: '100vh' }}>
      <LowerThirdLayer lt={state.lowerThird} />
    </Stage1080>
  );
}
