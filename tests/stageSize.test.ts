import { describe, it, expect } from 'vitest';
import { stageSize } from '../src/client/outputs/Stage1080';

describe('lienzo adaptable a la pantalla', () => {
  it('16:9 queda en 1920×1080', () => { expect(stageSize(16 / 9)).toEqual({ w: 1920, h: 1080 }); });
  it('4:3 y 16:10 conservan 1080 de alto', () => {
    expect(stageSize(4 / 3)).toEqual({ w: 1440, h: 1080 });
    expect(stageSize(16 / 10)).toEqual({ w: 1728, h: 1080 });
  });
  it('vertical: 1080 de ancho y más alto', () => {
    expect(stageSize(900 / 1440)).toEqual({ w: 1080, h: 1728 });
    expect(stageSize(9 / 16)).toEqual({ w: 1080, h: 1920 });
  });
  it('sin dato usa 16:9', () => { expect(stageSize(undefined)).toEqual({ w: 1920, h: 1080 }); expect(stageSize(0)).toEqual({ w: 1920, h: 1080 }); });
});
