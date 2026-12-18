import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server/server';
import { chatAdd, cleanChatText, phoneChatName } from '../src/shared/chat';

const closers: (() => unknown)[] = [];
afterEach(async () => { while (closers.length) await closers.pop()!(); });
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
async function until(f: () => boolean, ms = 3000) {
  const t = Date.now();
  while (!f()) { if (Date.now() - t > ms) throw new Error('timeout'); await wait(10); }
}

function client(port: number, q: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?${q}`);
  const msgs: any[] = [];
  let closed = 0;
  ws.on('message', d => msgs.push(JSON.parse(String(d))));
  ws.on('close', code => { closed = code || 1; });
  closers.push(() => ws.close());
  return { ws, msgs, closed: () => closed, open: () => new Promise<void>(ok => ws.once('open', () => ok())), say: (text: string, name?: string) => ws.send(JSON.stringify({ type: 'chat.send', text, name })) };
}

describe('chat del culto', () => {
  it('texto limpio y día nuevo vacío', () => {
    expect(cleanChatText('  hola\u0007 ')).toBe('hola');
    expect(cleanChatText('x'.repeat(500)).length).toBe(300);
    const d = chatAdd(null, '2026-12-09', { id: 'a', at: 1, from: 'A', role: 'phone', text: 'oi' });
    expect(chatAdd(d, '2026-12-10', { id: 'b', at: 2, from: 'B', role: 'op', text: 'x' }).msgs.map(m => m.id)).toEqual(['b']);
  });

  it('celular, operador y OBS conversan; el historial llega al conectar; PIN só chat no controla', async () => {
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-chat-')), port: 0 });
    closers.push(() => srv.close());
    const info = await (await fetch(`http://127.0.0.1:${srv.port}/api/info`)).json();
    expect(info.chatPin).toMatch(/^\d{4}$/);
    expect(info.chatPin).not.toBe(info.pin);

    const op = client(srv.port, 'role=operador');
    const phone = client(srv.port, `role=sala&pin=${info.pin}`);
    const obs = client(srv.port, 'role=obsplugin');
    await Promise.all([op.open(), phone.open(), obs.open()]);
    await until(() => [op, phone, obs].every(c => c.msgs.some(m => m.type === 'chat.history')));

    phone.say('Próxima música', 'Pr. João');
    await until(() => [op, phone, obs].every(c => c.msgs.some(m => m.type === 'chat.msg')));
    expect(op.msgs.find(m => m.type === 'chat.msg').msg).toMatchObject({ from: 'Pr. João', role: 'phone', text: 'Próxima música' });
    await wait(320);
    op.say('Já vai', 'Hacker');
    await until(() => phone.msgs.filter(m => m.type === 'chat.msg').length === 2);
    expect(phone.msgs.filter(m => m.type === 'chat.msg')[1].msg).toMatchObject({ from: 'Operador', role: 'op' });

    // Con el PIN só chat: modo chat, recibe el historial, puede escribir, y sus pedidos de control se ignoran.
    const onlyChat = client(srv.port, `role=sala&pin=${info.chatPin}`);
    await onlyChat.open();
    await until(() => onlyChat.msgs.some(m => m.type === 'chat.history'));
    expect(onlyChat.msgs.find(m => m.type === 'mode')).toEqual({ type: 'mode', chatOnly: true });
    expect(onlyChat.msgs.find(m => m.type === 'chat.history').msgs).toHaveLength(2);
    expect(onlyChat.msgs.some(m => m.type === 'state')).toBe(false);
    onlyChat.ws.send(JSON.stringify({ type: 'req', req: { t: 'cmd', cmd: { t: 'mode', mode: 'black' } } }));
    onlyChat.say('Sou do louvor', 'Louvor');
    await until(() => op.msgs.filter(m => m.type === 'chat.msg').length === 3);
    expect(srv.getState().mode).toBe('normal');

    // El PIN só chat no abre el control remoto completo.
    const remoto = client(srv.port, `role=remoto&pin=${info.chatPin}`);
    await until(() => remoto.closed() !== 0);
  });

  it('vacíos no pasan; ráfagas de hasta 5 sí; lo que sobra vuelve con su cid', async () => {
    const srv = await createServer({ root: mkdtempSync(join(tmpdir(), 'avivo-chat-')), port: 0 });
    closers.push(() => srv.close());
    const op = client(srv.port, 'role=operador');
    await op.open();
    op.say('   ');
    for (let i = 1; i <= 7; i++) op.ws.send(JSON.stringify({ type: 'chat.send', text: 'm' + i, cid: 'c' + i }));
    op.ws.send(JSON.stringify({ type: 'chat.send', text: { a: 1 } }));
    await wait(200);
    const got = op.msgs.filter(m => m.type === 'chat.msg').map(m => m.msg);
    expect(got.map(m => m.text)).toEqual(['m1', 'm2', 'm3', 'm4', 'm5']);
    expect(got[0].cid).toBe('c1');
    expect(op.msgs.filter(m => m.type === 'chat.error')).toEqual([{ type: 'chat.error', reason: 'rate', cid: 'c6' }, { type: 'chat.error', reason: 'rate', cid: 'c7' }]);
  });

  it('un celular no puede firmar como Operador', () => {
    expect(phoneChatName('Operador')).toBe('Celular');
    expect(phoneChatName(' obs ')).toBe('Celular');
    expect(phoneChatName('x'.repeat(40))).toHaveLength(30);
    expect(phoneChatName({ a: 1 })).toBe('Celular');
  });
});
