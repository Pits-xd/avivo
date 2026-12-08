// Catálogo de los estilos animados de la letra (43). Tres familias:
//  - pared: las palabras de la diapositiva llenan el fondo (canvas, walls.ts); la letra de verdad queda encima, quieta y legible.
//  - luz: la misma letra con brillo, borde de luz o rayos (CSS + sombra calculada en cada cuadro, fx.ts).
//  - movimiento: la letra se mueve, late o tiembla (CSS; con "seguir la música", fx.ts).
// Todo el código es propio de Avivo.
import { tr } from '../../i18n';

export type FxFamily = 'pared' | 'luz' | 'movimiento';
export type FxSplit = 'char' | 'word';
/** Sombra calculada en cada cuadro: t = segundos (ya con la velocidad), m = música 0..1, a = cantidad 0..1, c = color de acento. */
export type ShadowFn = (t: number, m: number, a: number, c: string) => string;

export interface TextFxDef {
  id: string;
  name: string;
  family: FxFamily;
  /** Clase CSS (textfx.css) que se pone en el texto. */
  cls?: string;
  /** Partir el texto en letras o palabras (cada una con --i). */
  split?: FxSplit;
  /** El texto se copia en ::before/::after (data-text). */
  copies?: boolean;
  /** Sombra que cambia en cada cuadro. */
  shadow?: string;
  /** Pared de palabras detrás (id del dibujante en walls.ts). */
  wall?: string;
  /** Mueve el texto con la música (tremor). */
  shake?: boolean;
}

const P = (id: string, pt: string, es: string, wall: string): TextFxDef => ({ id, name: tr(pt, es), family: 'pared', wall });
const L = (id: string, pt: string, es: string, x: Partial<TextFxDef>): TextFxDef => ({ id, name: tr(pt, es), family: 'luz', cls: `tfx-${id}`, ...x });
const M = (id: string, pt: string, es: string, x: Partial<TextFxDef>): TextFxDef => ({ id, name: tr(pt, es), family: 'movimiento', cls: `tfx-${id}`, ...x });

export const TEXT_FX: TextFxDef[] = [
  // ---- paredes de palabras (24)
  P('filas', 'Fileiras de palavras', 'Filas de palabras', 'filas'),
  P('blocos', 'Blocos empilhados', 'Bloques apilados', 'blocos'),
  P('xadrez', 'Parede xadrez', 'Pared de tablero', 'xadrez'),
  P('mare', 'Maré de palavras', 'Marea de palabras', 'mare'),
  P('espiral', 'Espiral de palavras', 'Espiral de palabras', 'espiral'),
  P('piscar', 'Parede que pisca', 'Pared que parpadea', 'piscar'),
  P('aneis', 'Anéis de luz', 'Anillos de luz', 'aneis'),
  P('perseguir', 'Linha que corre', 'Línea que corre', 'perseguir'),
  P('fitas', 'Fitas cruzadas', 'Cintas cruzadas', 'fitas'),
  P('tijolos', 'Parede de tijolos', 'Pared de ladrillos', 'tijolos'),
  P('vazio-circulo', 'Vazio redondo', 'Hueco redondo', 'vazio-circulo'),
  P('vazio-losango', 'Vazio em losango', 'Hueco en rombo', 'vazio-losango'),
  P('janela', 'Parede com janela', 'Pared con ventana', 'janela'),
  P('inclinada', 'Parede inclinada', 'Pared inclinada', 'inclinada'),
  P('horizonte', 'Chão de palavras', 'Piso de palabras', 'horizonte'),
  P('espelho', 'Parede espelhada', 'Pared espejada', 'espelho'),
  P('linha-horizonte', 'Palavra no horizonte', 'Palabra en el horizonte', 'linha-horizonte'),
  P('pilares', 'Três pilares', 'Tres pilares', 'pilares'),
  P('moldura', 'Moldura de palavras', 'Marco de palabras', 'moldura'),
  P('contorno', 'Fileiras vazadas', 'Filas huecas', 'contorno'),
  P('pulso', 'Parede que pulsa', 'Pared que late', 'pulso'),
  P('brilho-central', 'Brilho no centro', 'Brillo en el centro', 'brilho-central'),
  P('virar', 'Peças que viram', 'Piezas que giran', 'virar'),
  P('grade-batida', 'Grade na batida', 'Cuadrícula al ritmo', 'grade-batida'),
  // ---- luz (12)
  L('tubo', 'Tela antiga', 'Pantalla vieja', { shadow: 'tubo' }),
  L('vela', 'Luz de vela', 'Luz de vela', { shadow: 'vela' }),
  L('neon', 'Neon', 'Neón', { shadow: 'neon' }),
  L('respirar', 'Brilho que respira', 'Brillo que respira', { shadow: 'respirar' }),
  L('cromo', 'Cromo em relevo', 'Cromo en relieve', { copies: true }),
  L('contraluz', 'Contraluz', 'Contraluz', { shadow: 'contraluz' }),
  L('laser', 'Contorno laser', 'Contorno láser', {}),
  L('raios', 'Raios do título', 'Rayos del título', { copies: true }),
  L('espectro', 'Borda de cores', 'Borde de colores', { shadow: 'espectro' }),
  L('raios-baixo', 'Luz que desce', 'Luz que baja', { shadow: 'raios-baixo' }),
  L('raios-giro', 'Luz que gira', 'Luz que gira', { shadow: 'raios-giro' }),
  L('raios-cores', 'Raios de cores', 'Rayos de colores', { shadow: 'raios-cores' }),
  // ---- movimiento (7)
  M('veu', 'Véu de luz', 'Velo de luz', {}),
  M('eco', 'Eco', 'Eco', { copies: true }),
  M('atravessa', 'Luz que atravessa', 'Luz que atraviesa', {}),
  M('liquida', 'Palavra líquida', 'Palabra líquida', { split: 'char' }),
  M('entrelacado', 'Entrelaçado', 'Entrelazado', { copies: true }),
  M('gaguejar', 'Gaguejar', 'Tartamudeo', { split: 'word' }),
  M('tremor', 'Tremor do grave', 'Temblor del bajo', { shake: true }),
];

export const FX_FAMILIES: { id: FxFamily; label: string }[] = [
  { id: 'pared', label: tr('Parede de palavras', 'Pared de palabras') },
  { id: 'luz', label: tr('Luz', 'Luz') },
  { id: 'movimiento', label: tr('Movimento', 'Movimiento') },
];

export const findTextFx = (id?: string): TextFxDef | undefined => (id ? TEXT_FX.find(d => d.id === id) : undefined);
