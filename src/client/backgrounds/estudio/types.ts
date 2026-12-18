// Tipos del Estudio de fondos (looks + acabados + paletas, dos pasadas WebGL).

export type LookCat = 'camara' | 'brillo' | 'luz' | 'vidrio' | 'fluido' | 'escenario' | 'formas' | 'tinta';
export type FinCat = 'basico' | 'vidrio' | 'textura' | 'movimiento' | 'luzcolor' | 'marco' | 'digital';

export interface EstItem {
  id: string;
  pt: string;
  es: string;
  cat: string;
  /** Cuerpo GLSL de L(p, uv, t) (look) o de F(uv) (acabado). */
  body: string;
  /** Ajustes propios del visual (0..1, leídos en el GLSL como uK1 y uK2): sus nombres. */
  knobs?: { pt: string; es: string }[];
  /** Visual que usa la cámara en vivo (categoría "Câmera"). */
  cam?: boolean;
}

export interface EstPalette {
  id: string;
  pt: string;
  es: string;
  /** 4 colores de oscuro a claro; null = colores propios del look. */
  colors: string[] | null;
}
