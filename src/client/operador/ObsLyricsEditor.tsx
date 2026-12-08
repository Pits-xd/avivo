// Pestaña "Letras no OBS" de la ventana de rótulos: cómo salen las letras en OBS (/obs) y en NDI "Texto" (alfa).
// Mismo esquema que los rótulos: estilo, fuente, tamaño, espacio entre líneas, alineación y posición, con vista previa.
import { useEffect, useState } from 'react';
import { useOp } from './ctx';
import { tr } from '../i18n';
import { api } from '../api';
import { Stage1080 } from '../outputs/Stage1080';
import { OBS_LYRICS_STYLES, ObsLyricsText } from '../outputs/ObsLyricsText';
import { FontPicker } from './FontPicker';
import type { ObsLyrics, ObsLyricsPreset, Slide } from '../../shared/types';
import { ColorPick, PresetBar, Seg, Slider, newPresetId } from './LtLookEditor';

const SAMPLE: Slide = { lines: ['Tu és fiel, Senhor,', 'tua graça me alcançou'] } as Slide;
const SAMPLE_BIBLE: Slide = { lines: ['Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito'], footer: 'João 3:16 · ACF' } as Slide;

export function ObsLyricsEditor() {
  const op = useOp();
  const ly: ObsLyrics = op.settings.obsLyrics ?? {};
  const set = (p: Partial<ObsLyrics>) => op.saveSettings({ obsLyrics: { ...ly, ...p } });
  const presets: ObsLyricsPreset[] = op.settings.obsLyricsPresets ?? [];
  const { on: _on, ...look } = ly;
  const currentPreset = presets.find(p => JSON.stringify(p.ly) === JSON.stringify(look))?.id;
  const st = ly.style ?? 'faixa';
  const [bible, setBible] = useState(false);
  const [sub, setSub] = useState<'texto' | 'aspecto'>('texto');
  const [port, setPort] = useState(Number(location.port || 80));
  const [host, setHost] = useState('');
  useEffect(() => { api.info().then(i => { setPort(i.port ?? port); setHost(i.host || ''); }).catch(() => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const url = `http://localhost:${port}/obs`;
  const urlLan = host ? `http://${host}:${port}/obs` : '';
  const copy = (u: string) => { navigator.clipboard?.writeText(u); op.toastMsg(`${tr('Copiado', 'Copiado')}: ${u}`); };
  const on = ly.on !== false;
  return (
    <div className="lt-cols oly">
      <div className="oly-side">
        <label className="row" style={{ gap: 8, alignItems: 'center' }}>
          <span className={`switch ${on ? 'on' : ''}`} onClick={() => set({ on: !on })}><i /></span>
          <b>{on ? tr('Letras no OBS: ligadas', 'Letras en OBS: prendidas') : tr('Letras no OBS: desligadas', 'Letras en OBS: apagadas')}</b>
        </label>
        <span className="dim" style={{ fontSize: 11.5 }}>{tr('Desligado, no OBS saem só os rótulos.', 'Apagado, en OBS salen solo los rótulos.')}</span>
        <PresetBar list={presets} current={currentPreset}
          onApply={p => op.saveSettings({ obsLyrics: { ...p.ly, on: ly.on } })}
          onSave={name => op.saveSettings({ obsLyricsPresets: [...presets, { id: newPresetId(), name, ly: look }] })}
          onRemove={p => op.saveSettings({ obsLyricsPresets: presets.filter(x => x.id !== p.id) })} />
        <b className="lt-sec">{tr('Estilo', 'Estilo')}</b>
        <div className="oly-styles">
          {OBS_LYRICS_STYLES.map(s => (
            <button key={s.id} className={`lt-style ${(ly.style ?? 'faixa') === s.id ? 'on' : ''}`} onClick={() => set({ style: s.id })}>
              <Stage1080 className="lt-mini"><ObsLyricsText slide={SAMPLE} ly={{ ...ly, style: s.id, pos: 'center' }} /></Stage1080>
              <span>{tr(s.pt, s.es)}</span>
            </button>
          ))}
        </div>
        <div className="lt-obs">
          <b>{tr('Link para o OBS', 'Link para OBS')}</b>
          <div className="lt-url"><span>{tr('Neste PC', 'En este PC')}</span><code>{url}</code><button className="btn xs" onClick={() => copy(url)}>{tr('Copiar', 'Copiar')}</button></div>
          {urlLan && <div className="lt-url"><span>{tr('Outro PC', 'Otro PC')}</span><code>{urlLan}</code><button className="btn xs" onClick={() => copy(urlLan)}>{tr('Copiar', 'Copiar')}</button></div>}
          <span className="dim" style={{ fontSize: 11 }}>{tr('Só para o OBS. As saídas NDI não mostram rótulos e usam os próprios ajustes (Janelas → Saídas NDI).', 'Solo para OBS. Las salidas NDI no muestran rótulos y usan sus propios ajustes (Ventanas → Salidas NDI).')}</span>
        </div>
      </div>
      <div className="lt-edit oly-main">
        <div className="lt-colA">
        <div className="lt-prev-wrap">
          <Stage1080 className="lt-prev"><ObsLyricsText slide={bible ? SAMPLE_BIBLE : SAMPLE} ly={ly} /></Stage1080>
          <button className="btn xs lt-replay" onClick={() => setBible(b => !b)}>{bible ? tr('Ver música', 'Ver canción') : tr('Ver Bíblia', 'Ver Biblia')}</button>
        </div>
        <div className="dim" style={{ fontSize: 11.5 }}>{tr('Quando há um rótulo no ar e a letra está embaixo, ela sobe sozinha para não tapar o rótulo.', 'Cuando hay un rótulo al aire y la letra está abajo, sube sola para no taparlo.')}</div>
        </div>
        <div className="lt-colB">
        <div className="lk-tabs">
          <button className={sub === 'texto' ? 'on' : ''} onClick={() => setSub('texto')}>{tr('Texto', 'Texto')}</button>
          <button className={sub === 'aspecto' ? 'on' : ''} onClick={() => setSub('aspecto')}>{tr('Aparência', 'Apariencia')}</button>
        </div>
        {sub === 'texto' && (
          <div className="lk">
            <div className="ltx-row">
              <span className="ltx-lab" style={{ width: 'auto' }}>{tr('Fonte', 'Fuente')}</span>
              <div className="grow"><FontPicker value={ly.font ?? 'Montserrat'} onChange={f => set({ font: f === 'Montserrat' ? undefined : f })} /></div>
              <button className={`ltx-flag ${ly.bold !== false ? 'on' : ''}`} style={{ fontWeight: 800 }} title={tr('Negrito', 'Negrita')} onClick={() => set({ bold: ly.bold === false ? undefined : false })}>B</button>
              <button className={`ltx-flag ${ly.italic ? 'on' : ''}`} style={{ fontStyle: 'italic' }} title={tr('Itálico', 'Itálica')} onClick={() => set({ italic: !ly.italic || undefined })}>I</button>
              <button className={`ltx-flag ${ly.upper ? 'on' : ''}`} title={tr('Maiúsculas', 'Mayúsculas')} onClick={() => set({ upper: !ly.upper || undefined })}>AA</button>
            </div>
            <div className="lk-grid">
              <Slider label={tr('Tamanho', 'Tamaño')} value={ly.size} def={64} min={36} max={110} step={2} onChange={v => set({ size: v })} />
              <Slider label={tr('Entre linhas', 'Entre líneas')} value={ly.lineHeight} def={1.15} min={0.9} max={1.8} step={0.05} fmt={v => v.toFixed(2)} onChange={v => set({ lineHeight: v })} />
              <Slider label={tr('Espaço letras', 'Espacio letras')} value={ly.ls} def={0} min={-5} max={25} onChange={v => set({ ls: v })} />
              <Seg label={tr('Alinhar', 'Alinear')} value={ly.align ?? 'center'} onChange={a => set({ align: a })}
                options={[{ v: 'left' as const, t: '⇤' }, { v: 'center' as const, t: '↔' }, { v: 'right' as const, t: '⇥' }]} />
              <Seg label={tr('Posição', 'Posición')} value={ly.pos ?? 'lower'} onChange={p => set({ pos: p })}
                options={[{ v: 'upper' as const, t: tr('Em cima', 'Arriba') }, { v: 'center' as const, t: tr('Centro', 'Centro') }, { v: 'lower' as const, t: tr('Embaixo', 'Abajo') }]} />
              <Slider label={tr('Ajuste vertical', 'Ajuste vertical')} value={ly.dy} def={0} min={-200} max={200} step={2} onChange={v => set({ dy: v })} />
            </div>
            <div className="lk-foot">
              <label className="lk-chk"><input type="checkbox" checked={ly.ref !== false} onChange={e => set({ ref: e.target.checked ? undefined : false })} />{tr('Cita da Bíblia embaixo do versículo', 'Cita de la Biblia debajo del versículo')}</label>
              <span className="grow" />
              <button className="btn xs ghost" onClick={() => op.saveSettings({ obsLyrics: { on: ly.on } })}>↺ {tr('Padrão', 'Por defecto')}</button>
            </div>
          </div>
        )}
        {sub === 'aspecto' && (
          <div className="lk">
            <div className="lk-colors">
              <ColorPick label={tr('Letra', 'Letra')} value={ly.color} def="#ffffff" onChange={c => set({ color: c })} />
              {st !== 'texto' && <ColorPick label={tr('Fundo', 'Fondo')} value={ly.band} def={st === 'inj' ? '#0b1f4a' : '#000000'} onChange={c => set({ band: c })} />}
              <ColorPick label={tr('Contorno', 'Contorno')} value={ly.outlineColor} def="#000000" onChange={c => set({ outlineColor: c })} />
              {(st === 'inj' || st === 'caixa') && <ColorPick label={tr('Destaque', 'Acento')} value={ly.accent} def="#f26a1b" onChange={c => set({ accent: c })} />}
              {st === 'inj' && <ColorPick label={tr('Destaque 2', 'Acento 2')} value={ly.accent2} def="#ffc23a" onChange={c => set({ accent2: c })} />}
            </div>
            <div className="lk-grid">
              {st !== 'texto' && <Slider label={tr('Fundo', 'Fondo')} value={ly.bandOpacity} def={st === 'caixa' ? 0.7 : 0.6} min={0} max={1} step={0.05} fmt={v => `${Math.round(v * 100)}%`} onChange={v => set({ bandOpacity: v })} />}
              <Slider label={tr('Contorno', 'Contorno')} value={ly.outline} def={0} min={0} max={8} step={0.5} onChange={v => set({ outline: v })} />
              <Seg label={tr('Sombra', 'Sombra')} value={ly.shadow ?? 1} onChange={v => set({ shadow: v === 1 ? undefined : v })}
                options={[{ v: 0, t: tr('Sem', 'Sin') }, { v: 1, t: tr('Normal', 'Normal') }, { v: 2, t: tr('Forte', 'Fuerte') }]} />
              <Slider label={tr('Largura', 'Ancho')} value={ly.width} def={84} min={30} max={100} fmt={v => `${v}%`} onChange={v => set({ width: v })} />
              {(ly.pos ?? 'lower') !== 'center' && <Slider label={tr('Altura', 'Alto')} value={ly.height} def={230} min={110} max={420} step={10} onChange={v => set({ height: v })} />}
              {st !== 'texto' && <Slider label={tr('Cantos', 'Esquinas')} value={ly.radius} def={st === 'caixa' ? 18 : st === 'inj' ? 4 : 0} min={0} max={60} onChange={v => set({ radius: v })} />}
              {(st === 'caixa' || st === 'faixa') && <Slider label={tr('Margem interna', 'Margen interno')} value={ly.pad} def={st === 'caixa' ? 36 : 0} min={0} max={120} step={2} onChange={v => set({ pad: v })} />}
              {st === 'faixa' && <Seg label={tr('Bordas da faixa', 'Bordes de la franja')} value={ly.soft !== false} onChange={v => set({ soft: v ? undefined : false })}
                options={[{ v: true, t: tr('Suaves', 'Suaves') }, { v: false, t: tr('Retas', 'Rectos') }]} />}
              {st === 'caixa' && <Slider label={tr('Borda', 'Borde')} value={ly.border} def={0} min={0} max={10} onChange={v => set({ border: v })} />}
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
