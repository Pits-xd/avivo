import { askConfirm } from './dialogs';
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { useOp, songItem, textItem } from './ctx';
import { api } from '../api';
import { t, tr } from '../i18n';
import { Stage1080 } from '../outputs/Stage1080';
import { Screen } from '../outputs/Screen';
import { initialState } from '../../shared/live';
import { pickTheme, type Theme } from '../../shared/theme';
import {
  draftSong, insertHeader, joinNext, markSection, moveItem, remapOrder, removeAt, sectionsToText, slidesWithSection, splitAt, textSlides, type Edit,
} from '../../shared/songEdit';
import type { Background, LiveItemKind, SectionKind, Slide, Song, SongCue } from '../../shared/types';
import { openMenu, type MenuItem } from './ContextMenu';
import { searchSongs } from '../../shared/songSearch';
import './song-editor.css';
import { SONG_SAVED_EVENT } from './songSearchUi';
import { askRemoveFromBank } from './bankAdmin';
import { EstudioFondos } from './lazy';
import { findLook, isEstudio, nameOf } from '../backgrounds/estudio/catalog';

/** Texto plano de una canción tal como se reproduce (secciones repetidas incluidas). Se usa fuera del editor. */
export function songToText(s: Song): string {
  const byId = new Map(s.sections.map(x => [x.id, x]));
  const order = s.order.length ? s.order : s.sections.map(x => x.id);
  return order.map(id => byId.get(id)).filter(Boolean).map(sec => `[${sec!.label}]\n${sec!.lines.join('\n')}`).join('\n\n');
}

const KIND_COLOR: Record<SectionKind, string> = {
  verse: '#4da3ff', prechorus: '#b48cff', chorus: '#fdb913', bridge: '#4ccf8a', ending: '#ff7a7a', other: '#8d93a0',
};
const HEADERS: [SectionKind, string][] = [['verse', tr('Estrofe', 'Estrofa')], ['prechorus', tr('Pré-coro', 'Pre-coro')], ['chorus', 'Coro'], ['bridge', tr('Ponte', 'Puente')], ['ending', 'Final']];
const LINE_H = 20;

const Thumb = memo(function Thumb({ slide, kind, theme, bg, chords, on, sel, onClick, onMenu }: {
  slide: Slide; kind: LiveItemKind; theme?: Theme; bg?: Song['bg']; chords: boolean; on: boolean; sel: boolean; onClick: () => void; onMenu?: (e: React.MouseEvent) => void;
}) {
  const state = useMemo(() => {
    const s = chords && slide.chordLines ? { ...slide, lines: slide.chordLines } : slide;
    return { ...initialState(), ...(bg ? { background: bg } : {}), item: { kind, title: '', slides: [s] }, index: 0 };
  }, [slide, kind, bg, chords]);
  return (
    <div className={`se-th ${on ? 'on' : ''} ${sel ? 'sel' : ''}`} onClick={onClick} onContextMenu={onMenu}>
      <Stage1080 className="stage"><Screen state={state} opts={{ theme, bgRes: 160, showMessage: false }} /></Stage1080>
      <div className="lab"><span>{slide.label}</span></div>
    </div>
  );
});

export function SongEditor() {
  const op = useOp();
  if (op.editingText) return <Editor key={`t${op.editingText.entryId ?? op.editingText.libraryId ?? 'new'}`} mode="text" />;
  const e = op.editing;
  return <Editor key={e && e !== 'new' ? e.id : 'new'} mode="song" />;
}

