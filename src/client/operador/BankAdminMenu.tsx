import { askConfirm } from './dialogs';
import { useEffect, useState } from 'react';
import { pinFetch } from '../api';
import { useOp } from './ctx';
import { tr } from '../i18n';
import type { Song } from '../../shared/types';
import { loadBankAdmin, notifyBankAdmin, publishToBank, removeFromBank, useBankAdmin, type BankAdminState } from './bankAdmin';

/** Botones por letra en la lista (solo modo administrador): publicar una propia o quitar una del banco. */
export function BankRowAction({ song }: { song: Song }) {
  const op = useOp();
  const admin = useBankAdmin();
  if (!admin) return null;
  const stop = (e: React.MouseEvent) => e.stopPropagation();
  const done = async (r: { ok: boolean; error?: string }, okMsg: string) => {
    await op.reloadSongs();
    op.toastMsg(r.ok ? okMsg : (r.error ?? tr('Erro', 'Error')));
  };
  return (
    <>
      {!song.bank && (
        <span className="row-x" title={tr('Publicar no banco', 'Publicar en el banco')}
          onClick={async e => { stop(e); done(await publishToBank([song.id]), tr('Publicada no banco', 'Publicada en el banco')); }}>⇪</span>
      )}
      {(song.bank || song.fromBank) && (
        <span className="row-x" title={tr('Remover do banco', 'Remover del banco')}
          onClick={async e => {
            stop(e);
            if (!await askConfirm(tr(`Remover "${song.title}" do banco para todas as igrejas?`, `¿Remover "${song.title}" del banco para todas las iglesias?`))) return;
            done(await removeFromBank([song.id]), tr('Removida do banco', 'Quitada del banco'));
          }}>⊘</span>
      )}
    </>
  );
}

