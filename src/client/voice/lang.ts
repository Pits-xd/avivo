// Idioma del modelo de voz: segue o idioma da plataforma (não o da versão da Bíblia). Função pura, com testes.
import type { VoiceLang } from './engine';

/** `override` (ex.: settings.voiceLang) só vale se for 'pt' ou 'es'; senão, o idioma da plataforma. */
export function pickVoiceLang(platform: string, override?: string | null): VoiceLang {
  if (override === 'pt' || override === 'es') return override;
  return platform === 'es' ? 'es' : 'pt';
}
