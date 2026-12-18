import { useCallback, useEffect, useRef, useState } from 'react';
import { OperatorProvider, useOp } from './ctx';
import { TopBar } from './TopBar';
import { LeftPanel } from './LeftPanel';
import { SlideGrid } from './SlideGrid';
import { RightPanel } from './RightPanel';
import { SongEditor } from './lazy';
import { useShortcuts } from './Shortcuts';
import { PlaylistPanel } from './Playlist';
import { ThemesColumn } from './Themes';
import { Modals } from './Modals';
import { ChatAlerts, ChatDock } from '../chat/ChatDock';
import { ScreensWatch } from './ScreensWatch';
import { DevicesWatch } from './DevicesWatch';
import { CountdownFloat, PreServiceAuto } from './Countdown';
import { LowerThirdsFloat } from './LowerThirdsPanel';
import { SalaProvider } from '../sala/host';
import { SetupWizard } from './SetupWizard';
import { UpdateNotice } from './VersionPanel';
import { WhatsNew } from './WhatsNew';
import { EscalarMediaSync, EscalarWatch } from '../escalar/EscalarWatch';
import { BackupReminder } from './Backup';
import { BibleView } from './BibleView';
import { PresentBar } from './PresentBar';
import { t, tr } from '../i18n';
import { MacroBusProvider, useMacroBus } from './macroBus';
import { PinScreen } from '../outputs/Remote';
import { Splitter, useSizes } from './Resizable';
import { DEFAULT_WIDTHS, MIN_LIVE, computeEdges, dropIndex, gridTemplate, visibleOrder, type ColId, type Widths } from './columns';
import { columnActions, useColumns } from './columnsStore';
import { DRAG_TYPE } from './PanelHandle';
import { ContextMenuHost, setFallbackMenu } from './ContextMenu';
import { DialogHost } from './dialogs';
import { generalMenu } from './menus';
import { startUiScale, watchSlowness, toPage } from '../perf';
import { markSongLive } from './songUsage';

// Columnas del operador (orden y visibilidad en columns.ts): por defecto canciones | diapositivas | en vivo (se estira) | culto | temas.
function MainColumns() {
  const { sizes, save, reset } = useSizes('operador', DEFAULT_WIDTHS);
  const cols = useColumns();
  const vis = visibleOrder(cols);
  const [live, setLive] = useState(sizes); // tamaños mientras se arrastra
  useEffect(() => setLive(sizes), [sizes]);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const base = useRef(sizes);
  const w = live as Widths;

  /** Lo que queda para "en vivo" (la columna que se estira) no puede bajar del mínimo. */
  // En pantallas chicas puede no alcanzar desde el principio: ahí se deja achicar, nunca quitarle más espacio.
  const free = (n: Widths) => (box.current?.clientWidth ?? 9999) - vis.reduce((s, id) => s + (id === 'live' ? 0 : n[id]), 0) - (vis.length - 1);
  const drag = (edit: (b: Widths, dx: number) => Widths) => (dx: number) => {
    const b = base.current as Widths;
    const n = edit(b, dx);
    if (free(n) >= MIN_LIVE || free(n) >= free(b)) setLive(n);
  };
  const begin = useCallback(() => { base.current = live; }, [live]);
  const end = useCallback(() => save(live), [save, live]);

  const edges = computeEdges(vis, w);
  const comps: Record<ColId, React.ReactElement> = {
    left: <LeftPanel key="left" />, slides: <SlideGrid key="slides" />, live: <RightPanel key="live" />,
    playlist: <PlaylistPanel key="playlist" />, themes: <ThemesColumn key="themes" />,
  };

  // Soltar el asa de una columna sobre otra: se reordena. Los bordes izquierdos de las columnas visibles dan el destino.
  const rects = () => [...(box.current?.children ?? [])]
    .filter(el => !el.classList.contains('col-drop') && (el as HTMLElement).style.display !== 'contents')
    .map(el => { const r = el.getBoundingClientRect(); return { left: r.left, width: r.width }; });
  const hasCol = (e: React.DragEvent) => e.dataTransfer.types.includes(DRAG_TYPE);
  return (
    <div className="op-main" ref={box} style={{ gridTemplateColumns: gridTemplate(vis, w) }}
      onDragOver={e => { if (!hasCol(e)) return; e.preventDefault(); setDropAt(dropIndex(e.clientX, rects())); }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropAt(null); }}
      onDrop={e => {
        if (!hasCol(e)) return;
        e.preventDefault();
        const id = e.dataTransfer.getData(DRAG_TYPE) as ColId;
        const at = dropIndex(e.clientX, rects());
        setDropAt(null);
        // `at` cuenta con la columna arrastrada todavía en su sitio: si venía antes, el destino baja una posición.
        const from = vis.indexOf(id);
        if (from >= 0) columnActions.moveTo(id, at > from ? at - 1 : at);
      }}>
      {vis.map(id => comps[id])}
      {edges.map((ed, i) => (
        <div key={`${vis.join()}-${i}`} onPointerDownCapture={begin} style={{ display: 'contents' }}>
          <Splitter style={ed.style} onDrag={drag(ed.apply)} onEnd={end} onReset={reset} />
        </div>
      ))}
      {dropAt !== null && <div className="col-drop" style={{ left: toPage(dropLeft(box.current, rects(), dropAt)) }} />}
    </div>
  );
}

