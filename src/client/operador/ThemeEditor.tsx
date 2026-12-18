import { askConfirm } from './dialogs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useOp } from './ctx';
import { api } from '../api';
import { findGenerator } from '../backgrounds/generators';
import { GenParams } from './GenPicker';
import { EstudioFondos } from './lazy';
import { Background } from '../outputs/Background';
import { Screen } from '../outputs/Screen';
import { Stage1080 } from '../outputs/Stage1080';
import { initialState } from '../../shared/live';
import {
  fullTheme, newTheme, setThemeDefault, dropThemeFromDefaults, themeFromSettings, uniqueThemeName,
  type Theme, type ThemeDefaults, type Align, type VAlign, type EnterId, ENTERS, FONTS,
} from '../../shared/theme';

const ENTER_NAME: Record<EnterId, () => string> = {
  fade: () => tr('Aparecer', 'Aparecer'), fadeup: () => tr('Subir suave', 'Subir suave'), pop: () => tr('Saltar', 'Saltar'),
  blur: () => tr('Desfoque', 'Desenfoque'), slide: () => tr('Entrar de lado', 'Entrar de lado'), type: () => tr('Máquina de escrever', 'Máquina de escribir'),
  zoom: () => tr('Zoom', 'Zoom'),
};
import type { Background as Bg, LiveItem, LiveState } from '../../shared/types';
import './theme-editor.css';
import { FontPicker } from './FontPicker';
import { tr } from '../i18n';
import { TextFxGallery } from './TextFxGallery';
import { findTextFx } from '../outputs/textfx/catalog';

/** Abre el editor de temas (en ese tema, si se pasa). */
export { openThemeEditor, openNewTheme } from './themeEvents';
/** Abre el editor con un tema nuevo ya creado (botón "+ Novo tema" de la columna Temas). */

type Sample = 'song' | 'bible' | 'text';
const SAMPLES: Record<Sample, LiveItem> = {
  song: {
    kind: 'song', title: tr('Amostra', 'Muestra'),
    slides: [
      { label: tr('Estrofe 1', 'Estrofa 1'), lines: ['Grandes coisas fez o Senhor', 'por nós, por nós,', 'e por isso estamos alegres'], footer: 'Grandes coisas · INJ' },
      { label: tr('Coro', 'Coro'), lines: ['Aleluia, aleluia', 'Ao Rei dos reis'] },
    ],
  },
  bible: {
    kind: 'bible', title: 'João 3:16',
    slides: [{ label: 'João 3:16', lines: ['Porque Deus amou o mundo de tal maneira que deu o seu Filho unigênito, para que todo aquele que nele crê não pereça, mas tenha a vida eterna.'], footer: 'João 3:16 · BLIVRE' }],
  },
  text: {
    kind: 'text', title: tr('Aviso', 'Anuncio'),
    slides: [{ label: tr('Aviso', 'Anuncio'), lines: [tr('Culto de jovens', 'Culto de jóvenes'), tr('Sábado às 19h', 'Sábado a las 19h')] }],
  },
};

const DEFAULT_BG: Bg = { type: 'generated', value: 'degradado' };

