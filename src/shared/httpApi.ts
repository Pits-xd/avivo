// API HTTP simple para Stream Deck, Bitfocus Companion y otros botones: una URL por acción.
// GET o POST /api/v1/<acción>[/<n>][?parámetros]. Desde otra máquina pide el PIN (?pin= o cabecera x-avivo-pin).
// Lo que el servidor resuelve solo va como comandos (cmds); lo que necesita los datos del operador
// (canciones, Biblia, ítems del culto, temas) va como pedido de la sala (req) al Operador abierto.
import type { Command, CountdownDesign, CountdownThen, LowerThird } from './types';
import type { SalaRequest, SalaState } from './sala';

export interface ApiCtx {
  /** Ajustes guardados (cdPrefs, lowerThirds, lowerThirdSecs…). */
  settings: Record<string, any>;
  /** Lo que publica el operador (para el número de ítem del culto). */
  sala: SalaState | null;
  now: number;
}
export type ApiAction = { cmds: Command[] } | { req: SalaRequest } | { error: string; status?: number };

/** Milisegundos hasta la próxima vez que el reloj marque HH:MM. */
function untilTime(at: string, now: number): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(at);
  if (!m) return null;
  const t = new Date(now);
  t.setHours(+m[1], +m[2], 0, 0);
  let ms = t.getTime() - now;
  if (ms <= 0) ms += 86400000;
  return ms;
}

const num = (v: unknown) => (v === undefined || v === '' ? NaN : Number(v));

/** Lista de acciones (para la ayuda y la pantalla de Stream Deck). */
export const API_ACTIONS: { path: string; pt: string; es: string }[] = [
  { path: 'next', pt: 'Próximo slide', es: 'Siguiente diapositiva' },
  { path: 'prev', pt: 'Slide anterior', es: 'Diapositiva anterior' },
  { path: 'slide/1', pt: 'Ir ao slide N', es: 'Ir a la diapositiva N' },
  { path: 'item/1', pt: 'Apresentar o item N do culto', es: 'Presentar el ítem N del culto' },
  { path: 'black', pt: 'Tela preta', es: 'Pantalla negra' },
  { path: 'clear', pt: 'Sem texto (só o fundo)', es: 'Sin texto (solo el fondo)' },
  { path: 'logo', pt: 'Logo', es: 'Logo' },
  { path: 'show', pt: 'Mostrar de novo (tira preto/logo/sem texto)', es: 'Mostrar de nuevo (quita negro/logo/sin texto)' },
  { path: 'end', pt: 'Tirar o que está no ar (Esc)', es: 'Quitar lo que está al aire (Esc)' },
  { path: 'verse?ref=jo 3 16', pt: 'Projetar versículo', es: 'Proyectar versículo' },
  { path: 'song?q=Grande é o Senhor', pt: 'Projetar canção (título)', es: 'Proyectar canción (título)' },
  { path: 'text?text=Bem-vindos', pt: 'Texto rápido no telão', es: 'Texto rápido en pantalla' },
  { path: 'message?text=Carro ABC-1234&secs=15', pt: 'Mensagem (alerta) por N segundos', es: 'Mensaje (alerta) por N segundos' },
  { path: 'message/off', pt: 'Tirar mensagem', es: 'Quitar mensaje' },
  { path: 'announcements/start', pt: 'Começar avisos', es: 'Empezar avisos' },
  { path: 'announcements/stop', pt: 'Parar avisos', es: 'Parar avisos' },
  { path: 'countdown?min=5', pt: 'Contagem regressiva de N min', es: 'Cuenta regresiva de N min' },
  { path: 'countdown?at=19:30', pt: 'Contagem até a hora', es: 'Cuenta hasta la hora' },
  { path: 'countdown/off', pt: 'Tirar contagem', es: 'Quitar cuenta' },
  { path: 'lowerthird/1', pt: 'Mostrar o rótulo N (transmissão)', es: 'Mostrar el rótulo N (transmisión)' },
  { path: 'lowerthird/off', pt: 'Tirar rótulo', es: 'Quitar rótulo' },
  { path: 'media/toggle', pt: 'Vídeo: play/pausa', es: 'Video: play/pausa' },
  { path: 'media/stop', pt: 'Vídeo: parar', es: 'Video: detener' },
  { path: 'state', pt: 'Estado atual (JSON, para feedback)', es: 'Estado actual (JSON, para feedback)' },
];

