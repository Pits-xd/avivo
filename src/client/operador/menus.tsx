import { askConfirm, askText } from './dialogs';
// Opciones del clic derecho de cada parte del operador. Cada función arma la lista; ContextMenu.tsx la muestra.
import { api } from '../api';
import { t, tr } from '../i18n';
import { songItem, textItem, type OperatorCtx } from './ctx';
import { copyText, type MenuItem } from './ContextMenu';
import { askRemoveFromBank } from './bankAdmin';
import { organizeSong } from '../../shared/songStructure';
import { sectionsToText } from '../../shared/songEdit';
import { COL_IDS, COL_LABEL } from './columns';
import { columnActions, getColumns } from './columnsStore';
import { openOut } from './TopBar';
import { openThemeEditor, openNewTheme } from './themeEvents';
import type { LiveItem, PlaylistEntry, Song } from '../../shared/types';
import { dropThemeFromDefaults, newTheme, uniqueThemeName, type Theme } from '../../shared/theme';

const newId = () => Math.random().toString(36).slice(2, 10);
const send = (op: OperatorCtx, cmd: Parameters<OperatorCtx['live']['send']>[0]) => op.live.send(cmd);

/** Lo que está al aire: siguiente/anterior, negro, limpiar, logo, terminar. Va en varios menús. */
export function screenItems(op: OperatorCtx): MenuItem[] {
  const s = op.live.state;
  const mode = (m: 'black' | 'clear' | 'logo') => send(op, { t: 'mode', mode: s.mode === m ? 'normal' : m });
  return [
    { title: tr('Telão', 'Pantalla') },
    { label: tr('Próximo slide', 'Siguiente diapositiva'), kbd: '→', disabled: !s.item, run: () => send(op, { t: 'next' }) },
    { label: tr('Slide anterior', 'Diapositiva anterior'), kbd: '←', disabled: !s.item, run: () => send(op, { t: 'prev' }) },
    { label: t.modes.black, kbd: 'B', checked: s.mode === 'black', run: () => mode('black') },
    { label: t.modes.clear, kbd: 'L', checked: s.mode === 'clear', run: () => mode('clear') },
    { label: t.modes.logo, kbd: 'G', checked: s.mode === 'logo', run: () => mode('logo') },
    { label: tr('Encerrar a apresentação', 'Terminar la presentación'), kbd: 'Esc', disabled: !s.item, run: () => send(op, { t: 'end' }) },
    ...(s.message ? [{ label: tr('Tirar a mensagem', 'Quitar el mensaje'), run: () => send(op, { t: 'message', text: null }) }] : []),
  ];
}

/** Menú general (donde no hay uno propio): pantalla, ventanas, columnas. */
export function generalMenu(op: OperatorCtx): MenuItem[] {
  const cols = getColumns();
  return [
    ...screenItems(op),
    'sep',
    { label: tr('Abrir projetor', 'Abrir proyector'), run: () => openOut('proyector') },
    { label: tr('Abrir tela do palco', 'Abrir pantalla del escenario'), run: () => openOut('escenario') },
    { label: tr('Fundos…', 'Fondos…'), run: () => op.setModal('media') },
    { label: tr('Editor de temas…', 'Editor de temas…'), run: openThemeEditor },
    { label: tr('Mensagem personalizada…', 'Mensaje personalizado…'), run: () => op.setModal('custommsg') },
    { label: tr('Contagem regressiva…', 'Cuenta regresiva…'), run: () => op.setModal('countdown') },
    { label: tr('Avisos…', 'Avisos…'), run: () => op.setModal('announce') },
    { label: tr('Rótulos para a transmissão…', 'Rótulos para la transmisión…'), run: () => op.setModal('lowerthirds') },
    ...(op.live.state.lowerThird ? [{ label: tr('Tirar rótulo', 'Quitar rótulo'), run: () => op.sendRaw({ t: 'lowerThird', lt: null }) }] : []),
    'sep',
    { label: tr('Colunas', 'Columnas'), sub: COL_IDS.filter(id => id !== 'live').map(id => ({ label: COL_LABEL[id], checked: !cols.hidden.includes(id), run: () => columnActions.toggle(id) })) },
    { label: tr('Ir para a Bíblia', 'Ir a la Biblia'), kbd: 'F6', run: () => op.setTab('bible') },
    { label: tr('Configurações…', 'Configuración…'), run: () => op.setModal('tools') },
    { label: tr('Atalhos do teclado', 'Atajos de teclado'), run: () => op.setModal('shortcuts') },
  ];
}

