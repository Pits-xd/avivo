# Stream Deck / Companion (API HTTP)

Cada botón llama una URL: `GET` o `POST http://127.0.0.1:3000/api/v1/<acción>`.
En la misma PC no pide PIN. Desde otra máquina: `http://<ip>:3000/api/v1/<acción>?pin=1234` (o cabecera `x-avivo-pin`).

La lista completa, con botones Copiar y Probar, está en Avivo → Herramientas → **Stream Deck / Companion…**
(código: `src/shared/httpApi.ts`, rutas en `src/server/server.ts`).

- Resueltas por el servidor: `next`, `prev`, `slide/<n>`, `black`, `clear`, `logo`, `show`, `end`, `message?text=&secs=`, `message/off`,
  `countdown?min=` / `countdown?at=HH:MM` / `countdown/off` (usa el diseño guardado), `lowerthird/<n>` / `lowerthird?line1=&line2=` / `lowerthird/off`, `media/play|pause|toggle|stop`.
- Pasan al Operador abierto (como el control remoto): `item/<n>`, `verse?ref=`, `song?q=`, `text?text=`, `theme?id=`, `background?id=`, `announcements/start|stop`.
  Si el Operador no está abierto responden 503.
- `GET /api/v1/state`: título, diapositiva, total, texto, siguiente, modo, cuenta, rótulo, lista del culto (para el feedback de Companion).

Companion: módulo **Generic: HTTP Requests**, acción GET/POST, pegar la URL.
App de Elgato: plugin **API Ninja** o **Web Requests**.
