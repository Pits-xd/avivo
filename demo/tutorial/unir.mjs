// Une los capítulos renderizados (demo/tutorial/final/NN.mp4) en un solo video, con subtítulos y capítulos.
// Uso: node demo/tutorial/unir.mjs
// Sale: final/tutorial-avivo.mp4 · final/tutorial-avivo.pt.srt (y .es.srt si existe final/es.json) · final/capitulos.txt (para YouTube)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

const ROOT = resolve('demo/tutorial');
const FIN = join(ROOT, 'final');
const NOMES = {
  '01': 'Abertura', '02': 'Instalar e configurar', '03': 'A tela do operador', '04': 'Músicas e banco de letras', '05': 'Editor de músicas',
  '06': 'Projetar', '07': 'Bíblia', '08': 'Voz', '09': 'Temas', '10': 'Estilos animados da letra', '11': 'Estúdio de fundos',
  '12': 'Mídias', '13': 'O culto', '14': 'Rótulos', '15': 'Telão e palco', '16': 'Links e conexões', '17': 'NDI',
  '18': 'OBS e Avivo Connect', '19': 'Sala: o celular como controle', '20': 'Cópia de segurança e atualizações', '21': 'Encerramento',
};
const ids = Object.keys(NOMES).filter(id => existsSync(join(FIN, `${id}.mp4`))).sort(); // "10".."21" son claves enteras: JS las pone antes de "01"
const dur = f => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
const ts = (s, sep = ',') => { const ms = Math.round(s * 1000); const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, ss = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}${sep}${String(ms % 1000).padStart(3, '0')}`; };

// Frases de la voz con su tiempo, cortadas en bloques de subtítulo (máx. ~80 letras).
function frases(id) {
  const j = JSON.parse(readFileSync(join(ROOT, 'voz', `${id}.json`), 'utf8').replace(/^﻿/, ''));
  const a = j.alignment; const words = []; let w = '', t0 = 0, t1 = 0;
  a.characters.forEach((c, i) => {
    if (/\s/.test(c)) { if (w) words.push({ w, t0, t1 }); w = ''; }
    else { if (!w) t0 = a.character_start_times_seconds[i]; w += c; t1 = a.character_end_times_seconds[i]; }
  });
  if (w) words.push({ w, t0, t1 });
  const out = []; let cur = [];
  const flush = () => { if (cur.length) out.push({ t0: cur[0].t0, t1: cur.at(-1).t1, text: cur.map(x => x.w).join(' ') }); cur = []; };
  for (const x of words.filter(x => !/^\[.*\]$/.test(x.w))) {
    cur.push(x); const len = cur.map(y => y.w).join(' ').length;
    if (/[.!?]$/.test(x.w) || (/[,:;]$/.test(x.w) && len > 45) || len > 78) flush();
  }
  flush();
  return out;
}

let off = 0; const srt = []; const caps = []; const lista = [];
for (const id of ids) {
  const f = join(FIN, `${id}.mp4`); const d = dur(f);
  const vStart = id === '01' ? 4.8 : 1.6;
  caps.push(`${ts(off, '').slice(3, 8).replace(/^00:/, '0:')} ${Number(id)}. ${NOMES[id]}`);
  for (const p of frases(id)) srt.push({ t0: off + vStart + p.t0, t1: off + vStart + p.t1 + 0.25, text: p.text, id });
  lista.push(`file '${f.replace(/\\/g, '/')}'`);
  off += d;
}
writeFileSync(join(FIN, 'lista.txt'), lista.join('\n'));
const toSrt = items => items.map((s, i) => `${i + 1}\n${ts(s.t0)} --> ${ts(Math.min(s.t1, items[i + 1]?.t0 ?? s.t1))}\n${s.text}\n`).join('\n');
writeFileSync(join(FIN, 'tutorial-avivo.pt.srt'), toSrt(srt));
// Español: final/es.json = { "texto pt exacto": "traducción" } (si falta una frase, queda en pt).
if (existsSync(join(FIN, 'es.json'))) {
  const es = JSON.parse(readFileSync(join(FIN, 'es.json'), 'utf8'));
  writeFileSync(join(FIN, 'tutorial-avivo.es.srt'), toSrt(srt.map(s => ({ ...s, text: es[s.text] ?? s.text }))));
}
writeFileSync(join(FIN, 'frases-pt.json'), JSON.stringify([...new Set(srt.map(s => s.text))], null, 1));
writeFileSync(join(FIN, 'capitulos.txt'), caps.map(c => c.replace(/^(\d):/, '$1:')).join('\n'));
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(FIN, 'lista.txt'), '-c', 'copy', join(FIN, 'tutorial-avivo.mp4')]);
console.log(`listo: ${ids.length} capítulos · ${Math.floor(off / 60)}:${String(Math.round(off % 60)).padStart(2, '0')} · ${srt.length} subtítulos`);
