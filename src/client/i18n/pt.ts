// Textos da interface em português (idioma padrão). Mesmas chaves de es.ts.
import type { es } from './es';

export const pt: typeof es = {
  app: { connecting: 'Conectando…', offline: 'Sem conexão com o servidor. Tentando de novo…' },
  tabs: { playlist: 'Culto', songs: 'Músicas', bible: 'Bíblia', media: 'Fundos', tools: 'Mais' },
  top: {
    profile: 'Congregação', newProfile: 'Nova congregação…', exportProfile: 'Exportar perfil', importProfile: 'Importar perfil',
    projector: 'Projetor', stage: 'Palco', obs: 'OBS', remote: 'Celular', pin: 'PIN', openOn: 'Abrir na tela',
    remoteHelp: 'Escaneie com o celular (mesmo Wi-Fi) e digite o PIN.', windowed: 'Janela',
  },
  modes: { black: 'Preto', clear: 'Limpar', logo: 'Logo', normal: 'Tirar' },
  panes: { preview: 'Pré-visualização', live: 'Ao vivo', nothingLive: 'Nada ao vivo', noSelection: 'Escolha uma música, versículo ou fundo' },
  songs: {
    search: 'Buscar música ou letra… (Ctrl+F)', new: 'Nova', import: 'Importar', edit: 'Editar', delete: 'Apagar',
    addToPlaylist: 'Adicionar ao culto', empty: 'Ainda não há músicas. Importe do Holyrics, OpenLP, ProPresenter ou TXT.',
    confirmDelete: (title: string) => `Apagar "${title}"?`, imported: (n: number) => `${n} música(s) importada(s)`,
    duplicates: (n: number) => `${n} música(s) já existem. O que faço?`, replace: 'Substituir', copy: 'Salvar cópia', skip: 'Pular',
    importHelp: 'Holyrics: no Holyrics selecione as músicas → Exportar → TXT ou JSON. Também OpenLP (.xml), ProPresenter 6 (.pro6) e .txt.',
  },
  editor: {
    title: 'Título', author: 'Artista', key: 'Tom', lyrics: 'Letra', save: 'Salvar', cancel: 'Cancelar',
    help: 'Separe as partes com uma linha em branco. Ponha a etiqueta em cima: [Refrão], [Ponte], [Pré-refrão], [Final]. Acordes na linha: [G]Santo. Se repetir um refrão igual, ele é salvo uma vez e repetido na ordem.',
    newTitle: 'Nova música', editTitle: 'Editar música',
  },
  playlist: {
    today: 'Culto de hoje', empty: 'Arraste ou adicione músicas, versículos e avisos aqui.', remove: 'Tirar', new: 'Novo culto',
    text: 'Texto livre', addText: 'Adicionar texto', textPrompt: 'Texto para projetar (linha em branco = novo slide):',
  },
  bible: {
    search: 'Ex.: jo 3 16 · sl 23 · ?amor (buscar palavra)', version: 'Versão', second: '+ Segunda versão', none: 'Nenhuma',
    books: 'Livros', chapters: 'Capítulos', verses: 'Versículos', history: 'Histórico', notFound: 'Não encontrei essa referência',
    import: 'Importar Bíblia (Zefania / OpenSong XML)', addToPlaylist: 'Adicionar ao culto', results: (n: number) => `${n} resultado(s)`,
    ot: 'Antigo Testamento', nt: 'Novo Testamento',
  },
  media: {
    upload: 'Enviar imagem ou vídeo', hbac: 'Importar fundos do Holyrics (.hbac)', generated: 'Fundos gerados', files: 'Meus fundos',
    none: 'Sem fundo', color: 'Cor', apply: 'Usar', hbacDone: (i: number, v: number) => `${i} imagens e ${v} vídeos importados`,
    savePreset: 'Salvar preset', presets: 'Presets',
  },
  timer: { title: 'Cronômetro', start: 'Iniciar', pause: 'Pausar', reset: 'Reiniciar', down: 'Regressivo', up: 'Progressivo', minutes: 'min' },
  message: { title: 'Mensagem na tela', placeholder: 'Ex.: Procura-se o responsável pelo menino Joãozinho', show: 'Mostrar', hide: 'Tirar', seconds: 'seg (0 = até tirar)', saved: 'Salvos' },
  stageNote: { title: 'Nota para o palco', placeholder: 'Mensagem para músicos / pregador' },
  announcements: { title: 'Avisos', start: 'Iniciar loop', stop: 'Parar', interval: 'seg por aviso', add: 'Adicionar aviso', textPh: 'Texto do aviso', empty: 'Ainda sem avisos.' },
  macros: { title: 'Macros', new: 'Nova macro', run: 'Executar', name: 'Nome', hotkey: 'Atalho', midi: 'MIDI', learn: 'Aprender', learning: 'Toque uma nota…', addStep: 'Adicionar passo', wait: 'Esperar (ms)', delete: 'Apagar' },
  midi: { title: 'MIDI', none: 'Sem dispositivos MIDI', unsupported: 'Este navegador não suporta MIDI', devices: 'Dispositivos', actions: 'Ações diretas' },
  remote: { pinTitle: 'Controle remoto', pinHelp: 'Digite o PIN que aparece no computador do culto', enter: 'Entrar', wrongPin: 'PIN incorreto', playlist: 'Culto' },
  stage: { next: 'Próximo', end: 'Fim' },
  settings: { title: 'Ajustes', maxLines: 'Linhas por slide', clickToLive: 'Um clique manda ao vivo', font: 'Letra', uppercase: 'Maiúsculas' },
};
