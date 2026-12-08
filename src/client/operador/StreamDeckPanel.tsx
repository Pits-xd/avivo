import { useEffect, useState } from 'react';
import { useOp } from './ctx';
import { tr, getLang } from '../i18n';
import { api } from '../api';
import { API_ACTIONS } from '../../shared/httpApi';

/**
 * Stream Deck / Bitfocus Companion: una URL por botón (GET o POST). En esta misma PC no pide PIN;
 * desde otra máquina de la red va con ?pin=.
 */
export function StreamDeckPanel() {
  const op = useOp();
  const [info, setInfo] = useState<{ lanUrl: string; port?: number; pin?: string } | null>(null);
  const [remote, setRemote] = useState(false);
  useEffect(() => { api.info().then(setInfo).catch(() => setInfo(null)); }, []);
  const port = info?.port ?? Number(location.port || 80);
  const base = remote && info ? `${info.lanUrl}/api/v1/` : `http://127.0.0.1:${port}/api/v1/`;
  const url = (p: string) => {
    const full = base + p.replace(/ /g, '%20');
    if (!remote || !info?.pin) return full;
    return full + (full.includes('?') ? '&' : '?') + 'pin=' + info.pin;
  };
  const copy = (u: string) => { navigator.clipboard?.writeText(u); op.toastMsg(`${tr('Copiado', 'Copiado')}: ${u}`); };
  const test = async (p: string) => {
    try {
      const r = await fetch(`/api/v1/${p.replace(/ /g, '%20')}`, { method: 'POST' });
      const j = await r.json();
      op.toastMsg(j.ok ? tr('Funcionou', 'Funcionó') : String(j.error ?? r.status));
    } catch (e: any) { op.toastMsg(String(e?.message ?? e)); }
  };
  const es = getLang() === 'es';

  return (
    <div className="body sd-panel">
      <div className="dim" style={{ fontSize: 12, lineHeight: 1.45 }}>
        {tr(
          'Cada botão do Stream Deck chama uma URL. Com o Bitfocus Companion (grátis): módulo "Generic: HTTP Requests", ação GET (ou POST) e cole a URL. No app da Elgato: plugin "API Ninja" ou "Web Requests". Na mesma PC não precisa de PIN.',
          'Cada botón del Stream Deck llama una URL. Con Bitfocus Companion (gratis): módulo "Generic: HTTP Requests", acción GET (o POST) y pega la URL. En la app de Elgato: plugin "API Ninja" o "Web Requests". En la misma PC no hace falta PIN.')}
      </div>
      <label className="row" style={{ gap: 6, fontSize: 12 }}>
        <input type="checkbox" checked={remote} onChange={e => setRemote(e.target.checked)} />
        {tr('O Stream Deck está em outro computador (usa o IP da rede e o PIN)', 'El Stream Deck está en otro computador (usa la IP de la red y el PIN)')}
      </label>
      <div className="sd-list">
        {API_ACTIONS.map(a => (
          <div key={a.path} className="sd-row">
            <span className="sd-name">{es ? a.es : a.pt}</span>
            <code className="sd-url" title={url(a.path)}>{url(a.path)}</code>
            <button className="btn xs" onClick={() => copy(url(a.path))}>{tr('Copiar', 'Copiar')}</button>
            {a.path !== 'state' && <button className="btn xs ghost" onClick={() => void test(a.path)}>{tr('Testar', 'Probar')}</button>}
          </div>
        ))}
      </div>
      <div className="dim" style={{ fontSize: 11 }}>{tr('Troque os números e textos da URL (item/3, slide/2, ref=sl 23 1, q=nome da canção). "state" devolve o que está no ar, para o feedback dos botões.', 'Cambia los números y textos de la URL (item/3, slide/2, ref=sal 23 1, q=nombre de la canción). "state" devuelve lo que está al aire, para el feedback de los botones.')}</div>
    </div>
  );
}
