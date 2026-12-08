// Descarga Biblias de distribución libre de ebible.org y las convierte a resources/bibles/<id>.json.
// Solo versiones de dominio público o con licencia que permite redistribuir (columna "Redistributable" de ebible).
// Las versiones con derechos (NVI, ARA, NTLH, RVR1960, NIV…) NO se incluyen: se importan solo si la iglesia tiene el archivo y la licencia.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { VPL_CODES } from '../src/shared/bible/vplCodes';

type V = { ebible: string; id: string; abbr: string; name: string; lang: 'pt' | 'es' | 'en' | 'uk'; license?: string };
const VERSIONS: V[] = [
  // Português
  { ebible: 'porbr2018', id: 'blivre', abbr: 'BLIVRE', name: 'Bíblia Livre', lang: 'pt', license: 'Bíblia Livre (BLIVRE) © Diego Santos, Mario Sérgio e Marco Teles, 2018. Licença CC BY 4.0 Brasil.' },
  { ebible: 'porbrbsl', id: 'bpm', abbr: 'BPM', name: 'Bíblia Portuguesa Mundial', lang: 'pt', license: 'Domínio público.' },
  { ebible: 'poronbv', id: 'nbv-pt', abbr: 'NBV', name: 'Nova Bíblia Viva (Biblica Open)', lang: 'pt', license: "Biblica® Open Nova Bíblia Viva © 2007, 2010 Biblica, Inc. Licença CC BY-SA 4.0. Usado com permissão." },
  // Español
  { ebible: 'spaRV1909', id: 'rv1909', abbr: 'RV1909', name: 'Reina-Valera 1909', lang: 'es', license: 'Dominio público.' },
  { ebible: 'spaonbv', id: 'nbv-es', abbr: 'NBV', name: 'Nueva Biblia Viva (Biblica Open)', lang: 'es', license: "Biblica® Open Nueva Biblia Viva © 2008 Biblica, Inc. Licencia CC BY-SA 4.0. Usado con permiso." },
  { ebible: 'spapddpt', id: 'pdt', abbr: 'PDT', name: 'Palabra de Dios para ti', lang: 'es', license: "Palabra de Dios para ti © 2020 Asociación Bíblica Latinoamericana. Licencia CC BY 4.0." },
  { ebible: 'spavbl', id: 'vbl', abbr: 'VBL', name: 'Versión Biblia Libre', lang: 'es', license: "Versión Biblia Libre © 2018-2020 Jonathan Gallagher y Shelly Barrios de Avila. Licencia CC BY-SA 4.0." },
  { ebible: 'spabes', id: 'bes', abbr: 'BES', name: 'La Biblia en Español Sencillo', lang: 'es', license: "Dominio público." },
  { ebible: 'spablm', id: 'blm', abbr: 'BLM', name: 'Santa Biblia libre para el mundo', lang: 'es', license: "Dominio público." },
  // English
  { ebible: 'eng-kjv2006', id: 'kjv', abbr: 'KJV', name: 'King James Version', lang: 'en', license: "Public domain." },
  { ebible: 'engwebp', id: 'web', abbr: 'WEB', name: 'World English Bible', lang: 'en', license: "Public domain." },
  { ebible: 'engbsb', id: 'bsb', abbr: 'BSB', name: 'Berean Standard Bible', lang: 'en', license: "Public domain." },
  { ebible: 'eng-asv', id: 'asv', abbr: 'ASV', name: 'American Standard Version (1901)', lang: 'en', license: "Public domain." },
  // Українська
  { ebible: 'ukr1871', id: 'ukr1871', abbr: 'UKR1871', name: 'Біблія в пер. П. Куліша', lang: 'uk', license: "Public domain." },
];

/** Línea de licencia: el copyright de ebible + la licencia Creative Commons si la página "about" la nombra. */
function licenseFrom(about: string, fallback: string): string {
  const text = about.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
  const copy = text.match(/(copyright ©[^.]{3,140}\.|public domain)/i)?.[0] ?? fallback;
  const cc = text.match(/Creative Commons[^.]{0,120}/i)?.[0];
  return [copy.trim(), cc?.trim()].filter(Boolean).join(' · ');
}

const out = join(import.meta.dirname, '..', 'resources', 'bibles');
mkdirSync(out, { recursive: true });
const only = process.argv.slice(2);
for (const v of VERSIONS) {
  if (only.length && !only.includes(v.id)) continue;
  if (!only.length && existsSync(join(out, `${v.id}.json`))) { console.log(v.id, 'ya existe'); continue; }
  const dir = mkdtempSync(join(tmpdir(), 'bible-'));
  const zip = join(dir, 'b.zip');
  execFileSync('curl', ['-sfL', `https://ebible.org/Scriptures/${v.ebible}_vpl.zip`, '-o', zip]);
  execFileSync('unzip', ['-oq', zip, '-d', dir]);
  const books: string[][][] = VPL_CODES.map(() => []);
  for (const line of readFileSync(join(dir, `${v.ebible}_vpl.txt`), 'utf8').split('\n')) {
    const m = line.match(/^(\w{3}) (\d+):(\d+) (.*)$/);
    if (!m) continue;
    const b = VPL_CODES.indexOf(m[1]);
    if (b < 0) continue; // deuterocanónicos fuera
    (books[b][+m[2] - 1] ??= [])[+m[3] - 1] = m[4].replace(/[¶[\]*]/g, '').replace(/`/g, "'").replace(/\s+/g, ' ').replace(/ ([,.;:!?])/g, '$1').trim();
  }
  for (const b of books) for (let c = 0; c < b.length; c++) { b[c] ??= []; for (let i = 0; i < b[c].length; i++) b[c][i] ??= ''; }
  const aboutFile = join(dir, `${v.ebible}_about.htm`);
  const license = v.license ?? licenseFrom(existsSync(aboutFile) ? readFileSync(aboutFile, 'utf8') : '', 'Ver ebible.org');
  const { ebible, ...meta } = v;
  writeFileSync(join(out, `${v.id}.json`), JSON.stringify({ ...meta, license, source: `ebible.org/${ebible}`, books }));
  console.log(v.id, books.filter(b => b.length).length, 'libros ·', license.slice(0, 90));
}