function Num({ label, v, min, max, step = 1, on }: { label: string; v: number; min: number; max: number; step?: number; on: (n: number) => void }) {
  return (
    <label className="te-row">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={v} onChange={e => on(+e.target.value)} />
      <input className="te-n" type="number" min={min} max={max} step={step} value={v} onChange={e => { const n = +e.target.value; if (!Number.isNaN(n)) on(n); }} />
    </label>
  );
}
function Check({ label, v, on }: { label: string; v: boolean; on: (b: boolean) => void }) {
  return <label className="te-chk"><input type="checkbox" checked={v} onChange={e => on(e.target.checked)} />{label}</label>;
}
function Color({ label, v, on }: { label: string; v: string; on: (c: string) => void }) {
  return <label className="te-row"><span>{label}</span><input type="color" value={v} onChange={e => on(e.target.value)} /><code>{v}</code></label>;
}
function Seg<T extends string>({ v, opts, on }: { v: T; opts: [T, string][]; on: (x: T) => void }) {
  return <div className="te-seg">{opts.map(([k, l]) => <button key={k} className={v === k ? 'on' : ''} onClick={() => on(k)}>{l}</button>)}</div>;
}
/** Grupo de ajustes con título. Con `on`, el título lleva un interruptor y el contenido solo se ve encendido. */
function Grp({ title, children, on, set }: { title: string; children?: React.ReactNode; on?: boolean; set?: (b: boolean) => void }) {
  const sw = on !== undefined && set;
  return (
    <div className={`te-grp ${sw && !on ? 'off' : ''}`}>
      <h4>{sw ? <label className="te-grp-sw"><input type="checkbox" checked={on} onChange={e => set(e.target.checked)} /><span>{title}</span></label> : title}</h4>
      {(!sw || on) && children}
    </div>
  );
}
type CtlTab = 'texto' | 'efeitos' | 'fundo' | 'rodape';
const CTL_KEY = 'avivo.te.tab';

