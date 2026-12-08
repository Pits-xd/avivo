// Nombre fijo en la red local (mDNS, el mismo sistema que usan las impresoras): "avivo.local" siempre apunta a este
// computador, aunque el router le cambie el IP. No usa internet: funciona solo con el Wi-Fi o el cable de la iglesia,
// incluso sin router conectado a internet. Windows 10+, macOS, iPhone, Android 12+ y OBS lo entienden.
import dgram from 'node:dgram';
import { networkInterfaces } from 'node:os';

const GROUP = '224.0.0.251';
const PORT = 5353;
const TYPE_A = 1, TYPE_PTR = 12, TYPE_TXT = 16, TYPE_SRV = 33, TYPE_ANY = 255;
const SERVICE = '_avivo._tcp.local';

/** Nombre válido para la red: minúsculas, números y guiones (sin ".local"). */
export function cleanName(s: string | undefined | null): string {
  const n = String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\.local$/, '')
    .replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return n || 'avivo';
}

interface Iface { address: string; netmask: string }
function ifaces(): Iface[] {
  const out: Iface[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const i of list ?? []) if (i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.')) out.push({ address: i.address, netmask: i.netmask });
  }
  return out;
}
const toNum = (ip: string) => ip.split('.').reduce((a, b) => ((a << 8) | (Number(b) & 255)) >>> 0, 0);
/** IP de este computador en la misma red que quien pregunta (si hay Wi-Fi y cable, contesta con la correcta). */
export function ipFor(from: string, list: Iface[] = ifaces()): string | undefined {
  const f = toNum(from);
  return list.find(i => (toNum(i.address) & toNum(i.netmask)) === (f & toNum(i.netmask)))?.address ?? list[0]?.address;
}

/** Lee un nombre DNS (con punteros de compresión). Devuelve el nombre y dónde sigue el paquete. */
export function readName(buf: Buffer, at: number): { name: string; next: number } {
  const labels: string[] = [];
  let p = at, next = -1, jumps = 0;
  while (p < buf.length) {
    const len = buf[p];
    if (len === 0) { p++; break; }
    if ((len & 0xc0) === 0xc0) {
      if (next < 0) next = p + 2;
      p = ((len & 0x3f) << 8) | buf[p + 1];
      if (++jumps > 20) break;
      continue;
    }
    labels.push(buf.toString('utf8', p + 1, p + 1 + len));
    p += 1 + len;
  }
  return { name: labels.join('.').toLowerCase(), next: next < 0 ? p : next };
}
function writeName(name: string): Buffer {
  const parts = name.split('.').filter(Boolean).map(l => { const b = Buffer.from(l); return Buffer.concat([Buffer.from([b.length]), b]); });
  return Buffer.concat([...parts, Buffer.from([0])]);
}

/** Preguntas de un paquete mDNS (vacío si es una respuesta). */
export function parseQuestions(buf: Buffer): { id: number; qs: { name: string; type: number; unicast: boolean }[] } {
  if (buf.length < 12 || buf[2] & 0x80) return { id: 0, qs: [] };
  const id = buf.readUInt16BE(0), count = buf.readUInt16BE(4);
  const qs = [];
  let p = 12;
  for (let i = 0; i < count && p < buf.length; i++) {
    const { name, next } = readName(buf, p);
    if (next + 4 > buf.length) break;
    qs.push({ name, type: buf.readUInt16BE(next), unicast: !!(buf.readUInt16BE(next + 2) & 0x8000) });
    p = next + 4;
  }
  return { id, qs };
}

/** Respuesta: "<nombre>.local está en <ip>". `question` se repite para las consultas simples (no mDNS completo). */
export function answer(host: string, ip: string, id = 0, question = false, ttl = 120): Buffer {
  const name = writeName(host);
  const head = Buffer.alloc(12);
  head.writeUInt16BE(id, 0);
  head.writeUInt16BE(0x8400, 2); // respuesta con autoridad
  head.writeUInt16BE(question ? 1 : 0, 4);
  head.writeUInt16BE(1, 6);
  const q = question ? Buffer.concat([name, Buffer.from([0, TYPE_A, 0, 1])]) : Buffer.alloc(0);
  const rr = Buffer.alloc(10);
  rr.writeUInt16BE(TYPE_A, 0);
  rr.writeUInt16BE(question ? 0x0001 : 0x8001, 2); // IN (+ "reemplaza lo guardado" en mDNS)
  rr.writeUInt32BE(ttl, 4);
  rr.writeUInt16BE(4, 8);
  return Buffer.concat([head, q, name, rr, Buffer.from(ip.split('.').map(Number))]);
}

