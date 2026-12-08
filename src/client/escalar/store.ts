import { useSyncExternalStore } from 'react';
import { escalarClient, EscalarError, type EscalarLink } from '../../shared/escalar';
import { tr } from '../i18n';

// El vínculo con Escalar vive en este navegador / app (localStorage; en escritorio queda en la carpeta de datos de la app).
// El token es como una contraseña: no va a la lista del culto, ni a los ajustes del servidor (que se leen desde la red), ni a un log.
const KEY = 'avivo.escalar';
const EVT = 'avivo:escalar';

export const client = escalarClient();

export function readLink(): EscalarLink | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return v && typeof v.token === 'string' && typeof v.base === 'string' ? (v as EscalarLink) : null;
  } catch { return null; }
}
export function saveLink(l: EscalarLink) {
  try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* sin almacenamiento */ }
  cached = undefined; fire();
}
export function clearLink() {
  try { localStorage.removeItem(KEY); } catch { /* sin almacenamiento */ }
  cached = undefined; fire();
}

// useSyncExternalStore pide la misma referencia mientras nada cambie.
let cached: EscalarLink | null | undefined;
const snapshot = () => (cached === undefined ? (cached = readLink()) : cached);
const fire = () => window.dispatchEvent(new Event(EVT));
function subscribe(cb: () => void) {
  const h = () => { cached = undefined; cb(); };
  window.addEventListener(EVT, h);
  window.addEventListener('storage', h);
  return () => { window.removeEventListener(EVT, h); window.removeEventListener('storage', h); };
}
export const useEscalarLink = () => useSyncExternalStore(subscribe, snapshot, () => null);

/** Aviso del vigilante de cambios (qué mostrar sin molestar). */
export type Notice = { kind: 'changed'; serviceId: string; version: number } | { kind: 'gone'; serviceId: string } | { kind: 'revoked' } | null;
let notice: Notice = null;
const nsubs = new Set<() => void>();
export const setNotice = (n: Notice) => { notice = n; nsubs.forEach(f => f()); };
export const useNotice = () => useSyncExternalStore(cb => { nsubs.add(cb); return () => { nsubs.delete(cb); }; }, () => notice, () => null);

/** Mensaje claro en el idioma de la interfaz. */
export function errorText(e: unknown): string {
  if (!(e instanceof EscalarError)) return tr('Algo deu errado. Tente de novo.', 'Algo salió mal. Inténtalo de nuevo.');
  if (e.offline) return tr('Sem conexão com o Escalar. Confira a internet e o endereço.', 'Sin conexión con Escalar. Revisa el internet y la dirección.');
  if (e.status === 429) return tr('Muitas tentativas erradas. Espere 10 minutos e tente de novo.', 'Demasiados intentos errados. Espera 10 minutos e inténtalo de nuevo.');
  if (e.status === 401) return tr('O vínculo com o Escalar foi desfeito. Vincule de novo com um código novo.', 'El vínculo con Escalar se deshizo. Vincula de nuevo con un código nuevo.');
  if (e.code === 'invalid_code') return tr('Código incorreto, já usado ou vencido. Gere um novo em Estrutura → Avivo no Escalar.', 'Código incorrecto, ya usado o vencido. Genera uno nuevo en Estructura → Avivo en Escalar.');
  if (e.code === 'bad_request') return tr('Confira o código (6 dígitos) e o endereço.', 'Revisa el código (6 dígitos) y la dirección.');
  if (e.status === 404) return tr('Esse culto não existe mais ou voltou a ser rascunho no Escalar.', 'Ese culto ya no existe o volvió a ser borrador en Escalar.');
  return tr('O Escalar está com problema agora. Tente de novo em instantes.', 'Escalar tiene un problema ahora. Inténtalo de nuevo en un rato.');
}
