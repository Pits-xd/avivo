// Datos de prueba para el video (solo el servidor de prueba :3100): banco unificado y sin las entradas que no son canciones.
// Uso: node --import tsx demo/tutorial/preparar-datos.ts <ruta a banco.json del servidor de prueba>
import { readFileSync, writeFileSync } from 'node:fs';
import { cleanBankSong } from '../../src/shared/bank';
import { BANK_REMOVE } from '../../src/shared/bankCleanup';

const file = process.argv[2];
const bank = JSON.parse(readFileSync(file, 'utf8'));
const gone = new Set(BANK_REMOVE.map(x => x.id));
const before = bank.songs.length;
bank.songs = bank.songs.filter((s: { id: string }) => !gone.has(s.id)).map(cleanBankSong);
writeFileSync(file, JSON.stringify(bank));
console.log(`banco de prueba: ${before} -> ${bank.songs.length} letras, formato unificado`);
