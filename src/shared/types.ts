import type { Theme } from './theme';

export type SectionKind = 'verse' | 'prechorus' | 'chorus' | 'bridge' | 'ending' | 'other';

/** Las líneas pueden traer acordes en formato ChordPro: "[G]Santo". */
export interface Section { id: string; kind: SectionKind; label: string; lines: string[] }

export interface SongCue { at: number; bg?: Background; bgName?: string; songId?: string }

export interface Song {
  id: string;
  title: string;
  author?: string;
  key?: string;
  sections: Section[];
  /** Orden de ids de sección; puede repetir (ej. coro). Vacío = orden natural. */
  order: string[];
  updatedAt: number;
  /** Fondo guardado para esta canción ("Guardar tema para canción"). */
  bg?: Background;
  favorite?: boolean;
  /** Tema propio de la canción (id en settings.themes); sin él, el tema por defecto de canciones. */
  themeId?: string;
  /** Viene del banco central de letras (solo lectura: al editarla se guarda una copia propia). */
  bank?: boolean;
  /** Banco del que viene: 'pt' (el de la INJ) o 'es' (canciones en español). Solo en las del banco. */
  bankLang?: BankLang;
  /** Copia propia de una canción del banco (mismo id): tapa la del banco sin cambiarla. */
  /**
   * Marcas dentro de la canción (automáticas al proyectar). `at` = posición en el orden de reproducción
   * (0 = antes de la primera parte). bg: desde ahí cambia el fondo. songId: ahí entra otra canción entera.
   */
  cues?: SongCue[];
  fromBank?: boolean;
}

/** Archivo del banco central de letras (el que el administrador sube a Google Drive). */
/** Idioma de un banco de letras: cada iglesia elige cuáles recibe (store.bankLangs). */
export type BankLang = 'pt' | 'es';
export const BANK_LANGS: BankLang[] = ['pt', 'es'];

/** `lang`: qué banco es (sin él, el de portugués). */
export interface SongBank { format: 'avivo-banco'; version: number; name: string; updatedAt: number; songs: Song[]; lang?: BankLang }

/** role: 'title' = slide 0 de título de una canción; 'blank' = slide final vacío (→ sobre él termina la presentación). */
export type SlideRole = 'title' | 'blank';
export interface Slide { label: string; lines: string[]; chordLines?: string[]; footer?: string; role?: SlideRole;
  /** Página de una apresentação (PowerPoint/PDF): imagen a pantalla completa y su miniatura. */
  img?: string; thumb?: string;
  /** Marca en la canción: al llegar a este slide cambia el fondo solo. */
  bg?: Background }

export type LiveItemKind = 'song' | 'bible' | 'announcement' | 'text' | 'image' | 'video' | 'presentation';
/** theme: el tema ya resuelto al mandarlo al vivo (viaja completo para que las pantallas no tengan que buscarlo). */
export interface LiveItem { kind: LiveItemKind; title: string; slides: Slide[]; refId?: string; mediaUrl?: string; theme?: Theme;
  /** Tono en que se toca la canción este culto (viene de Escalar); el escenario lo muestra. */
  key?: string;
  /** Tema elegido para este ítem (textos); goLive lo resuelve contra settings.themes. */
  themeId?: string;
  /** Ajustes del video de este ítem (inicio, fin, volumen, repetir, qué hacer al terminar). */
  media?: MediaOpts }

/** Qué hace un video al llegar al final. */
export type MediaEnd = 'stop' | 'loop' | 'next';
/** Ajustes por ítem del reproductor (como las opciones de cada video en la lista del culto). */
export interface MediaOpts { startMs?: number; endMs?: number; volume?: number; onEnd?: MediaEnd }

/**
 * Reproductor de video en vivo. La posición no se guarda segundo a segundo: es posMs en el instante anchorAt
 * (si está sonando avanza con el reloj). Así todas las pantallas calculan lo mismo sin mensajes por cuadro.
 */
export interface MediaState {
  playing: boolean;
  posMs: number;
  anchorAt: number | null;
  durationMs: number | null;
  volume: number;
  muted: boolean;
  startMs: number;
  endMs: number | null;
  onEnd: MediaEnd;
  /** Llegó al final (con onEnd 'stop' o 'next'); el operador usa 'next' para pasar al siguiente ítem del culto. */
  ended: boolean;
}

export type MediaAction =
  | { a: 'play' } | { a: 'pause' } | { a: 'toggle' } | { a: 'stop' }
  | { a: 'seek'; ms: number } | { a: 'skip'; ms: number }
  | { a: 'volume'; v: number } | { a: 'mute'; on?: boolean }
  | { a: 'onEnd'; v: MediaEnd } | { a: 'duration'; ms: number } | { a: 'ended' };

export type BackgroundType = 'none' | 'color' | 'image' | 'video' | 'generated';
export interface Background { type: BackgroundType; value: string; params?: Record<string, number | string> }

export type ScreenMode = 'normal' | 'black' | 'clear' | 'logo';

