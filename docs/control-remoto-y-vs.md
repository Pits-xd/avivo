# Control desde cualquier red + VS Multitracks → Avivo (diseño, 29/11/2026)

## Lo que pidió Camilo
1. Manejar Avivo (también la versión web) **sin estar en la misma red** que la computadora del telão.
2. Que **VS Multitracks controle Avivo** como hoy controla Holyrics (cambiar canción, diapositiva, seguir la pista), aprovechando que tenemos el código de los dos.

## Cómo lo hace hoy VS Multitracks (leído en `~/Documents/Trabalhos Sites/Vs`)
- **Holyrics:** VS no habla con Holyrics en la red local. Su servidor (Cloudflare Worker, `server/src/index.ts` → `/holyrics/:action`) llama a la **API en la nube de Holyrics** (`api.holyrics.com.br/request|send/<acción>`) con la `api_key` y el `token` de la iglesia, que nunca llegan al celular.
  - Lecturas: `SearchSong`, `GetCurrentPresentation`, `GetSlideDescriptions`, `GetTokenInfo`.
  - Envíos (solo líderes): `ShowSong`, `ActionGoToIndex`, `ActionGoToSlideDescription`, `ActionNext`, `ActionPrevious`, `CloseCurrentPresentation`.
- **Control remoto:** salas por código de 6 dígitos (`/remote/:code`, WebSocket, Durable Object `ROOMS`), con un ticket de 60 s y límite de intentos. Un celular (remote) maneja al equipo que toca (host) desde cualquier red.

## Propuesta para Avivo: una "sala" en la nube
```
 Operador / Proyector (Avivo escritorio o web)  ── WebSocket (host) ──┐
 Celular o PC en cualquier red (Avivo remoto)    ── WebSocket (remote) ─┤  Sala (Durable Object)
 VS Multitracks (su servidor)                    ── HTTP acciones ──────┘  en el portal: /area/api/avivo/sala/:código
```
- **Dónde vive:** en el Worker del portal (`~/Documents/Site Igreja/area`). Así usa el **mismo login** de la iglesia y los mismos permisos: solo quien puede abrir Avivo controla.
- **Host:** el Operador abre la sala, que muestra un código de 6 dígitos y un QR, y reenvía al Avivo local los comandos que llegan. Esos comandos son los mismos `Command` de `src/shared/types.ts` (`show`, `next`, `prev`, `goto`, `mode`, `background`, `message`…). También publica un resumen del estado: ítem en vivo, índice y lista de diapositivas.
- **Remoto:** una pantalla de control, la misma idea que `src/client/outputs/Remote.tsx`. Entra con el login del portal más el código. Funciona por internet en la versión web y en la de escritorio.
- **VS Multitracks:** se le agrega un destino "Avivo" al lado de Holyrics, con las **mismas acciones** (ShowSong, ActionNext, ActionGoToIndex, GetCurrentPresentation…). Su servidor llama a `/area/api/avivo/sala/:código/<acción>` y la sala la traduce a `Command`, así que el cambio en VS es chico.
  - Como tenemos los dos códigos, se puede ir más allá de Holyrics: VS manda marcas de tiempo de la pista (cue points) y Avivo cambia la diapositiva justo en el compás, sin que nadie toque nada.
- **Sin internet:** todo lo local sigue igual (escritorio: Wi-Fi + PIN; web: ventanas en la misma PC). La sala es un extra.

## Lo que hace falta (y quién decide)
- Durable Object nuevo en el Worker del portal (`wrangler.toml`), cuidando el plan de Cloudflare. Hay que **publicar** el portal para usarlo por internet: eso es con el sí de Camilo.
- Endpoints en el portal + cliente "sala" en Avivo (host y remoto).
- En VS: el destino "Avivo" en `src/lib/holyrics.ts` / `HolyricsSettings.tsx` y la ruta en su Worker.

## MIDI de cámara (vía Avivo Connect)
El controlador MIDI lo abre Avivo (en Windows un solo programa puede abrirlo), así que la cámara PTZ también se maneja por MIDI desde Avivo: Herramientas › MIDI › **Cámara (Avivo Connect)** tiene 21 acciones (Cámara ↑ ↓ ← →, Zoom + −, Foco cerca/lejos, Foco automático/manual, Cámara anterior/siguiente, Modo precisión, Posición 1–8), cada una con "Aprender" (se guardan en `settings.midiActions["cam.<accion>"]`). Mantener la tecla repite el movimiento cada 400 ms; soltarla (note off o CC 0) manda `ptzStop`; si el controlador se desenchufa, también para. Las acciones van como `obs.cmd` (`ptzMove`, `ptzZoom`, `ptzFocus`, `ptzFocusMode`, `ptzSelect`, `ptzPrecision`, `ptzPreset`) a la cámara activa del plugin (`obs.state.ptz.active`). Sin Avivo Connect con PTZ avanzado (`caps` sin `ptz2`) la sección avisa "Necesita Avivo Connect con PTZ avanzado". Detalles y la lista de la prueba final: README de Avivo Connect, sección "PTZ avanzado".
