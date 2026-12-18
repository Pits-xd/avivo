// /att/v1/<sala>/…: asistencia para quien cuenta sin el Wi-Fi de la iglesia (src/shared/attRoom.ts).
// La sala es un JSON en R2 (asistencia/<sala>.json). El nombre de la sala es secreto (128 bits, va en el link) y
// además pide el código del día. Avivo entra con su llave (solo se guarda su sha-256).
//   PUT  /att/v1/<sala>/host   Avivo sube código, grupos y cuenta (x-avivo-key)
//   GET  /att/v1/<sala>/host?since=N   Avivo lee avisos y la cuenta (x-avivo-key)
//   POST /att/v1/<sala>/join | state | done,  PUT /att/v1/<sala>/count   el celular (con el código)
import { ROOM_RE, emptyRoom, roomHostGet, roomHostPut, roomPhone } from '../../src/shared/attRoom';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Lee, cambia y guarda con etag: si dos celulares escriben a la vez, el segundo reintenta sobre lo nuevo. */
async function update(bucket, key, fn) {
  for (let i = 0; i < 4; i++) {
    const obj = await bucket.get(key);
    const room = obj ? await obj.json() : null;
    const out = await fn(room);
    if (!out.room) return out;
    const put = await bucket.put(key, JSON.stringify(out.room), obj ? { onlyIf: { etagMatches: obj.etag } } : { onlyIf: { etagDoesNotMatch: '*' } });
    if (put) return out;
  }
  return { status: 409, res: { error: 'ocupado, tente de novo' } };
}

export async function att(req, env, url) {
  const m = url.pathname.match(/^\/att\/v1\/([^/]+)\/(host|join|state|count|done)$/);
  if (!m || !ROOM_RE.test(m[1])) return json({ error: 'não' }, 404);
  if (!env.DESCARGAS) return json({ error: 'sem armazenamento' }, 503);
  const [, id, action] = m;
  const key = `asistencia/${id}.json`;
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > 32_000) return json({ error: 'grande demais' }, 413);
  const body = req.method === 'GET' ? null : await req.json().catch(() => null);

  if (action === 'host') {
    const hk = req.headers.get('x-avivo-key') ?? '';
    if (hk.length < 24) return json({ error: 'não' }, 403);
    const h = await sha(hk);
    if (req.method === 'GET') {
      const obj = await env.DESCARGAS.get(key);
      if (!obj) return json({ error: 'sala' }, 404);
      const room = await obj.json();
      if (room.keyHash !== h) return json({ error: 'não' }, 403);
      return json(roomHostGet(room, Number(url.searchParams.get('since')) || 0));
    }
    if (req.method !== 'PUT') return json({ error: 'método' }, 405);
    const out = await update(env.DESCARGAS, key, room => {
      if (room && room.keyHash !== h) return { status: 403, res: { error: 'não' } };
      const next = roomHostPut(room ?? emptyRoom(h), body);
      return { room: next, status: 200, res: { rev: next.rev, seq: next.seq } };
    });
    return json(out.res, out.status);
  }

  const method = action === 'count' ? 'PUT' : 'POST';
  if (req.method !== method) return json({ error: 'método' }, 405);
  const out = await update(env.DESCARGAS, key, room => (room ? roomPhone(room, action, body, Date.now()) : { status: 404, res: { error: 'sala' } }));
  return json(out.res, out.status);
}