/** Cierre de cada menú propio: "Mais ▸" con el menú general, para no perder nada al tener un menú específico. */
export function moreItems(op: OperatorCtx): MenuItem[] {
  return ['sep', { label: tr('Mais', 'Más'), sub: generalMenu(op) }];
}

async function saveAndReload(op: OperatorCtx, s: Partial<Song>, msg?: string) {
  const r = await api.saveSong(s);
  await op.reloadSongs();
  if (msg) op.toastMsg(msg);
  return r;
}

/** Una canción de la biblioteca (o la que se ve en el centro). */
export function songMenu(op: OperatorCtx, song: Song): MenuItem[] {
  const item = songItem(song, op.settings.maxLines);
  const organized = organizeSong(song);
  return [
    { title: song.title },
    { label: tr('Apresentar', 'Presentar'), kbd: tr('Duplo clique', 'Doble clic'), run: () => { op.setPreview({ item, index: 0 }); op.goLive(item, 0); } },
    { label: tr('Ver no centro', 'Ver en el centro'), kbd: tr('Clique', 'Clic'), run: () => op.setPreview({ item, index: -1 }) },
    { label: t.songs.addToPlaylist, kbd: 'Alt+Enter', run: () => op.addToPlaylist({ kind: 'song', title: song.title, refId: song.id }) },
    'sep',
    { label: t.songs.edit, run: () => op.setEditing(song) },
    { label: song.favorite ? tr('Remover das favoritas', 'Quitar de favoritas') : tr('Marcar como favorita', 'Marcar como favorita'), checked: !!song.favorite, run: () => saveAndReload(op, { ...song, favorite: !song.favorite }) },
    {
      label: tr('Organizar seções (Coro, Estrofes…)', 'Organizar secciones (Coro, Estrofas…)'), disabled: !organized,
      run: () => organized && saveAndReload(op, organized, tr('Seções organizadas', 'Secciones organizadas')),
    },
    {
      label: tr('Duplicar', 'Duplicar'), run: () => {
        const { id: _i, bank: _b, fromBank: _f, ...rest } = song;
        void saveAndReload(op, { ...rest, title: `${song.title} (2)` }, tr('Música duplicada', 'Canción duplicada'));
      },
    },
    { label: tr('Copiar a letra', 'Copiar la letra'), run: () => { void copyText(`${song.title}\n\n${sectionsToText(song)}`); op.toastMsg(tr('Letra copiada', 'Letra copiada')); } },
    { label: tr('Copiar o título', 'Copiar el título'), run: () => void copyText(song.title) },
    'sep',
    {
      label: song.bank ? tr('Ocultar do banco…', 'Ocultar del banco…') : t.songs.delete + '…', danger: true, run: async () => {
        if (await askRemoveFromBank(song, op.toastMsg)) { await op.reloadSongs(); return; }
        if (!await askConfirm(t.songs.confirmDelete(song.title))) return;
        await api.deleteSong(song.id);
        await op.reloadSongs();
        if (op.preview.item?.refId === song.id) op.setPreview({ item: null, index: 0 });
      },
    },
    ...moreItems(op),
  ];
}

type TextEntry = { id: string; title: string; text: string; themeId?: string };

