import { askConfirm } from './dialogs';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { tr } from '../i18n';
import { useOp } from './ctx';
import { linksOf, slugify, LINKS_VER, LINK_SHOWS, type LinkKind, type LinkShow, type OutputLink } from '../../shared/links';

const SHOW_LABEL: Record<LinkShow, () => string> = {
  song: () => tr('Letras', 'Letras'), bible: () => tr('Bíblia', 'Biblia'), text: () => tr('Textos', 'Textos'),
  image: () => tr('Imagens', 'Imágenes'), video: () => tr('Vídeos', 'Videos'), announcement: () => tr('Avisos', 'Avisos'), alert: () => tr('Alertas', 'Alertas'),
};

const KINDS: [LinkKind, string][] = [
  ['projection', tr('Projeção (imagem + som)', 'Proyección (imagen + sonido)')],
  ['stage', tr('Palco (atual, próximo, relógio)', 'Escenario (actual, siguiente, reloj)')],
  ['text', tr('Só texto', 'Solo texto')],
  ['images', tr('Só imagens', 'Solo imágenes')],
  ['videos', tr('Só vídeos (com som)', 'Solo videos (con sonido)')],
];

/**
 * Links de salida por la red: una IP y un puerto, varios links (/l/<slug>). Cada uno se abre en cualquier navegador
 * de la misma red (TV, celular, otra PC, OBS) y se edita aquí.
 */
