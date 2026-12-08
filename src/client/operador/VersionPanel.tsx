import { useState } from 'react';
import { useOp } from './ctx';
import { RELEASE_NOTES, versionLine } from '../version';
import { IS_WEB, checkForUpdate, reloadApp, useNewVersion } from '../updates';
import { tr, lang } from '../i18n';
import { UpdateBox } from './UpdateBox';
import { cmpVersion } from './WhatsNew';

/** Modal "Novedades y versión": versión actual, buscar actualización y notas de cada versión (la más nueva primero). */
export function VersionPanel() {
  const op = useOp();
  const next = useNewVersion();
  const [busy, setBusy] = useState(false);

  async function search() {
    setBusy(true);
    try {
      const r = await checkForUpdate();
      if (r.found) op.toastMsg(tr(`Há uma nova versão (${r.found}). Clique em Atualizar.`, `Hay una versión nueva (${r.found}). Pulsa Actualizar.`));
      else if (r.downloading) op.toastMsg(tr('Baixando a nova versão… avisamos em alguns segundos', 'Descargando la versión nueva… te avisamos en unos segundos'));
      else op.toastMsg(tr('Você já tem a última versão', 'Ya tienes la última versión'));
    } catch { op.toastMsg(tr('Não foi possível buscar (sem internet?)', 'No se pudo buscar (¿sin internet?)')); }
    setBusy(false);
  }

  return (
    <div className="body">
      <div className="row">
        <b className="grow">{versionLine()}</b>
        {IS_WEB && (next
          ? <button className="btn sm primary" onClick={reloadApp}>{tr('Atualizar para', 'Actualizar a')} {next}</button>
          : <button className="btn sm" disabled={busy} onClick={search}>{tr('Buscar atualização', 'Buscar actualización')}</button>)}
      </div>
      {!IS_WEB && <UpdateBox />}
      {[...RELEASE_NOTES].sort((a, b) => cmpVersion(b.version, a.version)).map(n => (
        <div key={n.version} className="col" style={{ gap: 4 }}>
          <div className="sect-title">{tr('Versão', 'Versión')} {n.version} · {new Date(n.date + 'T12:00:00').toLocaleDateString(lang === 'es' ? 'es' : 'pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
          <ul style={{ margin: 0, paddingLeft: 18 }}>{n.items.map((it, i) => <li key={i}>{it}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}

export { UpdateNotice } from './WhatsNew';
