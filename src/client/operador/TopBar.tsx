import { askChoice, askConfirm, askText } from './dialogs';
import { StageNoteButton } from './StageNoteButton';
import { TvButton } from './TvButton';
import { useEffect, useRef, useState } from 'react';
import { pinFetch, api } from '../api';
import { useOp, songItem } from './ctx';
import { t, tr, lang, LANGS, setLang } from '../i18n';
import { useNow } from '../ws';
import { Icon } from './icons';
import { resetAllLayouts } from './Resizable';
import { COL_LABEL, type ColId } from './columns';
import { columnActions, useColumns } from './columnsStore';
import './layout.css';
import { focusSongSearch } from './songSearchUi';
import { openThemeEditor } from './themeEvents';
import { openSetup } from './SetupWizard';
import { openScreens } from './ScreensWatch';
import { openDevices } from './DevicesWatch';
import { displayName, type MonitorPrefs } from '../../shared/monitors';
import { useBackupNow } from './Backup';
import { restoreBackup, backupAccept } from './backupFile';
import { UI_THEMES, applyUiTheme, currentUiTheme } from '../uiTheme';
import { autoScale, getUiScale, setUiScale, stepUiScale, getPerfMode, setPerfMode, weakMachine, slowDetected } from '../perf';

declare global {
  interface Window {
    avivo?: {
      displays(): Promise<{ id: number; label: string; primary: boolean; width: number; height: number }[]>;
      openOutput(kind: 'proyector' | 'escenario' | 'obs', displayId: number | null): Promise<void>;
      closeOutput(kind: string): Promise<void>;
      pickHbac(): Promise<string | null>;
      setLang?(l: string): void;
      projectorGet?(): Promise<{ auto: boolean; exists: boolean; visible: boolean }>;
      projectorSetAuto?(auto: boolean): Promise<boolean>;
      projectorShow?(): Promise<void>;
    };
  }
}
type Out = 'proyector' | 'escenario' | 'obs';
const WEB = import.meta.env.MODE === 'web';
type Displays = Awaited<ReturnType<NonNullable<Window['avivo']>['displays']>>;

/** Abre una salida: en Electron elige pantalla; en navegador abre una ventana nueva. */
export async function openOut(kind: Out, displayId?: number | null) {
  if (!window.avivo) { window.open(`${import.meta.env.BASE_URL}${kind}`, `avivo-${kind}`, 'popup,width=960,height=540'); return; }
  await window.avivo.openOutput(kind, displayId ?? null);
}

interface Item { label: string; key?: string; run?: () => void; sub?: Item[]; sep?: boolean; disabled?: boolean; checked?: boolean }