function dropLeft(box: HTMLElement | null, rects: { left: number; width: number }[], at: number) {
  const o = box?.getBoundingClientRect().left ?? 0;
  if (!rects.length) return 0;
  return at >= rects.length ? rects[rects.length - 1].left + rects[rects.length - 1].width - o : rects[at].left - o;
}

function Layout() {
  const op = useOp();
  const bus = useMacroBus();
  const cols = useColumns();
  useShortcuts(op, bus.runKey);
  // Cada canción que sale al aire suma uso (la búsqueda sube las que se cantan).
  const liveIt = op.live.state.item;
  const liveSong = liveIt?.kind === 'song' ? liveIt.refId : undefined;
  useEffect(() => { markSongLive(liveSong); }, [liveSong]);
  // Clic derecho donde no hay un menú propio: el menú general (pantalla, ventanas, columnas).
  const opRef = useRef(op);
  opRef.current = op;
  useEffect(() => { setFallbackMenu(() => generalMenu(opRef.current)); return () => setFallbackMenu(null); }, []);
  return (
    <div className={`op ${op.tab === 'bible' ? 'op-bible' : ''} ${op.live.state.item && op.tab !== 'bible' ? 'has-bar' : ''}`}>
      <TopBar />
      {op.tab === 'bible' ? <BibleView /> : (
        <MainColumns />
      )}
      {/* En la Biblia la barra sobra: los versículos ya están a la izquierda (como en Holyrics). */}
      {op.tab !== 'bible' && <PresentBar />}
      {(op.editing || op.editingText) && <SongEditor />}
      <Modals />
      <ContextMenuHost />
      <DialogHost />
      <CountdownFloat />
      <LowerThirdsFloat />
      <PreServiceAuto />
      <EscalarWatch />
      <EscalarMediaSync />
      <SetupWizard />
      {/* Chat del culto (celulares y OBS): vive en la pestaña Chat de la columna 4; las alertas grandes siempre.
          Si la columna 4 está oculta (o en la vista Bíblia, que no la muestra) queda la caja flotante de antes.
          La versión web no tiene servidor. */}
      {import.meta.env.MODE !== 'web' && <ChatAlerts />}
      {import.meta.env.MODE !== 'web' && op.tab !== 'bible' && cols.hidden.includes('playlist') && <ChatDock />}
      {import.meta.env.MODE !== 'web' && <DevicesWatch />}
      {window.avivo && <ScreensWatch />}
      {op.toast && <div className="toast">{op.toast}{op.toastAction && <button className="btn xs toast-act" onClick={() => { op.toastAction!.run(); op.toastMsg(tr('Desfeito', 'Deshecho')); }}>{op.toastAction.label}</button>}</div>}
      <UpdateNotice />
      <WhatsNew />
      <BackupReminder />
      {!op.live.connected && <div className="offline">{t.app.offline}</div>}
    </div>
  );
}

export function Operator() {
  // Desde otra compu del Wi-Fi el servidor pide PIN: se pregunta una vez y se recarga.
  const [needPin, setNeedPin] = useState(false);
  // Interfaz adaptativa: se escala según el tamaño de la ventana (o la escala elegida en Ferramentas).
  useEffect(() => startUiScale(), []);
  useEffect(() => watchSlowness(), []);
  useEffect(() => {
    fetch('/api/songs', { headers: { 'x-avivo-pin': sessionStorage.getItem('avivo.pin') ?? '' } }).then(r => setNeedPin(r.status === 401));
  }, []);
  if (needPin) return <PinScreen wrong={!!sessionStorage.getItem('avivo.pin')} onPin={p => { sessionStorage.setItem('avivo.pin', p); location.reload(); }} />;
  return <OperatorProvider><SalaProvider><MacroBusProvider><Layout /></MacroBusProvider></SalaProvider></OperatorProvider>;
}
