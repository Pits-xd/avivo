import { useEffect, useRef, useState } from 'react';
import { useOp } from './ctx';
import { tr } from '../i18n';
import { linksOf, LINK_SHOWS, type LinkShow } from '../../shared/links';
import { AREA_PRESETS, areaPresetOf, newNdiOfKind, NDI_KINDS, parseNdiOutput, uniqueNames, type NdiBg, type NdiContent, type NdiOutput } from '../../shared/ndiOutput';
import type { ObsLyricsPreset } from '../../shared/types';
import { askConfirm } from './dialogs';
import { openMenu } from './ContextMenu';
import { moreItems } from './menus';

interface St { id: string; on: boolean; sourceName?: string; connections: number; error?: string; audio?: 'ok' | 'idle' | 'error' | 'nopreload'; audioError?: string }
const RES: [string, number, number][] = [['1920×1080', 1920, 1080], ['1280×720', 1280, 720], ['3840×2160 (4K)', 3840, 2160], ['1080×1920 (vertical)', 1080, 1920]];
/** Nombre y para qué sirve cada tipo (los 6 que se pueden crear, más los viejos que ya no se ofrecen). */
const KIND: Record<NdiContent, [() => string, () => string]> = {
  lowerthird: [() => tr('Rótulo', 'Rótulo'), () => tr('Só o rótulo (nome e cargo), fundo transparente.', 'Solo el rótulo (nombre y cargo), fondo transparente.')],
  text: [() => tr('Letras', 'Letras'), () => tr('Só as letras e a Bíblia, fundo transparente.', 'Solo las letras y la Biblia, fondo transparente.')],
  textlt: [() => tr('Rótulo + letras', 'Rótulo + letras'), () => tr('Os dois na faixa de baixo: rótulo de um lado e letra do outro.', 'Los dos en la franja de abajo: rótulo a un lado y letra al otro.')],
  livestream: [() => tr('Transmissão', 'Transmisión'), () => tr('Tudo da transmissão: fundo, letras, rótulo, fotos e vídeos.', 'Todo lo de la transmisión: fondo, letras, rótulo, fotos y videos.')],
  stage: [() => tr('Palco', 'Palco'), () => tr('O monitor dos músicos: letra atual e a próxima.', 'El monitor de los músicos: letra actual y siguiente.')],
  projection: [() => tr('Projetor', 'Proyector'), () => tr('O mesmo do telão: fundo, texto, fotos e vídeos.', 'Lo mismo que el telão: fondo, texto, fotos y videos.')],
  media: [() => tr('Só vídeos e imagens', 'Solo videos e imágenes'), () => ''],
  link: [() => tr('Um link de rede', 'Un link de red'), () => ''],
};
const BG: [NdiBg, () => string][] = [
  ['same', () => tr('Igual à projeção', 'Igual que la proyección')],
  ['transparent', () => tr('Transparente (alfa)', 'Transparente (alfa)')],
  ['color', () => tr('Uma cor', 'Un color')],
  ['theme', () => tr('Fundo do tema', 'Fondo del tema')],
];
const AREA_LABEL: Record<string, () => string> = {
  full: () => tr('Tela inteira', 'Pantalla completa'), lower: () => tr('Terço inferior', 'Tercio inferior'), 'bottom-half': () => tr('Metade de baixo', 'Mitad de abajo'),
  top: () => tr('Faixa de cima', 'Franja de arriba'), center: () => tr('Centro', 'Centro'), custom: () => tr('Personalizada', 'Personalizada'),
};
const SHOW_LABEL: Record<LinkShow, () => string> = {
  song: () => tr('Letras', 'Letras'), bible: () => tr('Bíblia', 'Biblia'), text: () => tr('Textos', 'Textos'),
  image: () => tr('Imagens', 'Imágenes'), video: () => tr('Vídeos', 'Videos'), announcement: () => tr('Avisos', 'Avisos'), alert: () => tr('Alertas', 'Alertas'),
};

