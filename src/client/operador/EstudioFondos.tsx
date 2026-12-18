// Estudio de fondos: la única galería de fondos animados de Avivo. Elegir visual, acabado y color con una vista grande en vivo.
// Pensado para que cualquiera lo use: tres pestañas, miniaturas que se mueven al pasar el mouse, buscador, favoritos,
// "Surpresa" y un solo botón para aplicar. Los generadores clásicos están en la categoría "Clássicos" del Visual.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { tr } from '../i18n';
import type { Background as Bg } from '../../shared/types';
import {
  LOOKS, FINISHES, PALETTES, LOOK_CATS, FIN_CATS, EST_SLIDERS, EST_DEFAULTS, estId, lookKnobs, findLook, findFinish, findPalette,
  isEstudio, lookOf, matches, nameOf, randomDesign, LAYERS, readEstFavs, writeEstFavs,
} from '../backgrounds/estudio/catalog';
import { runEstudio, runEstudioThumb, drawEstudioFrame, probarEstudio } from '../backgrounds/estudio/engine';
import { encodeDesign, decodeDesign } from '../backgrounds/estudio/code';
import '../backgrounds/estudio/estudio.css';
import { EstLayer } from '../backgrounds/estudio/EstLayer';
import { bakeLoop, canBake } from '../backgrounds/estudio/bake';
import { fromImage } from '../backgrounds/estudio/fromImage';
import { camAllowed, listCameras, type CamInfo } from '../backgrounds/estudio/camera';
import { api } from '../api';
import { GENERATORS, defaultsFor, findGenerator, type GenValues } from '../backgrounds/generators';
import { Background } from '../outputs/Background';
import { GenColors } from './GenColors';

// Prueba en la consola: window.avivoEstudio.probar() compila todo y devuelve lo que falla.
(window as unknown as { avivoEstudio: object }).avivoEstudio = { probar: () => probarEstudio(LOOKS, FINISHES) };

type Tab = 'look' | 'fin' | 'pal';
type Vals = Record<string, number | string>;

/** Valores del diseño a partir de un fondo guardado (o el de fábrica). */
function fromBg(bg?: Bg): Vals {
  if (bg?.type === 'generated' && isEstudio(bg.value)) return { ...EST_DEFAULTS, ...(bg.params ?? {}), look: lookOf(bg.value) };
  return { ...EST_DEFAULTS, look: 'malla' };
}
export function toBg(v: Vals): Bg {
  const { look, ...params } = v;
  return { type: 'generated', value: estId(String(look)), params };
}

function Thumb({ vals }: { vals: Vals }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(vals);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => runEstudioThumb(ref.current!, vals), [key]);
  return <canvas ref={ref} width={192} height={108} />;
}

/** Miniatura de un generador clásico (solo se dibuja mientras se ve). */
function GenCardThumb({ id }: { id: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [vis, setVis] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(es => setVis(es[es.length - 1].isIntersecting), { rootMargin: '40px' });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} style={{ position: 'absolute', inset: 0 }}>{vis && <Background bg={{ type: 'generated', value: id }} res={200} />}</div>;
}

function Preview({ vals }: { vals: Vals }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(vals);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => runEstudio(ref.current!, vals), [key]);
  return <canvas ref={ref} width={960} height={540} />;
}

