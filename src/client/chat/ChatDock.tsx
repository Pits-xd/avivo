import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { QUICK_OP, type ChatMsg } from '../../shared/chat';
import { tr } from '../i18n';
import { sendChat } from '../ws';
import { pageH, pageW, toPage } from '../perf';
import { ChatView } from './ChatView';

const OPEN_KEY = 'avivo.chat.open';
const POS_KEY = 'avivo.chat.pos';
const W = 300;
/** Evento para mostrar el chat: la columna 4 abre su pestaña Chat; la caja flotante (si está) se abre. */
export const OPEN_CHAT_EVENT = 'avivo:open-chat';

/** Sonido corto y suave al llegar un mensaje (sin archivo de audio). */
function chime() {
  try {
    const ac = new AudioContext();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(880, ac.currentTime);
    o.frequency.setValueAtTime(1320, ac.currentTime + 0.09);
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.12, ac.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.35);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.4);
    o.onended = () => void ac.close();
  } catch { /* sin audio */ }
}

/**
 * Estado del chat en el Operador, uno solo para la pestaña Chat de la columna 4, la caja flotante (respaldo) y las
 * alertas grandes. Escucha 'avivo-chat' desde que se carga el módulo, así no se pierde el historial.
 */
interface ChatState { msgs: ChatMsg[]; alerts: ChatMsg[]; unread: number; ping: number }
let chat: ChatState = { msgs: [], alerts: [], unread: 0, ping: 0 };
const subs = new Set<() => void>();
/** Cuántas vistas del chat están a la vista (pestaña Chat o caja abierta): con alguna, no se cuentan no leídos. */
let viewers = 0;
let pingTimer: ReturnType<typeof setTimeout> | undefined;
function setChat(p: Partial<ChatState>) { chat = { ...chat, ...p }; subs.forEach(f => f()); }
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const getChat = () => chat;
if (typeof window !== 'undefined') {
  window.addEventListener('avivo-chat', (e: Event) => {
    const m = (e as CustomEvent).detail;
    if (m.type === 'chat.history') { setChat({ msgs: Array.isArray(m.msgs) ? m.msgs : [] }); return; }
    const msg = m.msg as ChatMsg;
    const msgs = [...chat.msgs, msg].slice(-200);
    if (msg.role === 'op') { setChat({ msgs }); return; }
    chime();
    setChat({ msgs, ping: chat.ping + 1, alerts: [msg, ...chat.alerts].slice(0, 3), unread: viewers > 0 ? 0 : chat.unread + 1 });
    clearTimeout(pingTimer);
    pingTimer = setTimeout(() => setChat({ ping: 0 }), 1100);
  });
}
export function useChat(): ChatState { return useSyncExternalStore(subscribe, getChat, getChat); }
/** Mensajes sin leer (para el número rojo de la pestaña). */
export function useChatUnread(): number { return useChat().unread; }
/** Marca una vista del chat como visible mientras `active`: borra los no leídos y no deja que se acumulen. */
function useChatViewer(active: boolean) {
  useEffect(() => {
    if (!active) return;
    viewers++;
    setChat({ unread: 0 });
    return () => { viewers--; };
  }, [active]);
}
const openChat = () => { setChat({ alerts: [] }); window.dispatchEvent(new Event(OPEN_CHAT_EVENT)); };

