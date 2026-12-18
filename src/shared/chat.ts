// Chat del culto: operador, celulares (/remoto) y Avivo Connect (OBS) en una sola conversación de grupo.
// Protocolo en docs/superpowers/specs/2026-12-09-chat-design.md. Funciones puras (servidor y pruebas).
export type ChatRole = 'op' | 'phone' | 'obs';
/** `cid`: id que puso quien lo mandó (para reconocer el eco de su propio mensaje). */
export interface ChatMsg { id: string; at: number; from: string; role: ChatRole; text: string; cid?: string }
export interface ChatDay { date: string; msgs: ChatMsg[] }

export const CHAT_MAX = 200;
export const CHAT_TEXT_MAX = 300;
export const CHAT_NAME_MAX = 30;

/** Texto limpio de un mensaje (sin saltos raros ni espacios de más); '' si no queda nada. */
export function cleanChatText(s: unknown): string {
  if (typeof s !== 'string') return '';
  return s.replace(/[\u0000-\u0009\u000b-\u001f]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, CHAT_TEXT_MAX);
}
export function cleanChatName(s: unknown, fallback: string): string {
  return (typeof s === 'string' ? s : '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, CHAT_NAME_MAX) || fallback;
}
/** Nombres que un celular no puede usar (son del operador y de OBS). */
export const RESERVED_NAMES = ['operador', 'obs'];
/** Nombre de un celular: limpio, cortado y sin hacerse pasar por el operador ni por OBS. */
export function phoneChatName(s: unknown): string {
  const n = cleanChatName(s, 'Celular');
  return RESERVED_NAMES.includes(n.toLowerCase()) ? 'Celular' : n;
}
/** Id del cliente para un mensaje: hasta 24 letras o números. */
export const cleanCid = (s: unknown): string | undefined => (typeof s === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(s) ? s : undefined);

/** Agrega un mensaje al día. Un día nuevo empieza vacío; se guardan los últimos CHAT_MAX. */
export function chatAdd(day: ChatDay | null, date: string, msg: ChatMsg): ChatDay {
  const msgs = day && day.date === date ? day.msgs : [];
  return { date, msgs: [...msgs, msg].slice(-CHAT_MAX) };
}

/** Mensajes de hoy (los de otro día no se muestran). */
export const chatToday = (day: ChatDay | null, date: string): ChatMsg[] => (day && day.date === date ? day.msgs : []);

/** Mensajes rápidos del celular (pt, es). */
export const QUICK_PHONE: [string, string][] = [
  ['Próxima música', 'Próxima canción'], ['Volta um slide', 'Vuelve una diapositiva'], ['Tira a letra', 'Quita la letra'],
  ['Coloca o versículo', 'Pon el versículo'], ['Coloca o logo', 'Pon el logo'], ['Aguarde', 'Espera'], ['Ok', 'Ok'],
];
/** Respuestas rápidas del operador (pt, es). */
export const QUICK_OP: [string, string][] = [['Ok', 'Ok'], ['Já vai', 'Ya va'], ['Um momento', 'Un momento'], ['Feito', 'Listo']];
