// Paredes de palabras: dibujan las palabras de la diapositiva detrás de la letra (canvas 2D, coordenadas 1920×1080).
// Cada dibujante recibe el contexto ya escalado y pinta con el color y la opacidad de la pared.

export interface WallCtx {
  g: CanvasRenderingContext2D;
  W: number; H: number;
  t: number;        // segundos, ya con la velocidad
  m: number;        // música 0..1
  words: string[];  // palabras de la diapositiva (nunca vacío)
  phrase: string;   // la frase entera
  font: (px: number) => string;
  color: string;
  alpha: number;    // opacidad base de la pared
}

type Painter = (c: WallCtx) => void;

const TAU = Math.PI * 2;
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const wrap = (v: number, n: number) => ((v % n) + n) % n;

/** Una fila de texto repetido que se desplaza en x (sin cortes: se dibuja desde antes del borde). */
function row(c: WallCtx, text: string, y: number, px: number, shift: number, stroke = false, x0 = 0, x1 = c.W) {
  const { g } = c;
  g.font = c.font(px);
  const unit = `${text}  ·  `;
  const w = Math.max(1, g.measureText(unit).width);
  let x = x0 - w + wrap(shift, w);
  while (x < x1) {
    if (stroke) g.strokeText(unit, x, y); else g.fillText(unit, x, y);
    x += w;
  }
}

function setup(c: WallCtx, alpha = c.alpha) {
  const { g } = c;
  g.fillStyle = c.color; g.strokeStyle = c.color;
  g.globalAlpha = alpha;
  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.lineWidth = 2;
}

/** Filas alternadas que van y vuelven (base de varias paredes). */
function rows(c: WallCtx, n = 8, stroke = false, speed = 60) {
  setup(c);
  const h = c.H / n;
  for (let i = 0; i < n + 1; i++) {
    const dir = i % 2 ? 1 : -1;
    row(c, c.phrase, h * (i + 0.5), h * 0.62, dir * c.t * speed + i * 137, stroke);
  }
}

/** Grilla de celdas con una palabra cada una. */
function grid(c: WallCtx, cols: number, rws: number, cell: (x: number, y: number, w: number, h: number, i: number, col: number, r: number) => void) {
  const w = c.W / cols, h = c.H / rws;
  let i = 0;
  for (let r = 0; r < rws; r++) for (let k = 0; k < cols; k++) cell(k * w, r * h, w, h, i++, k, r);
}

function word(c: WallCtx, i: number) { return c.words[i % c.words.length]; }

/** Letra que entra en el ancho dado. */
function fitPx(c: WallCtx, text: string, maxW: number, maxPx: number) {
  c.g.font = c.font(100);
  const w = c.g.measureText(text).width || 1;
  return Math.min(maxPx, (maxW / w) * 100);
}

/** Recorta un hueco (centro de la pantalla) en lo ya dibujado. */
function hole(c: WallCtx, path: (g: CanvasRenderingContext2D) => void) {
  const { g } = c;
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.globalAlpha = 1;
  g.filter = 'blur(18px)';
  g.beginPath(); path(g); g.fill();
  g.restore();
}

/** Texto a lo largo de un círculo. */
function circleText(c: WallCtx, text: string, cx: number, cy: number, r: number, px: number, rot: number) {
  const { g } = c;
  g.font = c.font(px);
  g.textAlign = 'center';
  const per = (TAU * r);
  let a = rot;
  const unit = `${text} · `;
  const cw = (ch: string) => g.measureText(ch).width;
  let used = 0;
  while (used < per - px) {
    for (const ch of unit) {
      const w = cw(ch);
      if (used + w > per) break;
      a += (w / 2) / r;
      g.save(); g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.rotate(a + Math.PI / 2); g.fillText(ch, 0, 0); g.restore();
      a += (w / 2) / r; used += w;
    }
  }
}