/** Alertas grandes arriba por cada mensaje nuevo; se quedan hasta responder o cerrar. Un clic en el texto abre el chat. */
export function ChatAlerts() {
  const { alerts } = useChat();
  if (!alerts.length) return null;
  const reply = (id: string, text: string) => { if (sendChat(text)) setChat({ alerts: chat.alerts.filter(x => x.id !== id) }); };
  const time = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return (
    <div className="chat-alerts" role="alert" aria-live="assertive">
      {alerts.map((a, i) => (
        <div key={a.id} className={`chat-alert ${i === 0 ? 'new' : ''}`}>
          <div className="chat-alert-head">
            <b>{a.from}</b>
            <span>{time(a.at)}</span>
            <span className="grow" />
            <button type="button" className="x" onClick={() => setChat({ alerts: chat.alerts.filter(x => x.id !== a.id) })} aria-label={tr('Fechar aviso', 'Cerrar aviso')}>×</button>
          </div>
          <div className="chat-alert-text" onClick={openChat} title={tr('Abrir o chat', 'Abrir el chat')}>{a.text}</div>
          <div className="chat-alert-acts">
            {QUICK_OP.map(([pt, es]) => { const q = tr(pt, es); return <button key={pt} type="button" onClick={() => reply(a.id, q)}>{q}</button>; })}
            <button type="button" className="ghost" onClick={openChat}>{tr('Abrir o chat', 'Abrir el chat')}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

/** El chat como pestaña de la columna 4: historial, respuestas rápidas y caja de texto, a toda la altura. */
export function ChatPanel() {
  const { msgs } = useChat();
  useChatViewer(true);
  return (
    <div className="col4-chat" role="complementary" aria-label={tr('Chat do culto', 'Chat del culto')}>
      <ChatView compact msgs={msgs} quick={QUICK_OP} mine={m => m.role === 'op'} onSend={t => sendChat(t)} />
    </div>
  );
}

/**
 * Chat como botón en una barra (vista Bíblia): no tapa nada cerrado; abierto despliega el chat debajo del botón.
 * Se cierra con el mismo botón o con Esc. La alerta grande de arriba (ChatAlerts) sigue avisando igual.
 */
export function ChatTopButton() {
  const { msgs, unread, ping } = useChat();
  const [open, setOpen] = useState(false);
  useChatViewer(open);
  useEffect(() => {
    const show = () => setOpen(true);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener(OPEN_CHAT_EVENT, show);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener(OPEN_CHAT_EVENT, show); window.removeEventListener('keydown', esc); };
  }, []);
  return (
    <span className="chat-top">
      <button type="button" className={`${open ? 'on' : ''} ${ping ? 'ping' : ''}`} onClick={() => setOpen(o => !o)}
        title={tr('Chat do culto', 'Chat del culto')}>
        {tr('Chat', 'Chat')}{unread > 0 && <span className="badge">{unread}</span>}
      </button>
      {open && (
        <div className="chat-top-pop" role="complementary" aria-label={tr('Chat do culto', 'Chat del culto')}>
          <ChatView compact msgs={msgs} quick={QUICK_OP} mine={m => m.role === 'op'} onSend={t => sendChat(t)} />
        </div>
      )}
    </span>
  );
}

/** Distancia de la caja al borde derecho e inferior (px de la página). Así al abrirse crece hacia arriba. */
interface Pos { r: number; b: number }
const DEFAULT_POS: Pos = { r: 10, b: 34 };
function loadPos(): Pos {
  try { const p = JSON.parse(localStorage.getItem(POS_KEY) ?? ''); if (Number.isFinite(p?.r) && Number.isFinite(p?.b)) return p; } catch { /* nada */ }
  return DEFAULT_POS;
}
/** Que la caja no quede fuera de la ventana (al achicarla, o con la caja abierta). */
function clampPos(p: Pos, h: number): Pos {
  return { r: Math.max(0, Math.min(p.r, pageW() - W)), b: Math.max(0, Math.min(p.b, pageH() - h)) };
}

/**
 * Caja flotante del chat: solo de respaldo, cuando la columna 4 (culto) está oculta o en la vista Bíblia.
 * Se arrastra por el título y recuerda dónde quedó.
 */
export function ChatDock() {
  const { msgs, unread, ping } = useChat();
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(OPEN_KEY) === '1'; } catch { return false; } });
  const [pos, setPos] = useState<Pos>(loadPos);
  const [, setWin] = useState(0);
  const drag = useRef<{ x: number; y: number; r: number; b: number; moved: boolean } | null>(null);
  useChatViewer(open);

  useEffect(() => {
    const resize = () => setWin(n => n + 1);
    const show = () => setOpen(true);
    window.addEventListener('resize', resize);
    window.addEventListener(OPEN_CHAT_EVENT, show);
    return () => { window.removeEventListener('resize', resize); window.removeEventListener(OPEN_CHAT_EVENT, show); };
  }, []);
  useEffect(() => { try { localStorage.setItem(OPEN_KEY, open ? '1' : '0'); } catch { /* nada */ } }, [open]);

  // Arrastrar por el título; un toque sin mover abre o cierra.
  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    drag.current = { x: toPage(e.clientX), y: toPage(e.clientY), r: pos.r, b: pos.b, moved: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = toPage(e.clientX) - d.x, dy = toPage(e.clientY) - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    setPos({ r: d.r - dx, b: d.b - dy });
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) { setOpen(o => !o); return; }
    setPos(p => { const c = clampPos(p, open ? 360 : 30); try { localStorage.setItem(POS_KEY, JSON.stringify(c)); } catch { /* nada */ } return c; });
  };

  const at = clampPos(pos, open ? 360 : 30);
  const last = msgs[msgs.length - 1];
  return (
    <div className={`chat-dock ${open ? 'open' : ''} ${ping ? 'ping' : ''}`} style={{ right: at.r, bottom: at.b }} role="complementary" aria-label={tr('Chat do culto', 'Chat del culto')}>
      <header onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; }} title={tr('Arraste para mover · toque para abrir ou fechar', 'Arrastra para mover · toca para abrir o cerrar')}>
        <span>{tr('Chat', 'Chat')}</span>
        {unread > 0 && <span className="badge">{unread}</span>}
        <span className="last grow">{!open && last ? `${last.from}: ${last.text}` : ''}</span>
        <button type="button" onClick={() => setOpen(o => !o)} aria-label={open ? tr('Fechar', 'Cerrar') : tr('Abrir', 'Abrir')}>{open ? '▾' : '▴'}</button>
      </header>
      {open && <ChatView compact msgs={msgs} quick={QUICK_OP} mine={m => m.role === 'op'} onSend={t => sendChat(t)} />}
    </div>
  );
}
