@AGENTS.md

# Lyrics Application

App para sincronizar la letra de una canción con su audio y descargarla en LRC, SRT, VTT o JSON
(para otras plataformas o para generar videoclips). Una sola pantalla: preparar → marcar con vista previa
en vivo → descargar.
Todo corre en el navegador: **no hay backend**, ni API routes, ni base de datos. Los archivos
del usuario (mp3, lrc) nunca salen de su máquina.

## Stack

- Next.js 16 (App Router, `cacheComponents` activo) + React 19 + TypeScript estricto
- Tailwind CSS v4 (configuración en `src/app/globals.css`, no hay `tailwind.config`)
- shadcn/ui estilo `base-nova` (primitivas de `@base-ui/react`, no Radix) + iconos `lucide-react`
- Vitest para tests unitarios de la lógica pura (`src/lib`)

## Comandos

- `npm run dev` — servidor de desarrollo
- `npm run build` — build de producción (debe pasar antes de dar una fase por terminada)
- `npm run lint` — ESLint
- `npm test` — Vitest (una pasada); `npm run test:watch` en modo watch
- `npx tsc --noEmit` — chequeo de tipos

## Fases

1. Subir mp3 + lrc y reproducir ✓
2. Sincronización: línea activa + autoscroll ✓
3. Editor tap-to-sync con exportación a `.lrc` ✓
4. Karaoke palabra por palabra con LRC mejorado (`<mm:ss.xx>` por palabra) ✓
5. Pulido visual ✓
6. Pantalla única (marcar a la izquierda, vista previa a la derecha) y exportación LRC/SRT/VTT/JSON ✓

No adelantes trabajo de fases futuras salvo que se pida; sí deja los tipos y nombres preparados
para no tener que renombrar después.

## Estructura

```
src/
  app/                    # una sola ruta `/` (page.tsx delgado que monta SongWorkspace)
  components/
    ui/                   # generado por shadcn: NO editar a mano (regenerar con `npx shadcn add`)
    song/                 # SongProvider: la canción compartida (audio, metadatos, marcas)
    workspace/            # la pantalla: SongWorkspace, LyricsInput, SyncLineList, ExportMenu
    player/               # piezas de presentación: FileDropzone, AudioControls, LyricsView, LyricLine
  hooks/                  # hooks de cliente reutilizables (useAudioPlayer, useKeyboardShortcuts)
  lib/
    lrc/                  # parser/serializador LRC y karaoke: TypeScript puro, sin React ni DOM
    editor/               # reducer de marcado tap-to-sync (puro, con tests)
    export/               # timeline (inicio/fin por línea y palabra) y formatos SRT/VTT/JSON
    files.ts              # clasificar archivos y deducir título/artista del nombre
    download.ts
    format-time.ts
    utils.ts              # `cn()` de shadcn
```

## Convenciones

- **Idioma**: UI y textos visibles en español; identificadores de código en inglés.
- **Archivos** en `kebab-case.tsx`; componentes en `PascalCase`; hooks `use-*.ts` exportando `useXxx`.
- **Exports con nombre**, no `default`, salvo donde Next.js lo exige (`page.tsx`, `layout.tsx`).
- **Server vs client**: `page.tsx`/`layout.tsx` son Server Components. Pon `"use client"` solo en
  el componente más alto que lo necesite (p. ej. `SongWorkspace`), no en las páginas.
- **Lógica pura en `src/lib`**: parseo, serialización y búsqueda de línea activa no dependen de
  React ni del DOM, y llevan tests `*.test.ts` al lado del archivo.
- **Tiempos**: siempre en **segundos (`number`, float)** dentro de la app. Solo se convierte a
  `mm:ss.xx` al formatear para mostrar o al serializar LRC.
- **LRC**: `[offset:±ms]` se aplica en el parser (un offset positivo adelanta la letra). Las líneas
  se devuelven ordenadas por tiempo. Una línea con varias marcas (`[00:10.00][00:40.00]texto`)
  genera una entrada por marca.
- **LRC mejorado**: `LrcLine.words` guarda fragmentos `{ text, time }` cuyo `text` incluye el espacio
  final, de modo que `words.map(w => w.text).join("") === text`. Una marca al final de la línea es
  `endTime`. La duración de cada palabra para el karaoke se calcula en `lib/lrc/karaoke.ts`.
- **Archivos locales**: `URL.createObjectURL` siempre con su `revokeObjectURL` en el cleanup del
  mismo efecto (ver `useAudioPlayer`). Leer texto con `file.text()`; aceptar BOM y saltos `\r\n`.
- **Una sola canción compartida**: `SongProvider` (en el layout) guarda el audio, los metadatos, la
  letra con sus marcas (`syncEditorReducer`) y el único `<audio>` de la app. La lista de marcado y la
  vista previa son dos vistas de esa misma canción. Úsalo con `useSong()`; el tiempo, con `usePlaybackTime()` (contexto aparte porque
  cambia a cada frame). Nunca dupliques ese estado en una pantalla.
- **Audio**: `useAudioPlayer` (solo lo usa `SongProvider`). El tiempo se actualiza con
  `requestAnimationFrame` mientras suena; para un tap, lee el instante exacto con `getCurrentTime()`.
- **Marcar por línea y por palabra no son dos trabajos**: marcar una línea marca su primera palabra,
  y el modo palabra es un afinado que continúa desde lo primero sin marcar (`nextCursor`). Ningún
  cambio de modo debe borrar ni ignorar lo ya marcado. "Deshacer" restaura el estado anterior (pila).
- **Exportar**: todo formato sale de `LrcDocument` vía `lib/export` (`exportDocument`). Cada línea acaba
  donde empieza la siguiente; las pausas (líneas vacías) no generan subtítulo; la última dura
  `LAST_LINE_SECONDS` como mucho hasta el final del audio.
- **Pocos pasos para el usuario**: al subir el audio se deducen título y artista del nombre
  ("Artista - Título.mp3") sin pedírselos (solo sirven para nombrar el archivo descargado).
  Tras subir el audio se ven siempre los dos paneles (letra/marcado y vista previa), lado a lado desde
  `sm`. No añadir pantallas, campos ni pasos obligatorios sin necesidad.
- **Estado local**: `useState`/`useReducer` para lo que es solo de una pantalla (p. ej. el borrador
  de texto del editor).
- **Estilos**: utilidades de Tailwind + tokens de shadcn (`bg-background`, `text-muted-foreground`…).
  Combinar clases con `cn()`. Nada de CSS suelto salvo en `globals.css`.
- **Colores de la letra**: `LyricLine` usa las variables `--lyric-active`, `--lyric-past` y
  `--lyric-future`, que define `LyricsView` (paleta normal o, con `background`, la paleta sobre el
  color de la canción de `songBackground()`). Animaciones con `motion-reduce:` para quien las desactive.
- **Atajos**: siempre con `useKeyboardShortcuts` (ignora campos de texto y sliders). Espacio = play/pausa;
  en el editor, Enter = marcar, ⌫ = deshacer, ← → = ±3 s. Los botones que no deben quedarse con el foco
  hacen `preventDefault` en `onMouseDown`.
- **Accesibilidad**: controles con `aria-label` y operables con teclado.
- El indicador de desarrollo de Next.js está desactivado (`devIndicators: false`) porque tapaba la
  barra de controles.
- El trabajo vive en memoria: al recargar se pierde (hay aviso `beforeunload`); lo que persiste es el
  archivo descargado.
