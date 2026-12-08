import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { tr } from '../i18n';
import { useOp } from './ctx';
import { openMenu } from './ContextMenu';
import { moreItems } from './menus';
import { BUILTIN_LOGOS, logoUrlOf, settingsChanged } from '../outputs/useSettings';

/** Logo de la pantalla (F8 / "Mostrar logo"): el de Avivo, el de la iglesia o una imagen propia. */
export function LogoBox() {
  const op = useOp();
  const cur: string = op.settings.projLogo || 'avivo';
  const [imgs, setImgs] = useState<{ name: string; url: string }[]>([]);
  const up = useRef<HTMLInputElement>(null);
  useEffect(() => { api.media().then(l => setImgs(l.filter(f => f.type === 'image'))).catch(() => {}); }, []);
  const set = async (v: string) => { await op.saveSettings({ projLogo: v }); settingsChanged(); };
  const upload = async (f: File) => {
    try { const r = await api.upload(f) as { name: string; url: string }; await set(r.url); setImgs(l => [...l, { name: r.name, url: r.url }]); }
    catch (e: any) { op.toastMsg(String(e?.message ?? e)); }
  };
  const opt = (v: string, src: string, label: string) => (
    <button key={v} className={`logo-opt ${cur === v ? 'on' : ''}`} onClick={() => set(v)} title={label}>
      <img src={src} alt="" /><span>{label}</span>
    </button>
  );
  return (
    <div className="col" onContextMenu={e => openMenu(e, [
      { title: tr('Logo', 'Logo') },
      { label: tr('Mostrar logo agora', 'Mostrar logo ahora'), kbd: 'G', run: () => op.live.send({ t: 'mode', mode: 'logo' }) },
      { label: tr('Trocar logo…', 'Cambiar logo…'), run: () => up.current?.click() },
      ...moreItems(op),
    ])}>
      <div className="row" style={{ gap: 10, alignItems: 'center' }}>
        <div className="logo-prev"><img src={logoUrlOf(cur)} alt="" /></div>
        <div className="dim" style={{ fontSize: 12 }}>{tr('É o que aparece no telão com F8 (Mostrar logo).', 'Es lo que sale en pantalla con F8 (Mostrar logo).')}</div>
      </div>
      <div className="logo-opts">
        {opt('avivo', BUILTIN_LOGOS.avivo, 'Avivo')}
        {opt('igreja', BUILTIN_LOGOS.igreja, tr('Igreja do Nome de Jesus', 'Igreja do Nome de Jesus'))}
        {imgs.map(i => opt(i.url, i.url, i.name.replace(/\.[^.]+$/, '')))}
      </div>
      <div className="row">
        <button className="btn sm" onClick={() => up.current?.click()}>+ {tr('Subir logo (PNG com fundo transparente)', 'Subir logo (PNG con fondo transparente)')}</button>
        <input ref={up} type="file" hidden accept="image/*" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f); }} />
      </div>
    </div>
  );
}
