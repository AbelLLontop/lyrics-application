"use client";

import { Label } from "@/components/ui/label";
import { pillButton, textButton } from "@/components/workspace/button-styles";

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
}

/** Panel izquierdo mientras se pega o corrige la letra: una hoja en blanco, sin caja. */
export function LyricsInput({ text, onTextChange, lineCount, sectionNotes = 0, onDone, isNew, onCancel }: LyricsInputProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 pb-4">
      <Label htmlFor="lyrics-text" className="text-xs font-normal text-muted-foreground">
        {isNew
          ? "Pega la letra, un verso por línea. Deja una línea en blanco para las pausas."
          : "Corrige la letra y mírala a la derecha. Lo que no cambies conserva sus marcas."}
      </Label>
      <textarea
        id="lyrics-text"
        autoFocus
        value={text}
        onChange={(e) => onTextChange(e.target.value)}
        placeholder={"Caminando por la orilla del mar\nLa luna nos mira sin hablar\n\nNoches de verano sin final"}
        className="min-h-48 flex-1 resize-none rounded-md bg-transparent text-[0.95rem] leading-[1.9] text-foreground placeholder:text-foreground/20 focus-visible:outline-none"
      />
      <div className="flex items-center gap-2">
        <span className="mr-auto text-xs text-muted-foreground">
          {lineCount === 1 ? "1 verso" : `${lineCount} versos`}
          {sectionNotes > 0 &&
            ` (se quitan ${sectionNotes === 1 ? "1 anotación" : `${sectionNotes} anotaciones`} entre corchetes)`}
        </span>
        {onCancel && (
          <button type="button" className={textButton} onClick={onCancel}>
            Cancelar
          </button>
        )}
        <button type="button" className={pillButton} disabled={lineCount === 0} onClick={onDone}>
          {isNew ? "Empezar a marcar" : "Listo"}
        </button>
      </div>
    </div>
  );
}
