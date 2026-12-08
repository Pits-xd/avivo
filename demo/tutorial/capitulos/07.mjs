// Capítulo 7 · Bíblia. Ya grabado con grabar-previa.mjs (tomas/07-*); esta ficha solo trae el montaje.
export default {
  id: '07',
  total: 40,
  outputs: ['proyector'],
  meta: {
    boxes: [
      { key: 'v2', t0: 14.8, t1: 19.6, label: 'Duas versões ao mesmo tempo', small: 'ex.: português + espanhol' },
      { key: 'historico', t0: 19.8, t1: 22.3, label: 'Histórico dos últimos versículos' },
      { key: 'buscaBiblia', t0: 22.3, t1: 24.9, label: 'Buscar uma palavra em toda a Bíblia' },
      { key: 'versos', t0: 25.2, t1: 29.8, label: 'Clicou? A lista fica parada', zoom: false },
      { key: 'previa', t0: 30.0, t1: 33.6, label: 'Prévia: só se você quiser' },
    ],
    captions: [
      { t0: 0.8, t1: 3.1, html: 'O jeito mais rápido: <b>digitar a referência</b>' },
      { t0: 12.1, t1: 14.7, html: 'Qualquer livro, abreviado: <kbd>sl 23</kbd> <kbd>1co 13</kbd> <kbd>ap 21</kbd>' },
    ],
    pips: [{ t0: 14.9, t1: 19.6, output: 'telao' }],
    heroes: [
      { kind: 'keys', t0: 3.1, t1: 6.85, label: 'Escreva a referência', keys: ['J', 'O', '3', '1', '6'], enterLabel: 'Enter', times: [4.16, 4.32, 4.56, 4.88, 5.02, 6.14] },
      { kind: 'lift', t0: 6.2, t1: 9.85, rect: { x: 0, y: 837, w: 330, h: 138 }, cx: 1458, cy: 405,
        chips: [{ t: 6.96, label: 'livro', value: 'João' }, { t: 7.84, label: 'capítulo', value: '3' }, { t: 8.8, label: 'versículo', value: '16' }] },
      { kind: 'split', t0: 9.3, t1: 12.0, dot: 9.7, output: 'telao', text: 'Do operador direto pro *telão*' },
      { kind: 'statement', t0: 33.75, t1: 39.9, lines: ['Todas as Bíblias do Avivo são'], big: 'livres', bigT: 35.62,
        badges: [{ t: 36.2, label: 'Domínio público' }, { t: 37.5, label: 'Licença aberta' }, { t: 38.4, label: '14 Bíblias' }] },
    ],
  },
};
