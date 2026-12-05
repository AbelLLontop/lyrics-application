"use client";

import { FileText } from "lucide-react";

import { Label } from "@/components/ui/label";
import { FileDropzone } from "@/components/player/file-dropzone";
import { pillButton, textButton } from "@/components/workspace/button-styles";
import { cn } from "@/lib/utils";

interface LyricsInputProps {
  text: string;
  onTextChange: (text: string) => void;
  lineCount: number;
  /** Anotaciones entre corchetes ("[Coro]") que se van a quitar. */
  sectionNotes?: number;
  onDone: () => void;
  /** Primera vez (no había letra): el botón invita a empezar a marcar. */
  isNew: boolean;
  /** Solo si ya había letra: vuelve a ella sin cambios. */
  onCancel?: () => void;
  /** Un `.lrc` elegido o soltado aquí: trae la letra (y sus marcas) en lugar de pegarla. */
  onFiles: (files: File[]) => void;
}

/**
 * Panel izquierdo mientras se pega o corrige la letra: una hoja en blanco, sin caja. También es donde se
 * abre un `.lrc` que ya se tenga (botón o soltándolo encima).
 */
export function LyricsInput({
  text,
  onTextChange,
  lineCount,
  sectionNotes = 0,
  onDone,
  isNew,
  onCancel,
  onFiles,
}: LyricsInputProps) {
  return (
    <FileDropzone onFiles={onFiles} accept=".lrc" className="flex min-h-0 flex-1 flex-col gap-3 pb-4">
      {({ open, isDragging }) => (
        <>
          <Label htmlFor="lyrics-text" className="block text-xs leading-relaxed font-normal text-muted-foreground">
            {isNew
              ? "Pega la letra, un verso por línea. Deja una línea en blanco para las pausas."
              : "Corrige la letra y mírala a la derecha. Lo que no cambies conserva sus marcas."}
          </Label>
          <div className="relative flex min-h-48 flex-1">
            <textarea
              id="lyrics-text"
              autoFocus
              value={text}
              onChange={(e) => onTextChange(e.target.value)}
              placeholder={"Caminando por la orilla del mar\nLa luna nos mira sin hablar\n\nNoches de verano sin final"}
              className={cn(
                "flex-1 resize-none rounded-md bg-transparent text-[0.95rem] leading-[1.9] text-foreground transition-opacity placeholder:text-foreground/20 focus-visible:outline-none",
                isDragging && "opacity-20",
              )}
            />
            {isDragging && (
              <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-2xl font-extrabold tracking-[-0.03em] text-(--song-accent)">
                Suelta tu .lrc aquí.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="mr-auto text-xs text-muted-foreground">
              {lineCount === 1 ? "1 verso" : `${lineCount} versos`}
              {sectionNotes > 0 &&
                ` (se quitan ${sectionNotes === 1 ? "1 anotación" : `${sectionNotes} anotaciones`} entre corchetes)`}
            </span>
            <button
              type="button"
              className={textButton}
              onClick={open}
              title={isNew ? "¿Ya la tienes sincronizada? Ábrela y sigue desde ahí" : "Reemplaza la letra y las marcas"}
            >
              <FileText />
              Abrir .lrc
            </button>
            {onCancel && (
              <button type="button" className={textButton} onClick={onCancel}>
                Cancelar
              </button>
            )}
            <button type="button" className={pillButton} disabled={lineCount === 0} onClick={onDone}>
              {isNew ? "Empezar a marcar" : "Listo"}
            </button>
          </div>
        </>
      )}
    </FileDropzone>
  );
}
