# Letras sincronizadas

[![CI](https://github.com/AbelLLontop/lyrics-application/actions/workflows/ci.yml/badge.svg)](https://github.com/AbelLLontop/lyrics-application/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)

Sincroniza la letra de una canción con su audio —por versos, por palabras o **sílaba a sílaba**— y
descárgala en **LRC, SRT, VTT o JSON** para reproductores de música, editores de vídeo o generadores
de videoclips.

Todo ocurre en tu navegador: no hay servidor, ni cuentas, ni subidas. Tus archivos nunca salen de tu
equipo.

![Marcando sílaba a sílaba con la vista previa en vivo](docs/screenshots/03-marcar.png)

## Qué hace

- **Marca mientras suena.** Pulsa <kbd>Enter</kbd> justo cuando empieza cada verso, palabra o sílaba.
  Lo resaltado es siempre lo siguiente a marcar; la raya de color sigue a la música.
- **Tres niveles de detalle, un solo trabajo.** Empieza por versos y afina después por palabras o
  sílabas: cambiar de modo nunca borra lo marcado. La separación en sílabas está pensada para el
  español (diptongos, hiatos, «qu», «gue/gui», vocales alargadas como «quiereeee»).
- **Vista previa tipo karaoke en vivo.** El verso que suena se ilumina y cada sílaba se va llenando
  mientras dura.
- **Afinar con la forma de onda.** Abre cualquier verso ampliado sobre su onda, arrastra cada sílaba
  al punto exacto donde empieza y estira su franja para fijar cuánto dura.
- **Pasajes rápidos.** Reproduce a 0,75× o 0,5× sin cambiar el tono; los tiempos se guardan en la
  velocidad real de la canción.
- **Corrige la letra sin perder nada.** Al editar el texto, los versos y palabras que no cambian
  conservan sus marcas. Todo se puede deshacer.
- **Sección Game.** Graba sobre la canción las flechas y <kbd>Espacio</kbd> (toques, mantenidas y varias a
  la vez) para un juego de ritmo, y descárgalas junto con la letra en un `.game.json`.
- **Importa y exporta.** Abre un `.lrc` que ya tengas (también LRC mejorado, con tiempos por palabra
  o sílaba) para seguir desde ahí, y descárgalo en el formato que necesites.

## Capturas

| Pega la letra | Afina con la onda |
| --- | --- |
| ![Pegar la letra con la vista previa a la derecha](docs/screenshots/02-letra.png) | ![Panel para afinar un verso sobre su forma de onda](docs/screenshots/04-afinar.png) |

| Descarga en cuatro formatos | Inicio |
| --- | --- |
| ![Menú de descarga: LRC, SRT, WebVTT y JSON](docs/screenshots/05-descargar.png) | ![Pantalla de inicio](docs/screenshots/01-inicio.png) |

<p align="center">
  <img src="docs/screenshots/06-movil.png" alt="Vista previa en el móvil" width="300">
</p>

## Formatos de salida

| Formato | Para qué | Detalle |
| --- | --- | --- |
| **LRC** `.lrc` | Reproductores de música y apps de letras | LRC mejorado (`<mm:ss.xx>`) si marcaste palabras o sílabas |
| **SRT** `.srt` | Premiere, DaVinci Resolve, CapCut, YouTube | Un subtítulo por verso |
| **WebVTT** `.vtt` | Subtítulos para la web | Con karaoke por palabra y sílaba |
| **JSON** `.json` | Scripts y modelos que generan vídeo | Inicio y fin de cada verso, palabra y sílaba |

### Formato del juego (`.game.json`)

Lo descarga la sección **Game**. Todos los tiempos están en segundos desde el comienzo del audio.

```json
{
  "format": "lyrics-game",
  "version": 1,
  "title": "Título",
  "artist": "Artista",
  "duration": 184.2,
  "keys": ["left", "down", "up", "right", "space"],
  "notes": [
    { "time": 12.35, "key": "left", "type": "tap", "duration": 0 },
    { "time": 13.1, "key": "space", "type": "hold", "duration": 1.42 }
  ],
  "lyrics": [
    { "start": 12.3, "end": 15.8, "text": "Primer verso" },
    { "start": null, "end": null, "text": "Verso sin marcar" }
  ]
}
```

- `notes` va ordenado por `time`. Las teclas pulsadas a la vez son notas con tiempos casi iguales.
- Una pulsación de 0,25 s o más es `hold` y se suelta en `time + duration`; más corta, es `tap`.
- `lyrics` lleva toda la letra. Si marcaste palabras o sílabas, cada verso incluye también `words`.

## Atajos de teclado

| Tecla | Acción |
| --- | --- |
| <kbd>Espacio</kbd> | Reproducir / pausar |
| <kbd>Enter</kbd> | Marcar lo resaltado |
| <kbd>⌫</kbd> | Deshacer |
| <kbd>←</kbd> <kbd>→</kbd> | Retroceder / avanzar 3 s |
| <kbd>←</kbd> <kbd>→</kbd> sobre una marca de la onda | Moverla 0,01 s (con <kbd>Mayús</kbd>, 0,1 s) |

En la sección Game:

| Tecla | Acción |
| --- | --- |
| <kbd>Enter</kbd> | Reproducir y grabar / pausar |
| <kbd>←</kbd> <kbd>↓</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>Espacio</kbd> | Grabar una nota (mantener = nota larga) |
| <kbd>⌫</kbd> | Deshacer |

## Cómo usarla

1. **Sube la canción** (MP3, WAV o M4A). El título y el artista se deducen del nombre del archivo
   (`Artista - Título.mp3`).
2. **Pega la letra**, un verso por línea. Una línea en blanco marca una pausa instrumental; las
   anotaciones entre corchetes (`[Coro]`) se quitan solas. ¿Ya la tienes en `.lrc`? Pulsa
   «Abrir .lrc» o suéltalo encima y sigue desde ahí.
3. **Marca** con <kbd>Enter</kbd> mientras suena. Empieza por versos y, si quieres karaoke, cambia a
   palabras o sílabas. Si un pasaje va muy rápido, baja la velocidad a 0,75× o 0,5×.
4. **Afina** lo que haga falta: clic en una palabra para volver a marcar desde ahí, o el icono de onda
   de un verso para ajustarlo con el ratón. Para corregir la letra, «Editar letra» (conserva las
   marcas); para cambiarla por otra, «Abrir .lrc».
5. **Descarga** en el formato que necesites.

> El trabajo vive en memoria: si recargas la página se pierde (la app avisa antes). Lo que se
> conserva es el archivo que descargas, que puedes volver a cargar para seguir.

## Desarrollo

Requisitos: **Node.js 20.9 o superior** (recomendado 22).

```bash
git clone https://github.com/AbelLLontop/lyrics-application.git
cd lyrics-application
npm install
npm run dev
```

Abre <http://localhost:3000>.

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm start` | Sirve el build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Chequeo de tipos |
| `npm test` | Tests (Vitest) |

Como no hay backend, el build se puede publicar en cualquier hosting que sirva Next.js (Vercel,
Netlify, un contenedor con `npm start`…).

### Stack

- [Next.js 16](https://nextjs.org) (App Router) + React 19 + TypeScript estricto
- [Tailwind CSS v4](https://tailwindcss.com) y primitivas de [shadcn/ui](https://ui.shadcn.com) sobre
  [Base UI](https://base-ui.com), iconos de [Lucide](https://lucide.dev)
- [Vitest](https://vitest.dev) para la lógica pura
- Web Audio API (`decodeAudioData`) para la forma de onda, todo en el navegador

### Estructura

```
src/
  app/              una sola ruta `/`
  components/
    workspace/      la pantalla: lista de marcado, panel de la onda, edición de letra, descarga
    player/         piezas de presentación: reproductor, forma de onda, karaoke
    song/           SongProvider: la canción compartida (audio, letra y marcas)
    ui/             componentes generados por shadcn
  hooks/            audio, atajos de teclado, decodificación
  lib/
    lrc/            parser y serializador LRC, tiempos del karaoke
    editor/         reducer de marcado, sílabas, edición y afinado (puro, con tests)
    game/           notas de la sección Game y su formato (puro, con tests)
    export/         línea de tiempo y formatos SRT/VTT/JSON
    audio/          picos de la forma de onda
docs/screenshots/   capturas de este README
```

La lógica (parseo, marcado, sílabas, exportación) es TypeScript puro en `src/lib`, sin React ni DOM, y
tiene tests al lado de cada archivo. Las convenciones del proyecto están en [`CLAUDE.md`](CLAUDE.md).

## Contribuir

¡Las contribuciones son bienvenidas! Lee [`CONTRIBUTING.md`](CONTRIBUTING.md) antes de abrir un pull
request: los commits siguen [Conventional Commits](https://www.conventionalcommits.org/es/) y la CI
comprueba lint, tipos, tests y build en cada PR. Para reportar un problema de seguridad, mira
[`SECURITY.md`](SECURITY.md).

## Licencia

[MIT](LICENSE)
