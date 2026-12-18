// Celulares con permisos propios (control remoto por la red local): aviso cuando uno pide acceso (aprobar con un
// perfil, bloquear o dejar para después) y la ventana Celulares para renombrar, cambiar permisos, bloquear o quitar.
// La lógica de permisos está en shared/devices.ts; el servidor revisa cada pedido.
import { useEffect, useState } from 'react';
import { tr } from '../i18n';
import { pinFetch } from '../api';
import { useOp } from './ctx';
import { askConfirm } from './dialogs';
import { PERMS, PROFILES, profileOf, type DeviceView, type PendingDevice, type Perm, type Profile } from '../../shared/devices';
import './screens.css';

export const openDevices = () => window.dispatchEvent(new Event('avivo-devices-open'));

const PROFILE_NAME: Record<Profile, () => string> = {
  operador: () => tr('Operador (tudo)', 'Operador (todo)'),
  pastor: () => tr('Pastor (Bíblia, avisos, chat)', 'Pastor (Biblia, avisos, chat)'),
  musica: () => tr('Música (vê a letra, chat)', 'Música (ve la letra, chat)'),
  chat: () => tr('Só chat', 'Solo chat'),
};
const PERM_NAME: Record<Perm, () => string> = {
  view: () => tr('Vê a letra', 'Ve la letra'),
  live: () => tr('Ao vivo', 'En vivo'),
  songs: () => tr('Músicas', 'Canciones'),
  bible: () => tr('Bíblia', 'Biblia'),
  media: () => tr('Mídias', 'Medios'),
  messages: () => tr('Avisos', 'Avisos'),
  culto: () => tr('Montar o culto', 'Armar el culto'),
  chat: () => tr('Chat', 'Chat'),
};
const PROFILE_IDS = Object.keys(PROFILES) as Profile[];

const send = (url: string, method: string, body?: unknown) =>
  pinFetch(url, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }).then(r => r.json()).catch(() => null);

/** Perfil de unos permisos para el selector ("chat" cuenta como Só chat). */
const profileKey = (perms: Perm[]): Profile | 'custom' => (perms.length === 1 && perms[0] === 'chat' ? 'chat' : profileOf(perms) ?? 'custom');

