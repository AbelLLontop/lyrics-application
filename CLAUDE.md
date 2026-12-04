@AGENTS.md

# Lyrics Application

App para crear y reproducir letras sincronizadas en formato LRC, estilo karaoke de Spotify.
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
3. Editor tap-to-sync con exportación a `.lrc` (ruta `/editor`) ✓
4. Karaoke palabra por palabra con LRC mejorado (`<mm:ss.xx>` por palabra) ✓
5. Pulido visual ✓

No adelantes trabajo de fases futuras salvo que se pida; sí deja los tipos y nombres preparados
para no tener que renombrar después.

## Estructura

```
src/
  app/                    # rutas; page.tsx delgados que componen features
  components/
    ui/                   # generado por shadcn: NO editar a mano (regenerar con `npx shadcn add`)
    player/               # reproductor y vista de letras
    editor/               # editor tap-to-sync (setup, lista de líneas, pantalla)
  hooks/                  # hooks de cliente reutilizables (useAudioPlayer…)
  lib/
    lrc/                  # parser/serializador LRC: TypeScript puro, sin React ni DOM
    editor/               # reducer del editor tap-to-sync (puro, con tests)
    format-time.ts
    utils.ts              # `cn()` de shadcn
```

## Convenciones

- **Idioma**: UI y textos visibles en español; identificadores de código en inglés.
- **Archivos** en `kebab-case.tsx`; componentes en `PascalCase`; hooks `use-*.ts` exportando `useXxx`.
- **Exports con nombre**, no `default`, salvo donde Next.js lo exige (`page.tsx`, `layout.tsx`).
- **Server vs client**: `page.tsx`/`layout.tsx` son Server Components. Pon `"use client"` solo en
  el componente más alto que lo necesite (p. ej. `PlayerScreen`), no en las páginas.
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
- **Audio**: un único `<audio>` controlado por `useAudioPlayer`. El tiempo actual se actualiza con
  `requestAnimationFrame` mientras suena (el evento `timeupdate` es demasiado lento para karaoke).
- **Estado**: `useState`/`useReducer` locales y props. Nada de librerías de estado global hasta
  que haga falta compartir estado entre rutas.
- **Estilos**: utilidades de Tailwind + tokens de shadcn (`bg-background`, `text-muted-foreground`…).
  Combinar clases con `cn()`. Nada de CSS suelto salvo en `globals.css`.
- **Colores de la letra**: `LyricLine` usa las variables `--lyric-active`, `--lyric-past` y
  `--lyric-future`, que define `LyricsView` (paleta normal o, con `background`, la paleta sobre el
  color de la canción de `songBackground()`). Animaciones con `motion-reduce:` para quien las desactive.
- **Atajos**: siempre con `useKeyboardShortcuts` (ignora campos de texto y sliders). Espacio = play/pausa;
  en el editor, Enter = marcar, ⌫ = deshacer, ← → = ±3 s. Los botones que no deben quedarse con el foco
  hacen `preventDefault` en `onMouseDown`.
- **Accesibilidad**: controles con `aria-label` y operables con teclado.
- Con `cacheComponents`, Next.js conserva el estado de rutas ocultas con `<Activity>`: al pasar a
  `/editor` (fase 3) pausa el audio del reproductor en el cleanup del efecto.