/** Un texto libre de la pestaña Texto. */
export function textMenu(op: OperatorCtx, x: TextEntry, all: TextEntry[]): MenuItem[] {
  const item = { ...textItem(x.title, x.text, x.themeId), refId: x.id };
  const edit = () => op.setEditingText({ target: 'library', libraryId: x.id, title: x.title, text: x.text, themeId: x.themeId });
  return [
    { title: x.title },
    { label: tr('Apresentar', 'Presentar'), run: () => { op.setPreview({ item, index: 0 }); op.goLive(item, 0); } },
    { label: tr('Ver no centro', 'Ver en el centro'), run: () => op.setPreview({ item, index: -1 }) },
    { label: t.songs.addToPlaylist, run: () => op.addToPlaylist({ kind: 'text', title: x.title, data: { text: x.text, ...(x.themeId ? { themeId: x.themeId } : {}) } }) },
    'sep',
    { label: tr('Editar', 'Editar'), kbd: tr('Duplo clique', 'Doble clic'), run: edit },
    { label: tr('Duplicar', 'Duplicar'), run: () => op.saveSettings({ texts: [...all, { ...x, id: newId(), title: `${x.title} (2)` }] }) },
    { label: tr('Copiar o texto', 'Copiar el texto'), run: () => void copyText(x.text) },
    'sep',
    { label: tr('Apagar', 'Borrar'), danger: true, run: async () => { if (await askConfirm(tr(`Apagar "${x.title}"?`, `¿Borrar "${x.title}"?`))) op.saveSettings({ texts: all.filter(y => y.id !== x.id) }); } },
    ...moreItems(op),
  ];
}

/** Una entrada del culto. */
export function playlistMenu(op: OperatorCtx, i: number, opts: { onVideoOpts?: () => void; selected: PlaylistEntry[] }): MenuItem[] {
  const items = op.playlist.items;
  const e = items[i];
  const save = (next: PlaylistEntry[]) => op.savePlaylist({ ...op.playlist, items: next });
  const move = (to: number) => { const next = [...items]; const [x] = next.splice(i, 1); next.splice(to, 0, x); save(next); };
  const song = e.kind === 'song' ? op.songs.find(s => s.id === e.refId) : undefined;
  return [
    { title: e.title },
    { label: tr('Apresentar', 'Presentar'), kbd: tr('Duplo clique', 'Doble clic'), run: () => op.presentEntry(i) },
    { label: tr('Ver no centro', 'Ver en el centro'), kbd: tr('Clique', 'Clic'), run: () => op.selectEntry(i) },
    ...(opts.selected.length > 1 ? [{ label: tr(`Apresentar as ${opts.selected.length} selecionadas`, `Presentar las ${opts.selected.length} seleccionadas`), run: () => op.presentSongs(opts.selected) }] : []),
    'sep',
    ...(song ? [{ label: tr('Editar música', 'Editar canción'), run: () => op.setEditing(song) }] : []),
    ...(e.kind === 'text' ? [{ label: tr('Editar texto', 'Editar texto'), run: () => op.setEditingText({ entryId: e.id, title: e.title, text: e.data?.text ?? '', themeId: e.data?.themeId }) }] : []),
    ...(e.kind === 'video' && opts.onVideoOpts ? [{ label: tr('Ajustes do vídeo…', 'Ajustes del video…'), run: opts.onVideoOpts }] : []),
    { label: tr('Duplicar', 'Duplicar'), run: () => { const next = [...items]; next.splice(i + 1, 0, { ...e, id: newId() }); save(next); } },
    { label: tr('Mover para cima', 'Subir'), disabled: i === 0, run: () => move(i - 1) },
    { label: tr('Mover para baixo', 'Bajar'), disabled: i === items.length - 1, run: () => move(i + 1) },
    { label: tr('Mover para o início', 'Mover al inicio'), disabled: i === 0, run: () => move(0) },
    { label: tr('Mover para o fim', 'Mover al final'), disabled: i === items.length - 1, run: () => move(items.length - 1) },
    'sep',
    { label: tr('Tirar do culto', 'Quitar del culto'), kbd: 'Del', danger: true, run: () => removeEntry(op, i) },
    { label: tr('Esvaziar o culto…', 'Vaciar el culto…'), danger: true, run: async () => { if (await askConfirm(tr('Tirar tudo da lista do culto?', '¿Quitar todo de la lista del culto?'))) save([]); } },
    ...moreItems(op),
  ];
}