function Editor({ mode }: { mode: 'song' | 'text' }) {
  const op = useOp();
  const isText = mode === 'text';
  const orig = !isText && op.editing && op.editing !== 'new' ? op.editing : null;
  const et = isText ? op.editingText! : null;

  const [title, setTitle] = useState(isText ? et!.title : orig?.title ?? '');
  const [author, setAuthor] = useState(orig?.author ?? '');
  const [key, setKey] = useState(orig?.key ?? '');
  const [themeId, setThemeId] = useState((isText ? et!.themeId : orig?.themeId) ?? '');
  const [text, setText] = useState(isText ? et!.text : orig ? sectionsToText(orig) : tr('[Estrofe 1]\n', '[Estrofa 1]\n'));
  // Orden explícito (posiciones en las secciones del texto); null = el natural, tal como está escrito.
  const [order, setOrder] = useState<number[] | null>(() => {
    if (!orig || !orig.order.length) return null;
    const pos = orig.order.map(id => orig.sections.findIndex(s => s.id === id)).filter(i => i >= 0);
    const d = draftSong('', sectionsToText(orig), null);
    if (d.song.sections.length !== orig.sections.length) return null;
    return pos.length === d.natural.length && pos.every((p, i) => p === d.natural[i]) ? null : pos;
  });
  // Marcas: en esta parte cambia el fondo / entra otra canción (automático al proyectar).
  const [cues, setCues] = useState<SongCue[]>(orig?.cues ?? []);
  const [pickAt, setPickAt] = useState<number | null>(null);
  const [estAt, setEstAt] = useState<number | null>(null);
  const [chords, setChords] = useState(false);
  const [caret, setCaret] = useState(0);
  const [selSlide, setSelSlide] = useState(-1);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const initial = useRef('');

  const extra = useMemo<Partial<Song>>(() => ({
    ...(author.trim() ? { author: author.trim() } : {}), ...(key.trim() ? { key: key.trim() } : {}),
    ...(orig ? { id: orig.id, ...(orig.bg ? { bg: orig.bg } : {}), ...(orig.favorite ? { favorite: true } : {}) } : {}),
    ...(themeId ? { themeId } : {}),
    ...(cues.length ? { cues } : {}),
  }), [author, key, orig, themeId, cues]);
  const draft = useMemo(() => draftSong(title, text, order, extra), [title, text, order, extra]);
  const effective = order ?? draft.natural;

  const snapshot = JSON.stringify([title, author, key, themeId, text, order, cues]);
  if (!initial.current) initial.current = snapshot;
  const dirty = snapshot !== initial.current;

  const kind: LiveItemKind = isText ? 'text' : 'song';
  const theme = pickTheme(op.settings.themes, op.settings.themeDefaults, kind, themeId || undefined);
  const bg = theme?.bg ?? orig?.bg;
  const themes: Theme[] = op.settings.themes ?? [];

  const deferred = useDeferredValue(draft);
  const deferredText = useDeferredValue(text);
  const slides = useMemo(() => isText
    ? textSlides(deferredText).map(s => ({ slide: s.slide, section: -1, start: s.start, end: s.end }))
    : slidesWithSection(deferred.song, op.settings.maxLines).map(s => ({ ...s, start: -1, end: -1 })),
  [isText, deferred, deferredText, op.settings.maxLines]);

  // Bloque del texto donde está el cursor → sus diapositivas se resaltan.
  const caretBlock = useMemo(() => {
    if (isText) return textSlides(text).findIndex(p => caret <= p.end + 1 && caret >= p.start - 1);
    return draft.blocks.findIndex(b => caret >= b.start && caret <= b.end + 1);
  }, [isText, text, draft.blocks, caret]);
  const activeSection = !isText && caretBlock >= 0 ? draft.blockSection[caretBlock] : -2;

  const close = useCallback(() => { op.setEditing(null); op.setEditingText(null); }, [op]);
  const cancel = useCallback(async () => { if (dirty && !await askConfirm(tr('Há alterações não salvas. Descartar?', 'Hay cambios sin guardar. ¿Descartarlos?'))) return; close(); }, [dirty, close]);

  async function save() {
    if (isText) {
      const name = title.trim() || text.trim().split('\n')[0].slice(0, 40);
      if (!name || !text.trim()) return;
      const data = { text, ...(themeId ? { themeId } : {}) };
      if (et!.target === 'library') {
        // Texto de la biblioteca (pestaña Texto): vive en settings.texts, no en el culto.
        const texts: { id: string }[] = op.settings.texts ?? [];
        const entry = { id: et!.libraryId ?? Math.random().toString(36).slice(2, 9), title: name, text, ...(themeId ? { themeId } : {}) };
        await op.saveSettings({ texts: et!.libraryId ? texts.map(x => (x.id === entry.id ? entry : x)) : [...texts, entry] });
        op.setPreview({ item: { ...textItem(name, text, themeId || undefined), refId: entry.id }, index: 0 });
        close();
        return;
      }
      if (et!.entryId) {
        op.savePlaylist({ ...op.playlist, items: op.playlist.items.map(x => (x.id === et!.entryId ? { ...x, title: name, data } : x)) });
      } else op.addToPlaylist({ kind: 'text', title: name, data });
      op.setPreview({ item: textItem(name, text, themeId || undefined), index: 0 });
      close();
      return;
    }
    const saved = await api.saveSong(draft.song);
    await op.reloadSongs();
    // Modo administrador: una letra del banco se publica para todos; si falló, quedó copia local y se avisa.
    const bk = saved as { bankPublished?: boolean; bankWarn?: string };
    if (bk.bankPublished) op.toastMsg(tr('Publicada no banco', 'Publicada en el banco'));
    else if (bk.bankWarn) op.toastMsg(`${tr('Não foi possível publicar no banco; salva só aqui', 'No se pudo publicar en el banco; guardada solo aquí')}: ${bk.bankWarn}`);
    op.setPreview({ item: songItem(saved, op.settings.maxLines), index: 0 });
    // El buscador de canciones se vacía para que la lista no quede filtrada.
    window.dispatchEvent(new Event(SONG_SAVED_EVENT));
    close();
  }
  async function del() {
    if (orig && await askRemoveFromBank(orig, op.toastMsg)) { await op.reloadSongs(); close(); return; }
    if (!orig || !await askConfirm(t.songs.confirmDelete(orig.title))) return;
    await api.deleteSong(orig.id);
    await op.reloadSongs();
    close();
  }
  const canSave = isText ? !!text.trim() : !!title.trim();

  // Atajos: Ctrl/Cmd+S guarda, Escape cancela. Referencia fresca para no reenganchar en cada tecla.
  const fresh = useRef({ save, cancel });
  fresh.current = { save, cancel };
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (canSaveRef.current) fresh.current.save(); }
      else if (e.key === 'Escape') { e.preventDefault(); fresh.current.cancel(); }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, []);
  const canSaveRef = useRef(canSave);
  canSaveRef.current = canSave;

  // ---- edición del texto ----
  function changeText(next: string) {
    if (!isText && order) {
      const nd = draftSong(title, next, order, extra);
      setOrder(remapOrder(draft.keys, nd.keys, order));
    }
    setText(next);
  }
  function apply(fn: (text: string, pos: number) => Edit) {
    const ta = taRef.current!;
    const e = fn(text, ta.selectionStart);
    changeText(e.text);
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(e.cursor, e.cursor); setCaret(e.cursor); });
  }
  /** Botones de partes: la selección (líneas enteras) queda como esa parte; sin selección, etiqueta en el cursor. */
  function markSel(kind: SectionKind) {
    const ta = taRef.current!;
    const e = markSection(text, ta.selectionStart, ta.selectionEnd, kind);
    changeText(e.text);
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(e.cursor, e.cursor); setCaret(e.cursor); });
  }
  function reveal(start: number, end: number) {
    const ta = taRef.current;
    if (!ta || start < 0) return;
    ta.focus();
    ta.setSelectionRange(start, end);
    const line = text.slice(0, start).split('\n').length - 1;
    ta.scrollTop = Math.max(0, line * LINE_H - ta.clientHeight / 3);
    setCaret(start);
  }
  function revealSection(section: number) {
    const k = draft.blockSection.indexOf(section);
    if (k >= 0) reveal(draft.blocks[k].start, draft.blocks[k].end);
  }
  function clickSlide(i: number) {
    setSelSlide(i);
    if (isText) reveal(slides[i].start, slides[i].end);
    else revealSection(slides[i].section);
  }

  // ---- orden ----
  const edit = (fn: (o: number[]) => number[]) => setOrder(fn(effective));
  const secs = draft.song.sections;
  const used = new Set(effective);

  const nSlides = slides.length;

  // ---- marcas (fondo / otra canción) ----
  const posOf = (i: number) => (slides[i] as { pos?: number }).pos ?? 0;
  const firstAt = (i: number) => !isText && (i === 0 || posOf(i - 1) !== posOf(i));
  const cuesAt = (p: number) => cues.filter(c => (p >= effective.length ? c.at >= effective.length : c.at === p));
  // Fondo de cada miniatura: el del tema hasta la primera marca de fondo, y desde ahí el de la marca.
  const slideBg = useMemo(() => {
    let cur = bg;
    return slides.map((s, i) => {
      if (!isText && (i === 0 || posOf(i - 1) !== posOf(i))) { const c = cues.find(x => x.at === posOf(i) && x.bg); if (c) cur = c.bg; }
      return cur;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides, cues, bg, isText]);
  const addCue = (c: SongCue) => setCues(list => [...list.filter(x => !(x.at === c.at && (c.bg ? x.bg : x.songId))), c].sort((a, b) => a.at - b.at));
  const bgChoices = (at: number): MenuItem[] => {
    const liveBg = op.live.state.background;
    const opts: { name: string; bg: Background }[] = [
      ...(liveBg ? [{ name: `${tr('O do telão agora', 'El de la pantalla ahora')} (${liveBg.value || liveBg.type})`, bg: liveBg }] : []),
      ...themes.filter(x => x.bg).map(x => ({ name: `${tr('Tema', 'Tema')}: ${x.name}`, bg: x.bg! })),
      ...((op.settings.bgPresets ?? []) as { name: string; bg: Background }[]).map(x => ({ name: x.name, bg: x.bg })),
    ];
    const est: MenuItem = { label: tr('Escolher no Estúdio de fundos…', 'Elegir en el Estudio de fondos…'), run: () => setEstAt(at) };
    return opts.length ? [est, 'sep', ...opts.map(o => ({ label: o.name, run: () => addCue({ at, bg: o.bg, bgName: o.name.replace(/^Tema: /, '') }) }))] : [est];
  };
  const cueMenu = (at: number, what: string): MenuItem[] => [
    { title: what },
    { label: tr('Trocar o fundo a partir daqui', 'Cambiar el fondo desde aquí'), sub: bgChoices(at) },
    { label: tr('Entrar outra música aqui…', 'Insertar otra canción aquí…'), run: () => setPickAt(at) },
    'sep',
    { label: tr('No final: outra música…', 'Al final: otra canción…'), run: () => setPickAt(effective.length) },
  ];
  const cueChips = (p: number) => cuesAt(p).map((c, k) => {
    const other = c.songId ? op.songs.find(x => x.id === c.songId) : undefined;
    return (
      <div key={`c${p}-${k}`} className={`se-cue ${c.bg ? 'bg' : 'song'}`} title={c.bg ? tr('Ao chegar aqui o fundo troca sozinho', 'Al llegar aquí el fondo cambia solo') : tr('Aqui entra esta música inteira, sozinha', 'Aquí entra esta canción entera, sola')}>
        <span>{c.bg ? `◆ ${tr('Fundo', 'Fondo')}: ${c.bgName ?? tr('personalizado', 'personalizado')}` : `♪ ${other?.title ?? tr('(música apagada)', '(canción borrada)')}`}</span>
        <span className="x" onClick={() => setCues(list => list.filter(x => x !== c))}>✕</span>
      </div>
    );
  });
  const pickPos = selSlide >= 0 && slides[selSlide] ? posOf(selSlide) : effective.length;

  return (
    <div className="se-bg" onMouseDown={cancel}>
      <div className={`se ${isText ? 'se-text' : ''}`} onMouseDown={e => e.stopPropagation()}>
        <div className="se-head">
          <b>{isText ? (et!.entryId || et!.libraryId ? tr('Editar texto', 'Editar texto') : tr('Novo texto', 'Nuevo texto')) : orig ? t.editor.editTitle : t.editor.newTitle}</b>
          <input className="input se-f-title" placeholder={isText ? tr('Título (opcional)', 'Título (opcional)') : t.editor.title} value={title} onChange={e => setTitle(e.target.value)} autoFocus={!isText} />
          {!isText && <input className="input se-f-author" placeholder={t.editor.author} value={author} onChange={e => setAuthor(e.target.value)} />}
          {!isText && <input className="input se-f-key" placeholder={t.editor.key} value={key} onChange={e => setKey(e.target.value)} />}
          <select className="select se-f-theme" value={themeId} onChange={e => setThemeId(e.target.value)} title={tr('Tema (fonte, cor, fundo)', 'Tema (fuente, color, fondo)')}>
            <option value="">{tr('Tema: padrão', 'Tema: por defecto')}</option>
            {themes.map(th => <option key={th.id} value={th.id}>{th.name}</option>)}
          </select>
        </div>

        <div className="se-main">
          <div className="se-col">
            <div className="se-tools" onMouseDown={e => { if ((e.target as HTMLElement).tagName !== 'INPUT') e.preventDefault(); }}>
              {!isText && HEADERS.map(([k, label]) => (
                <button key={k} className="se-b" title={tr(`Selecione o trecho da letra e clique: vira ${label}. Sem seleção, insere [${label}] no cursor.`, `Selecciona el pedazo de letra y haz clic: queda como ${label}. Sin selección, inserta [${label}] en el cursor.`)}
                  onClick={() => markSel(k)}>{label}</button>
              ))}
              {!isText && <span className="sep" />}
              <button className="se-b" title={tr('Linha em branco no cursor: começa outro slide', 'Línea en blanco en el cursor: empieza otra diapositiva')} onClick={() => apply(splitAt)}>{tr('Dividir aqui', 'Partir aquí')}</button>
              <button className="se-b" title={tr('Remove a linha em branco que vem depois do bloco do cursor', 'Quita la línea en blanco que sigue al bloque del cursor')} onClick={() => apply(joinNext)}>{tr('Unir com o seguinte', 'Unir con la siguiente')}</button>
              {!isText && <label><input type="checkbox" checked={chords} onChange={e => setChords(e.target.checked)} /> {tr('Mostrar acordes', 'Mostrar acordes')}</label>}
            </div>
            <textarea ref={taRef} className="se-ta" value={text} spellCheck={false}
              placeholder={isText ? tr('Escreva o texto. Uma linha em branco = outro slide.', 'Escribe el texto. Una línea en blanco = otra diapositiva.') : undefined}
              onChange={e => { changeText(e.target.value); setCaret(e.target.selectionStart); }}
              onSelect={e => setCaret((e.target as HTMLTextAreaElement).selectionStart)} />
            <div className="se-hint">
              {isText ? tr('Linha em branco = novo slide.', 'Línea en blanco = nueva diapositiva.') : tr('Selecione um trecho e clique Estrofe, Pré-coro, Coro, Ponte ou Final: o trecho vira essa parte. Linha em branco = novo slide. Um coro escrito uma vez se repete pela ordem.', 'Selecciona un pedazo y haz clic en Estrofa, Pre-coro, Coro, Puente o Final: ese pedazo queda como esa parte. Línea en blanco = nueva diapositiva. Un coro escrito una vez se repite por el orden.')}
            </div>
          </div>

          {!isText && (
            <div className="se-col">
              <div className="se-ct">{tr('Partes', 'Partes')} <span className="dim">{tr('clique = adicionar à ordem', 'clic = agregar al orden')}</span></div>
              <div className="se-pal">
                {secs.map((s, i) => (
                  <button key={s.id} className={`se-chip ${used.has(i) ? '' : 'out'}`} style={{ ['--k' as any]: KIND_COLOR[s.kind] }}
                    title={used.has(i) ? tr('Adicionar de novo no fim da ordem', 'Agregar otra vez al final del orden') : tr('Não está na ordem: clique para adicionar', 'No está en el orden: clic para agregarla')}
                    onClick={() => edit(o => [...o, i])}>{s.label}</button>
                ))}
                {!secs.length && <span className="dim" style={{ fontSize: 12 }}>{tr('Ainda não há partes.', 'Aún no hay partes.')}</span>}
              </div>
              <div className="se-ct">{tr('Ordem de reprodução', 'Orden de reproducción')}
                <button className="se-b" disabled={!order} onClick={() => setOrder(null)} title={tr('Voltar à ordem em que o texto está escrito', 'Volver al orden en que está escrito el texto')}>{tr('Ordem natural', 'Orden natural')}</button>
              </div>
              <div className="se-order" onDragOver={e => e.preventDefault()}
                onDrop={() => { if (dragFrom != null && dropAt == null) edit(o => moveItem(o, dragFrom, o.length - 1)); setDragFrom(null); setDropAt(null); }}>
                {effective.map((si, pos) => {
                  const s = secs[si];
                  if (!s) return null;
                  return (
                    <div key={pos} draggable className={`se-chip se-ord ${dragFrom === pos ? 'drag' : ''} ${dropAt === pos && dragFrom !== pos ? 'drop' : ''}`}
                      style={{ ['--k' as any]: KIND_COLOR[s.kind] }}
                      onDragStart={() => setDragFrom(pos)} onDragEnd={() => { setDragFrom(null); setDropAt(null); }}
                      onDragOver={e => { e.preventDefault(); setDropAt(pos); }}
                      onDrop={e => { e.preventDefault(); e.stopPropagation(); if (dragFrom != null) edit(o => moveItem(o, dragFrom, pos)); setDragFrom(null); setDropAt(null); }}
                      onClick={() => revealSection(si)} title={tr('Arraste para reordenar · clique para ir ao texto', 'Arrastra para reordenar · clic para ir al texto')}>
                      <span className="n">{pos + 1}</span><span className="grow">{s.label}</span>
                      <span className="x" title={tr('Remover da ordem', 'Quitar del orden')} onClick={e => { e.stopPropagation(); edit(o => removeAt(o, pos)); }}>✕</span>
                    </div>
                  );
                })}
                {!effective.length && <div className="se-empty">{tr('Escreva partes no texto (ou adicione-as acima).', 'Escribe partes en el texto (o agrégalas arriba).')}</div>}
              </div>
              <div className="se-hint">{order ? tr('Ordem personalizada.', 'Orden personalizado.') : tr('Ordem natural (como está o texto).', 'Orden natural (como está el texto).')}</div>
            </div>
          )}

          <div className="se-col">
            <div className="se-ct">{nSlides} {tr('slide', 'diapositiva')}{nSlides === 1 ? '' : 's'} <span className="dim">{theme ? `${tr('tema', 'tema')}: ${theme.name}` : tr('sem tema', 'sin tema')}</span></div>
            {!isText && (
              <div className="se-cue-bar">
                <button className="se-b" title={tr('O fundo troca sozinho ao chegar na parte selecionada (ou no fim)', 'El fondo cambia solo al llegar a la parte seleccionada (o al final)')}
                  onClick={e => openMenu(e, [{ title: tr('Trocar o fundo a partir de…', 'Cambiar el fondo desde…') }, ...bgChoices(pickPos)])}>◆ {tr('Fundo aqui', 'Fondo aquí')}</button>
                <button className="se-b" title={tr('Outra música entra inteira antes da parte selecionada (ou no fim)', 'Otra canción entra entera antes de la parte seleccionada (o al final)')} onClick={() => setPickAt(pickPos)}>♪ {tr('Música aqui', 'Canción aquí')}</button>
                <span className="dim">{tr('Clique direito num slide para pôr no lugar exato', 'Clic derecho en una diapositiva para ponerlo en el lugar exacto')}</span>
              </div>
            )}
            <div className="se-thumbs">
              {slides.map((s, i) => (
                <div key={i} style={{ display: 'contents' }}>
                  {firstAt(i) && cueChips(posOf(i))}
                  <Thumb slide={s.slide} kind={kind} theme={theme} bg={slideBg[i]} chords={chords}
                    on={isText ? i === caretBlock : s.section === activeSection} sel={i === selSlide} onClick={() => clickSlide(i)}
                    onMenu={isText ? undefined : e => openMenu(e, cueMenu(posOf(i), s.slide.label))} />
                </div>
              ))}
              {!isText && cueChips(effective.length)}
              {!nSlides && <div className="se-empty">{tr('Os slides aparecem aqui como são projetados.', 'Las diapositivas aparecen aquí tal como se proyectan.')}</div>}
            </div>
          </div>
        </div>

        {estAt !== null && (
        <EstudioFondos applyLabel={tr('Trocar o fundo aqui', 'Cambiar el fondo aquí')} onClose={() => setEstAt(null)}
          onApply={b => addCue({ at: estAt, bg: b, bgName: isEstudio(b.value) ? nameOf(findLook(b.value)) : undefined })} />
      )}
      {pickAt !== null && (
          <SongPick exclude={orig?.id} onClose={() => setPickAt(null)}
            onPick={s2 => { addCue({ at: pickAt, songId: s2.id }); setPickAt(null); }} />
        )}
        <div className="se-foot">
          {orig && <button className="se-b danger" onClick={del}>{t.songs.delete}</button>}
          <span className="grow">{dirty ? tr('Alterações não salvas · ', 'Cambios sin guardar · ') : ''}{tr('Ctrl/Cmd+S salva · Esc cancela', 'Ctrl/Cmd+S guarda · Esc cancela')}</span>
          <button className="se-b" onClick={cancel}>{t.editor.cancel}</button>
          <button className="se-b primary" disabled={!canSave} onClick={save}>{t.editor.save}</button>
        </div>
      </div>
    </div>
  );
}

/** Elegir la canción que entra en una marca. */
function SongPick({ exclude, onPick, onClose }: { exclude?: string; onPick: (s: Song) => void; onClose: () => void }) {
  const op = useOp();
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const list = useMemo(() => searchSongs(op.songs.filter(s => s.id !== exclude), q).slice(0, 60), [op.songs, q, exclude]);
  return (
    <div className="se-pick" onMouseDown={onClose}>
      <div className="se-pick-in" onMouseDown={e => e.stopPropagation()}>
        <b>{tr('Qual música entra aqui?', '¿Qué canción entra aquí?')}</b>
        <input className="input" autoFocus value={q} placeholder={tr('Buscar…', 'Buscar…')} onChange={e => { setQ(e.target.value); setHi(0); }}
          onKeyDown={e => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, Math.min(list.length - 1, h + (e.key === 'ArrowDown' ? 1 : -1)))); }
            else if (e.key === 'Enter' && list[hi]) { e.preventDefault(); onPick(list[hi].song); }
            else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
          }} />
        <div className="se-pick-list">
          {list.map(({ song }, i) => <div key={song.id} className={i === hi ? 'on' : ''} onMouseEnter={() => setHi(i)} onClick={() => onPick(song)}>{song.title}</div>)}
        </div>
      </div>
    </div>
  );
}
