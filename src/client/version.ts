// Versión de Avivo (viene de release.json, inyectada por Vite al armar la app).
export const APP_VERSION: string = __APP_VERSION__;
export const BUILD_TIME: string = __BUILD_TIME__;
/** Novedades, la versión más nueva primero. */
export const RELEASE_NOTES = __RELEASE_NOTES__;

import { lang, tr } from './i18n';

export const buildDate = () => new Date(BUILD_TIME).toLocaleDateString(lang === 'es' ? 'es' : 'pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
/** "Versão 1.0.0 · 29 de novembro de 2026" (o en español según el idioma) */
export const versionLine = () => `${tr('Versão', 'Versión')} ${APP_VERSION} · ${buildDate()}`;
