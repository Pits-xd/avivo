import { useCallback, useEffect, useMemo, useState } from 'react';
import type { LiveState } from '../../shared/types';
import { linksOf, linkState, type LinkCustom, type OutputLink } from '../../shared/links';
import type { Theme } from '../../shared/theme';
import { useLive } from '../ws';
import { tr } from '../i18n';
import { ProjectorView } from './Projector';
import { Stage1080 } from './Stage1080';
import { Screen } from './Screen';
import { useDisplaySettings } from './useSettings';
import { audioGate } from './MediaVideo';
import { StageView } from './StageView';

/** Lee el link por su dirección (/l/<slug>); si lo editan en el operador, se actualiza solo. */
function useLink(slug: string): OutputLink | null | undefined {
  const [link, setLink] = useState<OutputLink | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/settings').then(r => r.json()).then(s => {
      if (!alive) return;
      const l = linksOf(s).find(x => x.slug === slug) ?? null;
      const th = l?.themeId ? ((s.themes ?? []) as Theme[]).find(t => t.id === l.themeId) ?? null : null;
      const withTh = l ? { ...l, _theme: th } as OutputLink : l;
      setLink(prev => (JSON.stringify(prev) === JSON.stringify(withTh) ? prev : withTh));
    }).catch(() => {});
    load();
    const i = setInterval(load, 5000);
    return () => { alive = false; clearInterval(i); };
  }, [slug]);
  return link;
}

/** Filtros y tema del link (el tema viene ya resuelto en _theme). */
function customOf(l: OutputLink): LinkCustom | undefined {
  const th = (l as OutputLink & { _theme?: Theme | null })._theme ?? null;
  if (!l.show && !th) return undefined;
  return { show: l.show, theme: th, bg: l.bg };
}

/** "Toca para activar el sonido": el navegador de una TV o celular no deja sonar hasta que alguien toca. */
function SoundHint() {
  const [blocked, setBlocked] = useState(audioGate.blocked);
  useEffect(() => {
    const h = () => setBlocked(audioGate.blocked);
    window.addEventListener('avivo:audio', h);
    return () => window.removeEventListener('avivo:audio', h);
  }, []);
  if (!blocked) return null;
  return (
    <div style={{ position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 50, background: 'rgba(0,0,0,.75)', color: '#fff', border: '1px solid rgba(255,255,255,.3)', borderRadius: 6, padding: '8px 14px', font: '14px system-ui', cursor: 'pointer' }}>
      {tr('Toque na tela para ativar o som', 'Toca la pantalla para activar el sonido')}
    </div>
  );
}

function TextLink({ link }: { link: OutputLink }) {
  const { state } = useLive('link');
  const textStyle = useDisplaySettings();
  const shown = useMemo(() => linkState('text', state, !!link.stream, customOf(link)), [state, link]);
  const bg = link.bg ?? 'black';
  useEffect(() => {
    document.documentElement.style.background = bg === 'black' ? '#000' : 'transparent';
    document.body.style.background = bg === 'green' ? '#00b140' : bg === 'black' ? '#000' : 'transparent';
    document.body.style.cursor = 'none';
  }, [bg]);
  return (
    <Stage1080 aspect="fit" style={{ width: '100vw', height: '100vh', background: bg === 'green' ? '#00b140' : bg === 'black' ? '#000' : 'transparent' }}>
      <Screen state={shown} opts={{ variant: 'obs', obsBg: bg === 'green' ? 'green' : 'transparent', obsLayout: link.layout ?? 'center', textStyle }} />
    </Stage1080>
  );
}

/** Un link de salida por la red: proyección completa, solo texto, solo imágenes o solo videos. */
export function LinkView({ slug }: { slug: string }) {
  const link = useLink(slug);
  // ?mute=1: dentro del Multiview (o donde no deba sonar).
  const muted = new URLSearchParams(location.search).get('mute') === '1';
  const kind = link?.kind ?? 'projection';
  const stream = !!link?.stream;
  const custom = useMemo(() => (link ? customOf(link) : undefined), [link]);
  const filter = useCallback((s: LiveState) => linkState(kind, s, stream, custom), [kind, stream, custom]);
  useEffect(() => { if (link) document.title = `${link.name} · Avivo`; }, [link]);
  if (link === undefined) return null;
  if (link === null || link.off) {
    return <div style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', background: '#000', color: '#777', font: '16px system-ui' }}>{tr('Este link não existe ou está desativado.', 'Este link no existe o está desactivado.')}</div>;
  }
  if (link.kind === 'text') return <TextLink link={link} />;
  // Palco: la misma pantalla del escenario (slide actual, el siguiente, reloj y notas para quien está adelante).
  if (link.kind === 'stage') return <StageView />;
  return (
    <>
      <ProjectorView role="link" filter={filter} sound={!!link.sound && !muted} />
      {link.sound && !muted && <SoundHint />}
    </>
  );
}
