// Textos de la interfaz en español. pt.ts tiene las mismas claves (typeof es). Se usa con `import { t } from '../i18n'`.
export const es = {
  app: { connecting: 'Conectando…', offline: 'Sin conexión con el servidor. Reintentando…' },
  tabs: { playlist: 'Culto', songs: 'Canciones', bible: 'Biblia', media: 'Fondos', tools: 'Más' },
  top: {
    profile: 'Congregación', newProfile: 'Nueva congregación…', exportProfile: 'Exportar perfil', importProfile: 'Importar perfil',
    projector: 'Proyector', stage: 'Escenario', obs: 'OBS', remote: 'Celular', pin: 'PIN', openOn: 'Abrir en pantalla',
    remoteHelp: 'Escanea con el celular (mismo Wi-Fi) y escribe el PIN.', windowed: 'Ventana',
  },
  modes: { black: 'Negro', clear: 'Limpia', logo: 'Logo', normal: 'Quitar' },
  panes: { preview: 'Vista previa', live: 'En vivo', nothingLive: 'Nada en vivo', noSelection: 'Elige una canción, versículo o fondo' },
  songs: {
    search: 'Buscar canción o letra… (Ctrl+F)', new: 'Nueva', import: 'Importar', edit: 'Editar', delete: 'Borrar',
    addToPlaylist: 'Agregar al culto', empty: 'Todavía no hay canciones. Importa desde Holyrics, OpenLP, ProPresenter o TXT.',
    confirmDelete: (title: string) => `¿Borrar "${title}"?`, imported: (n: number) => `${n} canción(es) importada(s)`,
    duplicates: (n: number) => `${n} canción(es) ya existen. ¿Qué hago?`, replace: 'Reemplazar', copy: 'Guardar copia', skip: 'Omitir',
    importHelp: 'Holyrics: en Holyrics selecciona las canciones → Exportar → TXT o JSON. También OpenLP (.xml), ProPresenter 6 (.pro6) y .txt.',
  },
  editor: {
    title: 'Título', author: 'Artista', key: 'Tono', lyrics: 'Letra', save: 'Guardar', cancel: 'Cancelar',
    help: 'Separa las partes con una línea en blanco. Pon la etiqueta arriba: [Coro], [Puente], [Pre-coro], [Final]. Acordes en línea: [G]Santo. Si repites un coro igual, se guarda una vez y se repite en el orden.',
    newTitle: 'Nueva canción', editTitle: 'Editar canción',
  },
  playlist: {
    today: 'Culto de hoy', empty: 'Arrastra o agrega canciones, versículos y anuncios aquí.', remove: 'Quitar', new: 'Nuevo culto',
    text: 'Texto libre', addText: 'Agregar texto', textPrompt: 'Texto para proyectar (línea en blanco = nueva diapositiva):',
  },
  bible: {
    search: 'Ej: jo 3 16 · sl 23 · ?amor (buscar palabra)', version: 'Versión', second: '+ Segunda versión', none: 'Ninguna',
    books: 'Libros', chapters: 'Capítulos', verses: 'Versículos', history: 'Historial', notFound: 'No encontré esa referencia',
    import: 'Importar Biblia (Zefania / OpenSong XML)', addToPlaylist: 'Agregar al culto', results: (n: number) => `${n} resultado(s)`,
    ot: 'Antiguo Testamento', nt: 'Nuevo Testamento',
  },
  media: {
    upload: 'Subir imagen o video', hbac: 'Importar fondos de Holyrics (.hbac)', generated: 'Fondos generados', files: 'Mis fondos',
    none: 'Sin fondo', color: 'Color', apply: 'Usar', hbacDone: (i: number, v: number) => `${i} imágenes y ${v} videos importados`,
    savePreset: 'Guardar preset', presets: 'Presets',
  },
  timer: { title: 'Temporizador', start: 'Iniciar', pause: 'Pausar', reset: 'Reiniciar', down: 'Regresivo', up: 'Progresivo', minutes: 'min' },
  message: { title: 'Mensaje en pantalla', placeholder: 'Ej: Se busca al responsable del niño Juanito', show: 'Mostrar', hide: 'Quitar', seconds: 'seg (0 = hasta quitar)', saved: 'Guardados' },
  stageNote: { title: 'Nota para escenario', placeholder: 'Mensaje para músicos / predicador' },
  announcements: { title: 'Anuncios', start: 'Iniciar bucle', stop: 'Detener', interval: 'seg por anuncio', add: 'Agregar anuncio', textPh: 'Texto del anuncio', empty: 'Sin anuncios todavía.' },
  macros: { title: 'Macros', new: 'Nueva macro', run: 'Ejecutar', name: 'Nombre', hotkey: 'Atajo', midi: 'MIDI', learn: 'Aprender', learning: 'Toca una nota…', addStep: 'Agregar paso', wait: 'Esperar (ms)', delete: 'Borrar' },
  midi: { title: 'MIDI', none: 'Sin dispositivos MIDI', unsupported: 'Este navegador no soporta MIDI', devices: 'Dispositivos', actions: 'Acciones directas' },
  remote: { pinTitle: 'Control remoto', pinHelp: 'Escribe el PIN que aparece en la compu del culto', enter: 'Entrar', wrongPin: 'PIN incorrecto', playlist: 'Culto' },
  stage: { next: 'Siguiente', end: 'Fin' },
  settings: { title: 'Ajustes', maxLines: 'Líneas por diapositiva', clickToLive: 'Un clic manda al vivo', font: 'Letra', uppercase: 'Mayúsculas' },
};
