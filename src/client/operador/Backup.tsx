import { askConfirm } from './dialogs';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { useOp } from './ctx';
import { backupAccept, downloadBackup, restoreBackup } from './backupFile';
import { daysSinceBackup } from '../../shared/profileZip';
import { IS_WEB } from '../updates';
import { tr, lang } from '../i18n';

/** Descarga la copia del perfil activo y anota la fecha en los ajustes. */
export function useBackupNow() {
  const op = useOp();
  return async () => {
    try {
      await downloadBackup((await api.profiles()).active);
      await op.saveSettings({ lastBackupAt: Date.now() });
      op.toastMsg(tr('Cópia de segurança baixada', 'Copia de seguridad descargada'));
    } catch (e: any) { op.toastMsg(`${tr('Não foi possível salvar a cópia', 'No se pudo guardar la copia')}: ${e.message}`); }
  };
}

/** Sección "Copia de seguridad" de Herramientas. */
export function BackupBox() {
  const op = useOp();
  const backupNow = useBackupNow();
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const last: number | undefined = op.settings.lastBackupAt;
  const days = daysSinceBackup(last);

  async function restore(f: File) {
    if (!await askConfirm(tr('Será criada uma nova congregação com tudo o que este arquivo traz (músicas, cultos, fundos e ajustes) e ela será aberta. Seus dados atuais não são alterados. Continuar?', 'Se creará una congregación nueva con todo lo que trae este archivo (canciones, cultos, fondos y ajustes) y se abrirá. Tus datos actuales no se tocan. ¿Seguir?'))) return;
    setBusy(true);
    try {
      await api.activateProfile(await restoreBackup(f));
      location.reload();
    } catch (e: any) { op.toastMsg(e.message); setBusy(false); }
  }

  return (
    <>
      <div className="dim" style={{ fontSize: 12 }}>
        {IS_WEB
          ? tr('Na versão web tudo fica salvo só neste navegador. Se você apagar os dados do navegador, perde tudo. Salve uma cópia de vez em quando.', 'En la versión web todo se guarda solo en este navegador. Si borras los datos del navegador, se pierde. Guarda una copia de vez en cuando.')
          : tr('Um único arquivo .avivo com tudo da congregação ativa: letras, textos, cultos, imagens, vídeos, áudios, fundos, logo, temas e ajustes. Só o Avivo abre esse arquivo.', 'Un solo archivo .avivo con todo de la congregación activa: letras, textos, cultos, imágenes, videos, audios, fondos, logo, temas y ajustes. Solo Avivo abre ese archivo.')}
      </div>
      <div className="row">
        <span className="grow">{tr('Última cópia', 'Última copia')}</span>
        <b style={{ color: days === null || days >= 7 ? 'var(--danger)' : undefined }}>
          {last ? `${new Date(last).toLocaleDateString(lang === 'es' ? 'es' : 'pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}${days ? ` (${tr('há', 'hace')} ${days} ${tr('dias', 'días')})` : ` (${tr('hoje', 'hoy')})`}` : tr('nunca', 'nunca')}
        </b>
      </div>
      <div className="row">
        <button className="btn sm" disabled={busy} onClick={() => { setBusy(true); backupNow().finally(() => setBusy(false)); }}>{tr('Salvar cópia agora', 'Guardar copia ahora')}</button>
        <button className="btn sm" disabled={busy} onClick={() => file.current?.click()}>{tr('Restaurar de arquivo…', 'Restaurar desde archivo…')}</button>
        <input ref={file} type="file" hidden accept={backupAccept} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) restore(f); }} />
      </div>
    </>
  );
}

/** Al abrir el operador: si hace 7 días o más que no hay copia, un aviso suave. No dibuja nada. */
export function BackupReminder() {
  const op = useOp();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const timer = setTimeout(async () => {
      try {
        const [s, songs] = await Promise.all([api.settings(), api.songs()]);
        const d = daysSinceBackup(s.lastBackupAt);
        const msg = !songs.length ? null : d === null ? tr('Você ainda não salvou uma cópia de segurança (Ferramentas → Cópia de segurança)', 'Todavía no has guardado una copia de seguridad (Herramientas → Copia de seguridad)') : d >= 7 ? tr(`Faz ${d} dias que você não salva uma cópia de segurança (Ferramentas → Cópia de segurança)`, `Hace ${d} días que no guardas una copia de seguridad (Herramientas → Copia de seguridad)`) : null; // sin canciones no hay nada que perder
        if (msg) op.toastMsg(msg);
      } catch { /* sin aviso */ }
    }, 2500);
    return () => { clearTimeout(timer); done.current = false; };
  }, [op.toastMsg]);
  return null;
}
