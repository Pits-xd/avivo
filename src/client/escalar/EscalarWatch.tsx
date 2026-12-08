import { useEffect, useState } from 'react';
import { tr } from '../i18n';
import { useOp } from '../operador/ctx';
import { api } from '../api';
import { catalogFromMedia, catalogSignature, checkVersion, EscalarError, listFrom, POLL_MS, shouldWatch } from '../../shared/escalar';
import { clearLink, client, readLink, setNotice, useEscalarLink, useNotice } from './store';
import { importService } from './import';

/**
 * Vigilante: mientras la lista abierta viene de Escalar y hay vínculo, cada 30 s mira la versión del culto.
 * Sin internet no molesta (reintenta en silencio en el siguiente ciclo). No pinta nada: el aviso vive en <EscalarBanner />.
 */
export function EscalarWatch() {
  const op = useOp();
  const esc = op.playlist.escalar;
  const serviceId = esc?.serviceId;
  const version = esc?.version;
  const date = esc?.date;
  useEffect(() => {
    if (!esc || !shouldWatch(esc)) return;
    let off = false;
    let inFlight = false;
    const tick = async () => {
      const link = readLink();
      if (!link || inFlight || off) return;
      inFlight = true;
      try {
        const list = await client.services(link, listFrom(esc));
        if (off) return;
        const c = checkVersion(esc, list);
        if (c.kind === 'changed') setNotice({ kind: 'changed', serviceId: esc.serviceId, version: c.version });
        else if (c.kind === 'gone') setNotice({ kind: 'gone', serviceId: esc.serviceId });
        else setNotice(null);
      } catch (e) {
        // Token revocado: se avisa una vez y se deja de preguntar. Cualquier otra falla (red, servidor): silencio.
        if (e instanceof EscalarError && e.status === 401) { clearLink(); setNotice({ kind: 'revoked' }); }
      } finally { inFlight = false; }
    };
    void tick();
    const id = setInterval(tick, POLL_MS);
    return () => { off = true; clearInterval(id); };
    // La firma de la lista (esc) cambia solo al traer otra versión.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceId, version, date]);
  return null;
}

/** Cada cuánto se mira si la biblioteca de medios cambió (es una lectura local; solo sale a internet si cambió). */
const MEDIA_CHECK_MS = 60_000;
let lastSent = '';

/**
 * Con vínculo, publica en Escalar la lista de la biblioteca de medios (nombre, tipo, duración), para elegirlos
 * en el roteiro. Los archivos no salen de este computador. Solo vuelve a enviar si la lista cambió.
 */
export function EscalarMediaSync() {
  const link = useEscalarLink();
  const token = link?.token;
  useEffect(() => {
    if (!token) return;
    let off = false;
    let inFlight = false;
    const tick = async () => {
      const l = readLink();
      if (!l || inFlight || off) return;
      inFlight = true;
      try {
        const items = catalogFromMedia(await api.media());
        const sig = `${l.token.slice(-8)}:${catalogSignature(items)}`;
        if (sig === lastSent || off) return;
        await client.publishMedia(l, items);
        lastSent = sig;
      } catch (e) {
        if (e instanceof EscalarError && e.status === 401) { clearLink(); setNotice({ kind: 'revoked' }); }
        // Sin internet o Escalar sin la ruta todavía: se reintenta en el siguiente ciclo.
      } finally { inFlight = false; }
    };
    void tick();
    const id = setInterval(tick, MEDIA_CHECK_MS);
    return () => { off = true; clearInterval(id); };
  }, [token]);
  return null;
}

/** Aviso pequeño arriba de la lista del culto; no tapa nada y se puede cerrar. */
export function EscalarBanner() {
  const op = useOp();
  const n = useNotice();
  const [closed, setClosed] = useState('');
  const [busy, setBusy] = useState(false);
  if (!n) return null;
  const mine = op.playlist.escalar?.serviceId;
  if (n.kind !== 'revoked' && n.serviceId !== mine) return null;
  const key = n.kind === 'changed' ? `c${n.serviceId}${n.version}` : `${n.kind}${'serviceId' in n ? n.serviceId : ''}`;
  if (closed === key) return null;
  const x = <button className="row-x" title={tr('Fechar', 'Cerrar')} onClick={() => setClosed(key)}>✕</button>;
  if (n.kind === 'changed') {
    return (
      <div className="esc-banner">
        <span className="grow">{tr('O culto mudou no Escalar', 'El culto cambió en Escalar')}</span>
        <button className="btn xs gold" disabled={busy} onClick={async () => {
          setBusy(true);
          try { await importService(op, n.serviceId); } catch { op.toastMsg(tr('Não deu para atualizar agora. Tente de novo.', 'No se pudo actualizar ahora. Inténtalo de nuevo.')); } finally { setBusy(false); }
        }}>{busy ? '…' : tr('Atualizar', 'Actualizar')}</button>
        {x}
      </div>
    );
  }
  if (n.kind === 'gone') {
    return <div className="esc-banner warn"><span className="grow">{tr('Este culto deixou de estar publicado no Escalar. A lista foi mantida.', 'Este culto dejó de estar publicado en Escalar. La lista se mantiene.')}</span>{x}</div>;
  }
  return (
    <div className="esc-banner warn">
      <span className="grow">{tr('O vínculo com o Escalar foi desfeito. Vincule de novo.', 'El vínculo con Escalar se deshizo. Vincula de nuevo.')}</span>
      <button className="btn xs" onClick={() => { setNotice(null); op.setModal('escalar'); }}>{tr('Vincular', 'Vincular')}</button>
      {x}
    </div>
  );
}
