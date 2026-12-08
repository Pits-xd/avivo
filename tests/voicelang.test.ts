import { describe, it, expect } from 'vitest';
import { pickVoiceLang } from '../src/client/voice/lang';

describe('pickVoiceLang', () => {
  it('segue o idioma da plataforma', () => {
    expect(pickVoiceLang('pt')).toBe('pt');
    expect(pickVoiceLang('es')).toBe('es');
  });
  it('idioma desconhecido cai em português', () => { expect(pickVoiceLang('en')).toBe('pt'); });
  it('override válido ganha; inválido é ignorado', () => {
    expect(pickVoiceLang('pt', 'es')).toBe('es');
    expect(pickVoiceLang('es', 'pt')).toBe('pt');
    expect(pickVoiceLang('es', 'xx')).toBe('es');
    expect(pickVoiceLang('pt', null)).toBe('pt');
  });
});
