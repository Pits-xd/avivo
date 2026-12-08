export interface BookInfo { n: number; pt: string; es: string; en: string; abbr: string[]; chapters: number }

// [pt, es, en, abreviaturas (pt/es/en), capítulos]
const RAW: [string, string, string, string, number][] = [
  ['Gênesis', 'Génesis', 'Genesis', 'gn gen ge', 50],
  ['Êxodo', 'Éxodo', 'Exodus', 'ex exo exod', 40],
  ['Levítico', 'Levítico', 'Leviticus', 'lv lev', 27],
  ['Números', 'Números', 'Numbers', 'nm num nu', 36],
  ['Deuteronômio', 'Deuteronomio', 'Deuteronomy', 'dt deut deu', 34],
  ['Josué', 'Josué', 'Joshua', 'js jos josh', 24],
  ['Juízes', 'Jueces', 'Judges', 'jz jue jdg juizes', 21],
  ['Rute', 'Rut', 'Ruth', 'rt rut', 4],
  ['1 Samuel', '1 Samuel', '1 Samuel', '1sm 1s 1sa 1sam', 31],
  ['2 Samuel', '2 Samuel', '2 Samuel', '2sm 2s 2sa 2sam', 24],
  ['1 Reis', '1 Reyes', '1 Kings', '1rs 1r 1re 1ki 1kgs', 22],
  ['2 Reis', '2 Reyes', '2 Kings', '2rs 2r 2re 2ki 2kgs', 25],
  ['1 Crônicas', '1 Crónicas', '1 Chronicles', '1cr 1cro 1ch 1chr', 29],
  ['2 Crônicas', '2 Crónicas', '2 Chronicles', '2cr 2cro 2ch 2chr', 36],
  ['Esdras', 'Esdras', 'Ezra', 'ed esd ezr', 10],
  ['Neemias', 'Nehemías', 'Nehemiah', 'ne neh', 13],
  ['Ester', 'Ester', 'Esther', 'et est', 10],
  ['Jó', 'Job', 'Job', 'job', 42],
  ['Salmos', 'Salmos', 'Psalms', 'sl sal sa ps psa salmo', 150],
  ['Provérbios', 'Proverbios', 'Proverbs', 'pv pr pro prov', 31],
  ['Eclesiastes', 'Eclesiastés', 'Ecclesiastes', 'ec ecl ecc', 12],
  ['Cantares', 'Cantares', 'Song of Songs', 'ct cnt cant cantico canticos', 8],
  ['Isaías', 'Isaías', 'Isaiah', 'is isa', 66],
  ['Jeremias', 'Jeremías', 'Jeremiah', 'jr jer', 52],
  ['Lamentações', 'Lamentaciones', 'Lamentations', 'lm lam', 5],
  ['Ezequiel', 'Ezequiel', 'Ezekiel', 'ez eze ezq', 48],
  ['Daniel', 'Daniel', 'Daniel', 'dn dan', 12],
  ['Oseias', 'Oseas', 'Hosea', 'os ose', 14],
  ['Joel', 'Joel', 'Joel', 'jl joe', 3],
  ['Amós', 'Amós', 'Amos', 'am amo', 9],
  ['Obadias', 'Abdías', 'Obadiah', 'ob abd oba', 1],
  ['Jonas', 'Jonás', 'Jonah', 'jon', 4],
  ['Miqueias', 'Miqueas', 'Micah', 'mq mi miq mic', 7],
  ['Naum', 'Nahúm', 'Nahum', 'na nah', 3],
  ['Habacuque', 'Habacuc', 'Habakkuk', 'hc hab', 3],
  ['Sofonias', 'Sofonías', 'Zephaniah', 'sf sof zep', 3],
  ['Ageu', 'Hageo', 'Haggai', 'ag hag', 2],
  ['Zacarias', 'Zacarías', 'Zechariah', 'zc zac zec', 14],
  ['Malaquias', 'Malaquías', 'Malachi', 'ml mal', 4],
  ['Mateus', 'Mateo', 'Matthew', 'mt mat', 28],
  ['Marcos', 'Marcos', 'Mark', 'mc mr mar mk', 16],
  ['Lucas', 'Lucas', 'Luke', 'lc luc lk', 24],
  ['João', 'Juan', 'John', 'jo jn joa jua', 21],
  ['Atos', 'Hechos', 'Acts', 'at hch hech act', 28],
  ['Romanos', 'Romanos', 'Romans', 'rm ro rom', 16],
  ['1 Coríntios', '1 Corintios', '1 Corinthians', '1co 1cor', 16],
  ['2 Coríntios', '2 Corintios', '2 Corinthians', '2co 2cor', 13],
  ['Gálatas', 'Gálatas', 'Galatians', 'gl ga gal', 6],
  ['Efésios', 'Efesios', 'Ephesians', 'ef efe eph', 6],
  ['Filipenses', 'Filipenses', 'Philippians', 'fp fil flp php', 4],
  ['Colossenses', 'Colosenses', 'Colossians', 'cl col', 4],
  ['1 Tessalonicenses', '1 Tesalonicenses', '1 Thessalonians', '1ts 1tes 1th', 5],
  ['2 Tessalonicenses', '2 Tesalonicenses', '2 Thessalonians', '2ts 2tes 2th', 3],
  ['1 Timóteo', '1 Timoteo', '1 Timothy', '1tm 1ti 1tim', 6],
  ['2 Timóteo', '2 Timoteo', '2 Timothy', '2tm 2ti 2tim', 4],
  ['Tito', 'Tito', 'Titus', 'tt tit', 3],
  ['Filemom', 'Filemón', 'Philemon', 'fm flm filem phm', 1],
  ['Hebreus', 'Hebreos', 'Hebrews', 'hb he heb', 13],
  ['Tiago', 'Santiago', 'James', 'tg stg tia sant jas jm', 5],
  ['1 Pedro', '1 Pedro', '1 Peter', '1pe 1p 1ped 1pt', 5],
  ['2 Pedro', '2 Pedro', '2 Peter', '2pe 2p 2ped 2pt', 3],
  ['1 João', '1 Juan', '1 John', '1jo 1jn 1joa 1jua', 5],
  ['2 João', '2 Juan', '2 John', '2jo 2jn 2joa 2jua', 1],
  ['3 João', '3 Juan', '3 John', '3jo 3jn 3joa 3jua', 1],
  ['Judas', 'Judas', 'Jude', 'jd jud', 1],
  ['Apocalipse', 'Apocalipsis', 'Revelation', 'ap apo apoc rev re', 22],
];

