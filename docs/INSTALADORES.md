# Instaladores de Avivo (con NDI)

Avivo de escritorio trae **salidas NDI**: Proyector, Escenario y Texto con alfa (Ventanas → Salidas NDI). El SDK de NDI va **dentro** del instalador, así que no hay que instalar nada aparte.

NDI es un módulo nativo y se compila en el sistema donde se arma el instalador:

| Sistema | Dónde se arma | Comando |
|---|---|---|
| Mac (Apple M1/M2/M3…) | En una Mac | `npm ci && npm run build && npx electron-builder --mac --arm64` |
| Windows 10/11 (64 bits) | En un PC con Windows (con Node 22 y "Desktop development with C++" de Visual Studio Build Tools) | `npm ci && npm run build && npx electron-builder --win --x64` |

También se pueden armar los dos solos con GitHub Actions (`.github/workflows/instaladores.yml`): subir el repositorio a GitHub y, en **Actions → Instaladores → Run workflow**, descargar los archivos al terminar.

Para comprobar NDI después de instalar: prender **Ventanas → Salidas NDI → Proyector** y abrir **NDI Video Monitor** (de las herramientas gratuitas de NDI) o una fuente NDI en OBS: tiene que aparecer *"NOMBRE-DEL-PC (Avivo Proyector)"*.

La primera vez, macOS pide permiso de **red local** y Windows puede pedir permiso en el **firewall**: hay que aceptarlo para que otras computadoras vean las fuentes NDI.

NDI® es una marca registrada de Vizrt NDI AB. El SDK de NDI se usa según su licencia (https://ndi.video).
