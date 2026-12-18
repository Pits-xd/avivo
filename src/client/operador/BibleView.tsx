import { openMenu, type MenuItem } from './ContextMenu';
import { slideMenu, moreItems } from './menus';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useOp, sameItem } from './ctx';
import { api } from '../api';
import { t, tr, lang as uiLangNow } from '../i18n';
import { BOOKS, bookName } from '../../shared/bible/books';
import { formatRef, parseReference } from '../../shared/bible/reference';
import type { BibleRef } from '../../shared/bible/types';
import type { LiveItem } from '../../shared/types';
import { Icon } from './icons';
import { useVoice } from '../voice/useVoice';
import { MicSelect } from './MicSelect';
import { Splitter, clamp, useSizes } from './Resizable';
import { Stage1080, useOutputAspect } from '../outputs/Stage1080';
import { usePreviewState } from './previewState';
import { Screen } from '../outputs/Screen';
import { emptyLoc, locKey, bookCandidates, type Loc } from '../../shared/bible/locator';
import './search-ui.css';
import { ThemePicker, ThemeThumb } from './ThemePicker';
import { fullTheme, setThemeDefault, type Theme } from '../../shared/theme';
import { HISTORY_EVENT, readHistory } from '../bibleHistory';
import { ChatTopButton } from '../chat/ChatDock';

type Meta = Awaited<ReturnType<typeof api.bibles>>[number];

/** Color por grupo de libros (Pentateuco, Históricos, Poéticos, Profetas, Evangelios, Hechos, Cartas, Apocalipsis). */
function bookColor(n: number) {
  if (n <= 5) return '#7a4b2c';
  if (n <= 17) return '#d9822b';
  if (n <= 22) return '#c62828';
  if (n <= 39) return '#8e3a8e';
  if (n <= 43) return '#3d4aa8';
  if (n === 44) return '#1e9bbf';
  if (n <= 65) return '#138a5b';
  return '#7cb342';
}
const LANGS: [string, string][] = [['pt', 'Português'], ['es', 'Español'], ['en', 'English'], ['uk', 'Українська']];
/** Opciones del selector de versión agrupadas por idioma. */
function VersionOptions({ list, exclude, check }: { list: Meta[]; exclude?: string; check?: boolean }) {
  const known = new Set(LANGS.map(l => l[0]));
  const groups: [string, Meta[]][] = [...LANGS.map(([k, label]) => [label, list.filter(b => b.lang === k)] as [string, Meta[]]), [tr('Outras', 'Otras'), list.filter(b => !known.has(b.lang))]];
  return <>{groups.filter(g => g[1].length).map(([label, bs]) => (
    <optgroup key={label} label={label}>
      {bs.filter(b => b.id !== exclude).map(b => <option key={b.id} value={b.id}>{check ? '✓ ' : ''}{b.abbr} — {b.name}</option>)}
    </optgroup>
  ))}</>;
}

const abbr = (n: number, lang: string) => {
  const b = BOOKS[n - 1];
  const a = b.abbr[0];
  const pretty = a.replace(/^(\d)/, '$1').replace(/^(\d?)(\w)/, (_m, d, c) => d + c.toUpperCase());
  return lang === 'es' && n === 43 ? 'Jn' : pretty;
};

/** Columnas para que la cuadrícula llene el espacio (casi cuadrada). */
const cols = (n: number) => Math.max(4, Math.ceil(Math.sqrt(n * 1.3)));
const fs = (n: number) => (n > 100 ? '13px' : n > 50 ? '17px' : n > 25 ? '22px' : undefined);

/** Hasta 50 números por página: Salmos (150) o Salmos 119 (176 versículos) quedan en varias páginas grandes. */
const PAGE = 50;

