"use client";

import { useCallback, useMemo, useState } from "react";
import { AlertCircle, AudioLines, CheckCircle2, Pencil, Sparkles, Undo2 } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SyncLineList } from "@/components/workspace/sync-line-list";
import { AudioControls } from "@/components/player/audio-controls";
import { LyricsView } from "@/components/player/lyrics-view";
import { usePlaybackTime, useSong } from "@/components/song/song-provider";
import { ExportMenu } from "@/components/workspace/export-menu";
import { FileDropzone } from "@/components/player/file-dropzone";
import { LyricsInput } from "@/components/workspace/lyrics-input";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import {
  effectiveLineTime,
  findOutOfOrderLines,
  linesFromText,
  nextCursor,
  type EditorLine,
  type SyncGranularity,
} from "@/lib/editor/sync-editor";
import { findActiveLineIndex } from "@/lib/lrc/active-line";
import type { LrcLine } from "@/lib/lrc/types";
import { songBackground } from "@/lib/song-color";
import { cn } from "@/lib/utils";

/** Salto de ← / → y de los botones de retroceder/avanzar, en segundos. */
const SEEK_STEP = 3;
/** Al elegir una línea, el audio se coloca este tiempo antes para oírla entrar. */
const PREROLL_SECONDS = 1;

/** Tiempo de las líneas aún sin marcar en la vista previa: nunca llegan a sonar. */
const UNMARKED_TIME = Number.MAX_SAFE_INTEGER;

/**
 * La app entera: se sube la canción y, a partir de ahí, siempre dos paneles: la letra para pegar o
 * marcar (izquierda) y la vista previa en vivo (derecha). En pantallas pequeñas se alternan.
 */
