import { contextBridge, ipcRenderer } from 'electron';

// Puente mínimo para la interfaz del operador (window.avivo).
contextBridge.exposeInMainWorld('avivo', {
  displays: () => ipcRenderer.invoke('avivo:displays'),
  openOutput: (kind: string, displayId: number | null) => ipcRenderer.invoke('avivo:openOutput', kind, displayId),
  closeOutput: (kind: string) => ipcRenderer.invoke('avivo:closeOutput', kind),
  // Ventana del proyector que aparece y se oculta sola (ver electron/main.ts)
  projectorGet: () => ipcRenderer.invoke('avivo:projectorGet'),
  projectorSetAuto: (auto: boolean) => ipcRenderer.invoke('avivo:projectorSetAuto', auto),
  projectorShow: () => ipcRenderer.invoke('avivo:projectorShow'),
  setLang: (l: string) => ipcRenderer.send('avivo:setLang', l),
  pickHbac: () => ipcRenderer.invoke('avivo:pickHbac'),
  ndiGet: () => ipcRenderer.invoke('avivo:ndiGet'),
  ndiSet: (kind: string, patch: unknown) => ipcRenderer.invoke('avivo:ndiSet', kind, patch),
  ndiStatus: () => ipcRenderer.invoke('avivo:ndiStatus'),
  // Auto-actualización (OTA): ver electron/main.ts
  updateStatus: () => ipcRenderer.invoke('avivo:updateStatus'),
  checkUpdate: () => ipcRenderer.invoke('avivo:checkUpdate'),
  restart: () => ipcRenderer.invoke('avivo:restart'),
  onUpdateProgress: (cb: (p: { done: number; total: number }) => void) => {
    const h = (_e: unknown, p: { done: number; total: number }) => cb(p);
    ipcRenderer.on('avivo:update-progress', h);
    return () => { ipcRenderer.removeListener('avivo:update-progress', h); };
  },
  onUpdateReady: (cb: (i: { build: number; version: string }) => void) => {
    const h = (_e: unknown, i: { build: number; version: string }) => cb(i);
    ipcRenderer.on('avivo:update-ready', h);
    return () => { ipcRenderer.removeListener('avivo:update-ready', h); };
  },
});