export function LinksPanel() {
  const op = useOp();
  const [info, setInfo] = useState<{ ips: string[]; port: number; host?: string } | null>(null);
  const [name, setName] = useState<string>(op.settings.lanName ?? '');
  const [ip, setIp] = useState('');
  const [qr, setQr] = useState<{ id: string; src: string } | null>(null);
  // Borrador local: escribir no espera al servidor (se guarda medio segundo después de dejar de escribir).
  const [links, setLinks] = useState<OutputLink[]>(() => linksOf(op.settings));
  const [dirty, setDirty] = useState(0);
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => { op.saveSettings({ links, linksVer: LINKS_VER }).catch(() => op.toastMsg(tr('Não foi possível salvar', 'No se pudo guardar'))); }, 450);
    return () => clearTimeout(t);
  }, [dirty]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    api.info().then(i => {
      // Primero el nombre fijo (avivo.local): no cambia si el router cambia el IP. Después el nombre del PC y los IP.
      const ips = [...(i.host ? [i.host] : []), ...(i.pcName ? [i.pcName.toLowerCase()] : []), ...(i.ips?.length ? i.ips : [new URL(i.lanUrl || location.origin).hostname])];
      setInfo({ ips, port: i.port ?? Number(location.port || 80), host: i.host });
      // La dirección elegida queda guardada (antes se perdía al salir de la pantalla y volvía a la primera).
      const saved = (op.settings as { lanAddr?: string }).lanAddr;
      setIp(cur => (cur && ips.includes(cur) ? cur : saved && ips.includes(saved) ? saved : ips[0]));
    }).catch(() => {});
  }, [op.settings.lanName]);
  const rename = () => {
    const n = name.trim().toLowerCase().replace(/\.local$/, '');
    if (n !== (op.settings.lanName ?? '')) op.saveSettings({ lanName: n || undefined });
  };
  if (!info) return <div className="body muted">…</div>;
  if (!info.ips[0]) return <div className="body muted">{tr('Os links só funcionam com o app de desktop instalado.', 'Los links solo funcionan con la app de escritorio instalada.')}</div>;

  const savedAddr = (op.settings as { lanAddr?: string }).lanAddr;
  const applied = savedAddr && info.ips.includes(savedAddr) ? savedAddr : info.ips[0];
  const pending = ip !== applied;
  const apply = () => op.saveSettings({ lanAddr: ip } as never).then(() => op.toastMsg(tr(`Links agora usam ${ip}`, `Los links ahora usan ${ip}`))).catch(() => op.toastMsg(tr('Não foi possível salvar', 'No se pudo guardar')));
  const base = `http://${applied}:${info.port}`;
  const urlOf = (l: OutputLink) => `${base}/l/${l.slug}`;
  const save = (next: OutputLink[]) => { setLinks(next); setDirty(d => d + 1); };
  const patch = (id: string, p: Partial<OutputLink>) => save(links.map(l => (l.id === id ? { ...l, ...p } : l)));
  const uniqueSlug = (want: string, id?: string) => {
    let s = slugify(want), n = 2;
    while (links.some(l => l.slug === s && l.id !== id)) s = `${slugify(want)}-${n++}`;
    return s;
  };
  const add = () => {
    const id = `l${Date.now().toString(36)}`;
    save([...links, { id, name: tr('Novo link', 'Nuevo link'), slug: uniqueSlug('link'), kind: 'projection', sound: true, bg: 'black' }]);
  };
  const copy = (u: string) => { navigator.clipboard?.writeText(u); op.toastMsg(`${tr('Copiado', 'Copiado')}: ${u}`); };
  const showQr = async (l: OutputLink) => {
    if (qr?.id === l.id) return setQr(null);
    const r = await fetch(`/api/qr?text=${encodeURIComponent(urlOf(l))}`).then(x => x.json()).catch(() => null);
    if (r?.qr) setQr({ id: l.id, src: r.qr });
  };

  return (
    <div className="body col links-panel">
      <div className="row" style={{ gap: 6 }}>
        <span className="dim">{tr('Endereço na rede', 'Dirección en la red')}</span>
        {info.ips.length > 1
          ? <select className="select xs" value={ip} onChange={e => setIp(e.target.value)}>{info.ips.map(x => <option key={x} value={x}>{x}:{info.port}{x === info.host ? ` · ${tr('fixo', 'fijo')}` : /^\d/.test(x) ? ` · ${tr('pode mudar', 'puede cambiar')}` : ''}</option>)}</select>
          : <b>{ip}:{info.port}</b>}
        {pending && <button className="btn xs primary" onClick={apply} title={tr('Usar este endereço nos links (fica salvo)', 'Usar esta dirección en los links (queda guardada)')}>{tr('Aplicar', 'Aplicar')}</button>}
        <span className="grow" />
        <button className="btn xs" onClick={add}>+ {tr('Link', 'Link')}</button>
      </div>
      <div className={`net-hint ${ip === info.host ? 'ok' : /^\d/.test(ip) ? 'warn' : ''}`}>
        {ip === info.host
          ? tr('Endereço fixo: continua funcionando mesmo se o roteador trocar o IP, e não precisa de internet (só o mesmo Wi-Fi ou cabo).', 'Dirección fija: sigue funcionando aunque el router cambie el IP, y no necesita internet (solo el mismo Wi-Fi o cable).')
          : /^\d/.test(ip)
            ? tr('Com o número (IP), o link para de funcionar se o roteador trocar o IP. Prefira o endereço fixo .local.', 'Con el número (IP), el link deja de funcionar si el router cambia el IP. Mejor usa la dirección fija .local.')
            : tr('Nome do computador: funciona entre computadores Windows da mesma rede.', 'Nombre del computador: funciona entre computadores Windows de la misma red.')}
        {info.host && (
          <label className="row" style={{ gap: 4, marginTop: 4 }}>
            {tr('Nome na rede', 'Nombre en la red')}
            <input className="input xs" style={{ width: 110 }} value={name} placeholder="avivo" onChange={e => setName(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Enter') rename(); }}
              title={tr('Troque só se houver dois computadores com Avivo na mesma rede', 'Cámbialo solo si hay dos computadores con Avivo en la misma red')} />
            <span className="dim">.local</span>
          </label>
        )}
      </div>
      <label className="row net-find" style={{ gap: 6, fontSize: 11.5 }} title={tr('Para TVs que não abrem o endereço .local: use o link com número (IP) e ative isto.', 'Para teles que no abren la dirección .local: usa el link con número (IP) y activa esto.')}>
        <input type="checkbox" checked={op.settings.lanSearch !== false} onChange={e => op.saveSettings({ lanSearch: e.target.checked })} />
        <span>{tr('Busca automática: se a TV não abre o endereço .local, use o link com número; se o IP mudar, a tela procura o Avivo na rede sozinha e volta a conectar (sem internet).', 'Búsqueda automática: si la tele no abre la dirección .local, usa el link con número; si el IP cambia, la pantalla busca a Avivo en la red sola y se vuelve a conectar (sin internet).')}</span>
      </label>
      <div className="dim" style={{ fontSize: 11 }}>{tr('Abra no navegador de qualquer aparelho conectado na mesma rede (Wi-Fi ou cabo). No mesmo computador do Avivo (OBS aqui mesmo), use localhost.', 'Ábrelo en el navegador de cualquier aparato conectado a la misma red (Wi-Fi o cable). En el mismo computador de Avivo (OBS aquí mismo), usa localhost.')}</div>
      {links.map(l => {
        const u = urlOf(l);
        return (
          <div key={l.id} className={`link-row ${l.off ? 'off' : ''}`}>
            <div className="row" style={{ gap: 6 }}>
              <input className="input xs" style={{ width: 150 }} value={l.name} onChange={e => patch(l.id, { name: e.target.value })} />
              <select className="select xs" value={l.kind} onChange={e => { const kind = e.target.value as LinkKind; patch(l.id, { kind, sound: kind === 'projection' || kind === 'videos' }); }}>
                {KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
              <span className="grow" />
              <label className="dim" title={tr('Ativo', 'Activo')}><input type="checkbox" checked={!l.off} onChange={e => patch(l.id, { off: !e.target.checked })} /> {tr('ativo', 'activo')}</label>
              <label className="dim" title={tr('Mostra a transmissão (o que vai para o OBS/internet) em vez do telão. Com Sync é igual.', 'Muestra la transmisión (lo que va a OBS/internet) en vez del proyector. Con Sync es igual.')}><input type="checkbox" checked={!!l.stream} onChange={e => patch(l.id, { stream: e.target.checked })} /> {tr('transmissão', 'transmisión')}</label>
              <button className="btn ghost xs" title={tr('Apagar', 'Borrar')} onClick={async () => { if (await askConfirm(tr(`Apagar o link "${l.name}"?`, `¿Borrar el link "${l.name}"?`))) save(links.filter(x => x.id !== l.id)); }}>✕</button>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <span className="dim mono" style={{ fontSize: 11 }}>{base}/l/</span>
              <input className="input xs mono" style={{ width: 110 }} value={l.slug} onChange={e => patch(l.id, { slug: slugify(e.target.value) })} onBlur={e => patch(l.id, { slug: uniqueSlug(e.target.value, l.id) })} />
              {l.kind === 'text' && <>
                <select className="select xs" value={l.bg ?? 'black'} onChange={e => patch(l.id, { bg: e.target.value as OutputLink['bg'] })} title={tr('Fundo', 'Fondo')}>
                  <option value="black">{tr('Fundo preto', 'Fondo negro')}</option>
                  <option value="transparent">{tr('Transparente (OBS)', 'Transparente (OBS)')}</option>
                  <option value="green">{tr('Verde (chroma)', 'Verde (chroma)')}</option>
                </select>
                <select className="select xs" value={l.layout ?? 'center'} onChange={e => patch(l.id, { layout: e.target.value as OutputLink['layout'] })}>
                  <option value="center">{tr('Centro', 'Centro')}</option>
                  <option value="lower">{tr('Embaixo (legenda)', 'Abajo (subtítulo)')}</option>
                </select>
              </>}
              {l.kind === 'stage' && (
                <select className="select xs" value={op.settings.stageClock ?? '24'} title={tr('Relógio do palco (vale para todas as telas de palco)', 'Reloj del escenario (vale para todas las pantallas de escenario)')} onChange={e => op.saveSettings({ stageClock: e.target.value })}>
                  <option value="24">{tr('Relógio 24 h', 'Reloj 24 h')}</option>
                  <option value="12">{tr('Relógio 12 h (AM/PM)', 'Reloj 12 h (AM/PM)')}</option>
                  <option value="off">{tr('Sem relógio', 'Sin reloj')}</option>
                </select>
              )}
              {(l.kind === 'projection' || l.kind === 'videos') && (
                <label className="dim"><input type="checkbox" checked={!!l.sound} onChange={e => patch(l.id, { sound: e.target.checked })} /> {tr('com som', 'con sonido')}</label>
              )}
            </div>
            {(l.kind === 'projection' || l.kind === 'text') && (
              <details className="link-custom" open={!!(l.show || l.themeId) || undefined}>
                <summary>{tr('Personalizar o que mostra e o tema…', 'Personalizar qué muestra y el tema…')}{(l.show || l.themeId) ? ' ●' : ''}</summary>
                <div className="link-shows">
                  {LINK_SHOWS.map(k => (
                    <label key={k}><input type="checkbox" checked={l.show?.[k] !== false} onChange={e => {
                      const show = { ...(l.show ?? {}), [k]: e.target.checked };
                      const clean = Object.values(show).every(v => v !== false) ? undefined : show;
                      patch(l.id, { show: clean });
                    }} /> {SHOW_LABEL[k]()}</label>
                  ))}
                </div>
                <div className="row" style={{ gap: 6, alignItems: 'center' }}>
                  <span className="dim" style={{ fontSize: 11.5 }}>{tr('Tema neste link', 'Tema en este link')}</span>
                  <select className="select xs" value={l.themeId ?? ''} onChange={e => patch(l.id, { themeId: e.target.value || undefined })}>
                    <option value="">{tr('Igual ao telão', 'Igual que el telão')}</option>
                    {((op.settings.themes ?? []) as { id: string; name: string }[]).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  {l.kind === 'projection' && (
                    <select className="select xs" value={l.bg ?? 'black'} onChange={e => patch(l.id, { bg: e.target.value as OutputLink['bg'] })} title={tr('Fundo quando o tema não tem fundo', 'Fondo cuando el tema no tiene fondo')}>
                      <option value="black">{tr('Sem fundo do tema: preto', 'Sin fondo del tema: negro')}</option>
                      <option value="transparent">{tr('Sem fundo do tema: transparente', 'Sin fondo del tema: transparente')}</option>
                    </select>
                  )}
                </div>
                <div className="dim" style={{ fontSize: 11 }}>{tr('Ex.: um tema só com o texto e sem fundo para uma TV ou para o NDI. Os temas são criados em Temas → Editar.', 'Ej.: un tema solo con el texto y sin fondo para una TV o para el NDI. Los temas se crean en Temas → Editar.')}</div>
              </details>
            )}
            <div className="row" style={{ gap: 6 }}>
              <a className="link-url mono grow" href={u} target="_blank" rel="noreferrer">{u}</a>
              <button className="btn xs" onClick={() => copy(u)}>{tr('Copiar', 'Copiar')}</button>
              <button className="btn xs" onClick={() => showQr(l)}>QR</button>
            </div>
            {qr?.id === l.id && <img src={qr.src} alt="QR" style={{ width: 180, alignSelf: 'center', borderRadius: 6, background: '#fff' }} />}
          </div>
        );
      })}
    </div>
  );
}
