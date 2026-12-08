// Aviso de versión nueva (versión web). El service worker (web/sw.ts) responde con la versión publicada;
// si no es la de esta pantalla, hay una versión nueva lista y basta recargar.
import { useEffect, useState } from 'react';
import { APP_VERSION } from './version';

export const IS_WEB = import.meta.env.MODE === 'web';

const sw = () => ('serviceWorker' in navigator ? navigator.serviceWorker : null);
const ask = () => sw()?.controller?.postMessage({ type: 'avivo-version' });

/** Versión nueva disponible (texto) o null. Solo en la versión web; en escritorio siempre null. */
export function useNewVersion(): string | null {
  const [next, setNext] = useState<string | null>(null);
  useEffect(() => {
    const c = IS_WEB ? sw() : null;
    if (!c) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'avivo-version' && typeof e.data.version === 'string' && e.data.version !== 'dev') setNext(e.data.version !== APP_VERSION ? e.data.version : null);
    };
    const onCtl = () => ask(); // un service worker nuevo tomó el control
    c.addEventListener('message', onMsg);
    c.addEventListener('controllerchange', onCtl);
    ask();
    const timer = setInterval(() => { c.getRegistration().then(r => r?.update()).catch(() => {}); }, 30 * 60_000);
    return () => { c.removeEventListener('message', onMsg); c.removeEventListener('controllerchange', onCtl); clearInterval(timer); };
  }, []);
  return next;
}

/** Botón "Buscar actualización". Devuelve la versión nueva si ya hay una, o null si estás al día. */
export async function checkForUpdate(): Promise<{ found: string | null; downloading: boolean }> {
  const c = sw();
  if (!IS_WEB || !c) return { found: null, downloading: false };
  const reg = await c.getRegistration();
  if (!reg) return { found: null, downloading: false };
  await reg.update();
  if (reg.installing || reg.waiting) return { found: null, downloading: true }; // al activarse, useNewVersion avisa
  return new Promise(res => {
    const t = setTimeout(() => { c.removeEventListener('message', on); res({ found: null, downloading: false }); }, 1500);
    const on = (e: MessageEvent) => {
      if (e.data?.type !== 'avivo-version') return;
      clearTimeout(t); c.removeEventListener('message', on);
      res({ found: e.data.version !== APP_VERSION && e.data.version !== 'dev' ? e.data.version : null, downloading: false });
    };
    c.addEventListener('message', on);
    ask();
  });
}

export const reloadApp = () => location.reload();
