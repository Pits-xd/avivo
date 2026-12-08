// Chrome sin ventana controlado por CDP para grabar Avivo de prueba (:3100) en 1920×1080.
// Graba con Page.startScreencast (cada cuadro con su hora) y arma un MP4 a 30 fps con ffmpeg.
// Puntero falso dibujado dentro de la página (en headless no hay puntero), que se desliza antes de cada clic.
import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import WebSocket from 'ws';

export const BASE = 'http://localhost:3100';
export const sleep = ms => new Promise(r => setTimeout(r, ms));
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

export async function open({ port = 9334, w = 1920, h = 1080 } = {}) {
  const prof = join(tmpdir(), `avivo-cdp-${port}-${Date.now()}`);
  rmSync(prof, { recursive: true, force: true });
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--window-size=${w},${h}`, '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required', '--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist', '--lang=pt-BR', 'about:blank'], { stdio: 'ignore' });
  let t;
  for (let i = 0; i < 60 && !t; i++) {
    try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'); } catch { /* aún no */ }
    if (!t) await sleep(250);
  }
  if (!t) throw new Error('chrome no respondió');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise(r => ws.on('open', r));
  let seq = 0; const waits = new Map(); const listeners = [];
  ws.on('message', m => {
    const d = JSON.parse(String(m));
    if (d.id && waits.has(d.id)) { waits.get(d.id)(d); waits.delete(d.id); }
    else if (d.method) listeners.forEach(f => f(d));
  });
  const cdp = (method, params = {}) => new Promise(res => { const id = ++seq; waits.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
  await cdp('Page.enable'); await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });

  const js = async code => {
    const r = await cdp('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'js');
    return r.result?.result?.value;
  };
  const CURSOR = `if(!document.getElementById('__cur')){const c=document.createElement('div');c.id='__cur';c.style.cssText='position:fixed;left:0;top:0;width:28px;height:28px;z-index:2147483647;pointer-events:none;transition:transform .55s cubic-bezier(.3,.7,.2,1);transform:translate(960px,600px)';c.innerHTML='<svg width="28" height="28" viewBox="0 0 28 28"><path d="M4 2l18 11-8 2 5 9-4 2-5-9-6 5z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';document.documentElement.appendChild(c)}`;
  const page = {
    cdp, js,
    async go(path, wait = 3500) { await cdp('Page.navigate', { url: BASE + path }); await sleep(wait); await js(CURSOR); },
    async shot(file) { const r = await cdp('Page.captureScreenshot', { format: 'png' }); writeFileSync(file, Buffer.from(r.result.data, 'base64')); },
    /** Caja de un elemento (para los recuadros del montaje). */
    async rect(sel) { return js(`const S=${JSON.stringify(sel)}; const e=S.startsWith('text=')?[...document.querySelectorAll('button,a,li,label,div,span')].filter(x=>x.offsetParent&&x.textContent.trim()===S.slice(5)).pop():document.querySelector(S); if(!e) return null; const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}`); },
    async moveTo(sel, ms = 650) {
      const r = await page.rect(sel); if (!r) throw new Error('no está: ' + sel);
      const x = r.x + Math.min(r.w / 2, 60), y = r.y + r.h / 2;
      await js(`${CURSOR}; document.getElementById('__cur').style.transform='translate(${x - 4}px,${y - 2}px)'`);
      await sleep(ms);
      return { x, y };
    },
    async click(sel, { double = false } = {}) {
      const { x, y } = await page.moveTo(sel);
      for (const n of double ? [1, 2] : [1]) {
        await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: n });
        await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: n });
      }
      await sleep(250);
    },
    async type(text, cps = 9) { for (const ch of text) { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', text: ch, key: ch, unmodifiedText: ch }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: ch }); await sleep(1000 / cps); } },
    async key(key, code = key, keyCode = 0) {
      await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: keyCode });
      await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
    },
    /** Tecla con modificadores: combo('=', { ctrl: true }). */
    async combo(key, { ctrl = false, shift = false, alt = false } = {}, code = key, keyCode = 0) {
      const modifiers = (alt ? 1 : 0) | (ctrl ? 2 : 0) | (shift ? 8 : 0);
      await cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode: keyCode, modifiers });
      await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, modifiers });
    },
    /** Arrastra con el ratón de un elemento a otro (o a {x,y}), con el cursor visible. */
    async drag(fromSel, to, ms = 900) {
      const a = await page.moveTo(fromSel, 450);
      const b = typeof to === 'string' ? await page.rect(to).then(r => r && { x: r.x + Math.min(r.w / 2, 80), y: r.y + Math.min(r.h / 2, 40) }) : to;
      if (!b) throw new Error('no está: ' + to);
      await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', clickCount: 1 });
      const n = Math.max(8, Math.round(ms / 30));
      for (let i = 1; i <= n; i++) {
        const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n;
        await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
        await js(`const c=document.getElementById('__cur'); if(c){c.style.transition='none'; c.style.transform='translate(${x - 4}px,${y - 2}px)'}`);
        await sleep(ms / n);
      }
      await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', clickCount: 1 });
      await js(`const c=document.getElementById('__cur'); if(c) c.style.transition='transform .55s cubic-bezier(.3,.7,.2,1)'`);
      await sleep(250);
    },
    /** Graba lo que pase dentro de fn() y deja un MP4 de 30 fps. */
    async record(file, fn) {
      const dir = file + '.frames'; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
      const frames = [];
      const onFrame = async d => {
        if (d.method !== 'Page.screencastFrame') return;
        const n = frames.length; const f = join(dir, `${String(n).padStart(5, '0')}.jpg`);
        writeFileSync(f, Buffer.from(d.params.data, 'base64')); frames.push({ f, t: d.params.metadata.timestamp });
        cdp('Page.screencastFrameAck', { sessionId: d.params.sessionId });
      };
      listeners.push(onFrame);
      await cdp('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: w, maxHeight: h, everyNthFrame: 1 });
      const t0 = Date.now() / 1000;
      const marks = [];
      await fn({ mark: (name, extra = {}) => marks.push({ name, t: Date.now() / 1000 - t0, ...extra }) });
      await sleep(400);
      await cdp('Page.stopScreencast');
      listeners.splice(listeners.indexOf(onFrame), 1);
      const end = Date.now() / 1000;
      const lines = frames.map((fr, i) => `file '${fr.f.replace(/\\/g, '/')}'\nduration ${((frames[i + 1]?.t ?? end) - fr.t).toFixed(4)}`);
      lines.push(`file '${frames.at(-1).f.replace(/\\/g, '/')}'`);
      writeFileSync(join(dir, 'lista.txt'), lines.join('\n'));
      execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(dir, 'lista.txt'),
        '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-preset', 'fast', file]);
      const start = frames[0].t - t0;
      writeFileSync(file.replace(/\.mp4$/, '.marks.json'), JSON.stringify({ firstFrame: start, marks }, null, 1));
      rmSync(dir, { recursive: true, force: true });
      return { frames: frames.length, marks };
    },
    close() { chrome.kill(); },
  };
  return page;
}
