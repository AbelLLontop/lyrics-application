"use client";

import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface LyricsInputProps {
  text: string;
  onTextChange: (text: string) => void;
  lineCount: number;
  onDone: () => void;
  /** Solo si ya había letra: vuelve a ella sin cambios. */
  onCancel?: () => void;
}

/** Panel izquierdo mientras se pega o corrige la letra. */
export function LyricsInput({ text, onTextChange, lineCount, onDone, onCancel }: LyricsInputProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <Label htmlFor="lyrics-text" className="sr-only">
        Letra
      </Label>
      <Textarea
        id="lyrics-text"
        autoFocus
        value={text}
        onChange={(e) => onTextChange(e.target.value)}
        placeholder={"Pega aquí la letra, un verso por línea.\n\nUna línea en blanco = pausa instrumental."}
        className="min-h-60 flex-1 resize-none text-base leading-relaxed"
      />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <span className="mr-auto text-xs text-muted-foreground">
          {lineCount === 1 ? "1 línea" : `${lineCount} líneas`}
        </span>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button disabled={lineCount === 0} onClick={onDone}>
          Empezar a marcar
          <ArrowRight />
        </Button>
      </div>
    </div>
  );
}
