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
- `npm run typecheck` — chequeo de tipos (`next typegen` + `tsc --noEmit`)

## Commits y ramas

[Conventional Commits](https://www.conventionalcommits.org/es/) (lo valida commitlint en la CI, sobre los
commits del PR y su título): `tipo(ámbito opcional): descripción`, tipo en inglés (`feat`, `fix`, `perf`,
`refactor`, `style`, `docs`, `test`, `build`, `ci`, `chore`, `revert`), descripción en español, en
imperativo y minúscula, sin punto final, ≤ 72 caracteres. El cuerpo explica el porqué. Cada cambio va en
una rama (`feat/…`, `fix/…`) y entra por PR con squash. Detalle en `CONTRIBUTING.md`.

## Fases

1. Subir mp3 + lrc y reproducir ✓
2. Sincronización: línea activa + autoscroll ✓
3. Editor tap-to-sync con exportación a `.lrc` ✓
4. Karaoke palabra por palabra con LRC mejorado (`<mm:ss.xx>` por palabra o por sílaba) ✓
5. Pulido visual ✓
6. Pantalla única (marcar a la izquierda, vista previa a la derecha) y exportación LRC/SRT/VTT/JSON ✓
7. Sección Game: grabar flechas y Espacio para un juego de ritmo (`.game.json`) ✓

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
    player/               # piezas de presentación: FileDropzone, AudioControls, WaveformSeekBar, LyricsView, LyricLine
  hooks/                  # hooks de cliente reutilizables (useAudioPlayer, useKeyboardShortcuts, useDecodedAudio)
  lib/
    lrc/                  # parser/serializador LRC y karaoke: TypeScript puro, sin React ni DOM
    editor/               # reducer de marcado tap-to-sync (puro, con tests)
    game/                 # notas de la sección Game: reducer y formato `.game.json` (puro, con tests)
    export/               # timeline (inicio/fin por línea y palabra) y formatos SRT/VTT/JSON
    audio/                # picos de la forma de onda (puro, con tests)
    files.ts              # clasificar archivos y deducir título/artista del nombre
    download.ts
    format-time.ts
    utils.ts              # `cn()` de shadcn
docs/screenshots/         # capturas del README (con audio y letra de demostración, sin derechos de terceros)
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
- **LRC mejorado**: `LrcLine.words` guarda fragmentos `{ text, time }` (palabras o sílabas) cuyo
  `text` incluye el espacio final, de modo que `words.map(w => w.text).join("") === text`. Un
  fragmento que no acaba en espacio es un trozo de palabra (sílaba): al exportar SRT/VTT/JSON y al
  pintar el karaoke se agrupan en palabras así. Una marca al final de la línea es
  `endTime`. La duración de cada palabra para el karaoke se calcula en `lib/lrc/karaoke.ts`.
- **Archivos locales**: `URL.createObjectURL` siempre con su `revokeObjectURL` en el cleanup del
  mismo efecto (ver `useAudioPlayer`). Leer texto con `file.text()`; aceptar BOM y saltos `\r\n`.
- **Una sola canción compartida**: `SongProvider` (en el layout) guarda el audio, los metadatos, la
  letra con sus marcas (`syncEditorReducer`) y el único `<audio>` de la app. La lista de marcado y la
  vista previa son dos vistas de esa misma canción. Úsalo con `useSong()`; el tiempo, con `usePlaybackTime()` (contexto aparte porque
  cambia a cada frame). Nunca dupliques ese estado en una pantalla.
- **Audio**: `useAudioPlayer` (solo lo usa `SongProvider`). El tiempo se actualiza con
  `requestAnimationFrame` mientras suena; para un tap, lee el instante exacto con `getCurrentTime()`.
- **Marcar por línea, palabra y sílaba no son tres trabajos**: marcar una línea marca su primera
  palabra, y marcar una palabra, su primera sílaba (`EditorWord.syllables`, de `splitSyllables` en
  `lib/editor/syllables.ts`). Los modos palabra y sílaba son afinados que empiezan en lo primero sin
  marcar (`nextCursor`). Ningún cambio de
  modo borra lo ya marcado. Después, cada tap avanza **siempre en orden** (palabra siguiente, luego la
  línea siguiente) y sobrescribe lo que haya: volver a marcar un tramo nunca salta a otro sitio.
  "Deshacer" restaura el estado anterior (pila). "Eliminar verso" quita la línea (también deshacible).
- **Corregir la letra nunca borra el trabajo**: "Editar letra" muestra la corrección en vivo en la vista
  previa y, al pulsar "Listo", la aplica con `editText` (`mergeLines`): los versos iguales se conservan, los
  cambiados conservan su tiempo y el de las palabras que siguen ahí, y los nuevos quedan sin marcar (un
  solo paso de deshacer). Un verso suelto se corrige en la propia lista (lápiz o doble clic → `editLine`).
- **Pasajes rápidos**: velocidad 1× / 0,75× / 0,5× (`SpeedButton`, tono conservado; los taps guardan el tiempo
  real de la canción). Y "Afinar con la onda" (`LineTimingEditor`): el tramo de un verso ampliado, con una
  marca arrastrable por palabra o sílaba (`setFragmentTime`, un paso de deshacer cada una). La geometría
  (tramo, marcas, límites de arrastre) es pura, en `lib/editor/fine-tune.ts`.
