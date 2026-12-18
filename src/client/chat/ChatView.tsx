import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ChatMsg } from '../../shared/chat';
import { CHAT_TEXT_MAX } from '../../shared/chat';
import { lang, tr } from '../i18n';
import './chat.css';

/** Mensaje en pantalla: los propios del celular pasan por "enviando…" y pueden fallar (límite o sin conexión). */
export type ChatLine = ChatMsg & { st?: 'sending' | 'failed' };

/** Botones del chat: no le quitan el foco a la caja de texto (el teclado del celular no se cierra). */
const keepFocus = (e: React.PointerEvent) => e.preventDefault();
/** A menos de esto del final se sigue pegado abajo al llegar mensajes. */
const NEAR = 80;

/**
 * Conversación del chat del culto (celular y operador): mensajes, botones rápidos y caja de texto.
 * `mine` dice qué mensajes son de quien mira (van a la derecha). Solo la lista de mensajes se desplaza.
 */
export function ChatView({ msgs, quick, mine, onSend, compact, onRetry, draft, oneRow }: {
  msgs: ChatLine[];
  quick: [string, string][];
  mine: (m: ChatMsg) => boolean;
  onSend: (text: string) => boolean | void;
  compact?: boolean;
  /** Tocar un mensaje que no salió lo manda de nuevo. */
  onRetry?: (m: ChatLine) => void;
  /** Texto que vuelve a la caja (mensaje rechazado). Cambia `n` para aplicarlo. */
  draft?: { text: string; n: number };
  /** Botones rápidos en una sola fila que se desplaza de lado. */
  oneRow?: boolean;
}) {
  const [text, setText] = useState('');
  const [fresh, setFresh] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pinned = useRef(true);
  const mineRef = useRef(mine);
  mineRef.current = mine;
  const last = msgs[msgs.length - 1];

  const toBottom = () => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; pinned.current = true; setFresh(false); };
  // Mensaje nuevo: se baja solo si ya estaba abajo o si es mío; si no, aparece "↓ novas mensagens".
  useLayoutEffect(() => {
    if (!last) return;
    if (pinned.current || mineRef.current(last)) toBottom();
    else setFresh(true);
  }, [last?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // La lista cambia de alto (teclado, barras): si estaba pegada abajo, sigue abajo.
  useEffect(() => {
    const el = list.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { if (pinned.current) el.scrollTop = el.scrollHeight; });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { if (draft?.text) setText(draft.text); }, [draft?.n]); // eslint-disable-line react-hooks/exhaustive-deps

  const onScroll = () => {
    const el = list.current;
    if (!el) return;
    pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR;
    if (pinned.current && fresh) setFresh(false);
  };
  const send = (t: string) => { if (t.trim() && onSend(t.trim()) !== false) { setText(''); return true; } return false; };
  const time = (at: number) => new Date(at).toLocaleTimeString(lang === 'es' ? 'es' : 'pt-BR', { hour: '2-digit', minute: '2-digit' });
  return (
    <div className={`chat ${compact ? 'compact' : ''}`} style={{ position: 'relative' }}>
      <div className="chat-list" ref={list} onScroll={onScroll}>
        {!msgs.length && <div className="chat-empty">{tr('Nenhuma mensagem hoje. Os avisos para o operador aparecem aqui.', 'Ningún mensaje hoy. Los avisos para el operador aparecen aquí.')}</div>}
        {msgs.map(m => (
          <div key={m.id} className={`chat-msg ${mine(m) ? 'me' : ''} r-${m.role} ${m.st ?? ''}`}>
            <div className="chat-meta"><b>{m.from}</b> <span>{m.st === 'sending' ? tr('enviando…', 'enviando…') : m.st === 'failed' ? tr('não enviada', 'no enviado') : time(m.at)}</span></div>
            <div className="chat-text">{m.text}</div>
            {m.st === 'failed' && onRetry && (
              <button type="button" className="chat-retry" onPointerDown={keepFocus} onClick={() => onRetry(m)}>{tr('Tentar de novo', 'Intentar de nuevo')}</button>
            )}
          </div>
        ))}
      </div>
      {fresh && (
        <button type="button" className="chat-fresh" onPointerDown={keepFocus} onClick={toBottom}
          style={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: oneRow ? 96 : 84, zIndex: 2, border: 0, borderRadius: 999, padding: '5px 12px', font: 'inherit', fontSize: 12, fontWeight: 700, background: '#2f6fb7', color: '#fff', boxShadow: '0 3px 10px rgba(0,0,0,.35)', cursor: 'pointer' }}>
          ↓ {tr('novas mensagens', 'mensajes nuevos')}
        </button>
      )}
      {!!quick.length && (
        <div className={`chat-quick ${oneRow ? 'row' : ''}`}>
          {quick.map(([pt, es]) => { const q = lang === 'es' ? es : pt; return <button key={pt} type="button" onPointerDown={keepFocus} onClick={() => send(q)}>{q}</button>; })}
        </div>
      )}
      <form className="chat-form" onSubmit={e => { e.preventDefault(); if (send(text)) input.current?.focus(); }}>
        <input ref={input} value={text} maxLength={CHAT_TEXT_MAX} onChange={e => setText(e.target.value)} placeholder={tr('Escreva uma mensagem…', 'Escribe un mensaje…')} aria-label={tr('Mensagem', 'Mensaje')} enterKeyHint="send" />
        <button type="submit" disabled={!text.trim()} onPointerDown={keepFocus}>{tr('Enviar', 'Enviar')}</button>
      </form>
    </div>
  );
}

/** Pide el nombre una vez (celular): así el operador sabe quién escribe. */
export function ChatName({ onName }: { onName: (n: string) => void }) {
  const [n, setN] = useState('');
  return (
    <form className="chat-name" onSubmit={e => { e.preventDefault(); if (n.trim()) onName(n.trim().slice(0, 30)); }}>
      <label htmlFor="chat-name">{tr('Seu nome no chat (ex.: Pr. João, Louvor)', 'Tu nombre en el chat (ej.: Pr. João, Alabanza)')}</label>
      <input id="chat-name" value={n} maxLength={30} onChange={e => setN(e.target.value)} autoFocus />
      <button type="submit" disabled={!n.trim()}>{tr('Entrar no chat', 'Entrar al chat')}</button>
    </form>
  );
}