/** Tira um item do culto, com "Desfazer" no aviso (8 s). Também pela tecla Del na lista do culto. */
export function removeEntry(op: OperatorCtx, i: number) {
  const before = op.playlist;
  const e = before.items[i];
  if (!e) return;
  op.savePlaylist({ ...before, items: before.items.filter((_, k) => k !== i) });
  op.toastMsg(`${tr('Tirado do culto', 'Quitado del culto')}: ${e.title}`, { label: tr('Desfazer', 'Deshacer'), run: () => op.savePlaylist(before) });
}

/** Una diapositiva en el centro (o un versículo en la Biblia). */
export function slideMenu(op: OperatorCtx, item: LiveItem, i: number): MenuItem[] {
  const s = item.slides[i];
  const song = item.kind === 'song' ? op.songs.find(x => x.id === item.refId) : undefined;
  const text = s.lines.join('\n');
  const auto = op.live.state.auto;
  return [
    { title: `${s.label || item.title}` },
    { label: tr('Projetar este slide', 'Proyectar esta diapositiva'), kbd: tr('Duplo clique', 'Doble clic'), run: () => { op.setPreview({ item, index: i }); op.goLive(item, i); } },
    { label: tr('Apresentar desde o início', 'Presentar desde el inicio'), kbd: 'F5', run: () => { op.setPreview({ item, index: 0 }); op.goLive(item, 0); } },
    { label: tr('Selecionar', 'Seleccionar'), kbd: tr('Clique', 'Clic'), run: () => op.setPreview({ item, index: i }) },
    'sep',
    { label: tr('Copiar o texto do slide', 'Copiar el texto de la diapositiva'), disabled: !text, run: () => void copyText(item.kind === 'bible' ? `${text}\n— ${item.title} ${s.label}` : text) },
    ...(item.kind === 'bible' ? [{ label: t.songs.addToPlaylist, run: () => op.addToPlaylist({ kind: 'announcement', title: `${item.title}`, data: item }) }] : []),
    ...(song ? [
      { label: t.songs.addToPlaylist, run: () => op.addToPlaylist({ kind: 'song', title: song.title, refId: song.id }) },
      { label: t.songs.edit, run: () => op.setEditing(song) },
    ] : []),
    {
      label: auto.running ? tr('Parar apresentação automática', 'Detener presentación automática') : tr('Apresentação automática…', 'Presentación automática…'),
      checked: auto.running, run: async () => {
        if (auto.running) return send(op, { t: 'auto', action: 'stop' });
        const sec = Number(await askText(tr('Segundos por slide', 'Segundos por diapositiva'), String(auto.intervalMs / 1000)));
        if (sec > 0) send(op, { t: 'auto', action: 'start', intervalMs: sec * 1000 });
      },
    },
    'sep',
    ...screenItems(op),
    ...moreItems(op),
  ];
}

