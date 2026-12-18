import { randomInt } from 'node:crypto';
import type { Store } from './store';

/** PIN de 4 dígitos para el control remoto; se guarda para que los celulares no tengan que cambiarlo cada domingo. */
export function getPin(store: Store): string {
  let pin = store.app().pin;
  if (!pin || !/^\d{4}$/.test(pin)) {
    pin = String(randomInt(1000, 10000));
    store.saveApp({ pin });
  }
  return pin;
}

/** Segundo PIN, solo para el chat del culto: quien entra con él no puede tocar la proyección. Nunca igual al PIN. */
export function getChatPin(store: Store): string {
  const main = getPin(store);
  let pin = String(store.app().chatPin ?? '');
  if (!pin || !/^\d{4}$/.test(pin) || pin === main) {
    do pin = String(randomInt(1000, 10000)); while (pin === main);
    store.saveApp({ chatPin: pin });
  }
  return pin;
}

export const PIN_MAX_FAILS = 5;
export const PIN_LOCK_MS = 60_000;
export const PIN_LOCK_MSG = 'Muitas tentativas de PIN, espere 1 minuto / Demasiados intentos de PIN, espera 1 minuto';

/** Límite de intentos fallidos por IP: 5 PIN malos → esa IP queda rechazada 60 s. Reloj inyectable para las pruebas. */
export function createPinLimiter(now: () => number = Date.now) {
  const fails = new Map<string, { n: number; until: number }>();
  return {
    /** Milisegundos que faltan de bloqueo (0 si no está bloqueada). */
    lockedFor(ip: string): number {
      const e = fails.get(ip);
      if (!e) return 0;
      if (e.until && now() >= e.until) { fails.delete(ip); return 0; }
      return e.until ? e.until - now() : 0;
    },
    fail(ip: string) {
      const e = fails.get(ip) ?? { n: 0, until: 0 };
      e.n++;
      if (e.n >= PIN_MAX_FAILS) e.until = now() + PIN_LOCK_MS;
      fails.set(ip, e);
    },
    ok(ip: string) { fails.delete(ip); },
  };
}
