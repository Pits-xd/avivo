import { useEffect, useState } from 'react';
import { pinFetch } from '../api';
import { useOp } from './ctx';
import { tr } from '../i18n';
import { BankAdminBox } from './BankAdminMenu';

interface BankStatus { url: string; at: number | null; ok: boolean; error?: string; version: number | null; count: number; name: string | null; updatedAt: number | null }

const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString() : '—');

/**
 * Banco central de letras (Google Drive). Cada iglesia lo recibe solo y sus letras propias quedan aparte.
 * El administrador exporta el archivo y lo sube a Drive reemplazando el mismo archivo (Administrar versiones).
 */
export function BankBox() {
  const op = useOp();
  const [st, setSt] = useState<BankStatus | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    pinFetch('/api/bank').then(r => r.json()).then((s: BankStatus) => { setSt(s); setUrl(s.url); }).catch(() => {});
  }, []);

  const run = async (path: string, body?: unknown) => {
    setBusy(true);
    try {
      const r = await pinFetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
      const s = (await r.json()) as BankStatus;
      setSt(s);
      await op.reloadSongs();
      op.toastMsg(s.ok ? `${tr('Banco atualizado', 'Banco actualizado')}: ${s.count} ${tr('músicas', 'canciones')}` : (s.error ?? tr('Erro', 'Error')));
    } finally { setBusy(false); }
  };

  const mine = op.songs.filter(s => !s.bank).length;
  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="dim" style={{ fontSize: 11.5 }}>
        {tr('As letras do banco chegam sozinhas e não se misturam com as suas: se você editar uma, fica uma cópia sua.',
          'Las letras del banco llegan solas y no se mezclan con las tuyas: si editas una, queda una copia tuya.')}
      </div>
      <div className="row" style={{ gap: 6 }}>
        <input className="input xs grow" placeholder={tr('Link do Google Drive do banco', 'Enlace de Google Drive del banco')} value={url} onChange={e => setUrl(e.target.value)} />
        <button className="btn xs" disabled={busy || url.trim() === (st?.url ?? '')} onClick={() => run('/api/bank', { url })}>{tr('Salvar', 'Guardar')}</button>
      </div>
      <div className="row" style={{ gap: 8, fontSize: 11.5 }}>
        <span className={st?.ok ? '' : 'warn-text'}>
          {st?.count ? `${st.name ?? tr('Banco', 'Banco')} v${st.version} · ${st.count} ${tr('músicas', 'canciones')}` : tr('Sem banco ainda', 'Sin banco todavía')}
        </span>
        <span className="dim">· {mine} {tr('suas', 'tuyas')}</span>
        <span className="grow" />
        <button className="btn xs" disabled={busy || !st?.url} onClick={() => run('/api/bank/sync')}>{busy ? '…' : tr('Atualizar agora', 'Actualizar ahora')}</button>
      </div>
      <div className="dim" style={{ fontSize: 11 }}>
        {tr('Última verificação', 'Última revisión')}: {when(st?.at ?? null)}{st?.error ? ` · ${st.error}` : ''}
      </div>
      <details>
        <summary className="dim" style={{ cursor: 'pointer', fontSize: 11.5 }}>{tr('Administrador: publicar o banco', 'Administrador: publicar el banco')}</summary>
        <div className="col" style={{ gap: 6, marginTop: 6, fontSize: 11.5 }}>
          <span className="dim">
            {tr('1. Exporte o banco (todas as letras que você vê). 2. No Google Drive, no mesmo arquivo: Gerenciar versões → Enviar nova versão. 3. Compartilhar: "Qualquer pessoa com o link". As igrejas recebem em até 6 horas ou ao abrir o Avivo.',
              '1. Exporta el banco (todas las letras que ves). 2. En Google Drive, sobre el mismo archivo: Administrar versiones → Subir nueva versión. 3. Compartir: "Cualquier persona con el enlace". Las iglesias lo reciben en hasta 6 horas o al abrir Avivo.')}
          </span>
          <div className="row" style={{ gap: 6 }}>
            <a className="btn xs" href="/api/bank/export" download="banco-avivo.json">{tr('Exportar banco', 'Exportar banco')} ({op.songs.length})</a>
            <button className="btn xs" title={tr('Apaga as suas músicas que são cópia exata de uma do banco (mesmo título e letra)', 'Borra tus canciones que son copia exacta de una del banco (mismo título y letra)')}
              onClick={async () => {
                const r = await pinFetch('/api/bank/dedupe', { method: 'POST' }).then(x => x.json()).catch(() => null);
                await op.reloadSongs();
                op.toastMsg(r ? `${r.removed} ${tr('duplicadas removidas', 'duplicadas quitadas')}` : tr('Erro', 'Error'));
              }}>{tr('Remover duplicadas', 'Quitar duplicadas')}</button>
            <button className="btn xs" onClick={() => run('/api/bank/unhide')}>{tr('Mostrar de novo as ocultas', 'Mostrar de nuevo las ocultas')}</button>
          </div>
          <BankAdminBox />
        </div>
      </details>
    </div>
  );
}
