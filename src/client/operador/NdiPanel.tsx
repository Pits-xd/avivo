// Panel de NDI (Ventanas → Salidas NDI…): crear salidas eligiendo el tipo (NdiCustom). Las 4 salidas fijas de antes
// (electron/ndi.ts) ya no se muestran: si estaban prendidas, se pasan a la lista. Solo en la app de escritorio.
import { useCallback, useEffect, useState } from 'react';
import { tr, lang } from '../i18n';
import { NdiCustom } from './NdiCustom';

type Kind = 'proyector' | 'escenario' | 'obs' | 'livestream';
interface Cfg { on: boolean; name: string; width: number; height: number; fps: number; alpha: boolean }
interface St { kind: Kind; on: boolean; name: string; sourceName?: string; connections: number; error?: string }
interface NdiApi {
  ndiGet(): Promise<{ available: { ok: boolean; error?: string }; config: Record<Kind, Cfg>; status: St[] }>;
  ndiSet(kind: Kind, patch: Partial<Cfg>): Promise<{ config: Record<Kind, Cfg>; status: St[] }>;
  ndiStatus(): Promise<St[]>;
}

/** Las 4 salidas fijas viejas pasan a ser salidas creadas (mismo nombre, tamaño y cuadros) y se apagan. */
const MIGRATE: Record<Kind, Record<string, unknown>> = {
  proyector: { content: 'projection', bg: 'same', sound: true },
  escenario: { content: 'stage', bg: 'same' },
  obs: { content: 'text', bg: 'transparent' },
  livestream: { content: 'livestream', bg: 'same', sound: true },
};

export function NdiPanel() {
  const api = (window as unknown as { avivo?: Partial<NdiApi> }).avivo;
  const has = !!api?.ndiGet;
  const [avail, setAvail] = useState<{ ok: boolean; error?: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [moved, setMoved] = useState(0);

  // Ya no hay salidas fijas: si alguna estaba prendida, se apaga y se crea igual entre las salidas NDI (sin cortar
  // por mucho tiempo y sin que dos fuentes tengan el mismo nombre).
  const migrate = useCallback(async () => {
    if (!api?.ndiGet || !api.ndiSet) return;
    const r = await api.ndiGet();
    setAvail(r.available);
    const on = (Object.keys(MIGRATE) as Kind[]).filter(k => r.config[k]?.on);
    if (on.length) {
      for (const k of on) await api.ndiSet(k, { on: false });
      const cur = await fetch('/api/ndi-outputs').then(x => x.json()).catch(() => null);
      const list = [...(cur?.list ?? [])];
      for (const k of on) {
        const c = r.config[k];
        list.push({ id: `m${k}${Date.now().toString(36)}`, name: c.name, width: c.width, height: c.height, fps: c.fps, on: true, area: { x: 0, y: 0, w: 100, h: 100 }, ...MIGRATE[k], ...(k === 'obs' && !c.alpha ? { bg: 'color', bgColor: '#000000' } : {}) });
      }
      await fetch('/api/ndi-outputs', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ list }) }).catch(() => {});
      setMoved(on.length);
    }
    setReady(true);
  }, [api]);
  useEffect(() => { if (has) void migrate().catch(() => setReady(true)); }, [has, migrate]);

  if (!has) {
    return (
      <div className="body ndi">
        <p>{lang === 'es' ? <>Las salidas NDI funcionan en la <b>app de escritorio</b> de Avivo: el navegador no puede mandar señal NDI.</> : <>As saídas NDI funcionam no <b>app de desktop</b> do Avivo: o navegador não consegue enviar sinal NDI.</>}</p>
        <p className="muted">{lang === 'es' ? <>Mientras tanto, en esta computadora puedes capturar la ventana del Proyector con <b>NDI Scan Converter</b> (de las herramientas de NDI).</> : <>Enquanto isso, neste computador você pode capturar a janela do Projetor com o <b>NDI Scan Converter</b> (das ferramentas NDI).</>}</p>
      </div>
    );
  }
  if (!ready) return <div className="body muted">{tr('Carregando NDI…', 'Cargando NDI…')}</div>;

  return (
    <div className="body ndi">
      {avail && !avail.ok && <div className="ndi-err">{avail.error}</div>}
      {moved > 0 && <div className="ndi-desc">{tr(`As ${moved} saídas que estavam ligadas passaram para a lista abaixo, com o mesmo nome.`, `Las ${moved} salidas que estaban prendidas pasaron a la lista de abajo, con el mismo nombre.`)}</div>}
      <NdiCustom />
      <p className="muted">{tr('Cada saída aparece na rede como uma fonte NDI: procure no OBS (fonte NDI), vMix, NDI Studio Monitor ou um ATEM com NDI.', 'Cada salida aparece en la red como una fuente NDI: búscala en OBS (fuente NDI), vMix, NDI Studio Monitor o un ATEM con NDI.')}</p>
      <p className="muted ndi-legal">{tr('NDI® é uma marca registrada da Vizrt NDI AB.', 'NDI® es una marca registrada de Vizrt NDI AB.')}</p>
    </div>
  );
}