export function ThemeEditor({ onClose, startNew, startId }: { onClose: () => void; startNew?: boolean; startId?: string }) {
  const op = useOp();
  const [themes, setThemes] = useState<Theme[]>(() => ((op.settings.themes ?? []) as Theme[]).map(t => fullTheme(t)));
  const [defaults, setDefaults] = useState<ThemeDefaults>(() => op.settings.themeDefaults ?? {});
  const [selId, setSelId] = useState<string>(startId && themes.some(t => t.id === startId) ? startId : themes[0]?.id ?? '');
  const [sample, setSample] = useState<Sample>('song');
  // Elegir el fondo del tema: la galería de generadores ocupa el centro (con la vista previa arriba).
  const [picking, setPicking] = useState(false);
  // Elegir el estilo animado de la letra: su galería también ocupa el centro.
  const [fxPick, setFxPick] = useState(false);
  // Pestaña del panel de ajustes (se recuerda) y foto de referencia para "Cores de uma imagem".
  const [ctl, setCtlState] = useState<CtlTab>(() => (['texto', 'efeitos', 'fundo', 'rodape'].includes(localStorage.getItem(CTL_KEY) ?? '') ? localStorage.getItem(CTL_KEY) as CtlTab : 'texto'));
  const setCtl = (c: CtlTab) => { setCtlState(c); localStorage.setItem(CTL_KEY, c); };
  const [imgFile, setImgFile] = useState<File | null>(null);
  const imgInput = useRef<HTMLInputElement>(null);
  const [renaming, setRenaming] = useState(false);
  const [saved, setSaved] = useState(true);
  const pending = useRef<{ themes: Theme[]; defaults: ThemeDefaults } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const saveRef = useRef(op.saveSettings);
  saveRef.current = op.saveSettings;


  const flush = () => {
    window.clearTimeout(timer.current);
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    Promise.resolve(saveRef.current({ themes: p.themes, themeDefaults: p.defaults })).then(() => setSaved(true));
  };
  const commit = (nt: Theme[], nd: ThemeDefaults) => {
    setThemes(nt); setDefaults(nd); setSaved(false);
    pending.current = { themes: nt, defaults: nd };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, 500);
  };
  const close = () => { flush(); onClose(); };
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (renaming) setRenaming(false); else closeRef.current(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [renaming]);
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const sel = themes.find(t => t.id === selId);
  const edit = (fn: (t: Theme) => void) => {
    if (!sel) return;
    commit(themes.map(t => { if (t.id !== sel.id) return t; const c = structuredClone(t); fn(c); return c; }), defaults);
  };
  const add = (t: Theme) => { commit([...themes, t], defaults); setSelId(t.id); };
  const create = () => add(newTheme(uniqueThemeName(tr('Novo tema', 'Tema nuevo'), themes)));
  // Abierto desde "+ Novo tema": arranca con un tema nuevo para editar.
  const started = useRef(false);
  useEffect(() => { if (startNew && !started.current) { started.current = true; create(); } }, [startNew]); // eslint-disable-line react-hooks/exhaustive-deps
  const fromCurrent = () => add(themeFromSettings(tr('Estilo atual', 'Estilo actual'), op.settings));
  const dup = () => sel && add(newTheme(uniqueThemeName(`${tr('Cópia de', 'Copia de')} ${sel.name}`, themes), sel));
  const del = async () => {
    if (!sel || !await askConfirm(tr(`Apagar o tema "${sel.name}"?`, `¿Borrar el tema "${sel.name}"?`))) return;
    const rest = themes.filter(t => t.id !== sel.id);
    commit(rest, dropThemeFromDefaults(defaults, sel.id));
    setSelId(rest[0]?.id ?? '');
  };

  const bg: Bg = sel?.bg ?? DEFAULT_BG;
  const state: LiveState = useMemo(() => ({ ...initialState(), item: SAMPLES[sample], index: 0, background: bg }), [sample, bg]);

  return (
    <div className="modal-bg te-bg" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="te">
        <header className="te-head">
          <b>{tr('Editor de temas', 'Editor de temas')}</b>
          <span className={`te-saved ${saved ? '' : 'pend'}`}>{saved ? tr('Salvo automaticamente', 'Guardado automáticamente') : tr('Salvando…', 'Guardando…')}</span>
          <button className="te-x" onClick={close} title={tr('Fechar (Esc)', 'Cerrar (Esc)')}>{tr('Fechar', 'Cerrar')}</button>
        </header>
        <div className="te-main">
          <aside className="te-list">
            <div className="te-list-btns">
              <button onClick={create}>{tr('Novo', 'Nuevo')}</button>
              <button onClick={dup} disabled={!sel}>{tr('Duplicar', 'Duplicar')}</button>
              <button onClick={del} disabled={!sel} className="danger">{tr('Apagar', 'Borrar')}</button>
            </div>
            <div className="te-items">
              {themes.length === 0 && (
                <div className="te-empty">
                  {tr('Ainda não há temas. Um tema define como o texto aparece no telão.', 'Aún no hay temas. Un tema define cómo se ve el texto en el telão.')}
                  <button onClick={fromCurrent}>{tr('Criar tema a partir do estilo atual', 'Crear tema a partir del estilo actual')}</button>
                </div>
              )}
              {themes.map(t => (
                <div key={t.id} className={`te-item ${t.id === selId ? 'on' : ''}`} onClick={() => setSelId(t.id)} onDoubleClick={() => { setSelId(t.id); setRenaming(true); }}>
                  <Stage1080 className="te-thumb">
                    <Screen state={{ ...initialState(), item: SAMPLES.song, background: t.bg ?? DEFAULT_BG }} opts={{ theme: t, bgRes: 160, showMessage: false }} />
                  </Stage1080>
                  <div className="te-iname">
                    {renaming && t.id === selId
                      ? <input autoFocus defaultValue={t.name} onClick={e => e.stopPropagation()}
                        onBlur={e => { const n = e.target.value.trim(); setRenaming(false); if (n) edit(x => { x.name = n; }); }}
                        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); e.stopPropagation(); }} />
                      : <span>{t.name}</span>}
                    <div className="te-badges">
                      {defaults.song === t.id && <i>{tr('Músicas', 'Canciones')}</i>}
                      {defaults.bible === t.id && <i>{tr('Bíblia', 'Biblia')}</i>}
                      {defaults.text === t.id && <i>{tr('Textos', 'Textos')}</i>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {sel && <button className="te-ren" onClick={() => setRenaming(true)}>{tr('Renomear', 'Renombrar')}</button>}
          </aside>

          <section className={`te-center ${fxPick && sel ? 'picking' : ''}`}>
            <div className="te-samples">
              <span>{tr('Amostra', 'Muestra')}:</span>
              <Seg v={sample} opts={[['song', tr('Música', 'Canción')], ['bible', tr('Bíblia', 'Biblia')], ['text', 'Texto']]} on={setSample} />
            </div>
            <div className="te-stage">
              {sel
                ? <Stage1080 className="te-preview"><Screen state={state} opts={{ theme: sel, bgRes: 640, showMessage: false }} /></Stage1080>
                : <div className="te-noprev">{tr('Crie ou escolha um tema para ver a pré-visualização.', 'Crea o elige un tema para ver la vista previa.')}</div>}
            </div>
            {fxPick && sel && (
              <div className="te-gallery">
                <div className="te-gallery-head">
                  <b>{tr('Estilo animado da letra', 'Estilo animado de la letra')}</b>
                  <span className="dim">{tr('Clique para usar. Só aparece no telão e no NDI; o palco fica com a letra simples.', 'Clic para usarlo. Solo se ve en el proyector y el NDI; el escenario queda con la letra simple.')}</span>
                  <span style={{ flex: 1 }} />
                  <button className="te-mini gold" onClick={() => setFxPick(false)}>{tr('Pronto', 'Listo')}</button>
                </div>
                <div className="te-gallery-body">
                  <TextFxGallery theme={sel} onPick={fx => edit(t => { if (fx) t.text.fx = fx; else delete t.text.fx; })} />
                </div>
              </div>
            )}
            {picking && sel && <EstudioFondos value={sel.bg} image={imgFile ?? undefined} applyLabel={tr('Usar no tema', 'Usar en el tema')} onApply={b => edit(t => { t.bg = b; })} onClose={() => { setPicking(false); setImgFile(null); }} />}
          </section>

          <aside className="te-ctl">
            {!sel ? <div className="te-empty">{tr('Nenhum tema selecionado.', 'Sin tema seleccionado.')}</div> : (() => {
              const x = sel.text;
              const fxOn = [x.shadow.on, x.outline.on, x.band.on, !!x.fx].filter(Boolean).length;
              const tabs: [CtlTab, string, number?][] = [['texto', tr('Texto', 'Texto')], ['efeitos', tr('Efeitos', 'Efectos'), fxOn], ['fundo', tr('Fundo', 'Fondo')], ['rodape', tr('Rodapé', 'Pie')]];
              return <>
                <div className="te-defbar">
                  <span>{tr('Padrão para', 'Por defecto en')}</span>
                  <div className="te-defs">
                    {([['song', tr('Músicas', 'Canciones')], ['bible', tr('Bíblia', 'Biblia')], ['text', tr('Textos', 'Textos')]] as const).map(([k, l]) => (
                      <button key={k} className={defaults[k] === sel.id ? 'on' : ''}
                        onClick={() => commit(themes, setThemeDefault(defaults, k, sel.id, defaults[k] !== sel.id))}>{l}</button>
                    ))}
                  </div>
                </div>
                <div className="te-tabs">
                  {tabs.map(([k, l, n]) => <button key={k} className={ctl === k ? 'on' : ''} onClick={() => setCtl(k)}>{l}{n ? <i>{n}</i> : null}</button>)}
                </div>
                <div className="te-pane">
                  {ctl === 'texto' && <>
                    <Grp title={tr('Fonte', 'Letra')}>
                      <div className="te-row"><span>{tr('Fonte', 'Fuente')}</span>
                        <FontPicker value={x.font} onChange={f => edit(t => { t.text.font = f; })} />
                      </div>
                      <label className="te-row"><span>{tr('Peso', 'Peso')}</span>
                        <select value={x.weight} onChange={e => edit(t => { t.text.weight = +e.target.value; })}>
                          {[300, 400, 500, 600, 700, 800, 900].map(w => <option key={w} value={w}>{w}</option>)}
                        </select>
                      </label>
                      <Color label={tr('Cor', 'Color')} v={x.color} on={c => edit(t => { t.text.color = c; })} />
                      <div className="te-chks"><Check label={tr('Itálico', 'Cursiva')} v={x.italic} on={b => edit(t => { t.text.italic = b; })} /><Check label={tr('MAIÚSCULAS', 'MAYÚSCULAS')} v={x.uppercase} on={b => edit(t => { t.text.uppercase = b; })} /></div>
                    </Grp>
                    <Grp title={tr('Tamanho', 'Tamaño')}>
                      <Num label={tr('Máximo', 'Máximo')} v={x.maxSize} min={30} max={260} on={n => edit(t => { t.text.maxSize = n; })} />
                      <Num label={tr('Mínimo', 'Mínimo')} v={x.minSize} min={12} max={160} on={n => edit(t => { t.text.minSize = n; })} />
                      <Num label={tr('Entrelinhas', 'Interlineado')} v={x.lineHeight} min={0.9} max={2} step={0.02} on={n => edit(t => { t.text.lineHeight = n; })} />
                      <Num label={tr('Entre letras', 'Entre letras')} v={x.letterSpacing} min={-0.05} max={0.3} step={0.01} on={n => edit(t => { t.text.letterSpacing = n; })} />
                    </Grp>
                    <Grp title={tr('Posição', 'Posición')}>
                      <Seg<Align> v={x.align} opts={[['left', tr('Esquerda', 'Izquierda')], ['center', tr('Centro', 'Centro')], ['right', tr('Direita', 'Derecha')]]} on={a => edit(t => { t.text.align = a; })} />
                      <Seg<VAlign> v={x.valign} opts={[['top', tr('Topo', 'Arriba')], ['center', tr('Meio', 'Medio')], ['bottom', tr('Base', 'Abajo')]]} on={a => edit(t => { t.text.valign = a; })} />
                    </Grp>
                    <Grp title={tr('Margens', 'Márgenes')}>
                      <Num label={tr('Laterais', 'Lados')} v={x.margin.x} min={0} max={500} on={n => edit(t => { t.text.margin.x = n; })} />
                      <Num label={tr('Topo', 'Arriba')} v={x.margin.top} min={0} max={400} on={n => edit(t => { t.text.margin.top = n; })} />
                      <Num label={tr('Base', 'Abajo')} v={x.margin.bottom} min={0} max={400} on={n => edit(t => { t.text.margin.bottom = n; })} />
                    </Grp>
                  </>}
                  {ctl === 'efeitos' && <>
                    <Grp title={tr('Sombra', 'Sombra')} on={x.shadow.on} set={b => edit(t => { t.text.shadow.on = b; })}>
                      <Color label={tr('Cor', 'Color')} v={x.shadow.color} on={c => edit(t => { t.text.shadow.color = c; })} />
                      <Num label={tr('Desfoque', 'Difuminado')} v={x.shadow.blur} min={0} max={60} on={n => edit(t => { t.text.shadow.blur = n; })} />
                      <Num label={tr('Posição X', 'Posición X')} v={x.shadow.x} min={-30} max={30} on={n => edit(t => { t.text.shadow.x = n; })} />
                      <Num label={tr('Posição Y', 'Posición Y')} v={x.shadow.y} min={-30} max={30} on={n => edit(t => { t.text.shadow.y = n; })} />
                    </Grp>
                    <Grp title={tr('Contorno', 'Contorno')} on={x.outline.on} set={b => edit(t => { t.text.outline.on = b; })}>
                      <Color label={tr('Cor', 'Color')} v={x.outline.color} on={c => edit(t => { t.text.outline.color = c; })} />
                      <Num label={tr('Espessura', 'Grosor')} v={x.outline.width} min={1} max={12} on={n => edit(t => { t.text.outline.width = n; })} />
                    </Grp>
                    <Grp title={tr('Faixa atrás do texto', 'Franja detrás del texto')} on={x.band.on} set={b => edit(t => { t.text.band.on = b; })}>
                      <Color label={tr('Cor', 'Color')} v={x.band.color} on={c => edit(t => { t.text.band.color = c; })} />
                      <Num label={tr('Opacidade', 'Opacidad')} v={x.band.opacity} min={0} max={1} step={0.05} on={n => edit(t => { t.text.band.opacity = n; })} />
                      <Num label={tr('Cantos', 'Esquinas')} v={x.band.radius} min={0} max={80} on={n => edit(t => { t.text.band.radius = n; })} />
                    </Grp>
                    <Grp title={tr('Estilo animado', 'Estilo animado')}>
                      <div className="te-fxcur">
                        <b>{findTextFx(x.fx?.id)?.name ?? tr('Nenhum (letra quieta)', 'Ninguno (letra quieta)')}</b>
                        <button className="te-mini gold" onClick={() => setFxPick(p => !p)}>{fxPick ? tr('Fechar galeria', 'Cerrar galería') : tr('Escolher…', 'Elegir…')}</button>
                        {x.fx && <button className="te-mini" onClick={() => edit(t => { delete t.text.fx; })}>{tr('Tirar', 'Quitar')}</button>}
                      </div>
                      {x.fx && <>
                        <Num label={tr('Intensidade', 'Intensidad')} v={x.fx.amount} min={0} max={1} step={0.05} on={n => edit(t => { t.text.fx!.amount = n; })} />
                        <Num label={tr('Velocidade', 'Velocidad')} v={x.fx.speed} min={0.2} max={3} step={0.1} on={n => edit(t => { t.text.fx!.speed = n; })} />
                        <Num label={tr('Seguir música', 'Seguir música')} v={x.fx.music} min={0} max={1} step={0.05} on={n => edit(t => { t.text.fx!.music = n; })} />
                        <Color label={tr('Destaque', 'Acento')} v={x.fx.color} on={c => edit(t => { t.text.fx!.color = c; })} />
                      </>}
                    </Grp>
                    <Grp title={tr('Entrada animada', 'Entrada animada')} on={!!x.enter} set={b => edit(t => { if (b) t.text.enter = { id: 'fadeup', by: 'word', speed: 1 }; else delete t.text.enter; })}>
                      {x.enter && <>
                        <label className="te-row"><span>{tr('Efeito', 'Efecto')}</span>
                          <select value={x.enter.id} onChange={e => edit(t => { t.text.enter!.id = e.target.value as EnterId; })}>
                            {ENTERS.map(id => <option key={id} value={id}>{ENTER_NAME[id]()}</option>)}
                          </select></label>
                        <Seg v={x.enter.by} opts={[['line', tr('Linha', 'Línea')], ['word', tr('Palavra', 'Palabra')], ['char', tr('Letra', 'Letra')]]} on={v => edit(t => { t.text.enter!.by = v; })} />
                        <Num label={tr('Velocidade', 'Velocidad')} v={x.enter.speed} min={0.3} max={3} step={0.1} on={n => edit(t => { t.text.enter!.speed = n; })} />
                      </>}
                    </Grp>
                    <Grp title={tr('Palavra destacada (*assim*)', 'Palabra destacada (*así*)')} on={!!x.kw} set={b => edit(t => { if (b) t.text.kw = { style: 'color', color: '#ffd77a' }; else delete t.text.kw; })}>
                      {x.kw && <>
                        <Seg v={x.kw.style} opts={[['color', tr('Cor', 'Color')], ['block', tr('Bloco', 'Bloque')], ['glow', 'Neon'], ['serif', tr('Itálica', 'Itálica')], ['script', tr('À mão', 'A mano')]]} on={v => edit(t => { t.text.kw!.style = v; if (v === 'script' && !t.text.kw!.font) t.text.kw!.font = 'Caveat'; if (v === 'serif' && !t.text.kw!.font) t.text.kw!.font = 'Cormorant Garamond'; })} />
                        <Color label={tr('Cor', 'Color')} v={x.kw.color} on={c => edit(t => { t.text.kw!.color = c; })} />
                        <label className="te-row"><span>{tr('Letra', 'Letra')}</span>
                          <select value={x.kw.font ?? ''} onChange={e => edit(t => { if (e.target.value) t.text.kw!.font = e.target.value; else delete t.text.kw!.font; })}>
                            <option value="">{tr('A do tema', 'La del tema')}</option>
                            {FONTS.map(f => <option key={f} value={f}>{f}</option>)}
                          </select></label>
                      </>}
                    </Grp>
                    <Grp title={tr('Palavra por palavra', 'Palabra por palabra')} on={!!x.kinetic} set={b => edit(t => { if (b) t.text.kinetic = { beatMs: 700, split: true }; else delete t.text.kinetic; })}>
                      {x.kinetic && <>
                        <Num label={tr('Tempo por palavra (ms)', 'Tiempo por palabra (ms)')} v={x.kinetic.beatMs} min={250} max={2000} step={50} on={n => edit(t => { t.text.kinetic!.beatMs = n; })} />
                        <label className="te-row"><span>{tr('Tela partida no destaque', 'Pantalla partida en el destacado')}</span><input type="checkbox" checked={x.kinetic.split} onChange={e => edit(t => { t.text.kinetic!.split = e.target.checked; })} /></label>
                      </>}
                    </Grp>
                  </>}
                  {ctl === 'fundo' && <>
                    <Grp title={sel.bg?.type === 'generated' ? findGenerator(sel.bg.value).name : sel.bg ? tr('Imagem / vídeo', 'Imagen / video') : tr('Sem fundo', 'Sin fondo')}>
                      <div className="te-bgbig" onClick={() => setPicking(true)} title={tr('Escolher no Estúdio', 'Elegir en el Estudio')}>{sel.bg ? <Background bg={sel.bg} res={320} /> : <span>{tr('Sem fundo', 'Sin fondo')}</span>}</div>
                      <div className="te-bgbtns">
                        <button className="te-mini gold" onClick={() => setPicking(true)}>{tr('Escolher no Estúdio…', 'Elegir en el Estudio…')}</button>
                        <input ref={imgInput} type="file" accept="image/*,video/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setImgFile(f); setPicking(true); } }} />
                        <button className="te-mini" onClick={() => imgInput.current?.click()} title={tr('Abre o Estúdio com as cores de uma foto ou vídeo e os visuais mais parecidos.', 'Abre el Estudio con los colores de una foto o video y los visuales más parecidos.')}>{tr('Cores de uma imagem…', 'Colores de una imagen…')}</button>
                        {sel.bg && <button className="te-mini" onClick={() => edit(t => { delete t.bg; })}>{tr('Tirar fundo', 'Quitar fondo')}</button>}
                      </div>
                    </Grp>
                    {sel.bg?.type === 'generated' && <Grp title={tr('Ajustes do fundo', 'Ajustes del fondo')}><GenParams value={sel.bg} onChange={b => edit(t => { t.bg = b; })} /></Grp>}
                  </>}
                  {ctl === 'rodape' && (
                    <Grp title={tr('Rodapé / referência', 'Pie / referencia')} on={sel.footer.show} set={b => edit(t => { t.footer.show = b; })}>
                      <Color label={tr('Cor', 'Color')} v={sel.footer.color} on={c => edit(t => { t.footer.color = c; })} />
                      <Num label={tr('Tamanho', 'Tamaño')} v={sel.footer.size} min={16} max={100} on={n => edit(t => { t.footer.size = n; })} />
                      <Seg<Align> v={sel.footer.align} opts={[['left', tr('Esquerda', 'Izquierda')], ['center', tr('Centro', 'Centro')], ['right', tr('Direita', 'Derecha')]]} on={a => edit(t => { t.footer.align = a; })} />
                    </Grp>
                  )}
                </div>
              </>;
            })()}
          </aside>
        </div>
      </div>
    </div>
  );
}
