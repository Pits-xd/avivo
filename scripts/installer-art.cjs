// Arte del instalador de Windows (NSIS): franja lateral (bienvenida y final) y cabecera, en BMP como pide NSIS.
// Se dibuja con HTML en una ventana invisible de Electron y se guarda en build/.
// Uso: npx electron scripts/installer-art.cjs
const { app, BrowserWindow } = require('electron');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');
const mark = readFileSync(join(root, 'public', 'avivo-mark.svg'), 'utf8')
  .replace(/<title>.*?<\/title>/, '')
  .replace('#00338d', '#ffffff').replace('#00338d', '#ffffff')
  .replace(/#2f7fe0/g, '#5aa2ff');
const markDark = readFileSync(join(root, 'public', 'avivo-mark.svg'), 'utf8').replace(/<title>.*?<\/title>/, '');

const font = "font-family: 'Segoe UI Variable Display','Segoe UI',system-ui,sans-serif;";

const sidebar = `<!doctype html><html><body style="margin:0;width:164px;height:314px;overflow:hidden;${font}">
<div style="position:relative;width:164px;height:314px;background:linear-gradient(160deg,#0f2f6b 0%,#0a1f4a 55%,#061430 100%);color:#fff">
  <div style="position:absolute;inset:0;background:radial-gradient(120px 120px at 82px 92px,rgba(90,162,255,.35),transparent 70%)"></div>
  <div style="position:absolute;left:0;right:0;top:0;height:3px;background:linear-gradient(90deg,#5aa2ff,#2f7fe0)"></div>
  <div style="position:absolute;left:47px;top:50px;width:70px;height:70px">${mark.replace('<svg ', '<svg width="70" height="70" ')}</div>
  <div style="position:absolute;left:0;right:0;top:136px;text-align:center;font-size:30px;font-weight:700;letter-spacing:.5px">Avivo</div>
  <div style="position:absolute;left:0;right:0;top:178px;text-align:center;font-size:11px;color:#b9cdf0;letter-spacing:.3px">Projeção para a igreja</div>
  <div style="position:absolute;left:22px;right:22px;top:206px;height:1px;background:rgba(255,255,255,.14)"></div>
  <div style="position:absolute;left:0;right:0;top:216px;text-align:center;font-size:10px;line-height:15px;color:#8fa9d6">Letras · Bíblia · Vídeos<br>Transmissão</div>
  <div style="position:absolute;left:0;right:0;bottom:14px;text-align:center;font-size:9.5px;color:#6f89b8">Igreja do Nome de Jesus</div>
</div></body></html>`;

const header = `<!doctype html><html><body style="margin:0;width:150px;height:57px;overflow:hidden;background:#fff;${font}">
<div style="position:relative;width:150px;height:57px;background:#fff">
  <div style="position:absolute;right:14px;top:12px;width:33px;height:33px">${markDark.replace('<svg ', '<svg width="33" height="33" ')}</div>
  <div style="position:absolute;right:54px;top:15px;font-size:19px;font-weight:700;color:#0a1f4a">Avivo</div>
</div></body></html>`;

/** BGRA de Electron → BMP de 24 bits (de abajo hacia arriba, filas alineadas a 4 bytes). */
function bmp(bgra, w, h) {
  const row = Math.ceil((w * 3) / 4) * 4;
  const size = 54 + row * h;
  const b = Buffer.alloc(size);
  b.write('BM', 0); b.writeUInt32LE(size, 2); b.writeUInt32LE(54, 10);
  b.writeUInt32LE(40, 14); b.writeInt32LE(w, 18); b.writeInt32LE(h, 22); b.writeUInt16LE(1, 26); b.writeUInt16LE(24, 28);
  b.writeUInt32LE(row * h, 34); b.writeInt32LE(2835, 38); b.writeInt32LE(2835, 42);
  for (let y = 0; y < h; y++) {
    const dst = 54 + (h - 1 - y) * row;
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      b[dst + x * 3] = bgra[s]; b[dst + x * 3 + 1] = bgra[s + 1]; b[dst + x * 3 + 2] = bgra[s + 2];
    }
  }
  return b;
}

async function render(html, w, h, out) {
  const win = new BrowserWindow({ show: false, width: w, height: h, useContentSize: true, frame: false, webPreferences: { offscreen: true } });
  const file = join(require('node:os').tmpdir(), `avivo-art-${out}.html`);
  writeFileSync(file, html);
  await win.loadFile(file);
  await new Promise(r => setTimeout(r, 400));
  const img = await win.capturePage({ x: 0, y: 0, width: w, height: h });
  const s = img.getSize();
  const pic = s.width === w && s.height === h ? img : img.resize({ width: w, height: h, quality: 'best' });
  writeFileSync(join(root, 'build', out + '.png'), pic.toPNG());
  writeFileSync(join(root, 'build', out + '.bmp'), bmp(pic.toBitmap(), w, h));
  win.destroy();
  console.log('listo', out, w, h);
}

// Entre una imagen y otra no queda ninguna ventana: que eso no cierre la app.
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  await render(sidebar, 164, 314, 'installerSidebar');
  await render(header, 150, 57, 'installerHeader');
  app.quit();
});