/** Traduce /api/v1/<path>?<q> a comandos o a un pedido para el operador. */
export function apiAction(path: string, q: Record<string, unknown>, ctx: ApiCtx): ApiAction {
  const parts = path.replace(/^\/+|\/+$/g, '').toLowerCase().split('/');
  const [a, b] = parts;
  const str = (k: string) => (typeof q[k] === 'string' ? (q[k] as string).trim() : '');
  switch (a) {
    case 'next': return { cmds: [{ t: 'next' }] };
    case 'prev': case 'previous': return { cmds: [{ t: 'prev' }] };
    case 'black': return { cmds: [{ t: 'mode', mode: 'black' }] };
    case 'clear': return { cmds: [{ t: 'mode', mode: 'clear' }] };
    case 'logo': return { cmds: [{ t: 'mode', mode: 'logo' }] };
    case 'show': case 'normal': return { cmds: [{ t: 'mode', mode: 'normal' }] };
    case 'end': return { cmds: [{ t: 'end' }] };
    case 'slide': case 'goto': {
      const n = num(b ?? q.n);
      return Number.isInteger(n) && n >= 1 ? { cmds: [{ t: 'goto', index: n - 1 }] } : { error: 'slide/<n> (1, 2, 3…)' };
    }
    case 'item': {
      const n = num(b ?? q.n);
      if (!Number.isInteger(n) || n < 1) return { error: 'item/<n> (1, 2, 3…)' };
      const e = ctx.sala?.playlist?.[n - 1];
      if (!ctx.sala) return { error: 'O Avivo (operador) não está aberto / Avivo (operador) no está abierto', status: 503 };
      return e ? { req: { t: 'entry', id: e.id } } : { error: `Não há item ${n} no culto / No hay ítem ${n} en el culto`, status: 404 };
    }
    case 'verse': case 'bible': return str('ref') ? { req: { t: 'verse', ref: str('ref') } } : { error: 'verse?ref=jo 3 16' };
    case 'song': return str('q') ? { req: { t: 'song', query: str('q') } } : { error: 'song?q=<título>' };
    case 'text': return str('text') ? { req: { t: 'text', title: str('title') || 'Texto', text: str('text') } } : { error: 'text?text=…' };
    case 'theme': return str('id') ? { req: { t: 'theme', id: str('id') } } : { error: 'theme?id=…' };
    case 'background': return str('id') ? { req: { t: 'background', id: str('id') } } : { error: 'background?id=…' };
    case 'announcements': case 'avisos':
      return b === 'stop' ? { req: { t: 'announcements', action: 'stop' } } : { req: { t: 'announcements', action: 'start' } };
    case 'message': {
      if (b === 'off' || b === 'stop') return { cmds: [{ t: 'message', text: null }] };
      const text = str('text');
      if (!text) return { error: 'message?text=…&secs=15' };
      const secs = num(q.secs);
      return { cmds: [{ t: 'message', text: text.slice(0, 300), ...(secs > 0 ? { durationMs: secs * 1000 } : {}) }] };
    }
    case 'countdown': {
      if (b === 'off' || b === 'stop') return { cmds: [{ t: 'timerScreen', on: false }, { t: 'timer', action: 'reset' }] };
      const at = str('at');
      const ms = at ? untilTime(at, ctx.now) : (Math.max(0, num(q.min) || 0) * 60 + Math.max(0, num(q.sec) || 0)) * 1000;
      if (!ms || ms <= 0) return { error: 'countdown?min=5 · countdown?at=19:30' };
      const cp = ctx.settings.cdPrefs ?? {};
      const label = typeof q.label === 'string' ? q.label : cp.label;
      const then: CountdownThen = cp.then ?? { kind: 'none' };
      const design: CountdownDesign | undefined = cp.design;
      return { cmds: [
        { t: 'timer', action: 'set', mode: 'down', durationMs: ms },
        { t: 'timer', action: 'start' },
        { t: 'timerScreen', on: true, label, then, design },
      ] };
    }
    case 'lowerthird': case 'rotulo': {
      if (b === 'off' || b === 'stop') return { cmds: [{ t: 'lowerThird', lt: null }] };
      const list: (LowerThird & { id?: string; name?: string })[] = ctx.settings.lowerThirds ?? [];
      const secs = num(q.secs) > 0 ? num(q.secs) : ctx.settings.lowerThirdSecs ?? 0;
      let lt: LowerThird | undefined;
      if (str('line1') || str('line2')) {
        lt = { line1: str('line1'), line2: str('line2') || undefined, place: str('place') || undefined, style: str('style') || list[0]?.style || 'inj' };
      } else {
        const n = num(b ?? q.n);
        const x = Number.isInteger(n) && n >= 1 ? list[n - 1] : undefined;
        if (!x) return { error: list.length ? `lowerthird/1…${list.length}` : 'Não há rótulos salvos / No hay rótulos guardados', status: 404 };
        const { id: _i, name: _n, ...rest } = x;
        lt = rest;
      }
      return { cmds: [{ t: 'lowerThird', lt, ...(secs > 0 ? { durationMs: secs * 1000 } : {}) }] };
    }
    case 'media': case 'video': {
      const m = b === 'play' ? { a: 'play' as const } : b === 'pause' ? { a: 'pause' as const } : b === 'stop' ? { a: 'stop' as const } : { a: 'toggle' as const };
      return { cmds: [{ t: 'media', m }] };
    }
    default: return { error: `Ação desconhecida / Acción desconocida: ${a || '(vazia)'}`, status: 404 };
  }
}
