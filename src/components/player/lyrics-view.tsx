import type { LrcLine } from "@/lib/lrc/types";
import { cn } from "@/lib/utils";

interface LyricsViewProps {
  lines: LrcLine[];
  className?: string;
}

/**
 * Lista de líneas de la letra.
 * Fase 1: estática. La fase 2 añadirá `activeIndex`, resaltado y autoscroll.
 */
export function LyricsView({ lines, className }: LyricsViewProps) {
  return (
    <ol className={cn("space-y-4 overflow-y-auto", className)} aria-label="Letra">
      {lines.map((line) => (
        <li
          key={line.id}
          className={cn(
            "text-2xl font-bold leading-snug text-foreground/80 sm:text-3xl",
            !line.text && "text-muted-foreground",
          )}
        >
          {line.text || "♪"}
        </li>
      ))}
    </ol>
  );
}
