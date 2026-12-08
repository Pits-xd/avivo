import { describe, expect, it } from 'vitest';
import { es } from '../src/client/i18n/es';
import { pt } from '../src/client/i18n/pt';
import { getLang, tr } from '../src/client/i18n';

/** Estructura de claves y tipo de cada valor (string o función), sin los textos. */
function shape(o: unknown): unknown {
  if (o && typeof o === 'object') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v)]));
  return typeof o;
}

describe('i18n', () => {
  it('pt y es tienen exactamente las mismas claves', () => {
    expect(shape(pt)).toEqual(shape(es));
  });
  it('sin almacenamiento el idioma es portugués y tr() elige el primer texto', () => {
    expect(getLang()).toBe('pt');
    expect(tr('Salvar', 'Guardar')).toBe('Salvar');
  });
});
