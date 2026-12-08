# Modelos de voz (Lectura por voz)

Los usa el motor Vosk (paquete npm `vosk-browser`) para entender la voz **sin internet**.

| Archivo | Modelo original | Fuente | Licencia |
|---|---|---|---|
| `pt.tar.gz` | vosk-model-small-pt-0.3 | https://alphacephei.com/vosk/models | Apache 2.0 |
| `es.tar.gz` | vosk-model-small-es-0.42 | https://alphacephei.com/vosk/models | Apache 2.0 |

Se reempaquetaron de `.zip` a `.tar.gz` (formato que pide vosk-browser), sin los archivos `._*` de macOS:

```bash
unzip vosk-model-small-pt-0.3.zip -d x && find x -name '._*' -delete
COPYFILE_DISABLE=1 tar -czf pt.tar.gz -C x vosk-model-small-pt-0.3
```

En la versión web, `npm run web` los parte en pedazos de 20 MiB (Cloudflare no acepta archivos de más de 25 MiB). El service worker los vuelve a juntar.
