import type { ObsCmd } from '../shared/obsBridge';

export interface ObsResult { ok: boolean; error?: string }

/** Pide comandos de OBS por el socket y empareja las respuestas por id (sin React ni DOM). */
export function makeObsRequester(send: (m: unknown) => void, timeoutMs = 10_000) {
  let n = 0;
  const pending = new Map<string, { resolve: (r: ObsResult) => void; timer: ReturnType<typeof setTimeout> }>();
  const finish = (id: string, r: ObsResult) => {
    const p = pending.get(id);
    if (!p) return;
    clearTimeout(p.timer);
    pending.delete(id);
    p.resolve(r);
  };
  return {
    request(cmd: ObsCmd): Promise<ObsResult> {
      const id = `o${Date.now().toString(36)}-${++n}`;
      return new Promise<ObsResult>(resolve => {
        const timer = setTimeout(() => finish(id, { ok: false, error: 'timeout' }), timeoutMs);
        pending.set(id, { resolve, timer });
        send({ type: 'obs.cmd', id, cmd });
      });
    },
    onResult(m: { id: string; ok: boolean; error?: string }) {
      finish(m.id, m.error === undefined ? { ok: m.ok } : { ok: m.ok, error: m.error });
    },
    /** Socket cerrado: nadie va a responder. */
    closeAll() {
      for (const id of [...pending.keys()]) finish(id, { ok: false, error: 'desconectado' });
    },
  };
}
