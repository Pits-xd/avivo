import { askConfirm } from './dialogs';
import { useEffect, useState } from 'react';
import { pinFetch } from '../api';
import { tr } from '../i18n';
import type { Song } from '../../shared/types';

/**
 * Modo administrador del banco de letras (Google Apps Script). El servidor guarda la URL y la clave;
 * aquí solo se sabe si está activo (src/server/bank.ts). Todo falla en silencio a "no admin" (p. ej. versión web).
 */

export interface BankAdminState { scriptUrl: string; hasKey: boolean; active: boolean; ok?: boolean; keyOk?: boolean; error?: string; name?: string | null; version?: number | null; count?: number }
export interface BankPublishResult { ok: boolean; error?: string; published?: number; version?: number; count?: number }

const EVENT = 'avivo:bank-admin';
let cache = false;

export async function loadBankAdmin(): Promise<BankAdminState | null> {
  try {
    const r = await pinFetch('/api/bank/admin');
    if (!r.ok) return null;
    const s = (await r.json()) as BankAdminState;
    setActive(!!s.active);
    return s;
  } catch { return null; }
}

function setActive(v: boolean) {
  if (v === cache) return;
  cache = v;
  window.dispatchEvent(new Event(EVENT));
}
/** Avisa a todos los que usan useBankAdmin (después de guardar o apagar el modo). */
export const notifyBankAdmin = (active: boolean) => setActive(active);

/** true si este Avivo está en modo administrador del banco. */
export function useBankAdmin(): boolean {
  const [on, setOn] = useState(cache);
  useEffect(() => {
    const h = () => setOn(cache);
    window.addEventListener(EVENT, h);
    loadBankAdmin().then(() => setOn(cache));
    return () => window.removeEventListener(EVENT, h);
  }, []);
  return on;
}

async function post(path: string, ids: string[]): Promise<BankPublishResult> {
  try {
    const r = await pinFetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids }) });
    return (await r.json()) as BankPublishResult;
  } catch (e: any) { return { ok: false, error: String(e?.message ?? e) }; }
}
export const publishToBank = (ids: string[]) => post('/api/bank/publish', ids);
export const removeFromBank = (ids: string[]) => post('/api/bank/unpublish', ids);

/**
 * Al borrar una letra del banco siendo administrador: pregunta si se quita del banco para todas las iglesias.
 * true = ya quedó resuelto (se quitó o falló y se avisó); false = el llamador sigue con el borrado normal (ocultar solo aquí).
 */
export async function askRemoveFromBank(song: Pick<Song, 'id' | 'title' | 'bank' | 'fromBank'>, toast: (m: string) => void): Promise<boolean> {
  if (!cache || !(song.bank || song.fromBank)) return false;
  const msg = tr(
    `Remover "${song.title}" do banco para TODAS as igrejas?\n\nOK = remover do banco para todas.\nCancelar = só ocultar aqui (depois você confirma).`,
    `¿Remover "${song.title}" del banco para TODAS las iglesias?\n\nAceptar = quitar del banco para todas.\nCancelar = solo ocultar aquí (luego confirmas).`,
  );
  if (!await askConfirm(msg)) return false;
  const r = await removeFromBank([song.id]);
  toast(r.ok ? tr('Removida do banco', 'Quitada del banco') : (r.error ?? tr('Erro', 'Error')));
  return true;
}