/** Un tema de la columna de temas. */
export function themeMenu(op: OperatorCtx, theme: Theme, apply: () => void): MenuItem[] {
  const kinds: [string, string][] = [['song', tr('músicas', 'canciones')], ['bible', tr('Bíblia', 'Biblia')], ['text', tr('textos', 'textos')]];
  const defs = (op.settings.themeDefaults ?? {}) as Record<string, string>;
  return [
    { title: theme.name },
    { label: tr('Aplicar ao que está ao vivo', 'Aplicar a lo que está al vivo'), kbd: tr('Clique', 'Clic'), run: apply },
    op.settings.themeGeneral === theme.id
      ? { label: tr('★ Tema geral: desligar', '★ Tema general: apagar'), run: () => op.saveSettings({ themeGeneral: null }) }
      : { label: tr('★ Usar para tudo (tema geral)', '★ Usar para todo (tema general)'), run: () => {
        // Vale para todo lo que se proyecte desde ahora (también canciones con tema propio) y se aplica ya a lo que está al aire.
        op.saveSettings({ themeGeneral: theme.id, themeDefaults: { ...defs, song: theme.id, bible: theme.id, text: theme.id } });
        const k = op.live.state.item?.kind;
        if (k === 'song' || k === 'bible' || k === 'text') apply();
      } },
    {
      label: tr('Usar como padrão para…', 'Usar como predeterminado para…'),
      sub: kinds.map(([k, l]) => ({ label: l, checked: defs[k] === theme.id, run: () => op.saveSettings({ themeDefaults: { ...defs, [k]: theme.id } }) })),
    },
    ...(theme.bg ? [{ label: tr('Só o fundo no telão', 'Solo el fondo en pantalla'), run: () => send(op, { t: 'background', bg: theme.bg! }) }] : []),
    {
      label: tr('Mostrar na coluna de temas…', 'Mostrar en la columna de temas…'),
      sub: ([['all', tr('Letras e Bíblia', 'Letras y Biblia')], ['song', tr('Só nas letras', 'Solo en letras')], ['bible', tr('Só na Bíblia', 'Solo en la Biblia')]] as const).map(([v, l]) => ({
        label: l, checked: (theme.scope ?? 'all') === v,
        run: () => op.saveSettings({ themes: ((op.settings.themes ?? []) as Theme[]).map(x => (x.id === theme.id ? { ...x, scope: v === 'all' ? undefined : v } : x)) }),
      })),
    },
    'sep',
    { label: tr('Editar este tema…', 'Editar este tema…'), run: () => openThemeEditor(theme.id) },
    {
      label: tr('Duplicar', 'Duplicar'), run: () => {
        const list = (op.settings.themes ?? []) as Theme[];
        const copy = newTheme(uniqueThemeName(`${tr('Cópia de', 'Copia de')} ${theme.name}`, list), theme);
        const at = list.findIndex(x => x.id === theme.id);
        const next = [...list]; next.splice(at + 1, 0, copy);
        op.saveSettings({ themes: next });
      },
    },
    {
      label: tr('Renomear…', 'Renombrar…'), run: async () => {
        const name = (await askText(tr('Nome do tema', 'Nombre del tema'), theme.name))?.trim();
        if (name) op.saveSettings({ themes: ((op.settings.themes ?? []) as Theme[]).map(x => (x.id === theme.id ? { ...x, name } : x)) });
      },
    },
    {
      label: tr('Mover para cima', 'Subir'), run: () => {
        const list = [...((op.settings.themes ?? []) as Theme[])]; const i = list.findIndex(x => x.id === theme.id);
        if (i > 0) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; op.saveSettings({ themes: list }); }
      },
    },
    {
      label: tr('Mover para baixo', 'Bajar'), run: () => {
        const list = [...((op.settings.themes ?? []) as Theme[])]; const i = list.findIndex(x => x.id === theme.id);
        if (i >= 0 && i < list.length - 1) { [list[i + 1], list[i]] = [list[i], list[i + 1]]; op.saveSettings({ themes: list }); }
      },
    },
    { label: tr('Novo tema…', 'Tema nuevo…'), run: openNewTheme },
    'sep',
    {
      label: tr('Apagar tema…', 'Borrar tema…'), danger: true, run: async () => {
        if (!await askConfirm(tr(`Apagar o tema "${theme.name}"?`, `¿Borrar el tema "${theme.name}"?`))) return;
        op.saveSettings({ themes: ((op.settings.themes ?? []) as Theme[]).filter(x => x.id !== theme.id), themeDefaults: dropThemeFromDefaults(op.settings.themeDefaults, theme.id) });
      },
    },
    ...moreItems(op),
  ];
}
