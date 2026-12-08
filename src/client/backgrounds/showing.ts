import { isNdiPage } from '../perf';

/**
 * ¿Se ve este canvas? Pestaña o ventana oculta, o fuera de la vista (panel escondido, lista desplazada) = no.
 * Los fondos animados no dibujan mientras no se ven; `onShow` avisa cuando vuelve a verse para seguir.
 * Las salidas NDI siempre "se ven": Electron captura la página aunque no esté en pantalla.
 */
export function watchShowing(canvas: HTMLCanvasElement, onShow: () => void): { showing: () => boolean; stop: () => void } {
  if (isNdiPage()) return { showing: () => true, stop: () => {} };
  let inView = true;
  const showing = () => inView && document.visibilityState !== 'hidden';
  const check = () => { if (showing()) onShow(); };
  const io = typeof IntersectionObserver === 'undefined' ? null
    : new IntersectionObserver(es => { inView = es[es.length - 1].isIntersecting; check(); });
  io?.observe(canvas);
  document.addEventListener('visibilitychange', check);
  return { showing, stop: () => { io?.disconnect(); document.removeEventListener('visibilitychange', check); } };
}