/** Datos del servicio DNS-SD `_avivo._tcp` (lo que Avivo Connect, el plugin de OBS, usa para encontrar Avivos en la red). */
export interface AvivoService { lanName: string; id: string; pc: string; port: number; v: string }
export function serviceInstance(s: AvivoService): string {
  return `${cleanName(s.lanName)}-${s.id.slice(0, 4)}.${SERVICE}`;
}
function record(name: Buffer, type: number, ttl: number, rdata: Buffer, flush = true): Buffer {
  const rr = Buffer.alloc(10);
  rr.writeUInt16BE(type, 0);
  rr.writeUInt16BE(flush ? 0x8001 : 0x0001, 2);
  rr.writeUInt32BE(ttl, 4);
  rr.writeUInt16BE(rdata.length, 8);
  return Buffer.concat([name, rr, rdata]);
}
/** Respuesta DNS-SD: PTR (servicio → instancia), SRV (instancia → host:puerto), TXT (id, pc, v) y A (host → ip). */
export function serviceAnswer(s: AvivoService, host: string, ip: string, id = 0, question = false, ttl = 120): Buffer {
  const inst = serviceInstance(s);
  const instName = writeName(inst), svcName = writeName(SERVICE), hostName = writeName(host);
  const head = Buffer.alloc(12);
  head.writeUInt16BE(id, 0);
  head.writeUInt16BE(0x8400, 2);
  head.writeUInt16BE(question ? 1 : 0, 4);
  head.writeUInt16BE(4, 6);
  const q = question ? Buffer.concat([svcName, Buffer.from([0, TYPE_PTR, 0, 1])]) : Buffer.alloc(0);
  const srv = Buffer.alloc(6);
  srv.writeUInt16BE(s.port, 4); // prioridad 0, peso 0, puerto
  const txt = Buffer.concat([`id=${s.id}`, `pc=${s.pc}`, `v=${s.v}`].map(t => { const b = Buffer.from(t).subarray(0, 255); return Buffer.concat([Buffer.from([b.length]), b]); }));
  return Buffer.concat([
    head, q,
    record(svcName, TYPE_PTR, ttl, instName, false),
    record(instName, TYPE_SRV, ttl, Buffer.concat([srv, hostName])),
    record(instName, TYPE_TXT, ttl, txt),
    record(hostName, TYPE_A, ttl, Buffer.from(ip.split('.').map(Number))),
  ]);
}

export interface Mdns { host: () => string; setName(n: string): void; close(): void }

/** Arranca el anunciador. Si el puerto 5353 no se puede usar, Avivo sigue igual (solo sin el nombre fijo). */
export function startMdns(initial: string, log: (...a: unknown[]) => void = () => {}, service?: Omit<AvivoService, 'lanName'>): Mdns {
  let host = `${cleanName(initial)}.local`;
  let closed = false;
  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  let joined = new Set<string>();
  const send = (b: Buffer, ip: string, to = GROUP, port = PORT) => {
    try { if (to === GROUP) sock.setMulticastInterface(ip); sock.send(b, port, to); } catch { /* interfaz que se fue */ }
  };
  /** Avisa a toda la red (al arrancar, al cambiar el IP o el nombre): los demás actualizan lo que tenían guardado. */
  const svc = (): AvivoService | undefined => service && { ...service, lanName: host.replace(/\.local$/, '') };
  const announce = () => { for (const i of ifaces()) { send(answer(host, i.address), i.address); const sv = svc(); if (sv) send(serviceAnswer(sv, host, i.address), i.address); } };
  const join = () => {
    const now = new Set(ifaces().map(i => i.address));
    for (const a of now) if (!joined.has(a)) { try { sock.addMembership(GROUP, a); } catch { /* ya estaba */ } }
    const changed = now.size !== joined.size || [...now].some(a => !joined.has(a));
    joined = now;
    if (changed) { announce(); setTimeout(announce, 1000); }
  };
  sock.on('message', (buf, r) => {
    const { id, qs } = parseQuestions(buf);
    const sv = svc();
    const q = qs.find(x => x.name === host && (x.type === TYPE_A || x.type === TYPE_ANY));
    const qs2 = sv ? qs.find(x => x.name === SERVICE && (x.type === TYPE_PTR || x.type === TYPE_ANY)) : undefined;
    if (!q && !qs2) return;
    const ip = ipFor(r.address);
    if (!ip) return;
    // Misma regla para el A y para el servicio: consulta simple -> directo; mDNS con bit unicast -> directo; si no, multicast.
    const reply = (mk: (id?: number, question?: boolean, ttl?: number) => Buffer, qq: { unicast: boolean }) => {
      if (r.port !== PORT) send(mk(id, true, 10), ip, r.address, r.port);
      else if (qq.unicast) send(mk(), ip, r.address, r.port);
      else send(mk(), ip);
    };
    if (q) reply((i, qn, t) => answer(host, ip, i, qn, t), q);
    if (qs2 && sv) reply((i, qn, t) => serviceAnswer(sv, host, ip, i, qn, t), qs2);
  });
  sock.on('error', e => { log('mdns', 'sin nombre fijo en la red:', e.message); try { sock.close(); } catch { /* nada */ } closed = true; });
  let timer: ReturnType<typeof setInterval> | undefined;
  sock.bind(PORT, () => {
    if (closed) return;
    try { sock.setMulticastTTL(255); sock.setMulticastLoopback(true); } catch { /* nada */ }
    join();
    // El router puede cambiar el IP en cualquier momento: se revisa cada 5 s y se vuelve a avisar.
    timer = setInterval(join, 5000);
    log('mdns', 'nombre fijo en la red:', host);
  });
  return {
    host: () => (closed ? '' : host),
    setName(n) { const h = `${cleanName(n)}.local`; if (h !== host) { host = h; if (!closed) announce(); } },
    close() { closed = true; if (timer) clearInterval(timer); try { sock.close(); } catch { /* nada */ } },
  };
}
