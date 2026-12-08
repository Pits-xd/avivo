/// <reference types="vite/client" />

// Los inyecta Vite (vite.release.ts) a partir de release.json.
declare const __APP_VERSION__: string;
declare const __BUILD_TIME__: string;
declare const __RELEASE_NOTES__: { version: string; date: string; items: string[] }[];