/** Qué se muestra cuando la cuenta regresiva llega a cero: nada (se quita el contador), el logo o un ítem del culto (índice). */
export interface CountdownThen { kind: 'none' | 'logo' | 'item'; index?: number }
/** Diseño de la cuenta regresiva en pantalla: estilo (grande, circulo, digitos, barra, minimo) y colores. */
export interface CountdownDesign { style: string; color?: string; accent?: string;
  /** Tema propio de la cuenta (su fondo tapa lo que haya en el telão). Vacío = usa el fondo que esté al aire. */ themeId?: string }
export interface TimerState { mode: 'down' | 'up'; durationMs: number; startedAt: number | null; accumulatedMs: number; onScreen?: boolean; label?: string; then?: CountdownThen; design?: CountdownDesign }

/** Mensaje en pantalla: alerta (barra) o pantalla completa; targets vacío/ausente = proyector y escenario. */
export type MessageMode = 'alert' | 'full';
export type MessageTarget = 'projector' | 'stage';
export interface LiveMessage { text: string; until: number | null; mode?: MessageMode; targets?: MessageTarget[] }

export interface LiveState {
  item: LiveItem | null;
  index: number;
  mode: ScreenMode;
  background: Background;
  message: LiveMessage | null;
  timer: TimerState;
  announcements: { running: boolean; items: LiveItem[]; intervalMs: number; pos: number;
    /** Al llegar al último vuelve al primero (por defecto sí). */ repeat?: boolean;
    /** Orden aleatorio (se mezcla al empezar y al dar la vuelta). */ random?: boolean;
    /** false = manual: avanza con →/← en vez de por tiempo. */ auto?: boolean };
  stageNote: string;
  /** Presentación automática: avanza sola cada intervalMs. */
  auto: { running: boolean; intervalMs: number };
  /** Reproductor del video en vivo (estilo VLC). Opcional para estados viejos guardados. */
  media?: MediaState;
  /**
   * Video en loop "de base" (como Holyrics): si lo tapas con una letra o la Biblia, Esc lo vuelve a mostrar
   * como si hubiera seguido corriendo. Solo ■ (parar), "quitar base" o Shift+Esc lo sacan.
   * `media` es la foto del reproductor en el momento en que se tapó (o se puso).
   */
  base?: { item: LiveItem; media: MediaState };
  /**
   * Transmisión (OBS, NDI, links): con sync sigue al proyector; sin sync tiene lo suyo (ítem, slide, modo, fondo,
   * video) y se maneja aparte. Los mensajes, el temporizador y los avisos son los mismos.
   */
  stream?: StreamState;
  /** Rótulo en la transmisión (OBS/NDI/livestream); until = se quita solo. */
  lowerThird?: (LowerThird & { until?: number | null }) | null;
  rev: number;
}

/** Rótulo (lower third) de la transmisión. */
export interface LowerThird { line1: string; line2?: string; place?: string; style: string; logoL?: string; logoR?: string; c1?: string; c2?: string; tx?: LtText; lk?: LtLook }

/**
 * Aspecto del rótulo (todo opcional; sin nada queda como el estilo lo trae). Medidas en px de una pantalla de 1920.
 */
export interface LtLook {
  /** Color de las cajas claras (tarjeta, píldora, caja del logo) o del fondo oscuro (vidrio, neón). */
  c3?: string;
  /** Colores del texto: línea de arriba (t1) y nombre (t2). */
  t1?: string; t2?: string;
  /** Opacidad del fondo (0–1, multiplica la del estilo). */
  op?: number;
  /** Redondeo de las esquinas (px). */
  r?: number;
  /** Inclinación del INJ (grados; 0 = recto). */
  skew?: number;
  /** false = sin sombra en las cajas; false en acc = sin líneas de acento. */
  sh?: boolean; acc?: boolean;
  /** Sombra del texto: 0 = sin, 1 = normal, 2 = fuerte. */
  ts?: number;
  /** Tamaño del rótulo entero (%). */
  scale?: number;
  /** Espaciado de letras del nombre (em/100). */
  ls?: number;
  /** Entrada: la del estilo, desvanecer, deslizar, subir, zoom o sin animación. */
  anim?: 'auto' | 'fade' | 'slide' | 'up' | 'zoom' | 'none';
  /** Velocidad de la animación (1 = normal; 2 = el doble de rápida). */
  spd?: number;
}

/** Estilo propio guardado (Mis estilos): estilo base, colores, texto y aspecto. */
export interface LtPreset { id: string; name: string; style: string; c1?: string; c2?: string; tx?: LtText; lk?: LtLook }
/** Estilo propio de las letras en OBS. */
export interface ObsLyricsPreset { id: string; name: string; ly: ObsLyrics }

/**
 * Texto del rótulo (todo opcional; sin nada queda como el estilo lo trae). Tamaños en % del tamaño del estilo,
 * espacio entre líneas y posición en píxeles de una pantalla de 1920 de ancho.
 */