export const WALLS: Record<string, Painter> = {
  filas: c => rows(c, 8),

  blocos: c => {
    setup(c);
    const n = 5, h = c.H / (n - 1);
    const off = wrap(c.t * 40, h);
    for (let i = -1; i < n; i++) {
      const w = word(c, i + Math.floor(c.t * 40 / h) + 100);
      const px = fitPx(c, w, c.W * 0.96, h * 0.95);
      c.g.font = c.font(px);
      c.g.textAlign = 'center';
      const y = c.H - (i * h + off);
      if ((i + Math.floor(c.t * 40 / h)) % 2) c.g.strokeText(w, c.W / 2, y); else c.g.fillText(w, c.W / 2, y);
    }
  },

  xadrez: c => {
    setup(c);
    const flip = Math.floor(c.t * 0.8);
    grid(c, 4, 6, (x, y, w, h, i, k, r) => {
      const t = word(c, i);
      c.g.font = c.font(fitPx(c, t, w * 0.85, h * 0.6));
      c.g.textAlign = 'center';
      const on = (k + r + flip) % 2 === 0;
      if (on) { c.g.globalAlpha = c.alpha * 0.35; c.g.fillRect(x + 4, y + 4, w - 8, h - 8); c.g.globalAlpha = c.alpha; c.g.fillText(t, x + w / 2, y + h / 2); } else c.g.strokeText(t, x + w / 2, y + h / 2);
    });
  },

  mare: c => {
    setup(c);
    const n = 7, h = c.H / n;
    for (let r = 0; r < n + 1; r++) {
      c.g.font = c.font(h * 0.5);
      let x = -200 + wrap(c.t * 50 * (r % 2 ? 1 : -1), 400);
      let i = r * 3;
      while (x < c.W + 200) {
        const w = word(c, i++);
        const y = h * (r + 0.5) + Math.sin(c.t * 1.6 + x * 0.004 + r) * h * 0.35;
        c.g.fillText(w, x, y);
        x += c.g.measureText(w + '  ').width;
      }
    }
  },

  espiral: c => {
    setup(c);
    const { g } = c;
    g.textAlign = 'center';
    for (let i = 0; i < 90; i++) {
      const a = i * 0.42 + c.t * 0.35;
      const r = 24 + i * 13;
      const px = 14 + i * 0.9;
      g.font = c.font(px);
      g.globalAlpha = c.alpha * Math.min(1, i / 20);
      g.save(); g.translate(c.W / 2 + Math.cos(a) * r, c.H / 2 + Math.sin(a) * r); g.rotate(a + Math.PI / 2); g.fillText(word(c, i), 0, 0); g.restore();
    }
  },

  piscar: c => {
    setup(c);
    const tick = Math.floor(c.t * 5);
    grid(c, 5, 8, (x, y, w, h, i) => {
      const v = hash(i, tick);
      const t = word(c, i);
      c.g.font = c.font(fitPx(c, t, w * 0.85, h * 0.55));
      c.g.textAlign = 'center';
      c.g.globalAlpha = c.alpha * (v > 0.55 ? 1 : 0.18) * (1 + c.m);
      c.g.fillText(t, x + w / 2, y + h / 2);
    });
  },

  aneis: c => {
    setup(c);
    for (let k = 1; k <= 6; k++) {
      c.g.globalAlpha = c.alpha * (1 - k * 0.08);
      circleText(c, c.phrase, c.W / 2, c.H / 2, k * c.H * 0.115, 26 + k * 4, c.t * (k % 2 ? 0.15 : -0.15) * (1 + 1 / k));
    }
  },

  perseguir: c => {
    const n = 8, h = c.H / n;
    const on = Math.floor(c.t * 2.5) % n;
    for (let i = 0; i < n; i++) {
      setup(c, i === on ? Math.min(1, c.alpha * 2.2) : c.alpha * 0.7);
      row(c, c.phrase, h * (i + 0.5), h * 0.62, (i % 2 ? 1 : -1) * c.t * 40 + i * 91, i !== on);
    }
  },

  fitas: c => {
    const { g } = c;
    for (const s of [1, -1]) {
      g.save();
      g.translate(c.W / 2, c.H / 2); g.rotate(s * 0.42); g.translate(-c.W, 0);
      setup(c, c.alpha * 0.45);
      g.fillRect(0, -90, c.W * 2, 180);
      g.globalCompositeOperation = 'destination-out';
      g.globalAlpha = 1;
      row(c, c.phrase.toUpperCase(), 0, 120, s * c.t * 90, false, 0, c.W * 2);
      g.restore();
    }
  },

  tijolos: c => {
    setup(c);
    const n = 9, h = c.H / n;
    for (let r = 0; r < n + 1; r++) {
      c.g.font = c.font(h * 0.42);
      const shift = wrap(c.t * 30 * (r % 2 ? 1 : -1), 600) - 600 + (r % 2 ? 150 : 0);
      let x = shift, i = r * 5;
      while (x < c.W) {
        const w = word(c, i++);
        const bw = c.g.measureText(w).width + h * 0.6;
        c.g.strokeRect(x + 3, h * r + 3, bw - 6, h - 6);
        c.g.textAlign = 'center';
        c.g.fillText(w, x + bw / 2, h * (r + 0.5));
        c.g.textAlign = 'left';
        x += bw;
      }
    }
  },

  'vazio-circulo': c => { rows(c, 9); hole(c, g => g.arc(c.W / 2, c.H / 2, c.H * 0.36, 0, TAU)); },
  'vazio-losango': c => { rows(c, 9); hole(c, g => { const r = c.H * 0.46; g.moveTo(c.W / 2, c.H / 2 - r); g.lineTo(c.W / 2 + r * 1.3, c.H / 2); g.lineTo(c.W / 2, c.H / 2 + r); g.lineTo(c.W / 2 - r * 1.3, c.H / 2); g.closePath(); }); },
  janela: c => { rows(c, 10); hole(c, g => g.roundRect(c.W * 0.12, c.H * 0.2, c.W * 0.76, c.H * 0.6, 40)); },

  inclinada: c => {
    const { g } = c;
    g.save(); g.translate(c.W / 2, c.H / 2); g.rotate(-0.22); g.scale(1.35, 1.35); g.translate(-c.W / 2, -c.H / 2);
    rows(c, 9);
    g.restore();
  },

  horizonte: c => {
    const { g } = c;
    const hy = c.H * 0.42;
    const n = 14;
    for (let i = 0; i < n; i++) {
      const z = wrap(i / n + c.t * 0.06, 1); // 0 = horizonte, 1 = cerca
      const k = z * z;
      const y = hy + k * (c.H - hy + 140);
      const px = 10 + k * 150;
      setup(c, c.alpha * Math.min(1, z * 2.2));
      g.save(); g.translate(c.W / 2, y); g.scale(1 + k * 1.5, 1); g.translate(-c.W / 2, -y);
      row(c, c.phrase, y, px, i * 77 + c.t * 20, false, -c.W, c.W * 2);
      g.restore();
    }
  },

  espelho: c => {
    const { g } = c;
    const n = 4, h = (c.H / 2) / n;
    for (let i = 0; i < n; i++) {
      setup(c, c.alpha * (0.5 + i / n / 2));
      row(c, c.phrase, h * (i + 0.5), h * 0.6, (i % 2 ? 1 : -1) * c.t * 50 + i * 70);
    }
    g.save(); g.translate(0, c.H); g.scale(1, -1);
    for (let i = 0; i < n; i++) {
      setup(c, c.alpha * 0.35 * (0.5 + i / n / 2));
      row(c, c.phrase, h * (i + 0.5), h * 0.6, (i % 2 ? 1 : -1) * c.t * 50 + i * 70);
    }
    g.restore();
  },

  'linha-horizonte': c => {
    const { g } = c;
    const y = c.H * 0.5;
    setup(c, Math.min(1, c.alpha * 1.4));
    row(c, c.phrase.toUpperCase(), y - 110, 200, -c.t * 70);
    g.save(); g.translate(0, y * 2 - 20); g.scale(1, -1);
    setup(c, c.alpha * 0.3);
    row(c, c.phrase.toUpperCase(), y - 110, 200, -c.t * 70);
    g.restore();
    setup(c, c.alpha * 0.8);
    g.fillRect(0, y - 2, c.W, 2);
  },

  pilares: c => {
    const { g } = c;
    setup(c);
    for (let k = 0; k < 3; k++) {
      const x = c.W * (0.17 + k * 0.33);
      g.save(); g.translate(x, c.H / 2); g.rotate(-Math.PI / 2);
      row(c, c.phrase.toUpperCase(), 0, 150, (k % 2 ? 1 : -1) * c.t * 60 + k * 200, k === 1, -c.H, c.H);
      g.restore();
    }
  },

  moldura: c => {
    const { g } = c;
    setup(c, Math.min(1, c.alpha * 1.3));
    const px = 54, m = 40;
    g.font = c.font(px);
    g.textAlign = 'center';
    const w = c.W - m * 2, h = c.H - m * 2, per = 2 * (w + h);
    const unit = `${c.phrase} · `.toUpperCase();
    const s = wrap(c.t * 120, per);
    let i = 0;
    for (let used = 0; used < per; i++) {
      const ch = unit[i % unit.length];
      const cw = g.measureText(ch).width;
      const p = wrap(s + used, per);
      let x: number, y: number, a: number;
      if (p < w) { x = m + p; y = m; a = 0; } else if (p < w + h) { x = m + w; y = m + p - w; a = Math.PI / 2; } else if (p < 2 * w + h) { x = m + w - (p - w - h); y = m + h; a = Math.PI; } else { x = m; y = m + h - (p - 2 * w - h); a = -Math.PI / 2; }
      g.save(); g.translate(x, y); g.rotate(a); g.fillText(ch, 0, 0); g.restore();
      used += cw;
    }
  },

  contorno: c => rows(c, 7, true, 30),

  pulso: c => {
    setup(c);
    const beat = 0.5 + 0.5 * Math.sin(c.t * TAU * 0.9);
    const k = Math.max(beat * 0.6, c.m);
    grid(c, 5, 7, (x, y, w, h, i, col, r) => {
      const d = Math.hypot(col - 2, r - 3) / 4;
      const s = 1 + 0.35 * k * Math.max(0, 1 - d);
      const t = word(c, i);
      c.g.font = c.font(fitPx(c, t, w * 0.8, h * 0.5) * s);
      c.g.textAlign = 'center';
      c.g.globalAlpha = c.alpha * (0.5 + 0.5 * s - 0.25);
      c.g.fillText(t, x + w / 2, y + h / 2);
    });
  },

  'brilho-central': c => {
    const { g } = c;
    rows(c, 9, false, 35);
    g.save();
    g.globalCompositeOperation = 'destination-in';
    g.globalAlpha = 1;
    const r = g.createRadialGradient(c.W / 2, c.H / 2, 0, c.W / 2, c.H / 2, c.W * 0.55);
    const p = 0.7 + 0.3 * Math.sin(c.t * 1.2) + c.m * 0.3;
    r.addColorStop(0, `rgba(0,0,0,${Math.min(1, p)})`); r.addColorStop(1, 'rgba(0,0,0,0.05)');
    g.fillStyle = r; g.fillRect(0, 0, c.W, c.H);
    g.restore();
  },

  virar: c => {
    setup(c);
    const { g } = c;
    grid(c, 4, 5, (x, y, w, h, i, col, r) => {
      const s = Math.cos(c.t * 1.3 - (col + r) * 0.5);
      const t = word(c, i + (s < 0 ? 7 : 0));
      g.save(); g.translate(x + w / 2, y + h / 2); g.scale(1, Math.max(0.02, Math.abs(s)));
      g.font = c.font(fitPx(c, t, w * 0.8, h * 0.55));
      g.textAlign = 'center';
      g.globalAlpha = c.alpha * 0.35;
      g.strokeRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);
      g.globalAlpha = c.alpha;
      if (s < 0) g.strokeText(t, 0, 0); else g.fillText(t, 0, 0);
      g.restore();
    });
  },

  'grade-batida': c => {
    setup(c);
    const tick = Math.floor(c.t * 2); // 2 golpes por segundo si no hay música
    const hit = c.m > 0.05 ? c.m : 1 - (c.t * 2 - tick);
    grid(c, 6, 6, (x, y, w, h, i) => {
      const lit = hash(i, tick) > 0.72;
      const t = word(c, i);
      c.g.globalAlpha = c.alpha * (lit ? 0.4 + hit : 0.15);
      if (lit) c.g.fillRect(x + 3, y + 3, w - 6, h - 6);
      c.g.globalAlpha = c.alpha * (lit ? 0.25 : 0.5);
      c.g.font = c.font(fitPx(c, t, w * 0.8, h * 0.4));
      c.g.textAlign = 'center';
      c.g.fillText(t, x + w / 2, y + h / 2);
    });
  },
};
