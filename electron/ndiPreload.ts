import { contextBridge, ipcRenderer } from 'electron';

// Ventanas invisibles de NDI: la página manda el sonido de sus videos (PCM float, canales separados) para salir por NDI.
contextBridge.exposeInMainWorld('avivoNdiAudio', (data: ArrayBuffer, sampleRate: number, channels: number, frames: number) => {
  ipcRenderer.send('avivo:ndiAudio', data, sampleRate, channels, frames);
});
