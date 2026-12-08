import { askConfirm } from '../operador/dialogs';
import { useEffect, useState } from 'react';
import { useOp } from '../operador/ctx';
import { IS_WEB, useSala, type SalaStatus } from './host';
import { tr } from '../i18n';
import './sala.css';

const STATUS_TXT: Record<SalaStatus, string> = { cerrada: tr('Sem sala', 'Sin sala'), desconectado: tr('Desconectado', 'Desconectado'), conectando: tr('Conectando…', 'Conectando…'), conectado: tr('Conectado', 'Conectado') };

function Copy({ text, label = tr('Copiar', 'Copiar') }: { text: string; label?: string }) {
  const op = useOp();
  return <button className="btn sm" onClick={() => { navigator.clipboard?.writeText(text); op.toastMsg(tr('Copiado', 'Copiado')); }}>{label}</button>;
}

function Qr({ text }: { text: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let off = false;
    import('qrcode').then(m => (m.default ?? m).toDataURL(text, { margin: 1, width: 220 })).then(u => { if (!off) setSrc(u); }).catch(() => {});
    return () => { off = true; };
  }, [text]);
  return src ? <img className="sala-qr" src={src} alt="QR" /> : null;
}

export function SalaPanel() {
  const s = useSala();
  const [code, setCode] = useState('');
  const [hostKey, setHostKey] = useState('');
  const [vsKey, setVsKey] = useState('');
  const [portal, setPortal] = useState(s.portal);
  const web = IS_WEB;

  return (
    <div className="body sala">
      <div className="row">
        <span className={`sala-dot ${s.status}`} />
        <b>{STATUS_TXT[s.status]}</b>
        {s.status === 'conectado' && <span className="muted">· {s.remotes} {s.remotes === 1 ? tr('controle', 'control') : tr('controles', 'controles')}</span>}
        <span className="grow" />
        {s.sala && <button className="btn sm danger" disabled={s.busy} onClick={async () => { if (await askConfirm(tr('Fechar a sala? Os celulares e o VS Multitracks deixarão de controlar o Avivo.', '¿Cerrar la sala? Los celulares y VS Multitracks dejarán de controlar Avivo.'))) s.close(); }}>{tr('Fechar sala', 'Cerrar sala')}</button>}
      </div>
      {s.error && <div className="sala-err">{s.error}</div>}

      {!s.sala && (
        <>
          <div className="muted">{tr('Controle o Avivo de qualquer rede (celular, outro computador ou VS Multitracks) com uma sala no portal da igreja.', 'Controla Avivo desde cualquier red (celular, otra PC o VS Multitracks) con una sala en el portal de la iglesia.')}</div>
          {web ? (
            <button className="btn gold" style={{ height: 40 }} disabled={s.busy} onClick={s.create}>{tr('Abrir sala', 'Abrir sala')}</button>
          ) : (
            <>
              <div className="sect-title">Portal</div>
              <div className="row">
                <input className="input grow" value={portal} onChange={e => setPortal(e.target.value)} onBlur={() => s.setPortal(portal)} placeholder="https://www.igrejadonomedejesus.com" />
                <a className="btn sm" href={`${portal.replace(/\/+$/, '')}/area/avivo/`} target="_blank" rel="noreferrer">{tr('Abrir portal', 'Abrir portal')}</a>
              </div>
              <div className="muted">{tr('Aqui não há login do portal: abra o Avivo na web do portal, aperte «Abrir sala» e cole aqui o código e a chave de anfitrião que ele mostra.', 'Aquí no hay login del portal: abre Avivo en la web del portal, pulsa «Abrir sala» y pega acá el código y la clave de anfitrión que te muestra.')}</div>
              <div className="row">
                <input className="input" style={{ width: 110 }} inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} placeholder={tr('Código', 'Código')} />
                <input className="input grow" value={hostKey} onChange={e => setHostKey(e.target.value)} placeholder={tr('Chave de anfitrião', 'Clave de anfitrión')} />
              </div>
              <input className="input" value={vsKey} onChange={e => setVsKey(e.target.value)} placeholder={tr('Chave do VS Multitracks (opcional)', 'Clave de VS Multitracks (opcional)')} />
              <button className="btn gold" style={{ height: 38 }} disabled={s.busy} onClick={() => s.join(code, hostKey, vsKey)}>{tr('Conectar à sala', 'Conectar a la sala')}</button>
            </>
          )}
        </>
      )}

      {s.sala && s.link && (
        <>
          <div className="sala-main">
            <div className="col" style={{ gap: 4 }}>
              <div className="sect-title">{tr('Código da sala', 'Código de la sala')}</div>
              <div className="sala-code">{s.sala.code}</div>
              <div className="sect-title" style={{ marginTop: 6 }}>{tr('Link para o celular', 'Enlace para el celular')}</div>
              <div className="row"><a className="sala-link grow" href={s.link} target="_blank" rel="noreferrer">{s.link}</a><Copy text={s.link} /></div>
              <div className="muted">{tr('Entram com a conta do portal e veem o código já preenchido.', 'Entran con su cuenta del portal y ven el código ya puesto.')}</div>
            </div>
            <Qr text={s.link} />
          </div>

          <div className="box col" style={{ gap: 6 }}>
            <div className="sect-title">VS Multitracks</div>
            {s.sala.vsKey
              ? <div className="row"><code className="sala-key grow">{s.sala.vsKey}</code><Copy text={s.sala.vsKey} label={tr('Copiar chave', 'Copiar clave')} /></div>
              : <div className="muted">{tr('Esta sala não tem chave de VS salva (ela é criada junto com a sala no portal web).', 'Esta sala no tiene clave de VS guardada (se crea junto con la sala en el portal web).')}</div>}
            <div className="muted">{tr('Cole no VS Multitracks → Avivo, junto com o código', 'Pégala en VS Multitracks → Avivo, junto con el código')} <b>{s.sala.code}</b>{tr(', para trocar músicas e slides pelo VS.', ', para cambiar canciones y diapositivas desde VS.')}</div>
          </div>

          {s.last && <div className="muted">{tr('Último pedido remoto', 'Último pedido remoto')}: <b>{s.last}</b></div>}
          {!web && (
            <div className="row"><span className="muted grow">Portal: {s.sala.portal || s.portal}</span></div>
          )}
        </>
      )}
    </div>
  );
}