export function SongWorkspace() {
  const {
    audioFile,
    metadata,
    lyricsName,
    editor: state,
    dispatch,
    document,
    replaceLyrics,
    loadFiles,
    error,
    player,
    getCurrentTime,
  } = useSong();
  const currentTime = usePlaybackTime();
  const { toggle, seek, isReady, duration } = player;

  // Borrador de la letra: existe mientras se escribe o corrige el texto.
  const [draft, setDraft] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<"sync" | "preview">("sync");
  const isEditingText = draft !== null || state.lines.length === 0;
  const draftText = draft ?? state.lines.map((l) => l.text).join("\n");
  const draftLines = useMemo(() => linesFromText(draftText), [draftText]);
  // Vista previa: lo ya marcado, sincronizado, seguido de la letra que falta (que nunca se activa).
  const previewLines = useMemo<LrcLine[]>(() => {
    const pending = isEditingText ? draftLines : state.lines.filter((l) => effectiveLineTime(l) === null).map((l) => l.text);
    return [
      ...(isEditingText ? [] : document.lines),
      ...pending.map((text, i) => ({ id: `pending-${i}`, time: UNMARKED_TIME, text })),
    ];
  }, [isEditingText, draftLines, state.lines, document.lines]);

  const outOfOrder = useMemo(() => findOutOfOrderLines(state.lines), [state.lines]);
  const markedCount = state.lines.filter((l) => effectiveLineTime(l) !== null).length;
  const playingIndex = findPlayingIndex(state.lines, currentTime);
  const nextLine = state.lines[state.cursor.line];
  const nextWord = state.granularity === "word" ? nextLine?.words[state.cursor.word] : undefined;
  const isDone = !nextLine;
  const previewIndex = findActiveLineIndex(document.lines, currentTime);

  /** Coloca el audio justo antes de la línea `index` (o en la última marcada antes de ella). */
  const seekBefore = useCallback(
    (lines: readonly EditorLine[], index: number) => {
      for (let i = Math.min(index, lines.length - 1); i >= 0; i--) {
        const time = effectiveLineTime(lines[i]);
        if (time !== null) return seek(i === index ? Math.max(0, time - PREROLL_SECONDS) : time);
      }
      seek(0);
    },
    [seek],
  );

  /** Clic en la vista previa: solo salta si la línea ya está marcada. */
  const seekPreview = useCallback((time: number) => time < UNMARKED_TIME && seek(time), [seek]);

  const selectPosition = useCallback(
    (line: number, word?: number) => {
      dispatch({ type: "setCursor", line, word });
      seekBefore(state.lines, line);
    },
    [dispatch, seekBefore, state.lines],
  );

  function changeGranularity(granularity: SyncGranularity) {
    if (granularity === state.granularity) return;
    dispatch({ type: "setGranularity", granularity });
    // Lleva el audio a lo primero que falta en el nuevo modo.
    const target = nextCursor(state.lines, 0, granularity);
    if (target.line < state.lines.length) seekBefore(state.lines, target.line);
  }

  async function handleFiles(files: File[]) {
    await loadFiles(files);
    // Un .lrc trae la letra: no hace falta escribirla.
    if (files.some((f) => f.name.toLowerCase().endsWith(".lrc"))) setDraft(null);
  }

  function startSync() {
    const current = state.lines.map((l) => l.text);
    const unchanged = current.length === draftLines.length && current.every((t, i) => t === draftLines[i]);
    if (!unchanged) {
      if (markedCount > 0 && !window.confirm("La letra cambió: se perderán las marcas de tiempo. ¿Continuar?")) return;
      replaceLyrics(
        draftLines.map((text) => ({ text })),
        null,
      );
    }
    setDraft(null);
  }

  function tap() {
    if (isReady) dispatch({ type: "tap", time: getCurrentTime() });
  }

  useKeyboardShortcuts(
    !audioFile || isEditingText
      ? {}
      : {
          Space: toggle,
          Enter: tap,
          Backspace: () => dispatch({ type: "undo" }),
          ArrowLeft: () => seek(getCurrentTime() - SEEK_STEP),
          ArrowRight: () => seek(getCurrentTime() + SEEK_STEP),
        },
  );

  const tapLabel = isDone
    ? "Todo marcado"
    : nextWord
      ? `Marcar palabra: ${nextWord.text}`
      : `Marcar: ${nextLine.text || "♪ (pausa)"}`;

  const songName = metadata.title || audioFile?.name.replace(/\.[^.]+$/, "") || "";

  if (!audioFile) {
    return (
      <main className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-8">
        <header className="flex items-center gap-3">
          <AudioLines className="size-8 shrink-0 text-primary" aria-hidden />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Sincroniza la letra de tu canción</h1>
            <p className="text-sm text-muted-foreground">
              Sube la canción, pega la letra y marca cada verso mientras suena. Luego descárgala en LRC, SRT, VTT o JSON.
            </p>
          </div>
        </header>
        {error && <ErrorAlert message={error} />}
        <FileDropzone
          onFiles={handleFiles}
          title="Arrastra aquí tu canción"
          description="MP3, WAV, M4A… Si ya tienes un .lrc y quieres corregirlo, suéltalo también."
          lrcPlaceholder=".lrc (opcional)"
          className="flex-1 justify-center"
        />
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col gap-4 px-4 pt-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <AudioLines className="size-7 shrink-0 text-primary" aria-hidden />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl" title={audioFile.name}>
              {songName}
            </h1>
            <p className="truncate text-sm text-muted-foreground">
              {isEditingText
                ? "Pega la letra a la izquierda; a la derecha verás cómo queda."
                : [metadata.artist, `${markedCount} de ${state.lines.length} líneas marcadas`].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FileDropzone compact showChips={false} onFiles={handleFiles} audioName={audioFile.name} />
          {!isEditingText && (
            <Button variant="ghost" onClick={() => setDraft(draftText)}>
              <Pencil />
              Editar letra
            </Button>
          )}
          <ExportMenu document={document} duration={duration} audioName={audioFile.name} />
        </div>
      </header>

      {error && <ErrorAlert message={error} />}

      {/* Selector solo en pantallas pequeñas; en grandes se ven los dos paneles. */}
      <div className="inline-flex self-start rounded-lg border p-0.5 sm:hidden" role="group" aria-label="Panel">
        {(
          [
            ["sync", isEditingText ? "Letra" : "Marcar"],
            ["preview", "Vista previa"],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            size="sm"
            variant={mobilePanel === value ? "secondary" : "ghost"}
            aria-pressed={mobilePanel === value}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setMobilePanel(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 gap-4 sm:grid-cols-2">
        <section
          aria-label={isEditingText ? "Letra" : "Marcar tiempos"}
          className={cn("flex min-h-0 flex-col gap-3", mobilePanel !== "sync" && "max-sm:hidden")}
        >
          {isEditingText ? (
            <LyricsInput
              text={draftText}
              onTextChange={setDraft}
              lineCount={draftLines.length}
              onDone={startSync}
              onCancel={state.lines.length > 0 ? () => setDraft(null) : undefined}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Qué marcar" className="inline-flex rounded-lg border p-0.5">
                  {(
                    [
                      ["line", "Líneas"],
                      ["word", "Palabras (karaoke)"],
                    ] as const
                  ).map(([value, label]) => (
                    <Button
                      key={value}
                      size="sm"
                      variant={state.granularity === value ? "secondary" : "ghost"}
                      aria-pressed={state.granularity === value}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => changeGranularity(value)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                <span className="text-xs text-muted-foreground">
                  {state.granularity === "line"
                    ? "Pulsa Enter cuando empiece cada línea."
                    : "Enter marca la siguiente palabra en gris; lo ya marcado se conserva."}
                </span>
              </div>

              {isDone && (
                <div className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
                  <CheckCircle2 className="size-5 shrink-0 text-primary" aria-hidden />
                  <p className="min-w-0 flex-1">
                    {state.granularity === "line"
                      ? "¡Listo! Ya puedes descargar el archivo. Si quieres karaoke palabra a palabra, afina las palabras."
                      : "¡Todo marcado! Revisa la vista previa y descarga el archivo."}
                  </p>
                  {state.granularity === "line" && (
                    <Button size="sm" variant="outline" onClick={() => changeGranularity("word")}>
                      <Sparkles />
                      Afinar palabras
                    </Button>
                  )}
                </div>
              )}

              {outOfOrder.size > 0 && (
                <p className="text-sm text-destructive">
                  {outOfOrder.size === 1 ? "Una línea tiene" : `${outOfOrder.size} líneas tienen`} un tiempo anterior al
                  de una línea previa (en rojo): haz clic en ella y vuelve a marcarla.
                </p>
              )}

              <div className="min-h-0 flex-1 overflow-hidden rounded-xl border bg-card">
                <SyncLineList
                  lines={state.lines}
                  cursor={state.cursor}
                  granularity={state.granularity}
                  playingIndex={playingIndex}
                  outOfOrder={outOfOrder}
                  dispatch={dispatch}
                  onSelect={selectPosition}
                  onSeek={seek}
                  className="h-full"
                />
              </div>
            </>
          )}
        </section>

        <section
          aria-label="Vista previa"
          className={cn("flex min-h-0 flex-col gap-3", mobilePanel !== "preview" && "max-sm:hidden")}
        >
          <p className="text-xs text-muted-foreground max-sm:hidden">
            Vista previa · {document.lines.length > 0 ? "así se verá sincronizada" : "se irá sincronizando al marcar"}
          </p>
          <div className="min-h-0 flex-1 overflow-hidden rounded-xl">
            {previewLines.length > 0 ? (
              <LyricsView
                lines={previewLines}
                activeIndex={isEditingText ? -1 : previewIndex}
                currentTime={currentTime}
                onSeek={seekPreview}
                background={songBackground(metadata.title || lyricsName || audioFile.name)}
                className="h-full"
              />
            ) : (
              <div
                className="flex h-full items-center justify-center rounded-xl p-8 text-center text-sm text-white/70"
                style={{ background: songBackground(metadata.title || lyricsName || audioFile.name) }}
              >
                Aquí aparecerá tu letra.
              </div>
            )}
          </div>
        </section>
      </div>

      <div className="-mx-4 space-y-3 border-t px-4 py-3">
        <div className="flex items-center gap-2">
          <Button
            size="lg"
            className="h-12 min-w-0 flex-1 justify-start text-base"
            onMouseDown={(e) => e.preventDefault()}
            onClick={tap}
            disabled={!isReady || isDone || isEditingText}
          >
            <kbd className="rounded border border-primary-foreground/30 px-1.5 font-mono text-xs">Enter</kbd>
            <span className="truncate">{isEditingText ? "Primero pega la letra" : tapLabel}</span>
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="h-12"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => dispatch({ type: "undo" })}
            disabled={state.history.length === 0}
            aria-label="Deshacer"
            title="Deshacer (⌫)"
          >
            <Undo2 />
          </Button>
        </div>
        <AudioControls {...player} currentTime={currentTime} skipSeconds={SEEK_STEP} />
        <p className="text-center text-xs text-muted-foreground max-sm:hidden">
          Espacio: play/pausa · Enter: marcar · ⌫: deshacer · ← →: ±{SEEK_STEP} s · Clic en una línea para
          volver a marcarla
        </p>
      </div>
    </main>
  );
}

function ErrorAlert({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertTitle>Hubo un problema</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

/** Línea marcada que suena ahora: la de mayor tiempo que no supera `time`. */
function findPlayingIndex(lines: readonly EditorLine[], time: number): number {
  let best = -1;
  let bestTime = -Infinity;
  lines.forEach((line, i) => {
    const lineTime = effectiveLineTime(line);
    if (lineTime !== null && lineTime <= time && lineTime >= bestTime) {
      best = i;
      bestTime = lineTime;
    }
  });
  return best;
}
