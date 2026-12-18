// Permisos por celular (control remoto por la red local): cada celular tiene una llave propia guardada en el teléfono,
// un nombre y lo que puede hacer. El servidor revisa cada pedido con `allowed`; el celular solo muestra lo suyo.
import type { SalaRequest } from './sala';

/** `view`: ve lo que está en vivo (la letra). Va solo con cualquier otro permiso que no sea el chat. */
export type Perm = 'view' | 'live' | 'songs' | 'bible' | 'media' | 'messages' | 'culto' | 'chat';
export const PERMS: Perm[] = ['view', 'live', 'songs', 'bible', 'media', 'messages', 'culto', 'chat'];

export type Profile = 'operador' | 'pastor' | 'musica' | 'chat';
export const PROFILES: Record<Profile, Perm[]> = {
  operador: PERMS,
  pastor: ['view', 'bible', 'messages', 'chat'],
  musica: ['view', 'chat'], // ve la letra en vivo y conversa
  chat: ['chat'],
};

/** Un celular aprobado o bloqueado. `key` es el resumen (sha-256) de su llave: la llave nunca se guarda. */
export interface Device { id: string; key: string; name: string; perms: Perm[]; blocked?: boolean; at: number; seen?: number }
/** Lo que ve el operador (sin la llave). */
export type DeviceView = Omit<Device, 'key'> & { online: number };
/** Celular esperando que el operador lo apruebe (mientras sigue conectado). */
export interface PendingDevice { id: string; name: string; at: number }

/** Llave del celular: 16 a 64 letras, números, guion o guion bajo. */
export const DEV_RE = /^[A-Za-z0-9_-]{16,64}$/;

/** Solo permisos conocidos, sin repetir y en el orden de PERMS. Cualquier permiso además del chat incluye `view`. */
export function cleanPerms(v: unknown): Perm[] {
  const set = new Set(Array.isArray(v) ? v : []);
  if (PERMS.some(p => p !== 'chat' && p !== 'view' && set.has(p))) set.add('view');
  return PERMS.filter(p => set.has(p));
}

/** El perfil que corresponde a unos permisos (para mostrar), o null si es una mezcla a mano. */
export function profileOf(perms: Perm[]): Profile | null {
  const k = cleanPerms(perms).join(',');
  if (!k) return null;
  for (const [name, p] of Object.entries(PROFILES) as [Profile, Perm[]][]) if (p.join(',') === k && name !== 'chat') return name;
  return null;
}

/** Solo conversa: va al modo "só chat" (sin la proyección). */
export const chatOnly = (perms: Perm[]) => perms.length > 0 && perms.every(p => p === 'chat');
/** Ve lo que está en vivo (todos menos "só chat"). */
export const seesLive = (perms: Perm[]) => !chatOnly(perms);

/**
 * ¿Puede este celular hacer este pedido? `liveKind` es lo que está al aire: quien tiene la Biblia puede pasar al
 * versículo siguiente o anterior cuando lo que está al aire es la Biblia.
 */
export function allowed(perms: Perm[], r: SalaRequest, liveKind?: string | null): boolean {
  const has = (p: Perm) => perms.includes(p);
  switch (r.t) {
    case 'cmd': {
      const c = r.cmd.t;
      if (c === 'next' || c === 'prev' || c === 'goto' || c === 'gotoLabel') return has('live') || (has('bible') && liveKind === 'bible');
      if (c === 'message' || c === 'timer' || c === 'timerScreen') return has('messages') || has('live');
      return has('live'); // mode, end, media
    }
    case 'verse': return has('bible');
    case 'song': return has('songs');
    case 'entry': case 'theme': return has('live');
    case 'media': case 'background': return has('media');
    case 'announcements': case 'text': return has('messages');
    case 'cultoAdd': return has('culto');
    case 'cultoRemove': case 'cultoMove': return has('culto');
    default: return false;
  }
}

/** Las 3 áreas del celular (barra de abajo) según sus permisos. */
export type PhoneTab = 'vivo' | 'biblia' | 'chat';
export function tabsFor(perms: Perm[]): PhoneTab[] {
  const p = cleanPerms(perms);
  const out: PhoneTab[] = [];
  if (p.includes('view')) out.push('vivo');
  if (p.includes('bible')) out.push('biblia');
  if (p.includes('chat')) out.push('chat');
  return out;
}

/** Lo que va en el menú ⋯ del celular. */
export type PhoneMenu = 'medios' | 'avisos' | 'culto' | 'temas';
export function menuFor(perms: Perm[]): PhoneMenu[] {
  const has = (x: Perm) => perms.includes(x);
  const out: PhoneMenu[] = [];
  if (has('media')) out.push('medios');
  if (has('messages')) out.push('avisos');
  if (has('culto')) out.push('culto');
  if (has('live')) out.push('temas');
  return out;
}
