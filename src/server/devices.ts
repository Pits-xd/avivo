// Celulares conocidos (control remoto por la red local), guardados en app.json: nombre, permisos y si está bloqueado.
// De la llave del celular solo se guarda su resumen sha-256: con el archivo no se puede entrar.
import { createHash, randomBytes } from 'node:crypto';
import type { Store } from './store';
import { cleanPerms, type Device, type Perm } from '../shared/devices';

const MAX = 200;
export const devKey = (token: string) => createHash('sha256').update(token).digest('hex');
export const cleanDevName = (v: unknown) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40);

export function createDevices(store: Store, now: () => number = Date.now) {
  const list = (): Device[] => (Array.isArray(store.app().devices) ? (store.app().devices as Device[]) : []);
  const save = (l: Device[]) => store.saveApp({ devices: l });
  return {
    list,
    find: (token: string) => { const k = devKey(token); return list().find(d => d.key === k); },
    byId: (id: string) => list().find(d => d.id === id),
    add(token: string, name: string, perms: Perm[], blocked = false): Device {
      const key = devKey(token);
      const d: Device = { id: randomBytes(6).toString('base64url'), key, name: cleanDevName(name) || 'Celular', perms: cleanPerms(perms), at: now(), seen: now(), ...(blocked ? { blocked } : {}) };
      // Lo más viejo sale primero si se llega al tope.
      save([...list().filter(x => x.key !== key), d].slice(-MAX));
      return d;
    },
    update(id: string, patch: { name?: unknown; perms?: unknown; blocked?: unknown }): Device | undefined {
      let out: Device | undefined;
      save(list().map(d => {
        if (d.id !== id) return d;
        out = { ...d };
        if (patch.name !== undefined) out.name = cleanDevName(patch.name) || d.name;
        if (patch.perms !== undefined) out.perms = cleanPerms(patch.perms);
        if (patch.blocked !== undefined) { if (patch.blocked === true) out.blocked = true; else delete out.blocked; }
        return out;
      }));
      return out;
    },
    remove(id: string): boolean { const l = list(); const n = l.filter(d => d.id !== id); save(n); return n.length !== l.length; },
    touch(id: string) { save(list().map(d => (d.id === id ? { ...d, seen: now() } : d))); },
  };
}
