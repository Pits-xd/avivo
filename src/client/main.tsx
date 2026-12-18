import type React from 'react';
import { createRoot } from 'react-dom/client';
import './theme.css';
import { tr } from './i18n';
import { APP_NAME } from '../shared/brand';

// En la versión web la app vive en una carpeta (BASE_URL = "/area/avivo/"); en escritorio es "/".
const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
const path = location.pathname.slice(location.pathname.startsWith(base) ? base.length : 0).replace(/\/+$/, '') || '/';

type Loader = () => Promise<() => React.JSX.Element>;
// Cada pantalla carga solo su código: el proyector, las salidas NDI y el celular no bajan ni procesan el operador
// entero (menos memoria y arranque más rápido en computadores débiles, que abren varias ventanas a la vez).
const routes: Record<string, [Loader, string]> = {
  '/proyector': [() => import('./outputs/Projector').then(m => m.Projector), tr('Projetor', 'Proyector')],
  '/obs': [() => import('./outputs/Obs').then(m => m.Obs), 'OBS'],
  '/letras': [() => import('./outputs/Obs').then(m => m.Letras), tr('Letras', 'Letras')],
  '/livestream': [() => import('./outputs/Projector').then(m => m.Transmission), 'Live stream'],
  '/escenario': [() => import('./outputs/StageView').then(m => m.StageView), tr('Palco', 'Escenario')],
  // Control remoto por la red local: la misma pantalla que el control por internet (pestañas), hablando con este Avivo.
  '/remoto': [() => import('./sala/SalaRemote').then(m => m.SalaRemote), tr('Controle remoto', 'Control remoto')],
  '/rotulo': [() => import('./outputs/Rotulo').then(m => m.Rotulo), tr('Rótulo', 'Rótulo')],
  '/multiview': [() => import('./outputs/Multiview').then(m => m.Multiview), 'Multiview'],
  '/sala': [() => import('./sala/SalaRemote').then(m => m.SalaRemote), tr('Controle pela internet', 'Control por internet')],
  // Quien cuenta la asistencia: solo esta pantalla, con el código del día (sin el PIN del control remoto).
  '/contagem': [() => import('./contagem/Contagem').then(m => m.Contagem), tr('Contagem', 'Conteo')],
};
// Links de salida por la red: /l/<slug> (proyección, solo texto, solo imágenes, solo videos…).
const linkSlug = path.startsWith('/l/') ? decodeURIComponent(path.slice(3)) : null;
// Salidas NDI armadas en el editor: /ndi/<id>.
const ndiId = path.startsWith('/ndi/') ? decodeURIComponent(path.slice(5)) : null;
const [load, name]: [Loader, string] = ndiId
  ? [() => import('./outputs/NdiOutView').then(m => () => <m.NdiOutView id={ndiId} />), 'NDI']
  : linkSlug
  ? [() => import('./outputs/LinkView').then(m => () => <m.LinkView slug={linkSlug} />), 'Link']
  : routes[path] ?? [() => import('./operador/Operator').then(m => m.Operator), tr('Operador', 'Operador')];
document.title = `${name} · ${APP_NAME}`;
load().then(View => createRoot(document.getElementById('root')!).render(<View />));

// Diagnóstico de la Lectura por voz desde la consola (src/client/voice/diag.ts); se carga solo si se usa.
(window as any).avivoVoz = {
  probar: (...a: Parameters<typeof import('./voice/diag').probar>) => import('./voice/diag').then(m => m.probar(...a)),
  predica: (...a: Parameters<typeof import('./voice/diag').predica>) => import('./voice/diag').then(m => m.predica(...a)),
  /** El próximo arranque de la voz escucha este archivo en vez del micrófono (null = micrófono). */
  simular: (url: string | null) => { (window as any).__avivoAudioUrl = url ?? undefined; },
};
