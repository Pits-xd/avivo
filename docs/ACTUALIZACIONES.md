# Actualizaciones automáticas (OTA) de la app de escritorio

La app de escritorio se actualiza sola, igual que VS Multitracks: **no hace falta reinstalar** para cada cambio.

## Cómo funciona

- Una "build" OTA = la interfaz (`client/`) + un servidor autocontenido (`server/start.mjs`, con todas las dependencias JS dentro) + `ota.json`.
- `ota.json` lista cada archivo con tamaño y SHA-256, y trae `build` (número), `version` (de `release.json`) y `shell`.
  `ota.json.sig` es su firma **ed25519**. La app solo instala una actualización si la firma verifica con la clave pública que lleva (`electron/ota-public-key.pem`). Ni quien controle el hosting puede meterle código.
- La app busca a los 10 s de abrir y cada 6 h (y a pedido: Herramientas → Actualizaciones → Procurar/Buscar actualizaciones). Baja en segundo plano a `userData/ota/<build>`, verifica cada archivo y avisa "Actualización lista → Reiniciar".
- **Nunca cambia con la app abierta** (no se interrumpe un culto): la build nueva se usa en el próximo arranque. Al arrancar se elige la build OTA más nueva y completa; si no hay (o falla al iniciar), la que viene en el instalador.
- Cualquier fallo (sin internet, URL sin publicar, archivo dañado, firma mala) es silencioso: sigue con lo que funciona; el botón dice "No se pudo verificar".
- `SHELL` (en `electron/ota.ts`) protege contra builds que un shell viejo no puede correr. Súbelo **solo** si cambias `electron/main.ts`/`preload.ts` de forma incompatible; las apps con shell viejo verán "necesita un instalador nuevo" y habrá que reinstalar.
- La actualización **no** cambia: el módulo nativo de NDI, el shell de Electron, ni `resources/` (Biblias, modelos de voz): eso viaja en el instalador.

## Claves

- Pública: `electron/ota-public-key.pem` (en el repo, va dentro del instalador).
- Privada: `C:\Users\camil\.avivo-release\ota-private.pem` (**fuera del repo**, ignorada por `.gitignore`). Guárdala en un respaldo seguro: si se pierde, hay que generar otro par y sacar un instalador nuevo; si se filtra, cualquiera podría firmar actualizaciones.
- Otra ubicación: variable de entorno `AVIVO_OTA_KEY`.

## Publicar una actualización (paso a paso)

1. Cambia el código. Sube `version` y agrega las novedades en `release.json`.
2. `npm test` y `npm run typecheck` deben estar limpios.
3. `npm run build` (arma `dist/client`, `dist/ota-server/start.mjs` y el número de build en `dist/ota-build.json`).
4. `npm run ota` → crea `dist-ota/<build>/` con `client/`, `server/start.mjs`, `ota.json` y `ota.json.sig`. Verifica la firma con la clave pública antes de terminar. **No sube nada.**
5. Sube **todo el contenido** de `dist-ota/<build>/` a la carpeta publicada en `UPDATE_URL` (hoy `https://avivo.igrejadonomedejesus.com/ota`; es un marcador y todavía no existe), manteniendo las subcarpetas. Sube `ota.json` y `ota.json.sig` **al final**, para que nadie vea una lista cuyos archivos aún no están. No borres los archivos de la build anterior hasta que pase un rato (una app puede estar bajándolos).
6. Para comprobar: abre la app → Herramientas → Actualizaciones → Buscar. Debe bajar, decir "Actualización lista", y tras Reiniciar mostrar la versión nueva.

Para sacar un instalador nuevo (cuando cambia el shell, NDI o `resources/`): `npm run build && npx electron-builder --win --x64` como siempre (ver `INSTALADORES.md`). El instalador trae la build del momento y la app ignora cualquier OTA más vieja o igual.

## Notas

- Cambiar `UPDATE_URL`: constante al inicio del bloque OTA de `electron/main.ts`.
- Probar en local sin internet: servir `dist-ota/<build>/` con cualquier servidor estático y poner esa URL en `UPDATE_URL` (la app pide `ota.json`, `ota.json.sig` y cada archivo por su ruta).
- Para volver atrás: publicar de nuevo una build con número **mayor** (el número es la fecha del `npm run build`); las apps nunca bajan a una build de número menor.
- Pruebas: `tests/ota.test.ts` (manifiesto, firma, elección de la build activa, descarga y verificación con un "servidor" simulado). La descarga real desde la URL no está probada.