export interface LtText {
  font?: string;
  /** Tamaño del nombre y de la línea de arriba (100 = el del estilo). */
  s2?: number; s1?: number;
  b2?: boolean; b1?: boolean; i2?: boolean; i1?: boolean; u2?: boolean; u1?: boolean;
  /** Espacio extra entre las dos líneas (puede ser negativo para juntarlas). */
  gap?: number;
  align?: 'left' | 'center' | 'right';
  /** Corrimiento del rótulo entero (ajuste fino). */
  dx?: number; dy?: number;
}

/** Letras en la salida de OBS / NDI Texto (fondo transparente), con su propio estilo. */
export interface ObsLyrics {
  /** false = en OBS no salen las letras (solo los rótulos). */
  on?: boolean;
  style?: 'faixa' | 'texto' | 'caixa' | 'inj';
  font?: string;
  /** Tamaño máximo de la letra (px en 1080). */
  size?: number;
  lineHeight?: number;
  align?: 'left' | 'center' | 'right';
  pos?: 'lower' | 'center' | 'upper';
  /** Corrimiento vertical fino (px en 1080). */
  dy?: number;
  upper?: boolean;
  bold?: boolean;
  /** Cita de la Biblia (Juan 3:16) debajo del versículo. */
  ref?: boolean;
  color?: string;
  band?: string;
  bandOpacity?: number;
  /** Itálica y espaciado de letras (em/100). */
  italic?: boolean;
  ls?: number;
  /** Contorno de la letra: grosor (px en 1080, 0 = sin) y color. */
  outline?: number;
  outlineColor?: string;
  /** Sombra de la letra: 0 = sin, 1 = normal, 2 = fuerte. */
  shadow?: number;
  /** Redondeo (caja), relleno de la caja y ancho del área (% de la pantalla). */
  radius?: number;
  pad?: number;
  width?: number;
  /** Alto de la franja (px en 1080) en posición abajo/arriba. */
  height?: number;
  /** Colores del acento del estilo INJ y de la caja (borde). */
  accent?: string;
  accent2?: string;
  border?: number;
  /** Franja: borde suave (degradé) o recto. */
  soft?: boolean;
}

export interface StreamState {
  sync: boolean;
  item: LiveItem | null;
  index: number;
  mode: ScreenMode;
  background: Background;
  media?: MediaState;
  base?: { item: LiveItem; media: MediaState };
}

export type Command =
  | { t: 'show'; item: LiveItem; index?: number }
  | { t: 'next' }
  | { t: 'prev' }
  | { t: 'goto'; index: number }
  | { t: 'gotoLabel'; label: string }
  | { t: 'mode'; mode: ScreenMode }
  | { t: 'background'; bg: Background }
  | { t: 'message'; text: string | null; durationMs?: number; mode?: MessageMode; targets?: MessageTarget[] }
  | { t: 'timer'; action: 'start' | 'pause' | 'reset' | 'set'; mode?: 'down' | 'up'; durationMs?: number }
  | { t: 'announcements'; action: 'start' | 'stop' | 'tick'; items?: LiveItem[]; intervalMs?: number; repeat?: boolean; random?: boolean; auto?: boolean }
  | { t: 'stageNote'; text: string }
  | { t: 'timerScreen'; on: boolean; label?: string; then?: CountdownThen; design?: CountdownDesign }
  | { t: 'auto'; action: 'start' | 'stop'; intervalMs?: number }
  | { t: 'media'; m: MediaAction }
  /**
   * Esc (como Holyrics "Encerrar a apresentação atual"): saca lo que está al aire. Con un video base vuelve el video;
   * `all` (Shift+Esc) termina todo, base incluida, y la pantalla queda en negro.
   */
  | { t: 'end'; all?: boolean }
  /** Quitar el video base sin tocar lo que está al aire. */
  | { t: 'dropBase' }
  /** Un comando solo para la transmisión (con sync va al proyector y la transmisión lo sigue). */
  | { t: 'stream'; cmd: Command }
  /** Sync de la transmisión: encendido la iguala al proyector; apagado la deja con lo que tenía y se maneja sola. */
  | { t: 'streamSync'; on: boolean }
  /** Rótulo de la transmisión: mostrar (opcional: se quita solo después de durationMs) o quitar (null). */
  | { t: 'lowerThird'; lt: LowerThird | null; durationMs?: number };

/** header = título de sección, countdown = cuenta regresiva, marker = aviso sin proyección (ej. "Música livre — a definir"); vienen de Escalar. */
export type PlaylistEntryKind = 'song' | 'bible' | 'text' | 'image' | 'video' | 'announcement' | 'presentation' | 'header' | 'countdown' | 'marker';
/** data.esc (solo entradas de Escalar): tono, minutos, responsable y nota del roteiro. */
export interface PlaylistEntry { id: string; kind: PlaylistEntryKind; title: string; refId?: string; data?: any }
/** Culto de Escalar del que viene la lista: id, versión recibida y firma de lo importado (para saber si se editó a mano). */
export interface PlaylistEscalar { serviceId: string; version: number; sig: string; title: string; date: string; startsAt: string | null; importedAt: number }
export interface Playlist { id: string; name: string; date: string; items: PlaylistEntry[]; notes?: string; escalar?: PlaylistEscalar }
export interface PlayLog { songId: string; title: string; at: number }