/** Editor de una salida NDI: todo a gusto, con vista previa en vivo. */
function NdiEditor({ o, onChange }: { o: NdiOutput; onChange: (p: Partial<NdiOutput>) => void }) {
  const op = useOp();
  const links = linksOf(op.settings).filter(l => !l.off);
  const themes = (op.settings.themes ?? []) as { id: string; name: string }[];
  const lyPresets: ObsLyricsPreset[] = op.settings.obsLyricsPresets ?? [];
  const res = RES.find(r => r[1] === o.width && r[2] === o.height)?.[0] ?? 'custom';
  const preset = areaPresetOf(o.area);
  // Vista previa: la misma página que va por NDI, con la configuración que se está editando.
  const [src, setSrc] = useState('');
  useEffect(() => { const t = setTimeout(() => setSrc(`/ndi/${encodeURIComponent(o.id)}?cfg=${encodeURIComponent(JSON.stringify(o))}`), 250); return () => clearTimeout(t); }, [o]);
  const setArea = (k: 'x' | 'y' | 'w' | 'h', v: number) => onChange({ area: { ...o.area, [k]: v } });
  return (
    <div className="ndie">
      <div className="ndie-prev" style={{ aspectRatio: `${o.width} / ${o.height}` }}>
        {src && <iframe title="prévia" src={src} />}
        {(o.content === 'projection' || o.content === 'livestream' || o.content === 'media' || (o.content === 'text' && !!o.themeId)) && <i className="ndie-area" style={{ left: `${o.area.x}%`, top: `${o.area.y}%`, width: `${o.area.w}%`, height: `${o.area.h}%` }} />}
      </div>
      <div className="ndie-form">
        <label>{tr('Tipo', 'Tipo')}
          <select className="select" value={o.content} onChange={e => onChange({ content: e.target.value as NdiContent })}>
            {[...NDI_KINDS, ...(NDI_KINDS.includes(o.content) ? [] : [o.content])].map(v => <option key={v} value={v}>{KIND[v][0]()}</option>)}
          </select>
        </label>
        {o.content === 'link' && (
          <label>{tr('Link', 'Link')}
            <select className="select" value={o.slug} onChange={e => onChange({ slug: e.target.value })}>{links.map(l => <option key={l.id} value={l.slug}>{l.name}</option>)}</select>
          </label>
        )}
        <label className="ndi-check" title={tr('O som dos vídeos que estão no ar sai junto com a imagem (no OBS: fonte NDI com áudio).', 'El sonido de los videos al aire sale junto con la imagen (en OBS: fuente NDI con audio).')}>
          <input type="checkbox" checked={o.sound} onChange={e => onChange({ sound: e.target.checked })} />{tr('Enviar o som dos vídeos', 'Enviar el sonido de los videos')}
        </label>
        {o.content === 'stage' && <div className="muted" style={{ fontSize: 11.5 }}>{tr('O palco usa o desenho de Configurações → Palco.', 'El palco usa el diseño de Configuración → Palco.')}</div>}
        {o.content !== 'stage' && o.content !== 'link' && (
          <div className="row" style={{ gap: 8 }}>
            <label className="grow">{tr('Fundo', 'Fondo')}
              <select className="select" value={o.bg} onChange={e => onChange({ bg: e.target.value as NdiBg })}>{BG.map(([v, l]) => <option key={v} value={v}>{l()}</option>)}</select>
            </label>
            {o.bg === 'color' && <label>{tr('Cor', 'Color')}<input type="color" value={o.bgColor} onChange={e => onChange({ bgColor: e.target.value })} /></label>}
          </div>
        )}
        {(o.content === 'text' || o.content === 'textlt') && (
          <label>{tr('Estilo da letra', 'Estilo de la letra')}
            <select className="select" value={o.lyPreset ? `p:${o.lyPreset}` : o.themeId && o.content === 'text' ? `t:${o.themeId}` : ''} onChange={e => {
              const v = e.target.value;
              onChange({ lyPreset: v.startsWith('p:') ? v.slice(2) : '', themeId: v.startsWith('t:') ? v.slice(2) : '' });
            }}>
              <option value="">{tr('Igual a "Letras no OBS"', 'Igual que "Letras en OBS"')}</option>
              {lyPresets.length > 0 && <optgroup label={tr('Estilos salvos (Letras no OBS)', 'Estilos guardados (Letras en OBS)')}>{lyPresets.map(p => <option key={p.id} value={`p:${p.id}`}>{p.name}</option>)}</optgroup>}
              {o.content === 'text' && themes.length > 0 && <optgroup label={tr('Temas', 'Temas')}>{themes.map(t => <option key={t.id} value={`t:${t.id}`}>{t.name}</option>)}</optgroup>}
            </select>
          </label>
        )}
        {o.content === 'text' && o.themeId && <label className="ndi-check"><input type="checkbox" checked={o.band} onChange={e => onChange({ band: e.target.checked })} />{tr('Faixa escura atrás do texto', 'Franja oscura detrás del texto')}</label>}
        {(o.content === 'lowerthird' || o.content === 'textlt') && <div className="muted" style={{ fontSize: 11.5 }}>{tr('O rótulo sai com o estilo de cada rótulo (Ferramentas → Rótulos para a transmissão).', 'El rótulo sale con el estilo de cada rótulo (Herramientas → Rótulos para la transmisión).')}</div>}
        {(o.content === 'projection' || o.content === 'livestream' || o.content === 'media') && (
          <>
            <label>{tr('Tema do texto', 'Tema del texto')}
              <select className="select" value={o.themeId} onChange={e => onChange({ themeId: e.target.value })}>
                <option value="">{tr('Igual ao telão', 'Igual que el telão')}</option>
                {themes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <div className="ndie-shows">
              <span>{tr('Mostra', 'Muestra')}</span>
              {LINK_SHOWS.map(k => (
                <label key={k}><input type="checkbox" checked={o.show?.[k] !== false} onChange={e => {
                  const show = { ...(o.show ?? {}), [k]: e.target.checked };
                  onChange({ show: Object.values(show).every(v => v !== false) ? undefined : show });
                }} />{SHOW_LABEL[k]()}</label>
              ))}
            </div>
          </>
        )}
        {(o.content === 'projection' || o.content === 'livestream' || o.content === 'media' || (o.content === 'text' && !!o.themeId)) && (
          <>
            <label>{tr('Área do conteúdo', 'Área del contenido')}
              <select className="select" value={preset} onChange={e => { const p = AREA_PRESETS.find(x => x.id === e.target.value); if (p) onChange({ area: p.area }); }}>
                {AREA_PRESETS.map(p => <option key={p.id} value={p.id}>{AREA_LABEL[p.id]()}</option>)}
                {preset === 'custom' && <option value="custom">{AREA_LABEL.custom()}</option>}
              </select>
            </label>
            <div className="ndie-area-in">
              {(['x', 'y', 'w', 'h'] as const).map(k => (
                <label key={k}>{k === 'x' ? tr('Esq. %', 'Izq. %') : k === 'y' ? tr('Topo %', 'Arriba %') : k === 'w' ? tr('Largura %', 'Ancho %') : tr('Altura %', 'Alto %')}
                  <input className="input xs" type="number" min={0} max={100} value={o.area[k]} onChange={e => setArea(k, +e.target.value)} />
                </label>
              ))}
            </div>
          </>
        )}
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <label>{tr('Tamanho', 'Tamaño')}
            <select className="select" value={res} onChange={e => { const r = RES.find(x => x[0] === e.target.value); if (r) onChange({ width: r[1], height: r[2] }); }}>
              {RES.map(([n]) => <option key={n} value={n}>{n}</option>)}
              {res === 'custom' && <option value="custom">{o.width}×{o.height}</option>}
            </select>
          </label>
          <label>{tr('Largura px', 'Ancho px')}<input className="input xs" type="number" min={160} max={3840} defaultValue={o.width} key={`w${o.width}`} onBlur={e => onChange({ width: +e.target.value })} /></label>
          <label>{tr('Altura px', 'Alto px')}<input className="input xs" type="number" min={90} max={2160} defaultValue={o.height} key={`h${o.height}`} onBlur={e => onChange({ height: +e.target.value })} /></label>
          <label>FPS<select className="select" value={o.fps} onChange={e => onChange({ fps: +e.target.value })}>{[25, 30, 50, 60].map(f => <option key={f} value={f}>{f}</option>)}</select></label>
        </div>
      </div>
    </div>
  );
}

/**
 * Salidas NDI: se crean eligiendo el tipo (Rótulo, Letras, Rótulo + letras, Transmisión, Palco, Projetor) y cada una
 * tiene su fondo, su estilo y su sonido, sin depender de las otras. Los nombres no se repiten (chocarían en el OBS).
 */
export function NdiCustom() {
  const op = useOp();
  const [data, setData] = useState<{ desktop: boolean; available: boolean; error?: string; list: NdiOutput[]; status: St[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const timer = useRef<number>(0);
  const load = () => fetch('/api/ndi-outputs').then(r => r.json()).then(d => setData(cur => ({ ...d, list: (cur && timer.current ? cur.list : d.list).map((x: unknown, i: number) => parseNdiOutput(x, i)) }))).catch(() => setData(null));
  useEffect(() => { void load(); const i = setInterval(load, 3000); return () => clearInterval(i); }, []);
  if (!data?.desktop) return null;
  const push = (raw: NdiOutput[]) => {
    const list = uniqueNames(raw);
    setData(d => (d ? { ...d, list } : d));
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => {
      timer.current = 0;
      const r = await fetch('/api/ndi-outputs', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ list }) }).then(x => x.json()).catch(() => null);
      if (r) setData(d => (d ? { ...d, status: r.status } : d));
    }, 400);
  };
  const patch = (id: string, p: Partial<NdiOutput>) => push(data.list.map(o => (o.id === id ? parseNdiOutput({ ...o, ...p }) : o)));
  const add = (k: NdiContent) => { const n = newNdiOfKind(k, data.list); push([...data.list, n]); setOpen(n.id); setPicking(false); };
  const full = data.list.length >= 8;
  const remove = async (o: NdiOutput) => { if (await askConfirm(tr(`Apagar a saída "${o.name}"?`, `¿Borrar la salida "${o.name}"?`))) push(data.list.filter(x => x.id !== o.id)); };
  // Duplicar: copia apagada, con nombre y id nuevos, justo después de la original.
  const dup = (o: NdiOutput) => {
    const c = parseNdiOutput({ ...o, id: `n${Date.now().toString(36)}`, name: `${o.name} ${tr('(cópia)', '(copia)')}`, on: false });
    const i = data.list.findIndex(x => x.id === o.id);
    push([...data.list.slice(0, i + 1), c, ...data.list.slice(i + 1)]);
    setOpen(c.id);
  };
  const menuFor = (e: React.MouseEvent, o: NdiOutput) => openMenu(e, [
    { title: o.name },
    { label: tr('Editar', 'Editar'), run: () => setOpen(o.id) },
    { label: tr('Duplicar', 'Duplicar'), disabled: full, run: () => dup(o) },
    { label: tr('Apagar', 'Borrar'), danger: true, run: () => void remove(o) },
    ...moreItems(op),
  ]);
  return (
    <section className="ndi-card ndi-custom">
      <div className="ndi-head">
        <b>{tr('Saídas NDI', 'Salidas NDI')}</b>
        <span className="grow" />
        <button className="btn sm primary" onClick={() => setPicking(v => !v)} disabled={full}>+ {tr('Criar saída NDI', 'Crear salida NDI')}</button>
      </div>
      {picking && (
        <div className="ndi-kinds">
          {NDI_KINDS.map(k => (
            <button key={k} className="ndi-kind" onClick={() => add(k)}>
              <b>{KIND[k][0]()}</b>
              <span>{KIND[k][1]()}</span>
            </button>
          ))}
        </div>
      )}
      {!data.available && <div className="ndi-desc" style={{ color: 'var(--danger)' }}>{data.error}</div>}
      {!data.list.length && !picking && <div className="muted ndi-desc">{tr('Nenhuma saída ainda. Crie uma escolhendo o tipo: cada uma aparece no OBS, vMix ou ATEM como uma fonte NDI.', 'Todavía no hay salidas. Crea una eligiendo el tipo: cada una aparece en OBS, vMix o ATEM como una fuente NDI.')}</div>}
      {data.list.map(o => {
        const s = data.status.find(x => x.id === o.id);
        return (
          <div key={o.id} className="ndi-custom-item">
            <div className="ndi-custom-row" onContextMenu={e => menuFor(e, o)}>
              <label className="ndi-check" title={tr('Ligar / desligar', 'Encender / apagar')}><input type="checkbox" checked={o.on} onChange={e => patch(o.id, { on: e.target.checked })} /></label>
              <span className={`ndi-dot ${s?.on ? (s.error ? 'err' : 'ok') : ''}`} />
              <input className="input xs" style={{ width: 190 }} defaultValue={o.name} key={o.name} onBlur={e => e.target.value.trim() && e.target.value !== o.name && patch(o.id, { name: e.target.value.trim() })} title={tr('Nome da fonte NDI', 'Nombre de la fuente NDI')} />
              <span className="ndi-kind-tag">{KIND[o.content][0]()}</span>
              {o.sound && (
                <span className={`ndi-kind-tag snd ${s?.audio ?? ''}`} title={s?.audio === 'ok' ? tr('O som está saindo por esta fonte NDI.', 'El sonido está saliendo por esta fuente NDI.')
                  : s?.audio === 'error' ? `${tr('O NDI não aceitou o som', 'NDI no aceptó el sonido')}: ${s.audioError ?? ''}`
                  : s?.audio === 'nopreload' ? tr('O app instalado é antigo demais para enviar som: instale a versão nova.', 'La app instalada es muy vieja para mandar sonido: instala la versión nueva.')
                  : tr('Nenhum vídeo tocando agora: quando tocar, o som sai aqui.', 'Ningún video sonando ahora: cuando suene, el sonido sale aquí.')}>
                  {s?.audio === 'ok' ? tr('som saindo', 'sonido saliendo') : s?.audio === 'error' || s?.audio === 'nopreload' ? tr('som: erro', 'sonido: error') : tr('com som', 'con sonido')}
                </span>
              )}
              <span className="muted" style={{ fontSize: 11.5 }}>{o.width}×{o.height}</span>
              <span className="muted" style={{ fontSize: 11, flex: 1, minWidth: 60 }}>{s?.on ? (s.error ? s.error : `${s.connections} ${tr('conexões', 'conexiones')}`) : ''}</span>
              <button className="btn sm" onClick={() => setOpen(v => (v === o.id ? null : o.id))}>{open === o.id ? tr('Fechar', 'Cerrar') : tr('Editar…', 'Editar…')}</button>
              <button className="btn ghost xs" onClick={() => void remove(o)}>✕</button>
            </div>
            {open === o.id && <NdiEditor o={o} onChange={p => patch(o.id, p)} />}
          </div>
        );
      })}
    </section>
  );
}