- **Cuánto dura una sílaba**: por defecto, hasta lo siguiente marcado (la última del verso, como mucho
  `LAST_WORD_MAX_SECONDS`). Se puede fijar a mano estirando su franja en la onda: `EditorSyllable.end`
  (en modo palabra, el de su última sílaba) → `LrcWord.end`, que respetan el karaoke y SRT/VTT/JSON. En
  `.lrc` solo cabe el fin del último fragmento (la marca final del verso, `endTime`).
- **Anotaciones de sección**: los renglones enteros entre corchetes (`[Verse 1 - 16 bars]`) no se cantan
  y se quitan al pegar la letra (`isSectionNote`).
- **Sección Game**: comparte audio y letra con la sección Letra, pero sus notas (`gameChartReducer`, en
  `SongProvider`) son independientes de las marcas de la letra. `useGameKeys` captura pulsar y soltar, solo
  mientras suena; ahí Enter es play/pausa, porque Espacio es una nota. Desde `HOLD_MIN_SECONDS` una nota es
  mantenida. Volver a grabar reemplaza solo lo que coincide en el mismo carril. Todo salto del audio pasa por
  el `seek` de `SongWorkspace`, que cierra antes las notas mantenidas. Si cambia la forma del archivo, sube
  `GAME_FORMAT_VERSION` y actualiza el README.
- **Exportar**: todo formato sale de `LrcDocument` vía `lib/export` (`exportDocument`). Cada línea acaba
  donde empieza la siguiente; las pausas (líneas vacías) no generan subtítulo; la última dura
  `LAST_LINE_SECONDS` como mucho hasta el final del audio.
- **Pocos pasos para el usuario**: al subir el audio se deducen título y artista del nombre
  ("Artista - Título.mp3") sin pedírselos (solo sirven para nombrar el archivo descargado).
  Tras subir el audio se ven siempre los dos paneles (letra/marcado y vista previa), lado a lado desde
  `sm`. No añadir pantallas, campos ni pasos obligatorios sin necesidad.
- **Orden del flujo**: la canción se elige solo en el inicio (que acepta audio; un `.lrc` suelto ahí
  se rechaza con un aviso, no se guarda para después). Dentro no hay "cambiar canción": la letra se
  cambia con "Abrir .lrc" (en el panel de la letra o en la cabecera) o con "Editar letra".
- **Estado local**: `useState`/`useReducer` para lo que es solo de una pantalla (p. ej. el borrador
  de texto del editor).
- **Estilos**: utilidades de Tailwind + tokens de shadcn (`bg-background`, `text-muted-foreground`…).
  Combinar clases con `cn()`. Nada de CSS suelto salvo en `globals.css`.
- **Identidad visual (sobria, no "plantilla shadcn")**: casi negro neutro (`#0f0f11`), una sola familia
  (Schibsted Grotesk: extrabold para la letra, normal para la interfaz) y la letra como protagonista.
  Sin tarjetas ni cajas con borde para estructurar: espacio, tamaño y gris. El color de la canción
  (`songAccent`/`songGlow` de `lib/song-color.ts`, en `--song-accent`/`--song-glow`) solo aparece como
  resplandor de fondo y en detalles (siguiente a marcar, marcas en la onda). Acción principal = píldora
  clara (`pillButton`); secundarias = texto (`textButton`), en `workspace/button-styles.ts`. Nada de
  monoespaciada: los tiempos usan `tabular-nums` (solo en tiempos: en esta fuente también ensancha la
  puntuación).
- **Colores de la letra**: `LyricLine` usa `--lyric-active`, `--lyric-upcoming`, `--lyric-past` y
  `--lyric-future` (las define `LyricsView`). El verso que suena se enciende entero a medias y cada
  palabra se pinta de blanco al empezar a cantarse; si se marcó por sílabas, cada sílaba se llena de
  izquierda a derecha mientras dura, con velocidad continua a lo largo del verso (`smoothProgress`: curva
  cúbica monótona que pasa por el comienzo de cada sílaba; nada de velocidad constante por sílaba, que da
  tirones). El relleno es una copia superpuesta recortada con `clip-path` (no `bg-clip-text`, que corta
  las tildes que sobresalen). La palabra que suena lleva una raya
  `--lyric-mark` (color de la canción) debajo. Mientras se marca, la vista previa usa `toPreviewLines`
  (lo sin marcar queda en `PENDING_TIME`, no se une a lo anterior como al exportar, y lo anterior acaba
  como si fuera lo último). Dos señales distintas, siempre iguales en la lista y en la vista previa:
  el **resaltado** (fondo suave) es lo siguiente que marca Enter; la **raya de color** es lo que suena.
  Animaciones con `motion-reduce:`.
- **`decoration-*` y `cn()`**: tailwind-merge confunde color y grosor de `decoration-(--var)`; usa
  propiedades explícitas (`[text-decoration-color:var(--x)]`, `[text-decoration-thickness:2px]`).
- **Forma de onda**: `useDecodedAudio` decodifica el audio en el navegador; `computePeaks` (`lib/audio`) lo
  resume en barras. La barra de posición es la propia onda (`WaveformSeekBar`, `role="slider"`).
- **Atajos**: siempre con `useKeyboardShortcuts` (ignora campos de texto y sliders). Espacio = play/pausa;
  en el editor, Enter = marcar, ⌫ = deshacer, ← → = ±3 s. Los botones que no deben quedarse con el foco
  hacen `preventDefault` en `onMouseDown`.
- **Accesibilidad**: controles con `aria-label` y operables con teclado.
- El indicador de desarrollo de Next.js está desactivado (`devIndicators: false`) porque tapaba la
  barra de controles.
- El trabajo vive en memoria: al recargar se pierde (hay aviso `beforeunload`); lo que persiste es el
  archivo descargado.
