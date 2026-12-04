"use client";

import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FileDropzone } from "@/components/player/file-dropzone";
import type { LrcMetadata } from "@/lib/lrc/types";

interface LyricsSetupProps {
  text: string;
  onTextChange: (text: string) => void;
  metadata: LrcMetadata;
  onMetadataChange: (metadata: LrcMetadata) => void;
  audioName?: string;
  onFiles: (files: File[]) => void;
  lineCount: number;
  onStart: () => void;
}

/** Paso 1 del editor: audio, metadatos y letra en texto plano. */
export function LyricsSetup({
  text,
  onTextChange,
  metadata,
  onMetadataChange,
  audioName,
  onFiles,
  lineCount,
  onStart,
}: LyricsSetupProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-6">
      <FileDropzone
        compact={Boolean(audioName)}
        audioName={audioName}
        onFiles={onFiles}
        title="Arrastra aquí el audio de la canción"
        description="Opcional: añade también un .lrc para re-sincronizarlo o corregirlo."
        lrcPlaceholder=".lrc (opcional)"
        className={audioName ? undefined : "p-6"}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="lrc-title">Título</Label>
          <Input
            id="lrc-title"
            value={metadata.title ?? ""}
            onChange={(e) => onMetadataChange({ ...metadata, title: e.target.value })}
            placeholder="Nombre de la canción"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="lrc-artist">Artista</Label>
          <Input
            id="lrc-artist"
            value={metadata.artist ?? ""}
            onChange={(e) => onMetadataChange({ ...metadata, artist: e.target.value })}
            placeholder="Intérprete"
          />
        </div>
      </div>

      <div className="flex min-h-64 flex-1 flex-col gap-1.5">
        <Label htmlFor="lrc-text">Letra</Label>
        <Textarea
          id="lrc-text"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder={"Pega aquí la letra, un verso por línea.\n\nDeja una línea en blanco donde haya una pausa instrumental."}
          className="flex-1 resize-none font-mono text-sm"
        />
        <p className="text-xs text-muted-foreground">
          {lineCount === 1 ? "1 línea" : `${lineCount} líneas`} para sincronizar
        </p>
      </div>

      <Button size="lg" className="self-end" disabled={lineCount === 0} onClick={onStart}>
        Empezar a sincronizar
        <ArrowRight />
      </Button>
    </div>
  );
}