export const BOOKS: BookInfo[] = RAW.map(([pt, es, en, ab, chapters], i) => ({ n: i + 1, pt, es, en, abbr: ab.split(' '), chapters }));

export const normKey = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

const EXACT = new Map<string, number>();
// Primero abreviaturas (así "jo" = João y no Jó), luego nombres completos.
for (const pass of [(b: BookInfo) => b.abbr, (b: BookInfo) => [b.pt, b.es, b.en]]) {
  for (const b of BOOKS) for (const k of pass(b)) {
    const key = normKey(k);
    if (!EXACT.has(key)) EXACT.set(key, b.n);
  }
}

/** Solo coincidencia exacta con una abreviatura o un nombre (PT/ES/EN), sin acentos. */
export function exactBook(input: string): number | null {
  const key = normKey(input);
  return key ? EXACT.get(key) ?? null : null;
}

/** Busca el libro por abreviatura o nombre (PT/ES/EN), sin acentos; luego por prefijo del nombre. */
export function findBook(input: string): number | null {
  const key = normKey(input);
  if (!key) return null;
  const exact = EXACT.get(key);
  if (exact) return exact;
  if (key.length < 2) return null;
  for (const lang of ['pt', 'es', 'en'] as const) {
    const hit = BOOKS.find(b => normKey(b[lang]).startsWith(key));
    if (hit) return hit.n;
  }
  return null;
}

export function bookName(n: number, lang: string): string {
  const b = BOOKS[n - 1];
  return lang === 'es' ? b.es : lang === 'en' || lang === 'uk' ? b.en : b.pt;
}