/** Cuadrícula de capítulos o versículos, con páginas (1–50, 51–100…) cuando son muchos. */
function NumPager({ kind, total, current, color, title, onPick, onDouble }: {
  kind: 'ch' | 'vs'; total: number; current: number; color: string; title: React.ReactNode;
  onPick: (n: number) => void; onDouble?: (n: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const curPage = current > 0 ? Math.min(pages - 1, Math.floor((current - 1) / PAGE)) : 0;
  const [page, setPage] = useState(curPage);
  // La página sigue al capítulo/versículo elegido (y vuelve a la primera al cambiar de libro).
  useEffect(() => { setPage(curPage); }, [curPage, total]);
  const pg = Math.min(page, pages - 1);
  const from = pg * PAGE + 1;
  const to = Math.min(total, from + PAGE - 1);
  const n = to - from + 1;
  // Con páginas, todas usan la misma cuadrícula (la última no se ve más grande que las otras).
  const sizeFor = pages > 1 ? PAGE : total;
  return (
    <div className="bv-col">
      <div className="bv-sec-h">
        <div className="t">{title}</div>
        {pages > 1 && (
          <span className="bv-pages">
            {Array.from({ length: pages }, (_, i) => (
              <button key={i} className={i === pg ? 'on' : ''} onClick={() => setPage(i)}>{i * PAGE + 1}–{Math.min(total, (i + 1) * PAGE)}</button>
            ))}
          </span>
        )}
      </div>
      <div className={`bv-grid ${kind}`} style={{ gridTemplateColumns: `repeat(${cols(sizeFor)}, 1fr)`, ['--g' as string]: color, fontSize: fs(sizeFor) }}>
        {Array.from({ length: n }, (_, i) => from + i).map(x => (
          <div key={x} className={x === current ? 'on' : ''} onClick={() => onPick(x)} onDoubleClick={onDouble ? () => onDouble(x) : undefined}>{x}</div>
        ))}
      </div>
    </div>
  );
}

/** Biblia a pantalla completa, con la misma organización que la Biblia de Holyrics. */
const BV_DEFAULT = { left: 330 };

export function BibleView() {
  const op = useOp();
  const uiLang = uiLangNow;
  const [bibles, setBibles] = useState<Meta[]>([]);
  const [version, setVersion] = useState<string>(op.settings.bibleVersion || '');
  const [version2, setVersion2] = useState<string>(op.settings.bibleVersion2 || '');
  const [count, setCount] = useState<1 | 2>(op.settings.bibleVersion2 ? 2 : 1);
  const [book, setBook] = useState(43);
  const [chapter, setChapter] = useState(3);
  const [verse, setVerse] = useState<number | null>(null);
  const [item, setItem] = useState<LiveItem | null>(null);
  const [loc, setLoc] = useState<Loc | null>(null);
  const counts = useRef(new Map<number, number[]>());
  const [overlay, setOverlay] = useState<null | 'fav' | 'hist' | 'search'>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<Awaited<ReturnType<typeof api.bibleSearch>>>([]);
  // El historial lo anota el operador con todo lo que sale al aire (bibleHistory.ts); aquí solo se muestra.
  const [history, setHistory] = useState<BibleRef[]>(readHistory);
  useEffect(() => {
    const h = () => setHistory(readHistory());
    window.addEventListener(HISTORY_EVENT, h);
    return () => window.removeEventListener(HISTORY_EVENT, h);
  }, []);
  const favs: BibleRef[] = op.settings.bibleFavorites ?? [];
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.bibles().then(list => {
      setBibles(list);
      if (!list.some(b => b.id === version)) setVersion(list.find(b => b.lang === 'pt')?.id ?? list[0]?.id ?? '');
      if (!version2) setVersion2(list.find(b => b.lang === 'es')?.id ?? '');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lang = bibles.find(b => b.id === version)?.lang ?? 'pt';
  // Proyectar solo (modo Predicación): abre el capítulo y manda la cita al vivo.
  const loadRef = useRef<((ref: BibleRef, live: boolean) => Promise<void>) | null>(null);
  // Columna de versículos ajustable (Resizable.tsx).
  const bvSizes = useSizes('biblia', BV_DEFAULT);
  const [leftW, setLeftWState] = useState(bvSizes.sizes.left);
  useEffect(() => setLeftWState(bvSizes.sizes.left), [bvSizes.sizes.left]);
  const leftBase = useRef(leftW);
  const setLeftW = (v: number) => setLeftWState(v);
  useEffect(() => { const down = () => { leftBase.current = leftW; }; window.addEventListener('pointerdown', down, true); return () => window.removeEventListener('pointerdown', down, true); }, [leftW]);
  const voice = useVoice(op.live, lang, version, r => { loadRef.current?.({ book: r.book, chapter: r.chapter, from: r.from, to: r.to }, true); }, op.settings.voiceDevice);
  const v2 = count === 2 && version2 && version2 !== version ? version2 : null;

  /** Carga el capítulo; si hay versículo, lo selecciona y opcionalmente lo manda al vivo. */
  const load = useCallback(async (ref: BibleRef, live: boolean) => {
    if (!version) return;
    // Una versión de internet (NAA…) puede fallar sin conexión: se avisa en vez de quedar en silencio.
    const r = await api.bibleSlides({ book: ref.book, chapter: ref.chapter }, version, v2).catch((e: Error) => ({ slides: [] as LiveItem['slides'], error: e.message }));
    if (!r.slides.length) { op.toastMsg(('error' in r && r.error && r.error !== 'Not Found') ? r.error : t.bible.notFound); return; }
    const it: LiveItem = { kind: 'bible', title: formatRef({ book: ref.book, chapter: ref.chapter }, lang), slides: r.slides, refId: `${version}:${v2 ?? ''}:${ref.book}:${ref.chapter}` };
    setItem(it); setBook(ref.book); setChapter(ref.chapter); setVerse(ref.from ?? null);
    const idx = ref.from ? Math.max(0, it.slides.findIndex(s => s.label === `${ref.chapter}:${ref.from}`)) : -1;
    op.setPreview({ item: it, index: idx });
    if (live && idx >= 0) op.goLive(it, idx);
  }, [version, v2, lang, op]);
  loadRef.current = load;

  // Primera carga y al cambiar versiones.
  useEffect(() => {
    if (version) load({ book, chapter, from: verse ?? undefined }, false);
    if (version) op.saveSettings({ bibleVersion: version, bibleVersion2: count === 2 ? version2 : null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, version2, count]);

  const isLive = sameItem(item, op.live.state.item);
  const liveIdx = isLive ? op.live.state.index : -1;
  const curVerse = useMemo(() => {
    const i = liveIdx >= 0 ? liveIdx : op.preview.index;
    const lab = item?.slides[i]?.label;
    return lab ? +lab.split(':')[1] : verse;
  }, [liveIdx, op.preview.index, item, verse]);
  const verseCount = item ? new Set(item.slides.map(s => s.label)).size : 0;

  useEffect(() => {
    const i = liveIdx >= 0 ? liveIdx : op.preview.index;
    // Solo se mueve la lista si el versículo quedó fuera de vista (al pasar con ←/→, la voz o el vivo). Un clic en un
    // versículo que ya se ve no mueve nada. Antes se centraba siempre (y scrollIntoView movía también los paneles de
    // afuera): todo subía y bajaba con cada clic.
    const list = listRef.current;
    const el = i >= 0 ? (list?.children[i] as HTMLElement | undefined) : undefined;
    if (!list || !el) return;
    const top = el.offsetTop - (el.offsetParent === list ? 0 : list.offsetTop), bottom = top + el.offsetHeight;
    if (top < list.scrollTop) list.scrollTo({ top: top - 4, behavior: 'smooth' });
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTo({ top: bottom - list.clientHeight + 4, behavior: 'smooth' });
  }, [liveIdx, op.preview.index, item]);
  // Vista previa del versículo: opcional y apagada por defecto (la lista ya marca el elegido en azul).
  const [showPrev, setShowPrev] = useState(() => { try { return localStorage.getItem('avivo.bible.preview') === '1'; } catch { return false; } });
  const togglePrev = () => setShowPrev(v => { try { localStorage.setItem('avivo.bible.preview', v ? '0' : '1'); } catch { /* sin almacenamiento */ } return !v; });

  const goIndex = (i: number) => { if (!item) return; op.setPreview({ item, index: i }); op.goLive(item, i); };
  // Flechas como en Holyrics: si hay un versículo al aire, mueven ESE versículo aunque se esté viendo otro capítulo
  // (para preparar el siguiente); sin nada al aire solo mueven la selección azul, que se proyecta con Enter.
  const liveBible = op.live.state.item?.kind === 'bible' ? op.live.state.item : null;
  const step = (d: number) => {
    if (!item) return;
    if (isLive) { goIndex(Math.max(0, Math.min(item.slides.length - 1, liveIdx + d))); return; }
    if (liveBible) { op.live.send({ t: 'goto', index: Math.max(0, Math.min(liveBible.slides.length - 1, op.live.state.index + d)) }); return; }
    op.setPreview({ item, index: Math.max(0, Math.min(item.slides.length - 1, Math.max(0, op.preview.index) + d)) });
  };
  // Clic = seleccionar (azul); doble clic o Enter = proyectar (verde).
  const pick = (i: number) => { if (item) op.setPreview({ item, index: i }); };
  const selectVerse = (v: number, live = false) => { if (!item) return; const i = item.slides.findIndex(s => s.label === `${chapter}:${v}`); if (i >= 0) { setVerse(v); if (live) goIndex(i); else pick(i); } };

  // Buscador rápido al estilo Holyrics: escribir abre la ventanita Libro → Capítulo → Versículo.
  useEffect(() => {
    if (!version) return;
    api.verseCounts(version).then(all => { counts.current = new Map(all.map((c, i) => [i + 1, c])); }).catch(() => {});
  }, [version]);

  useEffect(() => {
    const ctx = {
      chapters: (b: number) => BOOKS[b - 1].chapters,
      verses: (b: number, c: number) => counts.current.get(b)?.[c - 1] || 176,
      lang: uiLang,
    };
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      if (e.ctrlKey || e.metaKey || e.altKey || op.editing || op.modal) return;
      const typing = /^[\p{L}\d]$/u.test(e.key);
      if (loc || typing) {
        if (!loc && !typing) return;
        const r = locKey(loc ?? emptyLoc(), e.key === 'Tab' && e.shiftKey ? 'Shift+Tab' : e.key, ctx);
        if (r.cancel) setLoc(null);
        // Al completar, el cuadro se cierra y el versículo queda SELECCIONADO (azul); Enter lo proyecta.
        else if (r.done) { setLoc(null); load(r.done, false); }
        else if (loc || r.loc.text || r.loc.book) setLoc(r.loc);
        e.preventDefault(); e.stopImmediatePropagation();
        return;
      }
      if (e.key === 'Enter' && op.preview.index >= 0 && item) { goIndex(op.preview.index); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { step(1); e.preventDefault(); e.stopImmediatePropagation(); }
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') { step(-1); e.preventDefault(); e.stopImmediatePropagation(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const toggleFav = () => {
    if (!curVerse) return;
    const r = { book, chapter, from: curVerse };
    const has = favs.some(f => f.book === r.book && f.chapter === r.chapter && f.from === r.from);
    op.saveSettings({ bibleFavorites: has ? favs.filter(f => !(f.book === r.book && f.chapter === r.chapter && f.from === r.from)) : [r, ...favs] });
  };
  const isFav = !!curVerse && favs.some(f => f.book === book && f.chapter === chapter && f.from === curVerse);
  // Menú de una cita (chip de historial/favoritos o resultado de búsqueda). "Tirar da lista" solo donde hay lista.
  const sameRef = (a: BibleRef, c: BibleRef) => a.book === c.book && a.chapter === c.chapter && a.from === c.from;
  const refMenu = (r: BibleRef, from?: 'fav' | 'hist'): MenuItem[] => {
    const fav = favs.some(f => sameRef(f, r));
    return [
      { title: formatRef(r, lang) },
      { label: tr('Abrir', 'Abrir'), run: () => void load(r, false) },
      { label: tr('Projetar', 'Proyectar'), kbd: tr('Clique', 'Clic'), run: () => void load(r, true) },
      { label: tr('Favorito', 'Favorito'), checked: fav, run: () => op.saveSettings({ bibleFavorites: fav ? favs.filter(f => !sameRef(f, r)) : [r, ...favs] }) },
      ...(from ? ['sep' as const, { label: tr('Tirar da lista', 'Quitar de la lista'), danger: true, run: () => {
        if (from === 'fav') op.saveSettings({ bibleFavorites: favs.filter(f => !sameRef(f, r)) });
        else { // el historial vive en localStorage (bibleHistory.ts): se reescribe igual y se avisa con el mismo evento
          try { localStorage.setItem('avivo.bibleHistory', JSON.stringify(history.filter(h => !sameRef(h, r)))); } catch { /* sin almacenamiento */ }
          window.dispatchEvent(new CustomEvent(HISTORY_EVENT));
        }
      } }] : []),
      ...moreItems(op),
    ];
  };
  // Menú de las versiones: cambiar la principal (y la segunda si hay dos).
  const versionMenu = (): MenuItem[] => {
    const pickList = (cur: string, set: (id: string) => void, skip?: string): MenuItem[] => bibles.filter(x => x.id !== skip).map(x => ({ label: `${x.abbr} — ${x.name}`, checked: x.id === cur, run: () => set(x.id) }));
    return [
      { title: tr('Versão da Bíblia', 'Versión de la Biblia') },
      { label: tr('Versão principal', 'Versión principal'), sub: pickList(version, setVersion) },
      ...(count === 2 ? [{ label: tr('Segunda versão', 'Segunda versión'), sub: pickList(version2, setVersion2, version) }] : []),
      ...moreItems(op),
    ];
  };
  const license = bibles.find(b => b.id === version)?.license;

  return (
    <div className="bv" style={{ gridTemplateColumns: `${leftW}px 1fr` }}>
      <Splitter style={{ left: leftW }} onDrag={dx => setLeftW(clamp(leftBase.current + dx, 240, 760))} onEnd={() => bvSizes.save({ left: leftW })} onReset={bvSizes.reset} />
      {/* Columna izquierda: versículos del capítulo */}
      <div className="bv-left">
        <button className="bv-back" onClick={() => op.setTab('letras')}><Icon name="music" size={18} /> {tr('Ir para Letras', 'Ir a Letras')}</button>
        <div className="bv-title">{bookName(book, uiLang)}: {chapter}</div>
        <div className="bv-versions" onContextMenu={e => openMenu(e, versionMenu())}>
          <select className="bv-ver" value={version} onChange={e => setVersion(e.target.value)}>
            <VersionOptions list={bibles} />
          </select>
          {count === 2 && (
            <select className="bv-ver" value={version2} onChange={e => setVersion2(e.target.value)}>
              <VersionOptions list={bibles} exclude={version} check />
            </select>
          )}
        </div>
        <div className="bv-verses" ref={listRef}>
          {item?.slides.map((s, i) => (
            <div key={i} className={`bv-verse ${op.preview.index === i && sameItem(op.preview.item, item) ? 'sel' : ''} ${liveIdx === i ? 'live' : ''}`} onClick={() => pick(i)} onDoubleClick={() => goIndex(i)} onContextMenu={e => openMenu(e, slideMenu(op, item, i))}>
              <span className="n">{s.label.split(':')[1]}</span> – {s.lines[0]}
              {s.lines[1] && <div className="t2">{s.lines[1]}</div>}
            </div>
          ))}
        </div>
        {voice.status !== 'off' && (
          <div className={`bv-voice ${voice.status}`}>
            <div className="bv-voice-head">
              <span className="bv-voice-mic" style={{ ['--lvl' as string]: voice.level }} />
              <b>{voice.status === 'loading' ? tr('Preparando a voz…', 'Preparando la voz…') : voice.status === 'error' ? tr('Voz', 'Voz') : tr('Ouvindo', 'Escuchando')}</b>
              <button onClick={voice.stop}>{tr('Pausar', 'Pausar')}</button>
            </div>
            <MicSelect compact />
            {voice.micNote && voice.status !== 'error' && <div className="mic-note">{voice.micNote}</div>}
            {voice.status === 'error' ? <div className="bv-voice-err">{voice.error}</div> : (
              <>
                {op.live.state.item?.kind === 'bible' && <div className="bv-voice-bar" title={tr('Quanto do versículo ao vivo já foi lido', 'Cuánto se leyó del versículo en vivo')}><i style={{ width: `${Math.round(voice.progress * 100)}%` }} /></div>}
                <label className="bv-auto">
                  <input type="checkbox" checked={voice.auto} onChange={e => voice.setAuto(e.target.checked)} />
                  <span>{tr('Projetar sozinho quando disser livro, capítulo e versículo', 'Proyectar solo cuando diga libro, capítulo y versículo')}</span>
                </label>
                <div className="bv-voice-heard">{voice.heard || tr('Diga uma citação (ex.: João capítulo três versículo dezesseis) ou leia o versículo ao vivo.', 'Di una cita (ej.: João capítulo três versículo dezesseis) o lee el versículo en vivo.')}</div>
                {voice.suggestions.map((sg, i) => {
                  const ref = { book: sg.ref.book, chapter: sg.ref.chapter, from: sg.ref.from, to: sg.ref.to };
                  return (
                    <div key={sg.key} className={`bv-sug ${i === 0 ? 'new' : ''} ${sg.projected ? 'done' : ''}`}>
                      <span className="bv-sug-ref">{formatRef(ref, lang)}</span>
                      {sg.projected
                        ? <span className="bv-sug-live">{tr('Ao vivo', 'En vivo')}</span>
                        : <button className="go" title={tr('Projetar no telão', 'Proyectar en el telão')} onClick={() => { load({ ...ref, from: ref.from ?? 1 }, true); voice.dismiss(sg.key); }}>{tr('Projetar', 'Proyectar')}</button>}
                      <button title={tr('Abrir sem projetar', 'Abrir sin proyectar')} onClick={() => load(ref, false)}>{tr('Ver', 'Ver')}</button>
                      <button title={tr('Descartar', 'Descartar')} className="x" onClick={() => voice.dismiss(sg.key)}>×</button>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        )}
        {showPrev && <BiblePreview />}
        <div className="bv-license">{license}</div>
        <div className="bv-foot">
          <div className="bv-tools">
            <button title={tr('Ao vivo', 'Al vivo')} onClick={() => item && goIndex(Math.max(0, op.preview.index))}><Icon name="play" /></button>
            <button title={tr('Favorito', 'Favorito')} className={isFav ? 'on' : ''} onClick={toggleFav}>{isFav ? '♥' : '♡'}</button>
            <button title={tr('Buscar palavra', 'Buscar palabra')} onClick={() => setOverlay('search')}><Icon name="search" /></button>
            <button title={tr('Voz: projeta as citações que o pregador diz e passa os versículos enquanto são lidos', 'Voz: proyecta las citas que dice el predicador y pasa los versículos mientras se leen')} className={voice.status === 'on' || voice.status === 'loading' ? 'on' : ''} onClick={voice.toggle}><Icon name="mic" /> <span className="bv-voz">{voice.status === 'on' ? tr('Voz ligada', 'Voz encendida') : voice.status === 'loading' ? tr('Voz…', 'Voz…') : tr('Voz', 'Voz')}</span></button>
            <button title={tr('Mostrar ou esconder a prévia do versículo', 'Mostrar u ocultar la vista previa del versículo')} className={`bv-prevbtn ${showPrev ? 'on' : ''}`} onClick={togglePrev}>{tr('Prévia', 'Vista previa')}</button>
          </div>
          <BibleThemeButton />
          <div className="bv-count">
            <div className="row" style={{ gap: 0 }}>
              {[1, 2].map(n => <button key={n} className={count === n ? 'on' : ''} onClick={() => setCount(n as 1 | 2)}>{n}</button>)}
            </div>
            <button className="cfg" onClick={() => op.setModal('tools')}>{tr('Configurações', 'Configuración')}</button>
          </div>
        </div>
      </div>

      {/* Derecha: libros, capítulos y versículos */}
      <div className="bv-right">
        <div className="bv-top">
          <button className={overlay === 'fav' ? 'on' : ''} onClick={() => setOverlay(o => (o === 'fav' ? null : 'fav'))}>♥ {tr('Favoritos', 'Favoritos')}</button>
          <button className={overlay === 'hist' ? 'on' : ''} onClick={() => setOverlay(o => (o === 'hist' ? null : 'hist'))}>⟲ {t.bible.history}</button>
          {import.meta.env.MODE !== 'web' && <ChatTopButton />}
        </div>
        {/* Favoritos / Histórico: una tira chiquita arriba con las citas (no tapa los libros), como en Holyrics. */}
        {/* Siempre presente (vacía y sin alto cuando está cerrada) para no correr las filas de la grilla. */}
        <div className={`bv-strip ${overlay === 'fav' || overlay === 'hist' ? '' : 'off'}`}>
        {(overlay === 'fav' || overlay === 'hist') && (
          <>
            {(overlay === 'fav' ? favs : history).map((r, i) => {
              const txt = formatRef(r, lang);
              const k = txt.lastIndexOf(' ');
              return (
                <button key={i} className="bv-chip" onClick={() => load(r, true)} onContextMenu={e => openMenu(e, refMenu(r, overlay === 'fav' ? 'fav' : 'hist'))} title={txt}>
                  <span>{k > 0 ? txt.slice(0, k) : txt}</span><b>{k > 0 ? txt.slice(k + 1) : ''}</b>
                </button>
              );
            })}
            {!(overlay === 'fav' ? favs : history).length && (
              <span className="dim" style={{ fontSize: 11, padding: '0 8px' }}>{overlay === 'fav' ? tr('Sem favoritos ainda (♡ ao lado do versículo)', 'Sin favoritos todavía (♡ junto al versículo)') : tr('Nada ainda', 'Nada todavía')}</span>
            )}
          </>
        )}
        </div>
        {/* Tres partes separadas: libros, capítulos y versículos, cada una con su título. */}
        <div className="bv-sec">
        <div className="bv-sec-h">{tr('Livros', 'Libros')}</div>
        <div className="bv-books">
          {BOOKS.map(b => (
            <div key={b.n} className={`bv-book ${book === b.n ? 'on' : ''}`} style={{ background: bookColor(b.n) }}
              onClick={() => { setBook(b.n); setChapter(1); setVerse(null); load({ book: b.n, chapter: 1 }, false); }}>
              <b>{abbr(b.n, uiLang)}</b><span>{uiLang === 'es' ? b.es : b.pt}</span>
            </div>
          ))}
        </div>
        </div>
        <div className="bv-nums">
          <NumPager kind="ch" total={BOOKS[book - 1].chapters} current={chapter} color={bookColor(book)}
            title={<>{tr('Capítulos', 'Capítulos')} <span>· {uiLang === 'es' ? BOOKS[book - 1].es : BOOKS[book - 1].pt}</span></>}
            onPick={c => load({ book, chapter: c }, false)} />
          <NumPager kind="vs" total={verseCount} current={curVerse ?? 0} color={bookColor(book)}
            title={<>{tr('Versículos', 'Versículos')} <span>· {uiLang === 'es' ? BOOKS[book - 1].es : BOOKS[book - 1].pt} {chapter}</span></>}
            onPick={v => selectVerse(v)} onDouble={v => selectVerse(v, true)} />
        </div>
        <div className="bv-hint">{tr('Digite para localizar rápido o versículo · ↑↓ muda de versículo', 'Escribe para localizar rápido el versículo · ↑↓ cambia de versículo')}</div>
        {loc && <Locator loc={loc} lang={uiLang} counts={loc.book ? counts.current.get(loc.book) : undefined} />}

        {overlay === 'search' && (
          <div className="bv-overlay">
            <div className="row" style={{ marginBottom: 8 }}>
              <b className="grow">{tr('Buscar na Bíblia', 'Buscar en la Biblia')}</b>
              <button className="btn xs" onClick={() => setOverlay(null)}>✕</button>
            </div>
            {(
              <input className="input" autoFocus placeholder={tr('Palavras… (Enter)', 'Palabras… (Enter)')} value={query} onChange={e => setQuery(e.target.value)}
                onKeyDown={async e => { if (e.key === 'Enter' && query.trim()) setHits(await api.bibleSearch(version, query)); }} />
            )}
            <div className="bv-olist">
              {hits.map(h => ({ ref: { book: h.book, chapter: h.chapter, from: h.verse }, text: h.text })).map((x, i) => (
                <div key={i} className="lib-row" style={{ whiteSpace: 'normal' }} onClick={() => { load(x.ref, true); setOverlay(null); }} onContextMenu={e => openMenu(e, refMenu(x.ref))}>
                  <b style={{ color: 'var(--gold)', marginRight: 8 }}>{formatRef(x.ref, lang)}</b>{x.text}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Ventanita del buscador rápido (Libro / Capítulo / Versículo), como en Holyrics. */
function Locator({ loc, lang, counts }: { loc: Loc; lang: string; counts?: number[] }) {
  const cands = loc.stage === 'book' ? bookCandidates(loc.text, lang) : [];
  const sel = Math.min(loc.sel, Math.max(0, cands.length - 1));
  const name = loc.book ? bookName(loc.book, lang) : '';
  const nCh = loc.book ? BOOKS[loc.book - 1].chapters : 0;
  const nV = loc.book && loc.chapter ? counts?.[+loc.chapter - 1] : undefined;
  const none = loc.stage === 'book' && !!loc.text && !cands.length;
  return (
    <div className="loc">
      <span className="loc-esc">{tr('Esc para cancelar', 'Esc para cancelar')}</span>
      <div className="loc-step">{tr('Livro', 'Libro')}</div>
      <div className={`loc-val ${none ? 'err' : ''}`}>
        {loc.stage === 'book' ? (none ? tr('Nenhum resultado encontrado', 'Ningún resultado encontrado') : <>{loc.text}<span className="caret">_</span></>) : name}
      </div>
      {loc.stage === 'book' && cands.length > 0 && (
        <>
          <div className="loc-cands">{cands.slice(0, 18).map((m, i) => <span key={m.n} className={i === sel ? 'on' : ''}>{m.label}</span>)}</div>
          {cands.length > 1 && <div className="loc-tab">{tr('Tab para alternar · número ou espaço confirma', 'Tab para alternar · número o espacio confirma')}</div>}
        </>
      )}
      <div className="loc-step" style={{ marginTop: 18 }}>{tr('Capítulo', 'Capítulo')}</div>
      <div className="loc-val">{loc.stage === 'chapter' ? <>{loc.chapter}<span className="caret">_</span></> : loc.chapter}</div>
      {loc.stage === 'chapter' && <div className="loc-hint">{t.bible.chapters}: {nCh}</div>}
      <div className="loc-step" style={{ marginTop: 18 }}>{tr('Versículo', 'Versículo')}</div>
      <div className="loc-val">{loc.stage === 'verse' ? <>{loc.verse}<span className="caret">_</span></> : ''}</div>
      {loc.stage === 'verse' && nV ? <div className="loc-hint">{t.bible.verses}: {nV}</div> : null}
    </div>
  );
}

/**
 * Tema de la Biblia elegido ahí mismo (como Holyrics): miniatura del tema con ▾ → ventana de temas.
 * Cambia el tema por defecto de la Biblia (independiente del de las canciones) y, si hay un versículo
 * al aire, lo cambia en vivo.
 */
function BibleThemeButton() {
  const op = useOp();
  const [open, setOpen] = useState(false);
  const themes = ((op.settings.themes ?? []) as Theme[]).map(t => fullTheme(t));
  const id = op.settings.themeDefaults?.bible as string | undefined;
  const cur = themes.find(t => t.id === id);
  const pick = (th: Theme | null) => {
    op.saveSettings({ themeDefaults: th ? setThemeDefault(op.settings.themeDefaults, 'bible', th.id, true) : setThemeDefault(op.settings.themeDefaults, 'bible', id ?? '', false) });
    const st = op.live.state;
    if (th && st.item?.kind === 'bible') {
      op.live.send({ t: 'show', item: { ...st.item, theme: th }, index: st.index });
      if (th.bg) op.live.send({ t: 'background', bg: th.bg });
    }
    op.toastMsg(th ? `${tr('Tema da Bíblia', 'Tema de la Biblia')}: ${th.name}` : tr('Bíblia sem tema próprio', 'Biblia sin tema propio'));
  };
  return (
    <>
      <button className="bv-theme" title={`${tr('Tema da Bíblia', 'Tema de la Biblia')}: ${cur?.name ?? tr('padrão', 'predeterminado')} · ${tr('clique para trocar', 'clic para cambiar')}`} onClick={() => setOpen(true)}>
        {cur ? <ThemeThumb theme={cur} big /> : <Stage1080 className="bv-mini"><Screen state={op.live.state} opts={{ bgRes: 320, showMessage: false }} /></Stage1080>}
        <i>▾</i>
      </button>
      {open && <ThemePicker title={tr('Tema da Bíblia', 'Tema de la Biblia')} value={id} allowNone onPick={pick} onClose={() => setOpen(false)} />}
    </>
  );
}

/** Vista previa del versículo seleccionado (azul): cómo va a salir antes de proyectarlo. Doble clic lo proyecta. */
function BiblePreview() {
  const op = useOp();
  const st = usePreviewState();
  const aspect = useOutputAspect();
  if (!st || st.item?.kind !== 'bible') return null;
  return (
    <div className="bv-preview" onDoubleClick={() => op.goLive(op.preview.item!, op.preview.index)} title={tr('Duplo clique ou Enter: projetar', 'Doble clic o Enter: proyectar')}>
      <div className="pvdot">{tr('PRÉVIA', 'VISTA PREVIA')}</div>
      <Stage1080 className="screen preview" aspect={aspect} style={{ aspectRatio: String(aspect ?? 16 / 9), height: (aspect ?? 16 / 9) < 1 ? 240 : 150, width: 'auto', maxWidth: '100%', margin: '0 auto' }}>
        <Screen state={st} opts={{ bgRes: 480, showMessage: false, textStyle: { font: op.settings.fontFamily, uppercase: op.settings.uppercase, noWrap: op.settings.lineWrap === false } }} />
      </Stage1080>
    </div>
  );
}
