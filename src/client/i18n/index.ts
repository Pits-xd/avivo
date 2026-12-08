// Idioma de toda a plataforma (português padrão, ou espanhol). Vale também para a voz.
// Fica neste navegador (localStorage 'avivo.lang') para já estar disponível antes de carregar os ajustes;
// o operador também o grava em settings.uiLang. Trocar de idioma recarrega a página.
import { es } from './es';
import { pt } from './pt';

export type Lang = 'pt' | 'es';
export const LANGS: { id: Lang; label: string }[] = [{ id: 'pt', label: 'Português' }, { id: 'es', label: 'Español' }];
const KEY = 'avivo.lang';

export function getLang(): Lang {
  try { return localStorage.getItem(KEY) === 'es' ? 'es' : 'pt'; } catch { return 'pt'; }
}
/** Grava o idioma; com reload=true recarrega para toda a interface mudar de uma vez. */
export function setLang(l: Lang, reload = true) {
  try { localStorage.setItem(KEY, l); } catch { /* sem armazenamento */ }
  if (reload) location.reload();
}
export const lang: Lang = getLang();
/** Textos no idioma atual. Para escolher entre dois textos soltos: tr('português', 'español'). */
export const t = lang === 'es' ? es : pt;
export const tr = (ptText: string, esText: string) => (lang === 'es' ? esText : ptText);
