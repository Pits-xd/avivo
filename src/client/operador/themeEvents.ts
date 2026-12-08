// Abrir el editor de temas desde cualquier parte sin cargar el editor (se carga aparte, al abrirlo).
export const openThemeEditor = (id?: string) => window.dispatchEvent(new CustomEvent('avivo:open-themes', { detail: typeof id === 'string' ? { id } : {} }));
export const openNewTheme = () => window.dispatchEvent(new CustomEvent('avivo:open-themes', { detail: { create: true } }));