export function DevicesWatch() {
  const op = useOp();
  const [devices, setDevices] = useState<DeviceView[]>([]);
  const [pending, setPending] = useState<PendingDevice[]>([]);
  const [later, setLater] = useState<string[]>([]); // "Depois": no se vuelve a mostrar el aviso (sigue en la ventana)
  const [choice, setChoice] = useState<Record<string, Profile>>({});
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const apply = (d: { devices?: DeviceView[]; pending?: PendingDevice[] }) => {
      if (Array.isArray(d.devices)) setDevices(d.devices);
      if (Array.isArray(d.pending)) {
        setPending(prev => {
          return d.pending!;
        });
      }
    };
    void pinFetch('/api/devices').then(r => r.json()).then(apply).catch(() => {});
    const h = (e: Event) => apply((e as CustomEvent).detail);
    const o = () => setOpen(true);
    window.addEventListener('avivo-devices', h);
    window.addEventListener('avivo-devices-open', o);
    return () => { window.removeEventListener('avivo-devices', h); window.removeEventListener('avivo-devices-open', o); };
  }, []);

  async function approve(p: PendingDevice, profile: Profile) {
    const r = await send('/api/devices/approve', 'POST', { id: p.id, perms: PROFILES[profile] });
    op.toastMsg(r?.ok ? `${p.name}: ${PROFILE_NAME[profile]()}` : tr('O celular saiu antes de aprovar.', 'El celular salió antes de aprobarlo.'));
  }
  async function block(p: PendingDevice) {
    await send('/api/devices/approve', 'POST', { id: p.id, block: true });
    op.toastMsg(`${p.name}: ${tr('bloqueado', 'bloqueado')}`);
  }

  const alerts = pending.filter(p => !later.includes(p.id));
  return (
    <>
      {alerts.length > 0 && (
        <div className="scr-alerts dev-alerts">
          {alerts.map(p => (
            <div className="scr-alert" key={p.id}>
              <b>{tr('Celular pedindo acesso', 'Celular pidiendo acceso')}: {p.name}</b>
              <div className="scr-acts">
                <select value={choice[p.id] ?? 'pastor'} onChange={e => setChoice(c => ({ ...c, [p.id]: e.target.value as Profile }))}>
                  {PROFILE_IDS.map(k => <option key={k} value={k}>{PROFILE_NAME[k]()}</option>)}
                </select>
                <button className="btn sm primary" onClick={() => approve(p, choice[p.id] ?? 'pastor')}>{tr('Aprovar', 'Aprobar')}</button>
                <button className="btn sm" onClick={() => block(p)}>{tr('Bloquear', 'Bloquear')}</button>
                <button className="btn sm ghost" onClick={() => setLater(l => [...l, p.id])}>{tr('Depois', 'Después')}</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {open && <DevicesDialog devices={devices} pending={pending} onClose={() => setOpen(false)} onApprove={approve} onBlockPending={block} />}
    </>
  );
}

function DevicesDialog({ devices, pending, onClose, onApprove, onBlockPending }: {
  devices: DeviceView[]; pending: PendingDevice[]; onClose: () => void;
  onApprove: (p: PendingDevice, profile: Profile) => void; onBlockPending: (p: PendingDevice) => void;
}) {
  const [names, setNames] = useState<Record<string, string>>({});
  const put = (id: string, patch: object) => send(`/api/devices/${id}`, 'PUT', patch);
  const setPerms = (d: DeviceView, perms: Perm[]) => put(d.id, { perms });
  return (
    <div className="modal-bg" onMouseDown={onClose}>
      <div className="modal scr-dlg" onMouseDown={e => e.stopPropagation()}>
        <header>{tr('Celulares', 'Celulares')}<button className="btn sm ghost" onClick={onClose}>✕</button></header>
        <div className="body">
          {pending.length > 0 && (
            <div className="dev-pending">
              {pending.map(p => (
                <div key={p.id} className="dev-prow">
                  <b>{p.name}</b> <span className="dim">{tr('pedindo acesso', 'pidiendo acceso')}</span>
                  {PROFILE_IDS.map(k => <button key={k} className="btn sm" onClick={() => onApprove(p, k)}>{PROFILE_NAME[k]().split(' (')[0]}</button>)}
                  <button className="btn sm" onClick={() => onBlockPending(p)}>{tr('Bloquear', 'Bloquear')}</button>
                </div>
              ))}
            </div>
          )}
          {devices.length === 0 && pending.length === 0 && <p className="dim">{tr('Nenhum celular ainda. Abra o endereço do controle remoto no celular e toque em "Pedir acesso".', 'Ningún celular todavía. Abre la dirección del control remoto en el celular y toca "Pedir acceso".')}</p>}
          {devices.length > 0 && (
            <table className="scr-table">
              <thead><tr><th /><th>{tr('Nome', 'Nombre')}</th><th>{tr('Perfil', 'Perfil')}</th><th>{tr('Pode', 'Puede')}</th><th /></tr></thead>
              <tbody>
                {devices.map(d => {
                  const pk = profileKey(d.perms);
                  return (
                    <tr key={d.id} className={d.blocked ? 'dev-blocked' : ''}>
                      <td><span className={`dev-dot ${d.online ? 'on' : ''}`} title={d.online ? tr('conectado', 'conectado') : tr('desconectado', 'desconectado')} /></td>
                      <td><input value={names[d.id] ?? d.name} maxLength={40} onChange={e => setNames(n => ({ ...n, [d.id]: e.target.value }))}
                        onBlur={() => { const v = (names[d.id] ?? d.name).trim(); if (v && v !== d.name) void put(d.id, { name: v }); }}
                        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} /></td>
                      <td>
                        <select value={pk} disabled={d.blocked} onChange={e => { const v = e.target.value; if (v !== 'custom') void setPerms(d, PROFILES[v as Profile]); }}>
                          {PROFILE_IDS.map(k => <option key={k} value={k}>{PROFILE_NAME[k]().split(' (')[0]}</option>)}
                          <option value="custom">{tr('Personalizado', 'Personalizado')}</option>
                        </select>
                      </td>
                      <td className="dev-perms">
                        {PERMS.map(p => (
                          <label key={p}><input type="checkbox" disabled={d.blocked} checked={d.perms.includes(p)}
                            onChange={e => void setPerms(d, e.target.checked ? [...d.perms, p] : d.perms.filter(x => x !== p))} />{PERM_NAME[p]()}</label>
                        ))}
                      </td>
                      <td className="scr-open">
                        <button className="btn sm" onClick={() => put(d.id, { blocked: !d.blocked })}>{d.blocked ? tr('Desbloquear', 'Desbloquear') : tr('Bloquear', 'Bloquear')}</button>
                        <button className="btn sm ghost" onClick={async () => { if (await askConfirm(tr(`Remover ${d.name}? Se voltar, vai pedir acesso de novo.`, `¿Quitar ${d.name}? Si vuelve, pedirá acceso de nuevo.`))) void send(`/api/devices/${d.id}`, 'DELETE'); }}>{tr('Remover', 'Quitar')}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="dim scr-hint">{tr('Quem entra com o PIN fica aprovado como Operador. Mudar as permissões vale na hora: o celular se reconecta sozinho.', 'Quien entra con el PIN queda aprobado como Operador. Cambiar los permisos vale al instante: el celular se reconecta solo.')}</p>
        </div>
      </div>
    </div>
  );
}