/** ¿La letra blanca se leerá bien? Mide el brillo de la franja del medio en un cuadro chico. */
function legibility(v: Vals): number {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 36;
  drawEstudioFrame(c, v, 4);
  const d = c.getContext('2d')!.getImageData(0, 9, 64, 18).data;
  let sum = 0, hi = 0;
  for (let i = 0; i < d.length; i += 4) {
    const l = (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255;
    sum += l; if (l > 0.7) hi++;
  }
  const px = d.length / 4;
  return Math.max(sum / px, (hi / px) * 1.2);
}

export function EstudioFondos({ value, applyLabel, onApply, onClose, remember, image }: {
  value?: Bg; applyLabel: string; onApply: (bg: Bg) => void; onClose: () => void;
  /** Imagen o video de referencia: al abrir, saca sus colores y ordena los visuales por parecido. */
  image?: File;
  /** Segundo botón opcional (ej. "Pôr no ar e lembrar nesta música"). */
  remember?: { label: string; run: (bg: Bg) => void };
}) {
  const [vals, setVals] = useState<Vals>(() => fromBg(value));
  // Generador clásico elegido (en vez de un visual del Estudio): id y sus valores.
  const startGen = value?.type === 'generated' && !isEstudio(value.value) ? value.value : null;
  const [gen, setGen] = useState<string | null>(startGen);
  const [gvals, setGvals] = useState<GenValues>(() => (startGen ? { ...defaultsFor(findGenerator(startGen)), ...(value?.params ?? {}) } : {}));
  const g = gen ? findGenerator(gen) : null;
  const pickGen = (id: string) => { setGen(id); setGvals(defaultsFor(findGenerator(id))); };
  const result = (): Bg => (g ? { type: 'generated', value: g.id, params: gvals } : toBg(vals));
  const [tab, setTab] = useState<Tab>('look');
  const [cat, setCat] = useState<string>(startGen ? 'gen' : 'todos');
  const [q, setQ] = useState('');
  const [favs, setFavs] = useState<string[]>(readEstFavs);
  const [lyric, setLyric] = useState(true);
  const [more, setMore] = useState(false);
  const [risk, setRisk] = useState(0);
  const [code, setCode] = useState('');
  // Grabar en video: null = nada; número = avance 0..1; texto = url del video ya guardado en Mídias; 'error'.
  const [bake, setBake] = useState<null | number | string>(null);
  async function doBake() {
    if (typeof bake === 'number') return;
    setBake(0);
    try {
      const blob = await bakeLoop(vals, { onProgress: k => setBake(k) });
      const name = `Avivo - ${nameOf(findLook(String(vals.look)))} - ${nameOf(findFinish(String(vals.fin)))}.webm`.replace(/[\\/:*?"<>|]/g, '');
      const r = await api.upload(new File([blob], name, { type: 'video/webm' })) as { url?: string; name?: string };
      // El servidor puede convertirlo a MP4 (cambia la extensión): se usa el archivo que quede en Mídias.
      const base = (r?.name ?? name).replace(/\.[^.]+$/, '');
      let url = r?.url;
      for (let i = 0; i < 14; i++) {
        const list = await api.media().catch(() => []) as { name: string; url: string }[];
        const hit = list.find(m => m.name.replace(/\.[^.]+$/, '') === base);
        if (hit) { url = hit.url; if (/\.mp4$/i.test(hit.name) || i >= 8) break; }
        await new Promise(res => setTimeout(res, 1500));
      }
      setBake(url ?? 'error');
    } catch { setBake('error'); }
  }
  const set = (patch: Vals) => { setGen(null); setVals(v => ({ ...v, ...patch })); };

  // Visual de cámara: lista de cámaras de esta PC (pide permiso una vez para leer los nombres).
  const camLook = !gen && !!findLook(String(vals.look)).cam;
  const [cams, setCams] = useState<CamInfo[] | null>(null);
  useEffect(() => {
    if (!camLook || cams || !camAllowed()) return;
    let on = true;
    listCameras(true).then(l => { if (on) setCams(l); }).catch(() => { if (on) setCams([]); });
    return () => { on = false; };
  }, [camLook, cams]);

  // "Cores de uma imagem": paleta propia + visuales ordenados por parecido (chip "Da imagem").
  const [img, setImg] = useState<null | 'busy' | 'error' | { thumb: string; pal: string; looks: string[] }>(null);
  const keepCat = useRef(false);
  const imgInput = useRef<HTMLInputElement>(null);
  async function takeImage(file: File) {
    setImg('busy');
    try {
      const r = await fromImage(file, LOOKS);
      setImg({ thumb: r.thumb, pal: r.pal, looks: r.looks.slice(0, 16) });
      set({ look: r.looks[0], pal: r.pal });
      keepCat.current = tab !== 'look';
      setTab('look'); setCat('img'); setQ('');
    } catch { setImg('error'); }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (image) void takeImage(image); }, []);

  const firstFav = useRef(true);
  useEffect(() => { if (firstFav.current) { firstFav.current = false; return; } writeEstFavs(favs); }, [favs]);
  const firstTab = useRef(true);
  useEffect(() => {
    if (firstTab.current) { firstTab.current = false; return; }
    if (keepCat.current) { keepCat.current = false; return; }
    setCat('todos'); setQ('');
  }, [tab]);
  useEffect(() => {
    const id = window.setTimeout(() => setRisk(gen ? 0 : legibility(vals)), 250);
    return () => clearTimeout(id);
  }, [vals, gen]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (!gen && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !(e.target instanceof HTMLInputElement)) {
        const i = LOOKS.findIndex(l => l.id === vals.look);
        const n = (i + (e.key === 'ArrowRight' ? 1 : LOOKS.length - 1)) % LOOKS.length;
        set({ look: LOOKS[n].id });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [vals.look, onClose, gen]);

  const look = findLook(String(vals.look)), fin = findFinish(String(vals.fin)), pal = findPalette(String(vals.pal));
  const isFav = favs.includes(look.id);
  const cats = tab === 'look' ? LOOK_CATS : tab === 'fin' ? FIN_CATS : [];
  const items = useMemo(() => {
    const imgOk = img && typeof img === 'object' ? img : null;
    if (tab === 'pal') return [...(imgOk ? [findPalette(imgOk.pal)] : []), ...PALETTES].filter(p => matches(p, q));
    if (tab === 'look' && cat === 'gen') return [];
    if (tab === 'look' && cat === 'img') return imgOk ? imgOk.looks.map(findLook).filter(x => matches(x, q)) : [];
    const list = tab === 'look' ? LOOKS : FINISHES;
    return list.filter(x => (cat === 'todos' || (cat === 'favs' ? favs.includes(x.id) : x.cat === cat)) && matches(x, q));
  }, [tab, cat, q, favs, img]);
  const field = tab === 'look' ? 'look' : tab === 'fin' ? 'fin' : 'pal';
  const gens = tab === 'look' && cat === 'gen' ? GENERATORS.filter(x => matches({ pt: x.name, es: x.name }, q)) : [];
  const setG = (k: string, v: number | string) => setGvals(p => ({ ...p, [k]: v }));

  return (
    // En el body: así no le llegan los estilos de quien lo abre (el editor de temas pisa los botones con `.te button`).
    createPortal(<div className="modal-bg est-bg" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="est" onMouseDown={e => e.stopPropagation()}>
        <header className="est-head">
          <b>{tr('Estúdio de fundos', 'Estudio de fondos')}</b>
          <span className="est-steps">
            {tr('1. Escolha o visual  2. O acabamento  3. A cor  4. Aplique', '1. Elige el visual  2. El acabado  3. El color  4. Aplica')}
          </span>
          <input ref={imgInput} type="file" accept="image/*,video/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void takeImage(f); }} />
          <button className="btn sm" disabled={img === 'busy'} onClick={() => imgInput.current?.click()} title={tr('Usa as cores, a luz e a composição de uma foto ou vídeo (a imagem não vai no fundo).', 'Usa los colores, la luz y la composición de una foto o video (la imagen no va en el fondo).')}>
            {img === 'busy' ? tr('Analisando…', 'Analizando…') : tr('Cores de uma imagem…', 'Colores de una imagen…')}
          </button>
          <button className="btn sm ghost" onClick={onClose} title={tr('Fechar (Esc)', 'Cerrar (Esc)')}>✕</button>
        </header>

        <div className="est-body">
          <section className="est-left">
            <div className="est-stage">
              {g ? <Background bg={result()} res={960} /> : <><Preview vals={vals} /><EstLayer params={vals} /></>}
              {lyric && <div className="est-lyric">{tr('Grande é o Senhor\ne mui digno de louvor', 'Grande es el Señor\ny digno de alabanza')}</div>}
              <div className="est-tag">{g ? g.name : `${nameOf(look)} · ${nameOf(fin)} · ${nameOf(pal)}`}</div>
            </div>
            {img === 'error' && (
              <div className="est-warn">
                {tr('Não consegui ler essa imagem ou vídeo.', 'No pude leer esa imagen o video.')}
                <button className="btn sm" onClick={() => setImg(null)}>OK</button>
              </div>
            )}
            {risk > 0.5 && (
              <div className="est-warn">
                {tr('A letra pode ficar difícil de ler neste fundo.', 'La letra puede costar leerse sobre este fondo.')}
                <button className="btn sm" onClick={() => set({ bright: Math.max(0.3, Number(vals.bright) - 0.3) })}>{tr('Escurecer', 'Oscurecer')}</button>
                <button className="btn sm" onClick={() => { set({ fin: 'fundido-para-letra' }); }}>{tr('Fundo para letra', 'Fondo para letra')}</button>
              </div>
            )}
            {g ? (
              <div className="est-sliders">
                {g.params.map(p => (
                  <label key={p.key} className="est-sl" title={p.label}>
                    <span>{p.label}</span>
                    <input type="range" min={p.min} max={p.max} step={p.step} value={Number(gvals[p.key] ?? p.default)} onChange={e => setG(p.key, +e.target.value)} />
                    <output>{Number(gvals[p.key] ?? p.default).toFixed(2)}</output>
                  </label>
                ))}
                <div className="est-layer">
                  <GenColors g={g} vals={gvals} set={setG} remove3={() => setGvals(({ c3: _d, ...rest }) => rest)} />
                  <span style={{ flex: 1 }} />
                  <button className="btn sm" onClick={() => setGvals(defaultsFor(g))}>{tr('Ajustes de fábrica', 'Ajustes de fábrica')}</button>
                </div>
              </div>
            ) : <>
            <div className="est-actions">
              <button className="btn sm" onClick={() => setVals(v => ({ ...randomDesign(), music: v.music, pulse: v.pulse, safe: v.safe, layer: v.layer, layerA: v.layerA }))}>{tr('Surpresa', 'Sorpresa')}</button>
              <button className={`btn sm ${isFav ? 'on' : ''}`} onClick={() => setFavs(f => (isFav ? f.filter(x => x !== look.id) : [...f, look.id]))}>
                {isFav ? tr('Nos favoritos', 'En favoritos') : tr('Favoritar visual', 'Marcar favorito')}
              </button>
              <label className={`btn sm ${lyric ? 'on' : ''}`}><input type="checkbox" hidden checked={lyric} onChange={e => setLyric(e.target.checked)} />{tr('Ver com letra', 'Ver con letra')}</label>
              <button className="btn sm" onClick={() => setVals({ ...EST_DEFAULTS, look: vals.look })}>{tr('Ajustes de fábrica', 'Ajustes de fábrica')}</button>
              {canBake() && !camLook && <button className="btn sm" disabled={typeof bake === 'number'} onClick={doBake} title={tr('Grava 12 segundos em vídeo que repete sem emenda. Use em computadores fracos.', 'Graba 12 segundos en un video que se repite sin corte. Úsalo en computadoras débiles.')}>
                {typeof bake === 'number' ? `${tr('Gravando', 'Grabando')} ${Math.round(bake * 100)}%` : tr('Gravar vídeo (PC fraca)', 'Grabar video (PC débil)')}
              </button>}
            </div>
            {typeof bake === 'string' && (
              <div className={`est-warn ${bake === 'error' ? '' : 'ok'}`}>
                {bake === 'error' ? tr('Não foi possível gravar o vídeo.', 'No se pudo grabar el video.') : tr('Vídeo salvo em Mídias.', 'Video guardado en Medios.')}
                {bake !== 'error' && <button className="btn sm" onClick={() => { onApply({ type: 'video', value: bake }); onClose(); }}>{tr('Usar o vídeo', 'Usar el video')}</button>}
                <button className="btn sm" onClick={() => setBake(null)}>OK</button>
              </div>
            )}
            {camLook && (
              <div className="est-cam">
                <span>{tr('Câmera', 'Cámara')}</span>
                {!camAllowed() ? (
                  <em>{tr('A câmera só aparece nas telas do PC do Avivo.', 'La cámara solo aparece en las pantallas de la PC de Avivo.')}</em>
                ) : cams === null ? (
                  <em>{tr('Procurando câmeras…', 'Buscando cámaras…')}</em>
                ) : cams.length === 0 ? (
                  <em>{tr('Nenhuma câmera neste PC. Ligue uma webcam ou a Câmera virtual do OBS e toque em Atualizar.', 'Ninguna cámara en esta PC. Conecta una webcam o la Cámara virtual de OBS y toca Actualizar.')}</em>
                ) : (
                  <select value={String(vals.cam ?? '')} onChange={e => { const c = cams.find(x => x.id === e.target.value); set({ cam: c?.id ?? '', camLabel: c?.label ?? '' }); }}>
                    <option value="">{tr('A primeira que houver', 'La primera que haya')}</option>
                    {cams.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                )}
                {camAllowed() && <button className="btn sm" onClick={() => setCams(null)}>{tr('Atualizar', 'Actualizar')}</button>}
                <button className={`btn sm ${Number(vals.camMirror) === 1 ? 'on' : ''}`} onClick={() => set({ camMirror: Number(vals.camMirror) === 1 ? 0 : 1 })}>{tr('Espelhar', 'Espejar')}</button>
                <small>{tr('Dica: para usar a saída do OBS, toque em "Iniciar câmera virtual" no OBS e escolha "OBS Virtual Camera". Máscaras e efeitos estão na aba Acabamento.', 'Consejo: para usar la salida de OBS, toca "Iniciar cámara virtual" en OBS y elige "OBS Virtual Camera". Las máscaras y efectos están en la pestaña Acabado.')}</small>
              </div>
            )}
            <div className="est-layer">
              <span>{tr('Camada', 'Capa')}</span>
              {LAYERS.map(l => <button key={l.id} className={`btn sm ${(vals.layer ?? 'none') === l.id ? 'on' : ''}`} onClick={() => set({ layer: l.id })}>{l.label}</button>)}
            </div>
            <div className="est-sliders">
              {lookKnobs(look.id).map(k => (
                <label key={k.key} className="est-sl">
                  <span>{k.label}</span>
                  <input type="range" min={0} max={1} step={0.05} value={Number(vals[k.key] ?? 0.5)} onChange={e => set({ [k.key]: Number(e.target.value) })} />
                  <output>{Number(vals[k.key] ?? 0.5).toFixed(2)}</output>
                </label>
              ))}
              {EST_SLIDERS.filter((s, i) => s.key !== 'k1' && s.key !== 'k2').filter((s, i) => more || i < 4 || s.key === 'music' || s.key === 'safe' || (s.key === 'layerA' && (vals.layer ?? 'none') !== 'none')).map(s => (
                <label key={s.key} className="est-sl" title={s.hint}>
                  <span>{s.label}</span>
                  <input type="range" min={s.min} max={s.max} step={s.step} value={Number(vals[s.key] ?? s.def)} onChange={e => set({ [s.key]: Number(e.target.value) })} />
                  <output>{Number(vals[s.key] ?? s.def).toFixed(2)}</output>
                </label>
              ))}
              <button className="est-more" onClick={() => setMore(m => !m)}>{more ? tr('Menos ajustes', 'Menos ajustes') : tr('Mais ajustes', 'Más ajustes')}</button>
            </div>
            <div className="est-code">
              <span>{tr('Código Avivo', 'Código Avivo')}</span>
              <input value={code} placeholder={tr('Cole um código para abrir um design', 'Pega un código para abrir un diseño')} onChange={e => {
                setCode(e.target.value);
                const d = decodeDesign(e.target.value);
                if (d) setVals(d);
              }} />
              <button className="btn sm" onClick={() => { const c = encodeDesign(vals); setCode(c); navigator.clipboard?.writeText(c).catch(() => {}); }}>{tr('Copiar código', 'Copiar código')}</button>
            </div>
            </>}
          </section>

          <section className="est-right">
            <div className="est-tabs">
              <button className={tab === 'look' ? 'on' : ''} onClick={() => setTab('look')}>{tr('Visual', 'Visual')} <i>{LOOKS.length + GENERATORS.length}</i></button>
              <button className={tab === 'fin' ? 'on' : ''} disabled={!!g} title={g ? tr('Os clássicos têm cores e acabamento próprios', 'Los clásicos tienen colores y acabado propios') : undefined} onClick={() => setTab('fin')}>{tr('Acabamento', 'Acabado')} <i>{FINISHES.length}</i></button>
              <button className={tab === 'pal' ? 'on' : ''} disabled={!!g} onClick={() => setTab('pal')}>{tr('Cor', 'Color')} <i>{PALETTES.length + (img && typeof img === 'object' ? 1 : 0)}</i></button>
              <input className="est-search" value={q} onChange={e => setQ(e.target.value)} placeholder={tr('Buscar…', 'Buscar…')} />
            </div>
            {tab !== 'pal' && (
              <div className="gen-chips est-chips">
                {tab === 'look' && img && typeof img === 'object' && (
                  <button className={`gen-chip est-imgchip ${cat === 'img' ? 'on' : ''}`} onClick={() => setCat('img')} title={tr('Os visuais mais parecidos com a imagem, com as cores dela', 'Los visuales más parecidos a la imagen, con sus colores')}>
                    <img src={img.thumb} alt="" />{tr('Da imagem', 'De la imagen')} <i>{img.looks.length}</i>
                  </button>
                )}
                <button className={`gen-chip ${cat === 'todos' ? 'on' : ''}`} onClick={() => setCat('todos')}>{tr('Todos', 'Todos')}</button>
                {tab === 'look' && <button className={`gen-chip ${cat === 'favs' ? 'on' : ''}`} onClick={() => setCat('favs')}>{tr('Favoritos', 'Favoritos')} <i>{favs.length}</i></button>}
                {cats.map(c => <button key={c.id} className={`gen-chip ${cat === c.id ? 'on' : ''}`} onClick={() => setCat(c.id)}>{c.label}</button>)}
                {tab === 'look' && <button className={`gen-chip ${cat === 'gen' ? 'on' : ''}`} onClick={() => setCat('gen')}>{tr('Clássicos', 'Clásicos')} <i>{GENERATORS.length}</i></button>}
              </div>
            )}
            <div className="est-grid">
              {items.map(x => {
                const on = !g && vals[field] === x.id;
                const tv = { ...EST_DEFAULTS, look: vals.look, fin: vals.fin, pal: vals.pal, [field]: x.id };
                return (
                  <button key={x.id} className={`est-card ${on ? 'on' : ''}`} onClick={() => set({ [field]: x.id })} title={nameOf(x)}>
                    <Thumb vals={tv} />
                    <span>{nameOf(x)}</span>
                    {tab === 'look' && favs.includes(x.id) && <em className="est-fav" aria-label={tr('Favorito', 'Favorito')} />}
                  </button>
                );
              })}
              {gens.map(x => (
                <button key={x.id} className={`est-card ${gen === x.id ? 'on' : ''}`} onClick={() => pickGen(x.id)} title={x.description ? `${x.name}\n${x.description}` : x.name}>
                  <GenCardThumb id={x.id} />
                  <span>{x.name}</span>
                </button>
              ))}
              {!items.length && !gens.length && <div className="muted est-empty">{tr('Nada encontrado.', 'No se encontró nada.')}</div>}
            </div>
          </section>
        </div>

        <footer className="est-foot">
          <span className="muted">{tr('Setas ← → trocam o visual. Passe o mouse numa miniatura para vê-la em movimento.', 'Flechas ← → cambian el visual. Pasa el mouse sobre una miniatura para verla en movimiento.')}</span>
          <button className="btn" onClick={onClose}>{tr('Cancelar', 'Cancelar')}</button>
          {remember && <button className="btn" onClick={() => { remember.run(result()); onClose(); }}>{remember.label}</button>}
          <button className="btn primary" onClick={() => { onApply(result()); onClose(); }}>{applyLabel}</button>
        </footer>
      </div>
    </div>, document.body)
  );
}
