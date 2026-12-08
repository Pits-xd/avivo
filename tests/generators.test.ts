import { describe, it, expect } from 'vitest';
import { GENERATORS, GEN_CATEGORIES, defaultsFor, findGenerator } from '../src/client/backgrounds/generators';
import { SHADER_DEFS } from '../src/client/backgrounds/shaders';
import { SP_DEFS } from '../src/client/backgrounds/clasicos';
import { buildFragment, hexToVec3 } from '../src/client/backgrounds/shader';

const HEX = /^#[0-9a-f]{6}$/i;

describe('generadores de fondo', () => {
  it('ids únicos y los 6 originales siguen (los datos guardados los usan)', () => {
    const ids = GENERATORS.map(g => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['degradado', 'particulas', 'bokeh', 'luz', 'ondas', 'estrellas']) expect(ids).toContain(id);
  });

  it('hay al menos 18 shaders nuevos y las 5 categorías tienen contenido', () => {
    expect(SHADER_DEFS.length).toBeGreaterThanOrEqual(18);
    for (const c of GEN_CATEGORIES) expect(SHADER_DEFS.some(d => d.category === c.id), c.id).toBe(true);
  });

  it('todos tienen categoría válida, nombre y descripción', () => {
    const cats = GEN_CATEGORIES.map(c => c.id);
    for (const g of GENERATORS) {
      expect(cats, g.id).toContain(g.category);
      expect(g.name.length, g.id).toBeGreaterThan(0);
      expect(g.description?.length ?? 0, g.id).toBeGreaterThan(0);
    }
  });

  it('parámetros con min < default < max y claves únicas', () => {
    for (const g of GENERATORS) {
      const keys = g.params.map(p => p.key);
      expect(new Set(keys).size, g.id).toBe(keys.length);
      for (const p of g.params) {
        if (g.origin === 'sp') { // clásicos: el valor de fábrica puede ser el mínimo (p. ej. contraste 0)
          expect(p.min, `${g.id}.${p.key}`).toBeLessThan(p.max);
          expect(p.default, `${g.id}.${p.key}`).toBeGreaterThanOrEqual(p.min);
          expect(p.default, `${g.id}.${p.key}`).toBeLessThanOrEqual(p.max);
        } else {
          expect(p.min, `${g.id}.${p.key}`).toBeLessThan(p.default);
          expect(p.default, `${g.id}.${p.key}`).toBeLessThan(p.max);
        }
        expect(p.step, `${g.id}.${p.key}`).toBeGreaterThan(0);
      }
    }
  });

  it('2 a 3 colores hex válidos y defaultsFor los expone como c1..cN', () => {
    for (const g of GENERATORS) {
      expect(g.colors.length, g.id).toBeGreaterThanOrEqual(2);
      expect(g.colors.length, g.id).toBeLessThanOrEqual(3);
      for (const c of g.colors) expect(c, g.id).toMatch(HEX);
      const d = defaultsFor(g);
      g.colors.forEach((c, i) => expect(d[`c${i + 1}`]).toBe(c));
    }
  });

  it('los shaders de Avivo tienen parámetros comunes, oscurecer ~0.25 y 2 a 4 propios', () => {
    for (const d of SHADER_DEFS) {
      const keys = d.params.map(p => p.key);
      for (const k of ['speed', 'scale', 'intensity', 'dim']) expect(keys, d.id).toContain(k);
      expect(d.params.find(p => p.key === 'dim')!.default).toBeCloseTo(0.25, 2);
      const mine = keys.filter(k => !['speed', 'scale', 'intensity', 'dim'].includes(k));
      expect(mine.length, d.id).toBeGreaterThanOrEqual(2);
      expect(mine.length, d.id).toBeLessThanOrEqual(4);
      expect(d.colors.length, d.id).toBe(3);
    }
  });

  it('el fragment shader define effect() y declara un uniform por parámetro propio', () => {
    for (const d of SHADER_DEFS) {
      const keys = d.params.map(p => p.key);
      const src = buildFragment(d.frag, keys);
      expect(src, d.id).toContain('vec3 effect(vec2 uv, vec2 p)');
      for (const k of keys.filter(k => !['speed', 'scale', 'intensity', 'dim'].includes(k))) {
        expect(src, `${d.id}.${k}`).toContain(`uniform float u_${k};`);
      }
    }
  });

  it('nombres sin repetir (en la galería no se confunden)', () => {
    const names = GENERATORS.map(g => g.name.toLowerCase());
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  it('findGenerator cae al primero si el id no existe; hexToVec3 convierte', () => {
    expect(findGenerator('no-existe').id).toBe(GENERATORS[0].id);
    expect(hexToVec3('#ff8000')).toEqual([1, 128 / 255, 0]);
    expect(hexToVec3('#fff')).toEqual([1, 1, 1]);
  });

  // ---- generadores clásicos (sp-*)
  it('clásicos: 20 generadores con id sp-*, 5 familias y la categoría que toca', () => {
    expect(SP_DEFS.filter(d => !d.preset).length).toBe(20);
    const cat: Record<string, string> = { organicos: 'plasma clouds aurora fluid metaballs', geometricos: 'tunnel kaleido grid rays border',
      particulas: 'starfield bokeh rain', gradientes: 'mesh waves breathe', lineas: 'wave straight perspective contour' };
    for (const [c, ids] of Object.entries(cat)) for (const id of ids.split(' ')) {
      expect(SP_DEFS.find(d => d.id === `sp-${id}`)?.category, id).toBe(c);
    }
    for (const d of SP_DEFS) { expect(d.origin).toBe('sp'); expect(d.name.length).toBeGreaterThan(0); expect(d.description.length).toBeGreaterThan(0); }
  });

  it('clásicos: el plasma conserva los valores vistos en la app', () => {
    const d = defaultsFor(findGenerator('sp-plasma'));
    expect(d).toMatchObject({ speed: 1, scale: 3, intensity: 1, warp: 0.25, contrast: 0, driftX: 0, driftY: 0, c1: '#0b1b3a', c2: '#3f7fd6' });
    expect(findGenerator('sp-plasma').optionalColor3).toMatch(HEX);
  });

  it('clásicos: todos los uniform usados están declarados (parámetros propios o prelude)', () => {
    const prelude = new Set(['u_time', 'u_res', 'u_speed', 'u_scale', 'u_intensity', 'u_dim', 'u_c1', 'u_c2', 'u_c3', 'u_hasC3']);
    for (const d of SP_DEFS) {
      const keys = d.params.map(p => p.key);
      const declared = new Set([...prelude, ...keys.map(k => `u_${k}`)]);
      for (const u of new Set(d.frag.match(/u_[A-Za-z0-9]+/g) ?? [])) expect(declared.has(u), `${d.id} usa ${u}`).toBe(true);
      expect(d.frag, d.id).toContain('const float KIND =');
      expect(d.frag, d.id).toContain('vec3 effect(vec2 uv, vec2 p)');
      expect(buildFragment(d.frag, keys), d.id).toContain('uniform float u_hasC3;');
    }
  });

  it('clásicos: nombres de los parámetros vienen del json (pt) y el 3er color opcional solo en los de 2 colores', () => {
    expect(SP_DEFS.find(d => d.id === 'sp-plasma')!.params.map(p => p.key)).toEqual(['speed', 'scale', 'intensity', 'warp', 'contrast', 'driftX', 'driftY', 'dim']);
    for (const d of SP_DEFS) {
      if (d.colors.length === 3) expect(d.optionalColor3, d.id).toBeUndefined();
      else if (d.id !== 'sp-border') expect(d.optionalColor3, d.id).toMatch(HEX); // la borda usa solo 2 colores (relleno y línea)
    }
  });

  it('clásicos: valores de fábrica leídos de la app (defaults.md)', () => {
    expect(defaultsFor(findGenerator('sp-aurora'))).toMatchObject({ speed: 0.8, scale: 2.2, intensity: 1.2, contrast: 0.4, c1: '#04070f', c2: '#2fd6a0', c3: '#5f4fd8' });
    expect(defaultsFor(findGenerator('sp-grid'))).toMatchObject({ speed: 1, scale: 3, cells: 2, thickness: 0.6, feather: 0.008 });
    expect(defaultsFor(findGenerator('sp-bokeh'))).toMatchObject({ speed: 0.4, scale: 2, density: 3, blur: 0.6, c2: '#ffd6a5' });
    expect(findGenerator('sp-tunnel').params.find(p => p.key === 'repeat')).toMatchObject({ min: 1, max: 7, default: 3 });
  });

  it('presets de fábrica: 8, sobre su generador base, con sus valores y colores', () => {
    const presets = SP_DEFS.filter(d => d.preset);
    expect(presets.map(d => d.id)).toEqual(['plasma1', 'aurora', 'fluido1', 'fluido2', 'fluido3', 'estrelas', 'mesh', 'metaballs'].map(n => `sp-preset-${n}`));
    const f3 = defaultsFor(findGenerator('sp-preset-fluido3'));
    expect(f3).toMatchObject({ speed: 0.16, scale: 0.91, intensity: 0.86, lacunarity: 1.24, gain: 0.8, contrast: 0.34, c1: '#3f0000', c2: '#ff7600', c3: '#5b0000' });
    const mb = defaultsFor(findGenerator('sp-preset-metaballs'));
    expect(mb).toMatchObject({ count: 8, radius: 0.11, threshold: 0, c3: '#00ff88' });
    // misma categoría y mismo shader que la base
    expect(findGenerator('sp-preset-aurora').category).toBe(findGenerator('sp-aurora').category);
    expect(SP_DEFS.find(d => d.id === 'sp-preset-aurora')!.frag).toBe(SP_DEFS.find(d => d.id === 'sp-aurora')!.frag);
  });
});
