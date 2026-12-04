"use client";

import { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { AudioControls } from "@/components/player/audio-controls";
import { FileDropzone } from "@/components/player/file-dropzone";
import { LyricsView } from "@/components/player/lyrics-view";
import { useAudioPlayer } from "@/hooks/use-audio-player";
import { classifyFiles } from "@/lib/files";
import { findActiveLineIndex } from "@/lib/lrc/active-line";
import { LrcParseError, parseLrc } from "@/lib/lrc/parse";
import type { LrcDocument } from "@/lib/lrc/types";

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

  // Espacio = play/pausa, salvo cuando el foco está en un control que ya usa la tecla.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.code !== "Space" || e.repeat) return;
      const target = e.target;
      if (target instanceof Element && target.closest("button, input, textarea, select, [role='slider'], [contenteditable='true']")) return;
      e.preventDefault();
      toggle();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  const activeIndex = lyrics ? findActiveLineIndex(lyrics.doc.lines, currentTime) : -1;
  const hasFiles = audioFile !== null || lyrics !== null;
  const { title, artist } = lyrics?.doc.metadata ?? {};
  const error = loadError ?? playbackError;

  return (
    <main className="mx-auto flex h-dvh w-full max-w-3xl flex-col gap-6 px-4 pt-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{title ?? "Letras sincronizadas"}</h1>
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

          <Card className="min-h-0 flex-1 py-0">
            <CardContent className="min-h-0 flex-1 px-0">
              {lyrics ? (
                <LyricsView
                  lines={lyrics.doc.lines}
                  activeIndex={activeIndex}
                  onSeek={seek}
                  className="h-full"
                />
              ) : (
                <p className="py-12 text-center text-muted-foreground">Añade un archivo .lrc para ver la letra.</p>
              )}
            </CardContent>
          </Card>

          <div className="-mx-4 border-t px-4 py-4">
            <AudioControls {...playback} />
            {!audioFile && (
              <p className="mt-2 text-center text-xs text-muted-foreground">Añade un archivo de audio para reproducir.</p>
            )}
          </div>
        </>
      ) : (
        <FileDropzone onFiles={handleFiles} />
      )}
    </main>
  );
}
