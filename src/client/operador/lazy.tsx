// Ventanas grandes que se cargan solo al abrirlas: el Operador arranca más rápido (sobre todo en PCs débiles).
// Mismas props que los originales; mientras llega el código no se muestra nada (tarda milisegundos, va en local).
import { lazy, Suspense, type ComponentProps, type ComponentType } from 'react';

function later<T extends ComponentType<any>>(load: () => Promise<T>) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const L = lazy(async () => ({ default: await load() }));
  return (props: ComponentProps<T>) => <Suspense fallback={null}><L {...props} /></Suspense>;
}

export const EstudioFondos = later(() => import('./EstudioFondos').then(m => m.EstudioFondos));
export const ThemeEditor = later(() => import('./ThemeEditor').then(m => m.ThemeEditor));
export const SongEditor = later(() => import('./SongEditor').then(m => m.SongEditor));

// Ventanas del menú (Modals.tsx).
export const MultiviewPanel = later(() => import('./MultiviewPanel').then(m => m.MultiviewPanel));
export const StreamDeckPanel = later(() => import('./StreamDeckPanel').then(m => m.StreamDeckPanel));
export const LowerThirdsPanel = later(() => import('./LowerThirdsPanel').then(m => m.LowerThirdsPanel));
export const LinksPanel = later(() => import('./LinksPanel').then(m => m.LinksPanel));
export const NdiPanel = later(() => import('./NdiPanel').then(m => m.NdiPanel));
export const ToolsPanel = later(() => import('./ToolsPanel').then(m => m.ToolsPanel));
export const MediaPanel = later(() => import('./MediaPanel').then(m => m.MediaPanel));
export const VersionPanel = later(() => import('./VersionPanel').then(m => m.VersionPanel));
export const SalaPanel = later(() => import('../sala/SalaPanel').then(m => m.SalaPanel));
export const EscalarPanel = later(() => import('../escalar/EscalarPanel').then(m => m.EscalarPanel));
export const AnnounceDialog = later(() => import('./Announce').then(m => m.AnnounceDialog));
export const CustomMessageDialog = later(() => import('./CustomMessage').then(m => m.CustomMessageDialog));
export const CountdownDialog = later(() => import('./Countdown').then(m => m.CountdownDialog));

// La prueba de consola sigue a mano aunque el Estudio no se haya abierto: window.avivoEstudio.probar().
const w = window as unknown as { avivoEstudio?: { probar: () => unknown } };
if (!w.avivoEstudio) w.avivoEstudio = { probar: () => import('./EstudioFondos').then(() => w.avivoEstudio!.probar()) };