function Menu({ label, items, open, setOpen }: { label: string; items: Item[]; open: string | null; setOpen: (v: string | null) => void }) {
  const isOpen = open === label;
  // Ítem con submenú (▸): se abre al pasar el mouse o al hacer clic.
  const [subAt, setSubAt] = useState<number | null>(null);
  useEffect(() => { if (!isOpen) setSubAt(null); }, [isOpen]);
  return (
    <div className="menu" onMouseEnter={() => open && setOpen(label)}>
      <button className={`menu-btn ${isOpen ? 'on' : ''}`} onClick={() => setOpen(isOpen ? null : label)}>{label}</button>
      {isOpen && (
        <div className="menu-pop">
          {items.map((it, i) => it.sep ? <div key={i} className="menu-sep" /> : (
            <div key={i} className={`menu-item ${it.disabled ? 'dis' : ''} ${it.sub ? 'has-sub' : ''}`} onMouseEnter={() => setSubAt(it.sub ? i : null)}
              onClick={() => { if (it.disabled) return; if (it.sub) { setSubAt(i); return; } it.run?.(); setOpen(null); }}>
              <span>{it.checked !== undefined && <span className="chk">{it.checked ? '✓' : ''}</span>}{it.label}</span>{it.key && <span className="dim">{it.key}</span>}{it.sub && <span className="dim">▸</span>}
              {it.sub && subAt === i && (
                <div className="menu-pop menu-sub" onClick={e => e.stopPropagation()}>
                  {it.sub.map((s, k) => s.sep ? <div key={k} className="menu-sep" /> : (
                    <div key={k} className={`menu-item ${s.disabled ? 'dis' : ''}`} onClick={() => { if (s.disabled) return; s.run?.(); setOpen(null); }}>
                      <span>{s.checked !== undefined && <span className="chk">{s.checked ? '✓' : ''}</span>}{s.label}</span>{s.key && <span className="dim">{s.key}</span>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Barra de menús (fila 1) + barra de acciones con Biblia y título (fila 2), en el orden de Holyrics. */
export function TopBar() {
  const op = useOp();
  const now = useNow(1000);
  const cols = useColumns();
  const backupNow = useBackupNow();
  const [open, setOpen] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<{ list: { id: string; name: string }[]; active: string }>({ list: [], active: '' });
  const [displays, setDisplays] = useState<Displays>([]);
  // Electron: ajuste "mostrar/ocultar el proyector automáticamente" (se relee al abrir el menú: también cambia desde el menú nativo).
  const [projAuto, setProjAuto] = useState(true);
  useEffect(() => { if (open) window.avivo?.projectorGet?.().then(p => setProjAuto(p.auto)).catch(() => {}); }, [open]);
  const songsRef = useRef<HTMLInputElement>(null);
  const hbacRef = useRef<HTMLInputElement>(null);
  const profRef = useRef<HTMLInputElement>(null);
  const bibleRef = useRef<HTMLInputElement>(null);
  async function importBible(f: File) {
    const bl = (await askText(tr('Idioma desta Bíblia: pt, es, en…', 'Idioma de esta Biblia: pt, es, en…'), 'pt') ?? '').trim().toLowerCase();
    if (!bl) return;
    const name = await askText(tr('Nome da versão', 'Nombre de la versión'), f.name.replace(/\.[^.]+$/, '')) ?? f.name;
    const fd = new FormData(); fd.append('file', f); fd.append('lang', bl); fd.append('name', name);
    const r = await pinFetch('/api/bibles/import', { method: 'POST', body: fd }).then(x => x.json());
    op.toastMsg(r.error ? r.error : `${tr('Bíblia importada', 'Biblia importada')}: ${name}`);
  }

  useEffect(() => {
    api.profiles().then(setProfiles);
    const load = () => { window.avivo?.displays().then(setDisplays); };
    load();
    // Se conectó o desconectó un monitor (lo ve ScreensWatch): el menú Janelas se actualiza.
    window.addEventListener('avivo-displays', load);
    return () => window.removeEventListener('avivo-displays', load);
  }, []);
  // Eventos de la configuración inicial: importar canciones (abre el selector) y refrescar el nombre del perfil.
  useEffect(() => {
    const imp = () => songsRef.current?.click();
    const prof = () => { api.profiles().then(setProfiles); };
    window.addEventListener('avivo:import-songs', imp);
    window.addEventListener('avivo:profiles-changed', prof);
    return () => { window.removeEventListener('avivo:import-songs', imp); window.removeEventListener('avivo:profiles-changed', prof); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('.menu')) setOpen(null); };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  async function changeProfile(id: string) {
    await api.activateProfile(id);
    setProfiles(await api.profiles());
    op.setPreview({ item: null, index: 0 });
    op.reloadProfile();
    window.dispatchEvent(new Event('avivo:profile-activated'));
  }
  async function newProfile() {
    const name = await askText(t.top.newProfile.replace('…', ''));
    if (name) await changeProfile((await api.createProfile(name)).id);
  }
  async function importSongs(files: File[]) {
    let r = await api.importSongs(files);
    if (r.duplicates.length) {
      // Enter = guardar como cópia (seguro). Substituir apaga a versão atual: botão vermelho, nunca o padrão.
      const choice = await askChoice(t.songs.duplicates(r.duplicates.length), [{ id: 'copy', label: t.songs.copy }, { id: 'replace', label: t.songs.replace, danger: true }]);
      if (choice === 'copy' || choice === 'replace') r = await api.importSongs(files, choice);
    }
    const bk = r.bank ? `${tr('Banco instalado', 'Banco instalado')}: v${r.bank.version} · ${r.bank.count} ${tr('músicas', 'canciones')}${r.bank.removed ? ` · ${r.bank.removed} ${tr('duplicadas removidas', 'duplicadas quitadas')}` : ''}` : '';
    op.toastMsg(bk && !r.imported ? bk : t.songs.imported(r.imported) + (bk ? ` · ${bk}` : '') + (r.errors.length ? ` · ${r.errors.length} ${tr('com erro', 'con error')}` : ''));
    op.reloadSongs();
  }
  async function importHbac(f?: File) {
    op.toastMsg(tr('Importando fundos do Holyrics…', 'Importando fondos de Holyrics…'));
    let r: { images: number; videos: number; audios?: number; skipped?: number };
    if (window.avivo && !f) {
      const path = await window.avivo.pickHbac();
      if (!path) return;
      r = await pinFetch('/api/import/hbac', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path }) }).then(x => x.json());
    } else r = await api.importHbac(f!);
    op.toastMsg(t.media.hbacDone(r.images, r.videos));
  }
  async function importProfile(f: File) {
    try { await changeProfile(await restoreBackup(f)); op.toastMsg(tr('Cópia restaurada como nova congregação', 'Copia restaurada como congregación nueva')); }
    catch (e: any) { op.toastMsg(e.message); }
  }
  async function removeDuplicates() {
    const key = (x: (typeof op.songs)[number]) => `${x.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()}|${x.sections.map(sec => sec.lines.join('/')).join('|').toLowerCase()}`;
    const seen = new Set<string>();
    const dups = op.songs.filter(x => { const k = key(x); if (seen.has(k)) return true; seen.add(k); return false; });
    if (!dups.length) return op.toastMsg(tr('Não há músicas duplicadas', 'No hay canciones duplicadas'));
    if (!await askConfirm(tr(`Serão apagadas ${dups.length} música(s) duplicada(s) (mesma letra e título). Continuar?`, `Se borrarán ${dups.length} canción(es) duplicada(s) (misma letra y título). ¿Seguir?`))) return;
    for (const d of dups) await api.deleteSong(d.id);
    op.reloadSongs();
    op.toastMsg(tr(`${dups.length} duplicada(s) apagada(s)`, `${dups.length} duplicada(s) borrada(s)`));
  }
  const selectedSong = op.preview.item?.kind === 'song' ? op.songs.find(s => s.id === op.preview.item!.refId) : undefined;
  const outItems = (kind: Out): Item[] => window.avivo
    ? [...displays.map(d => ({ label: `${t.top[kind === 'proyector' ? 'projector' : kind === 'escenario' ? 'stage' : 'obs']} → ${displayName(d, (op.settings as { monitors?: MonitorPrefs }).monitors)} (${d.width}×${d.height})`, run: () => openOut(kind, d.id) })),
      { label: `${kind === 'proyector' ? t.top.projector : kind === 'escenario' ? t.top.stage : t.top.obs} → ${t.top.windowed}`, run: () => openOut(kind, null) }]
    : [{ label: kind === 'proyector' ? t.top.projector : kind === 'escenario' ? t.top.stage : `${t.top.obs} (${tr('janela', 'ventana')})`, run: () => openOut(kind) }];

  const menus: [string, Item[]][] = [
    [tr('Arquivo', 'Archivo'), [
      { label: tr('Importar músicas…', 'Importar canciones…'), run: () => songsRef.current?.click() },
      // Versión web: sin backup de Holyrics (necesita la app de escritorio).
      ...(WEB ? [] : [{ label: t.media.hbac + '…', run: () => (window.avivo ? importHbac() : hbacRef.current?.click()) }]),
      { label: tr('Importar Bíblia (Zefania / OpenSong XML)…', 'Importar Biblia (Zefania / OpenSong XML)…'), run: () => bibleRef.current?.click() },
      { sep: true, label: '' },
      { label: t.top.exportProfile, run: backupNow },
      { label: t.top.importProfile + '…', run: () => profRef.current?.click() },
    ]],
    [tr('Novo', 'Nuevo'), [
      { label: tr('Música', 'Canción'), key: '', run: () => op.setEditing('new') },
      { label: tr('Texto', 'Texto'), run: () => op.setEditingText({ title: '', text: '' }) },
      { label: tr('Culto (lista nova)', 'Culto (lista nueva)'), run: () => { const d = new Date().toISOString().slice(0, 10); op.setPlaylist({ id: '', name: `${tr('Culto', 'Culto')} ${d} (${op.playlists.length + 1})`, date: d, items: [] }); } },
      { label: t.top.newProfile, run: newProfile },
    ]],
    [tr('Editar', 'Editar'), [
      { label: tr('Editar música', 'Editar canción'), disabled: !selectedSong, run: () => selectedSong && op.setEditing(selectedSong) },
      { label: t.songs.addToPlaylist, disabled: !op.preview.item, run: () => { const it = op.preview.item!; op.addToPlaylist({ kind: it.kind === 'song' ? 'song' : 'announcement', title: it.title, refId: it.refId, data: it.kind === 'song' ? undefined : it }); } },
    ]],
    [tr('Música', 'Canción'), [
      { label: tr('Buscar', 'Buscar'), key: 'Ctrl+F', run: () => { op.setTab('letras'); focusSongSearch(); } },
      { label: tr('Nova música', 'Nueva canción'), run: () => op.setEditing('new') },
      { label: tr('Importar…', 'Importar…'), run: () => songsRef.current?.click() },
      { sep: true, label: '' },
      { label: tr('Remover duplicadas', 'Quitar duplicadas'), run: removeDuplicates },
    ]],
    [tr('Tema', 'Tema'), [
      { label: tr('Editor de temas (fonte, cores, posição)…', 'Editor de temas (letra, colores, posición)…'), run: () => openThemeEditor() },
      { label: tr('Fundos e gerador de fundos…', 'Fondos y generador de fondos…'), run: () => op.setModal('media') },
    ]],
    [tr('Avisos', 'Anuncios'), [
      { label: tr('Apresentar avisos…', 'Presentar anuncios…'), key: 'Ctrl+Shift+A', disabled: !(op.settings.announcements?.length), run: () => op.setModal('announce') },
      { label: t.announcements.stop, run: () => op.live.send({ t: 'announcements', action: 'stop' }) },
      { sep: true, label: '' },
      { label: tr('Mensagem personalizada…', 'Mensaje personalizado…'), run: () => op.setModal('custommsg') },
      { label: tr('Gerenciar avisos…', 'Administrar anuncios…'), run: () => op.setModal('tools') },
    ]],
    [tr('Ferramentas', 'Herramientas'), [
      { label: tr('Ir para a Bíblia', 'Ir a la Biblia'), key: 'F7', run: () => op.setTab('bible') },
      { label: tr('Escalar: cultos do organizador…', 'Escalar: cultos del organizador…'), run: () => op.setModal('escalar') },
      { label: tr('Rótulos para a transmissão…', 'Rótulos para la transmisión…'), run: () => op.setModal('lowerthirds') },
      { label: tr('Stream Deck / Companion…', 'Stream Deck / Companion…'), run: () => op.setModal('streamdeck') },
      ...(WEB ? [] : [{ label: tr('Assistência (contagem de pessoas)…', 'Asistencia (conteo de personas)…'), run: () => op.setModal('attendance') }]),
      { label: tr('Tamanho da interface', 'Tamaño de la interfaz'), sub: [
        { label: `${tr('Automático (se adapta à tela)', 'Automático (se adapta a la pantalla)')} · ${Math.round(autoScale(innerWidth, innerHeight) * 100)}%`, key: 'Ctrl+0', checked: getUiScale() === 'auto', run: () => setUiScale('auto') },
        ...[0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3].map(n => ({ label: `${Math.round(n * 100)}%`, checked: getUiScale() === n, run: () => setUiScale(n) })),
        { label: tr('Maior', 'Más grande'), key: 'Ctrl +', run: () => stepUiScale(1) },
        { label: tr('Menor', 'Más chico'), key: 'Ctrl −', run: () => stepUiScale(-1) },
      ] },
      { label: tr('Desempenho', 'Rendimiento'), sub: [
        { label: `${tr('Automático', 'Automático')} · ${slowDetected() ? tr('leve (Avivo notou que este computador trava)', 'liviano (Avivo notó que este computador se traba)') : weakMachine() ? tr('leve neste computador', 'liviano en este computador') : tr('normal neste computador', 'normal en este computador')}`, checked: getPerfMode() === 'auto', run: () => setPerfMode('auto') },
        { label: tr('Leve (computador fraco: fundos a 30 quadros, prévias mais leves, vídeo da prévia parado)', 'Liviano (computador débil: fondos a 30 cuadros, vistas previas más livianas, video de la vista previa quieto)'), checked: getPerfMode() === 'leve', run: () => setPerfMode('leve') },
        { label: tr('Normal (máxima suavidade)', 'Normal (máxima suavidad)'), checked: getPerfMode() === 'normal', run: () => setPerfMode('normal') },
      ] },
      { label: tr('Cor da interface', 'Color de la interfaz'), sub: UI_THEMES.map(th => ({ label: th.name, checked: currentUiTheme() === th.id, run: () => { applyUiTheme(th.id); op.saveSettings({ uiTheme: th.id }); } })) },
      { label: op.live.state.timer.onScreen ? tr('Remover contagem regressiva do telão', 'Quitar cuenta regresiva de la pantalla') : tr('Contagem regressiva no telão…', 'Cuenta regresiva en pantalla…'), key: 'Ctrl+Shift+R', run: () => {
        if (op.live.state.timer.onScreen) return op.live.send({ t: 'timerScreen', on: false });
        op.setModal('countdown');
      } },
      { label: op.live.state.auto.running ? tr('Parar apresentação automática', 'Detener presentación automática') : tr('Apresentação automática…', 'Presentación automática…'), run: async () => {
        if (op.live.state.auto.running) return op.live.send({ t: 'auto', action: 'stop' });
        const sec = Number(await askText(tr('Segundos por slide', 'Segundos por diapositiva'), '5'));
        if (sec > 0) op.live.send({ t: 'auto', action: 'start', intervalMs: sec * 1000 });
      } },
      { label: tr('Mostrar logo', 'Mostrar logo'), key: 'G', run: () => op.live.send({ t: 'mode', mode: 'logo' }) },
      { sep: true, label: '' },
      { label: tr('Mensagem, temporizador, macros, MIDI, ajustes…', 'Mensaje, temporizador, macros, MIDI, ajustes…'), run: () => op.setModal('tools') },
      { label: t.timer.start + ' / ' + t.timer.pause, key: 'T', run: () => op.live.send({ t: 'timer', action: op.live.state.timer.startedAt == null ? 'start' : 'pause' }) },
    ]],
    [tr('Relatórios', 'Reportes'), [{ label: tr('Músicas tocadas', 'Canciones tocadas'), run: () => op.setModal('plays') }, ...(WEB ? [] : [{ label: tr('Assistência', 'Asistencia'), run: () => op.setModal('attendance') }])]],
    [tr('Janelas', 'Ventanas'), [...outItems('proyector'), ...outItems('escenario'), ...outItems('obs'),
      ...(window.avivo ? [{ label: tr('Telas: nomes, uso e modo (estender/duplicar)…', 'Pantallas: nombres, uso y modo (extender/duplicar)…'), run: openScreens }] : []),
      ...(window.avivo?.projectorShow ? [
        { sep: true, label: '' },
        { label: tr('Mostrar projetor agora', 'Mostrar proyector ahora'), run: () => { window.avivo?.projectorShow?.(); } },
        { label: tr('Mostrar/ocultar o projetor automaticamente', 'Mostrar/ocultar el proyector automáticamente'), checked: projAuto, run: () => { window.avivo?.projectorSetAuto?.(!projAuto).then(setProjAuto); } },
      ] : []),
      { sep: true, label: '' },
      { label: tr('Saídas NDI…', 'Salidas NDI…'), run: () => op.setModal('ndi') },
      ...(WEB ? [] : [{ label: tr('Multiview (várias saídas numa tela)…', 'Multiview (varias salidas en una pantalla)…'), run: () => op.setModal('multiview') }]),
      ...(WEB ? [] : [{ label: tr('Links na rede (projeção, palco, texto, imagens, vídeos)…', 'Links en la red (proyección, escenario, texto, imágenes, videos)…'), run: () => op.setModal('links') }]),
      { label: `${t.top.remote} (${tr('QR e PIN', 'QR y PIN')})…`, run: () => op.setModal('remote') },
      ...(WEB ? [] : [{ label: tr('Celulares: aprovar e permissões…', 'Celulares: aprobar y permisos…'), run: openDevices }]),
      { label: tr('Controle pela internet (sala)…', 'Control por internet (sala)…'), run: () => op.setModal('sala') },
      { sep: true, label: '' },
      ...(['left', 'slides', 'playlist', 'themes'] as ColId[]).map(id => ({ label: `${tr('Mostrar painel', 'Mostrar panel')}: ${COL_LABEL[id]}`, checked: !cols.hidden.includes(id), run: () => columnActions.toggle(id) })),
      { sep: true, label: '' },
      { label: tr('Restaurar layout (tamanho, ordem e painéis)', 'Restablecer diseño (tamaño, orden y paneles)'), run: () => { resetAllLayouts(); op.toastMsg(tr('Painéis no tamanho e ordem originais', 'Paneles en su tamaño y orden originales')); } },
    ]],
    [tr('Ajuda', 'Ayuda'), [
      { label: tr('Atalhos de teclado', 'Atajos de teclado'), run: () => op.setModal('shortcuts') },
      { label: tr('Configuração inicial…', 'Configuración inicial…'), run: openSetup },
      { label: tr('Novidades e versão…', 'Novedades y versión…'), run: () => op.setModal('version') },
      { sep: true, label: '' },
      ...LANGS.map(l => ({ label: `${tr('Idioma', 'Idioma')}: ${l.label}`, checked: l.id === lang, run: async () => { if (l.id === lang) return; try { await op.saveSettings({ uiLang: l.id }); } catch { /* igual troca */ } setLang(l.id); } })),
    ]],
  ];

  const title = op.tab === 'bible' ? tr('Bíblia', 'Biblia') : op.preview.item?.title ?? '';
  // O título é o que está no centro (pré-visualização). Se no telão há outra coisa, diz o quê, para não confundir.
  const liveTitle = op.live.state.item?.title ?? '';
  return (
    <>
      <div className="menubar">
        {menus.map(([label, items]) => <Menu key={label} label={label} items={items} open={open} setOpen={setOpen} />)}
        <span className="grow" />
        <TvButton />
        <StageNoteButton />
        <VideoControls />
        <select className="select xs" value={profiles.active} onChange={e => changeProfile(e.target.value)} title={t.top.profile}>
          {profiles.list.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <span title={op.live.connected ? tr('Conectado', 'Conectado') : tr('Sem conexão', 'Sin conexión')} style={{ width: 8, height: 8, borderRadius: 8, background: op.live.connected ? 'var(--green)' : 'var(--danger)', marginLeft: 8 }} />
        <input ref={songsRef} type="file" multiple hidden accept=".txt,.xml,.json,.pro6,.pro" onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) importSongs(f); }} />
        <input ref={hbacRef} type="file" hidden accept=".hbac" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importHbac(f); }} />
        <input ref={bibleRef} type="file" hidden accept=".xml" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importBible(f); }} />
        <input ref={profRef} type="file" hidden accept={backupAccept} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importProfile(f); }} />
      </div>
      {op.tab !== 'bible' && <div className="actionbar">
        <button className="icon-btn" title={`${t.message.title} (M)`} onClick={() => op.setModal('tools')}><Icon name="chat" size={18} /></button>
        <button className="bible-btn" title="Ctrl+B" onClick={() => op.setTab('bible')}>
          <Icon name="book" size={18} /> {tr('Ir para a Bíblia', 'Ir a la Biblia')}
        </button>
        <div className="act-title">{title}{liveTitle && liveTitle !== title && <span className="act-live" title={tr('O que está no telão agora', 'Lo que está en pantalla ahora')}>{tr('No ar', 'Al aire')}: {liveTitle}</span>}</div>
        <button className="btn sm" onClick={() => openOut('proyector', displays.find(d => !d.primary)?.id ?? null)}>▣ {t.top.projector}</button>
        <button className="btn sm" onClick={() => openOut('escenario')}>♪ {t.top.stage}</button>
        <button className="btn sm" onClick={() => op.setModal('remote')}>▯ {t.top.remote}</button>
        <button className="btn sm" onClick={() => op.setModal('sala')}>☁ {tr('Internet', 'Internet')}</button>
        <span className="clock">{new Date(now).toLocaleTimeString(lang === 'es' ? 'es' : 'pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
      </div>}
    </>
  );
}

export { songItem };

/**
 * Controles del video siempre a mano (también desde la Biblia): ▶/⏸ del video al aire; si el video en loop quedó
 * tapado por una letra o la Biblia, ▶ lo trae de vuelta (desde el inicio). ■ lo quita.
 */
function VideoControls() {
  const op = useOp();
  const st = op.live.state;
  const onVid = st.item?.kind === 'video' && !!st.item.mediaUrl;
  const base = st.base;
  if (!onVid && !base) return null;
  const name = (onVid ? st.item!.title : base!.item.title).replace(/\.[^.]+$/, '');
  const playing = onVid && !!st.media?.playing;
  const play = () => {
    if (onVid) op.live.send({ t: 'media', m: { a: playing ? 'pause' : 'play' } });
    else op.live.send({ t: 'end' }); // vuelve el video base
  };
  const stop = () => {
    if (onVid) { op.live.send({ t: 'media', m: { a: 'stop' } }); op.live.send({ t: 'end' }); }
    else op.live.send({ t: 'dropBase' });
  };
  return (
    <div className="vid-ctl" title={name}>
      <button className="tbtn" onClick={play}
        title={onVid ? (playing ? tr('Pausar vídeo', 'Pausar video') : tr('Continuar vídeo', 'Continuar video')) : tr('Voltar ao vídeo em loop (do início)', 'Volver al video en loop (desde el inicio)')}>
        {playing ? '⏸' : '▶'}
      </button>
      <button className="tbtn" onClick={stop} title={tr('Parar e tirar o vídeo', 'Parar y quitar el video')}>■</button>
      <span className="vid-name">{onVid ? '' : '⟲ '}{name}</span>
    </div>
  );
}
