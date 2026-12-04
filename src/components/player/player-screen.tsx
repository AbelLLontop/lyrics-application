"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, PenLine } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { AudioControls } from "@/components/player/audio-controls";
import { FileDropzone } from "@/components/player/file-dropzone";
import { LyricsView } from "@/components/player/lyrics-view";
import { useAudioPlayer } from "@/hooks/use-audio-player";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { classifyFiles } from "@/lib/files";
import { findActiveLineIndex } from "@/lib/lrc/active-line";
import { LrcParseError, parseLrc } from "@/lib/lrc/parse";
import type { LrcDocument } from "@/lib/lrc/types";
import { songBackground } from "@/lib/song-color";

/** Salto de ← / → y de los botones de retroceder/avanzar, en segundos. */
const SKIP_SECONDS = 5;

interface LoadedLyrics {
  fileName: string;
  doc: LrcDocument;
}

export function PlayerScreen() {
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [lyrics, setLyrics] = useState<LoadedLyrics | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { audioRef, error: playbackError, ...playback } = useAudioPlayer(audioFile);
  const { toggle, seek, currentTime } = playback;

  async function handleFiles(files: File[]) {
    const { audio, lrc, ignored } = classifyFiles(files);
    const errors: string[] = [];

    if (audio) setAudioFile(audio);
    if (lrc) {
      try {
        setLyrics({ fileName: lrc.name, doc: parseLrc(await lrc.text()) });
      } catch (err) {
        errors.push(
          `${lrc.name}: ${err instanceof LrcParseError ? err.message : "no se pudo leer el archivo."}`,
        );
      }
    }
    if (ignored.length) {
      errors.push(`Se ignoró: ${ignored.map((f) => f.name).join(", ")}. Usa un .mp3 y un .lrc.`);
    }
    setLoadError(errors.length ? errors.join(" ") : null);
  }

  useKeyboardShortcuts({
    Space: toggle,
    ArrowLeft: () => seek(currentTime - SKIP_SECONDS),
    ArrowRight: () => seek(currentTime + SKIP_SECONDS),
  });

  const activeIndex = lyrics ? findActiveLineIndex(lyrics.doc.lines, currentTime) : -1;
  const hasFiles = audioFile !== null || lyrics !== null;
  const { title, artist } = lyrics?.doc.metadata ?? {};
  const error = loadError ?? playbackError;

  return (
    <main className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-4 px-4 pt-4 sm:gap-6 sm:pt-6">
      <header className="space-y-1">
        <h1 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">{title ?? "Letras sincronizadas"}</h1>
        <p className="text-muted-foreground">
          {artist ?? (hasFiles ? audioFile?.name : "Sube una canción y su archivo .lrc para empezar.")}
        </p>
      </header>

      {/* Un único <audio> para toda la pantalla; lo controla useAudioPlayer. */}
      <audio ref={audioRef} preload="metadata" className="hidden" />

      {error && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Hubo un problema con los archivos</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {hasFiles ? (
        <>
          <FileDropzone compact audioName={audioFile?.name} lrcName={lyrics?.fileName} onFiles={handleFiles} />

          <Card className="min-h-0 flex-1 py-0 ring-0">
            <CardContent className="min-h-0 flex-1 px-0">
              {lyrics ? (
                <LyricsView
                  lines={lyrics.doc.lines}
                  activeIndex={activeIndex}
                  currentTime={currentTime}
                  onSeek={seek}
                  background={songBackground(title ?? lyrics.fileName)}
                  className="h-full"
                />
              ) : (
                <p className="py-12 text-center text-muted-foreground">Añade un archivo .lrc para ver la letra.</p>
              )}
            </CardContent>
          </Card>

          <div className="-mx-4 border-t px-4 py-4">
            <AudioControls {...playback} skipSeconds={SKIP_SECONDS} />
            {!audioFile && (
              <p className="mt-2 text-center text-xs text-muted-foreground">Añade un archivo de audio para reproducir.</p>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <FileDropzone onFiles={handleFiles} />
          <p className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground">
            <PenLine className="size-4" aria-hidden />
            ¿No tienes el .lrc?
            <Link href="/editor" className="font-medium text-foreground underline-offset-4 hover:underline">
              Créalo en el editor
            </Link>
          </p>
        </div>
      )}
    </main>
  );
}
