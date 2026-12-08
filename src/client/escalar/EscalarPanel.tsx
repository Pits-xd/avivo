import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { tr } from '../i18n';
import { useOp } from '../operador/ctx';
import { askConfirm } from '../operador/dialogs';
import { DEFAULT_ESCALAR_BASE, EscalarError, localDate, type EscalarSummary } from '../../shared/escalar';
import { clearLink, client, errorText, saveLink, setNotice, useEscalarLink } from './store';
import { importService } from './import';
import './escalar.css';

const fmtDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const WEEK = [['Dom', 'Dom'], ['Seg', 'Lun'], ['Ter', 'Mar'], ['Qua', 'Mié'], ['Qui', 'Jue'], ['Sex', 'Vie'], ['Sáb', 'Sáb']];
const weekday = (d: string) => { const w = WEEK[new Date(`${d}T12:00:00`).getDay()]; return tr(w[0], w[1]); };

/** Escalar: vincular con el código de 6 dígitos, ver los cultos próximos y traerlos a la lista. */
export function EscalarPanel() {
  const op = useOp();
  const link = useEscalarLink();
  const [base, setBase] = useState(DEFAULT_ESCALAR_BASE);
  const [code, setCode] = useState('');
  const [pc, setPc] = useState('Avivo');
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [list, setList] = useState<EscalarSummary[] | null>(null);

  // Nombre sugerido para este PC (el del computador, si el servidor lo dice).
  useEffect(() => { api.info().then(i => { if (i.pcName) setPc(`Avivo - ${i.pcName}`.slice(0, 80)); }).catch(() => {}); }, []);

  const fail = useCallback((e: unknown) => {
    setErr(errorText(e));
    // Token revocado: se borra y se pide vincular de nuevo.
    if (e instanceof EscalarError && e.status === 401) { clearLink(); setList(null); }
  }, []);

  const load = useCallback(async () => {
    if (!link) return;
    setBusy('list'); setErr('');
    try {
      await client.me(link); // confirma que el vínculo sigue vivo (401 = desvinculado en la web)
      setList(await client.services(link, localDate()));
    } catch (e) { setList(null); fail(e); } finally { setBusy(null); }
  }, [link, fail]);
  useEffect(() => { void load(); }, [load]);

  async function doLink() {
    setBusy('link'); setErr('');
    try {
      saveLink(await client.link(base, code, pc));
      setCode('');
    } catch (e) { fail(e); } finally { setBusy(null); }
  }

  async function bring(id: string) {
    setBusy(id); setErr('');
    try { await importService(op, id); } catch (e) { fail(e); } finally { setBusy(null); }
  }

  async function unlink() {
    if (!(await askConfirm(tr('Desvincular o Escalar deste Avivo? A lista atual continua aqui.', '¿Desvincular Escalar de este Avivo? La lista actual se queda aquí.')))) return;
    clearLink(); setList(null); setNotice(null); setErr('');
  }

  if (!link) {
    return (
      <div className="body esc">
        <div className="muted">{tr('Traga os cultos montados no Escalar direto para a lista do Avivo. No Escalar (Estrutura → Avivo → Vincular Avivo) aparece um código de 6 dígitos que vale 10 minutos.', 'Trae los cultos armados en Escalar directo a la lista de Avivo. En Escalar (Estructura → Avivo → Vincular Avivo) aparece un código de 6 dígitos que vale 10 minutos.')}</div>
        <div className="esc-form">
          <label>{tr('Endereço do Escalar', 'Dirección de Escalar')}</label>
          <input className="input" value={base} onChange={e => setBase(e.target.value)} spellCheck={false} placeholder={DEFAULT_ESCALAR_BASE} />
          <label>{tr('Nome deste computador', 'Nombre de este computador')}</label>
          <input className="input" value={pc} maxLength={80} onChange={e => setPc(e.target.value)} />
          <label>{tr('Código', 'Código')}</label>
          <input className="input esc-code" inputMode="numeric" autoComplete="off" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
            onKeyDown={e => { if (e.key === 'Enter' && code.length === 6 && !busy) void doLink(); }} placeholder="000000" />
        </div>
        {err && <div className="sala-err">{err}</div>}
        <button className="btn gold" style={{ height: 38 }} disabled={code.length !== 6 || !!busy} onClick={doLink}>{busy === 'link' ? tr('Vinculando…', 'Vinculando…') : tr('Vincular', 'Vincular')}</button>
      </div>
    );
  }

  return (
    <div className="body esc">
      <div className="row">
        <span className="sala-dot conectado" />
        <b>{link.church || 'Escalar'}</b>
        <span className="muted">· {link.congregation ?? tr('todas as congregações', 'todas las congregaciones')} · {link.name}</span>
        <span className="grow" />
        <button className="btn sm" disabled={!!busy} onClick={load}>{tr('Atualizar', 'Actualizar')}</button>
        <button className="btn sm danger" onClick={unlink}>{tr('Desvincular', 'Desvincular')}</button>
      </div>
      {link.base !== DEFAULT_ESCALAR_BASE && <div className="dim esc-base">{link.base}</div>}
      {err && <div className="sala-err">{err}</div>}
      <div className="sect-title">{tr('Próximos cultos', 'Próximos cultos')}</div>
      {busy === 'list' && !list && <div className="muted">{tr('Buscando…', 'Buscando…')}</div>}
      {list && !list.length && <div className="muted">{tr('Não há cultos publicados a partir de hoje.', 'No hay cultos publicados desde hoy.')}</div>}
      <div className="esc-list">
        {(list ?? []).map(s => {
          const have = op.playlists.find(p => p.escalar?.serviceId === s.id);
          const stale = !!have && have.escalar!.version !== s.version;
          return (
            <div key={s.id} className="esc-row">
              <span className="esc-when"><b>{weekday(s.date)} {fmtDate(s.date)}</b>{s.startsAt ? <span> {s.startsAt}</span> : null}</span>
              <span className="esc-title">{s.title}{s.congregationName && !link.congregation ? <span className="dim"> · {s.congregationName}</span> : null}</span>
              <span className="dim esc-meta">{s.totalMinutes ? `${s.totalMinutes} min · ` : ''}{s.itemCount ?? '?'} {tr('itens', 'ítems')}</span>
              {have && <span className={`esc-tag ${stale ? 'old' : ''}`}>{stale ? tr('mudou', 'cambió') : tr('na lista', 'en la lista')}</span>}
              <button className="btn sm gold" disabled={!!busy} onClick={() => bring(s.id)}>{busy === s.id ? '…' : have ? tr('Atualizar', 'Actualizar') : tr('Trazer para a lista', 'Traer a la lista')}</button>
            </div>
          );
        })}
      </div>
      <div className="dim" style={{ fontSize: 11.5 }}>{tr('Só os cultos publicados aparecem. Enquanto a lista trazida estiver aberta, o Avivo confere o Escalar a cada 30 segundos e avisa se o culto mudar.', 'Solo aparecen los cultos publicados. Mientras la lista traída esté abierta, Avivo revisa Escalar cada 30 segundos y avisa si el culto cambia.')}</div>
    </div>
  );
}
