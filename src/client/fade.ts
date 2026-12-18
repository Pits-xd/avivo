/**
 * Fundido lineal de un valor (volumen) en pasos de 50 ms. Quien lo llama guarda el último y lo cancela antes de otro.
 * `done` resuelve true al llegar al final y false si se canceló (así nadie sigue como si hubiera terminado).
 */
export function fade(get: () => number, set: (v: number) => void, to: number, ms: number): { done: Promise<boolean>; cancel(): void } {
  if (ms <= 0) { set(to); return { done: Promise.resolve(true), cancel() {} }; }
  const from = get();
  const steps = Math.max(1, Math.round(ms / 50));
  let k = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  let finish: (ok: boolean) => void = () => {};
  const done = new Promise<boolean>(res => { finish = res; });
  timer = setInterval(() => {
    k++;
    if (k >= steps) { set(to); if (timer) clearInterval(timer); timer = null; finish(true); return; }
    set(from + (to - from) * (k / steps));
  }, 50);
  return { done, cancel() { if (timer) clearInterval(timer); timer = null; finish(false); } };
}
