// Capítulo 4 · Músicas e banco de letras. Ya grabado con grabar-previa.mjs (tomas/04-*); esta ficha solo trae el montaje.
export default {
  id: '04',
  total: 39,
  outputs: ['proyector'],
  meta: {
    title: 'Músicas',
    boxes: [
      { key: 'busca', t0: 11.6, t1: 13.4, label: 'Busca por título ou letra' },
      { key: 'naLetra', t0: 13.5, t1: 16.8, label: 'Buscar também na letra' },
      { key: 'importar', t0: 19.6, t1: 22.2, label: 'Arquivo → Importar músicas…' },
      { key: 'duplicadas', t0: 34.6, t1: 37.6, label: 'Remover duplicadas', small: 'deixa a biblioteca limpa' },
    ],
    captions: [
      { t0: 14.4, t1: 17.2, html: 'A lista responde <b>na hora</b>, mesmo com milhares de músicas' },
    ],
    heroes: [
      { kind: 'statement', t0: 0.9, t1: 9.0, lines: ['Já vem com mais de'], big: '1000 letras', bigT: 2.1,
        badges: [{ t: 4.83, label: 'Título limpo' }, { t: 5.8, label: 'Partes organizadas' }, { t: 7.04, label: 'Coro uma vez só' }] },
      { kind: 'keys', t0: 9.1, t1: 11.5, label: 'É só começar a digitar', keys: ['G', 'R', 'A', 'Ç', 'A'], times: [9.95, 10.15, 10.35, 10.55, 10.75] },
      { kind: 'chips', t0: 22.3, t1: 27.5, title: 'Traga as letras de *outros* programas',
        chips: [{ t: 22.48, label: 'Holyrics (TXT)' }, { t: 24.16, label: 'Holyrics (JSON)' }, { t: 25.44, label: 'OpenLP' }, { t: 26.48, label: 'ProPresenter' }] },
      { kind: 'chips', t0: 27.5, t1: 32.7, title: 'A música já existe? O Avivo *pergunta*',
        chips: [{ t: 30.32, label: 'Salvar como cópia' }, { t: 31.84, label: 'Substituir' }] },
    ],
  },
};