/** Sección "Administrador do banco" de BankBox: URL del Apps Script, clave, probar y publicar todo. */
export function BankAdminBox() {
  const op = useOp();
  const [st, setSt] = useState<BankAdminState | null>(null);
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => { loadBankAdmin().then(s => { if (s) { setSt(s); setUrl(s.scriptUrl); } }); }, []);

  const save = async (body: { scriptUrl: string; key?: string }) => {
    setBusy(true); setMsg('');
    try {
      const r = await pinFetch('/api/bank/admin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const s = (await r.json()) as BankAdminState;
      setSt(s); setUrl(s.scriptUrl); setKey('');
      notifyBankAdmin(!!s.active);
    } catch (e: any) { setMsg(String(e?.message ?? e)); } finally { setBusy(false); }
  };

  const publishAll = async () => {
    const ids = op.songs.filter(s => !s.bank).map(s => s.id);
    if (!ids.length) { op.toastMsg(tr('Você não tem letras próprias', 'No tienes letras propias')); return; }
    if (!await askConfirm(tr(
      `Publicar ${ids.length} letras suas no banco? Elas passam a ser do banco e chegam a todas as igrejas (as que tiverem o mesmo id serão substituídas).`,
      `¿Publicar ${ids.length} letras tuyas en el banco? Pasan a ser del banco y llegan a todas las iglesias (las que tengan el mismo id se reemplazan).`))) return;
    setBusy(true);
    const r = await publishToBank(ids);
    await op.reloadSongs();
    setBusy(false);
    op.toastMsg(r.ok ? `${tr('Publicadas', 'Publicadas')}: ${r.published} · ${tr('banco', 'banco')} v${r.version}` : (r.error ?? tr('Erro', 'Error')));
  };

  // Unificar el formato de todo el banco (títulos parejos, líneas limpias, partes repetidas una vez). Pregunta antes con el número.
  const tidyAll = async () => {
    setBusy(true);
    const dry = await pinFetch('/api/bank/tidy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dry: true }) }).then(r => r.json()).catch(() => null);
    setBusy(false);
    if (!dry?.ok) { op.toastMsg(dry?.error ?? tr('Erro', 'Error')); return; }
    const gone: string[] = dry.removed ?? [];
    if (!dry.changed && !gone.length) { op.toastMsg(tr('O banco já está com o formato unificado', 'El banco ya tiene el formato unificado')); return; }
    const goneTxt = gone.length ? tr(`\n\nE tirar ${gone.length} que não são músicas (Pix, avisos, cortadas ou repetidas): ${gone.join(', ')}.`, `\n\nY quitar ${gone.length} que no son canciones (Pix, avisos, cortadas o repetidas): ${gone.join(', ')}.`) : '';
    if (!await askConfirm(tr(
      `Unificar o formato de ${dry.changed} letras do banco? Títulos sem número na frente e com maiúsculas iguais, linhas sem vírgula ou ponto no fim, partes repetidas guardadas uma vez. A letra cantada não muda. Chega a todas as igrejas.${goneTxt}`,
      `¿Unificar el formato de ${dry.changed} letras del banco? Títulos sin número delante y con mayúsculas parejas, líneas sin coma ni punto al final, partes repetidas guardadas una vez. La letra cantada no cambia. Llega a todas las iglesias.${goneTxt}`), { ok: tr('Unificar', 'Unificar') })) return;
    setBusy(true);
    const r = await pinFetch('/api/bank/tidy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(x => x.json()).catch(() => null);
    await op.reloadSongs();
    setBusy(false);
    op.toastMsg(r?.ok ? `${tr('Letras unificadas', 'Letras unificadas')}: ${r.published} · ${tr('banco', 'banco')} v${r.version}` : (r?.error ?? tr('Erro', 'Error')));
  };
  const status = !st ? '' : st.error ? st.error
    : st.active && st.ok ? `${tr('Conectado', 'Conectado')}: ${st.name ?? ''} v${st.version} · ${st.count} ${tr('músicas', 'canciones')}`
    : st.active ? tr('Modo administrador ativo', 'Modo administrador activo') : tr('Desativado', 'Desactivado');
  const bad = !!st?.error || st?.ok === false;
  const mine = op.songs.filter(s => !s.bank).length;

  return (
    <div className="col" style={{ gap: 6, marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--line, #ffffff22)', fontSize: 11.5 }}>
      <strong>{tr('Administrador do banco', 'Administrador del banco')}</strong>
      <span className="dim">
        {tr('Publique letras direto do Avivo (sem subir arquivos). Precisa do Apps Script do banco: veja docs/banco-letras.md.',
          'Publica letras directo desde Avivo (sin subir archivos). Necesita el Apps Script del banco: mira docs/banco-letras.md.')}
      </span>
      <input className="input xs" placeholder={tr('URL do Apps Script (termina em /exec)', 'URL del Apps Script (termina en /exec)')} value={url} onChange={e => setUrl(e.target.value)} />
      <input className="input xs" type="password" autoComplete="off" value={key} onChange={e => setKey(e.target.value)}
        placeholder={st?.hasKey ? tr('Chave salva (deixe vazio para manter)', 'Clave guardada (vacío para mantenerla)') : tr('Chave de administrador', 'Clave de administrador')} />
      <div className="row" style={{ gap: 6 }}>
        <button className="btn xs" disabled={busy || !url.trim()} onClick={() => save({ scriptUrl: url, key })}>{busy ? '…' : tr('Testar e salvar', 'Probar y guardar')}</button>
        {st?.scriptUrl && <button className="btn xs" disabled={busy} onClick={() => save({ scriptUrl: '' })}>{tr('Desativar', 'Desactivar')}</button>}
      </div>
      {(status || msg) && <span className={bad ? 'warn-text' : 'dim'}>{msg || status}</span>}
      {st?.active && (
        <button className="btn xs" disabled={busy || !mine} onClick={publishAll}>
          {tr('Publicar todas as minhas letras no banco', 'Publicar todas mis letras en el banco')} ({mine})
        </button>      )}
      {st?.active && (
        <button className="btn xs" disabled={busy} onClick={tidyAll}>{tr('Unificar o formato de todas as letras do banco', 'Unificar el formato de todas las letras del banco')}</button>
      )}
    </div>
  );
}
