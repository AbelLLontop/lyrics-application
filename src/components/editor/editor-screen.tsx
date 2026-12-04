"use client";

import { useEffect, useMemo, useReducer, useState } from "react";
import { AlertCircle, Download, Pencil, Undo2 } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LyricsSetup } from "@/components/editor/lyrics-setup";
import { SyncLineList } from "@/components/editor/sync-line-list";
import { AudioControls } from "@/components/player/audio-controls";
import { FileDropzone } from "@/components/player/file-dropzone";
import { useAudioPlayer } from "@/hooks/use-audio-player";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { downloadTextFile, safeFileName } from "@/lib/download";
import {
  findOutOfOrderLines,
  initialSyncEditorState,
  linesFromText,
  syncEditorReducer,
  toLrcDocument,
} from "@/lib/editor/sync-editor";
import { classifyFiles } from "@/lib/files";
import { LrcParseError, parseLrc } from "@/lib/lrc/parse";
import { serializeLrc } from "@/lib/lrc/serialize";
import type { LrcMetadata } from "@/lib/lrc/types";

/** Salto de ← / →, en segundos. */
const SEEK_STEP = 3;

export function EditorScreen() {
  const [mode, setMode] = useState<"setup" | "sync">("setup");
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [metadata, setMetadata] = useState<LrcMetadata>({});
  const [text, setText] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [state, dispatch] = useReducer(syncEditorReducer, initialSyncEditorState);
  const { audioRef, error: playbackError, ...playback } = useAudioPlayer(audioFile);
  const { toggle, seek, currentTime, isReady } = playback;

  const textLines = useMemo(() => linesFromText(text), [text]);
  const outOfOrder = useMemo(() => findOutOfOrderLines(state.lines), [state.lines]);
  const markedCount = state.lines.filter((l) => l.time !== null).length;
  const playingIndex = findPlayingIndex(state.lines, currentTime);
  const nextLine = state.lines[state.cursor.line];
  const nextWord = state.granularity === "word" ? nextLine?.words[state.cursor.word] : undefined;

  async function handleFiles(files: File[]) {
    const { audio, lrc, ignored } = classifyFiles(files);
    const errors: string[] = [];
    if (audio) setAudioFile(audio);
    if (lrc) {
      try {
        const doc = parseLrc(await lrc.text());
        if (markedCount > 0 && !window.confirm("Cargar este .lrc reemplazará las marcas actuales. ¿Continuar?")) return;
        setMetadata({ title: doc.metadata.title, artist: doc.metadata.artist, album: doc.metadata.album });
        setText(doc.lines.map((l) => l.text).join("\n"));
        dispatch({ type: "load", lines: doc.lines });
        // Un LRC mejorado se sigue editando palabra a palabra.
        dispatch({ type: "setGranularity", granularity: doc.lines.some((l) => l.words) ? "word" : "line" });
        setMode("sync");
      } catch (err) {
        errors.push(`${lrc.name}: ${err instanceof LrcParseError ? err.message : "no se pudo leer el archivo."}`);
      }
    }
    if (ignored.length) errors.push(`Se ignoró: ${ignored.map((f) => f.name).join(", ")}.`);
    setLoadError(errors.length ? errors.join(" ") : null);
  }

  function startSync() {
    const current = state.lines.map((l) => l.text);
    const unchanged = current.length === textLines.length && current.every((t, i) => t === textLines[i]);
    if (!unchanged) {
      if (markedCount > 0 && !window.confirm("La letra cambió: se perderán las marcas de tiempo. ¿Continuar?")) return;
      dispatch({ type: "load", lines: textLines.map((t) => ({ text: t })) });
    }
    setMode("sync");
  }

  function tap() {
    const audio = audioRef.current;
    if (!audio || !isReady) return;
    dispatch({ type: "tap", time: audio.currentTime });
  }

  function seekBy(delta: number) {
    seek((audioRef.current?.currentTime ?? currentTime) + delta);
  }

  function exportLrc() {
    const doc = toLrcDocument(state, metadata);
    const base =
      metadata.artist && metadata.title
        ? `${metadata.artist} - ${metadata.title}`
        : metadata.title || audioFile?.name.replace(/\.[^.]+$/, "") || "letra";
    downloadTextFile(`${safeFileName(base, "letra")}.lrc`, serializeLrc(doc));
  }

  useKeyboardShortcuts(
    mode === "sync"
      ? {
          Space: toggle,
          Enter: tap,
          Backspace: () => dispatch({ type: "undo" }),
          ArrowLeft: () => seekBy(-SEEK_STEP),
          ArrowRight: () => seekBy(SEEK_STEP),
        }
      : {},
  );

  // Avisa antes de cerrar la pestaña si hay trabajo sin exportar.
  useEffect(() => {
    if (markedCount === 0) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [markedCount]);

  const error = loadError ?? playbackError;

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-4 px-4 pt-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="truncate text-3xl font-bold tracking-tight">
            {mode === "sync" && metadata.title ? metadata.title : "Editor de letras"}
          </h1>
          <p className="text-muted-foreground">
            {mode === "setup"
              ? "Pega la letra y marca cada línea al ritmo de la canción."
              : `${markedCount} de ${state.lines.length} líneas marcadas`}
          </p>
        </div>
        {mode === "sync" && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setMode("setup")}>
              <Pencil />
              Editar letra
            </Button>
            <Button onClick={exportLrc} disabled={markedCount === 0}>
              <Download />
              Exportar .lrc
            </Button>
          </div>
        )}
      </header>

      {/* Un único <audio> para toda la pantalla; lo controla useAudioPlayer. */}
      <audio ref={audioRef} preload="metadata" className="hidden" />

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Hubo un problema</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {mode === "setup" ? (
        <LyricsSetup
          text={text}
          onTextChange={setText}
          metadata={metadata}
          onMetadataChange={setMetadata}
          audioName={audioFile?.name}
          onFiles={handleFiles}
          lineCount={textLines.length}
          onStart={startSync}
        />
      ) : (
        <>
          {!audioFile && (
            <FileDropzone
              onFiles={handleFiles}
              title="Falta el audio"
              description="Añade el archivo de la canción para poder marcar los tiempos."
              className="p-6"
            />
          )}
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted-foreground">Marcar por:</span>
            <div role="group" aria-label="Modo de marcado" className="inline-flex rounded-lg border p-0.5">
              {(
                [
                  ["line", "Línea"],
                  ["word", "Palabra (karaoke)"],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  size="sm"
                  variant={state.granularity === value ? "secondary" : "ghost"}
                  aria-pressed={state.granularity === value}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => dispatch({ type: "setGranularity", granularity: value })}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          {outOfOrder.size > 0 && (
            <p className="text-sm text-destructive">
              {outOfOrder.size === 1 ? "Una línea tiene" : `${outOfOrder.size} líneas tienen`} un tiempo anterior al de
              una línea previa (en rojo). Al exportar se ordenarán por tiempo.
            </p>
          )}

          <Card className="min-h-0 flex-1 py-0">
            <SyncLineList
              lines={state.lines}
              cursor={state.cursor}
              granularity={state.granularity}
              playingIndex={playingIndex}
              outOfOrder={outOfOrder}
              dispatch={dispatch}
              onSeek={seek}
              className="h-full"
            />
          </Card>

          <div className="-mx-4 space-y-3 border-t px-4 py-4">
            <div className="flex items-center gap-2">
              <Button
                size="lg"
                className="h-12 min-w-0 flex-1 justify-start text-base"
                onMouseDown={(e) => e.preventDefault()}
                onClick={tap}
                disabled={!isReady || !nextLine}
              >
                <kbd className="rounded border border-primary-foreground/30 px-1.5 font-mono text-xs">Enter</kbd>
                <span className="truncate">
                  {!nextLine
                    ? "Todas las líneas marcadas"
                    : nextWord
                      ? `Marcar palabra: ${nextWord.text}`
                      : `Marcar: ${nextLine.text || "♪ (pausa)"}`}
                </span>
              </Button>
              <Button
                size="lg"
                variant="outline"
                className="h-12"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => dispatch({ type: "undo" })}
                disabled={state.cursor.line === 0 && state.cursor.word === 0}
                aria-label="Deshacer última marca"
              >
                <Undo2 />
              </Button>
            </div>
            <AudioControls {...playback} skipSeconds={SEEK_STEP} />
            <p className="text-center text-xs text-muted-foreground">
              Espacio: play/pausa · Enter: marcar · ⌫: deshacer · ← →: ±{SEEK_STEP} s · Clic en una línea para
              marcar desde ahí
            </p>
          </div>
        </>
      )}
    </main>
  );
}

/** Línea marcada que suena ahora: la de mayor tiempo que no supera `time`. */
function findPlayingIndex(lines: ReadonlyArray<{ time: number | null }>, time: number): number {
  let best = -1;
  let bestTime = -Infinity;
  lines.forEach((line, i) => {
    if (line.time !== null && line.time <= time && line.time >= bestTime) {
      best = i;
      bestTime = line.time;
    }
  });
  return best;
}
