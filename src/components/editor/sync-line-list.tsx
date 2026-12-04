"use client";

import { memo, useEffect, useRef } from "react";
import { Minus, Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { EditorCursor, EditorLine, SyncEditorAction, SyncGranularity } from "@/lib/editor/sync-editor";
import { formatLrcTimestamp } from "@/lib/lrc/serialize";
import { cn } from "@/lib/utils";

/** Paso de los botones de ajuste fino, en segundos. */
const NUDGE_STEP = 0.1;

interface SyncLineListProps {
  lines: EditorLine[];
  /** Próxima posición a marcar. */
  cursor: EditorCursor;
  granularity: SyncGranularity;
  /** Línea que suena ahora según los tiempos ya marcados; -1 si ninguna. */
  playingIndex: number;
  outOfOrder: Set<number>;
  dispatch: (action: SyncEditorAction) => void;
  onSeek: (seconds: number) => void;
  className?: string;
}

/** Lista de líneas del editor. Memoizada: el padre se re-renderiza a cada frame. */
export const SyncLineList = memo(function SyncLineList({
  lines,
  cursor,
  granularity,
  playingIndex,
  outOfOrder,
  dispatch,
  onSeek,
  className,
}: SyncLineListProps) {
  const containerRef = useRef<HTMLOListElement>(null);
  const rowRefs = useRef<Array<HTMLLIElement | null>>([]);

  // Mantiene la próxima línea a marcar en el tercio superior.
  useEffect(() => {
    const container = containerRef.current;
    const row = rowRefs.current[Math.min(cursor.line, lines.length - 1)];
    if (!container || !row) return;
    const top = Math.max(0, row.offsetTop - container.clientHeight / 3);
    const isJump = Math.abs(top - container.scrollTop) > container.clientHeight;
    container.scrollTo({ top, behavior: isJump ? "auto" : "smooth" });
  }, [cursor.line, lines.length]);

  return (
    <ol
      ref={containerRef}
      aria-label="Líneas a sincronizar"
      // Los clics no se quedan con el foco: así Enter/Espacio siguen siendo atajos globales.
      onMouseDown={(e) => {
        if ((e.target as Element).closest("button")) e.preventDefault();
      }}
      className={cn("relative overflow-y-auto py-2 pb-[40dvh] [scrollbar-width:thin]", className)}
    >
      {lines.map((line, index) => {
        const isCursor = index === cursor.line;
        const showWords = granularity === "word" && line.words.length > 0;
        const isPlaying = index === playingIndex;
        const isWrong = outOfOrder.has(index);
        return (
          <li
            key={line.id}
            ref={(el) => void (rowRefs.current[index] = el)}
            aria-current={isCursor ? "step" : undefined}
            className={cn(
              "group flex items-center gap-2 border-l-2 px-3 py-1.5",
              isCursor ? "border-primary bg-primary/10" : "border-transparent",
            )}
          >
            <button
              type="button"
              disabled={line.time === null}
              onClick={() => line.time !== null && onSeek(line.time)}
              title={line.time === null ? "Sin marcar" : "Ir a este tiempo"}
              className={cn(
                "w-[4.75rem] shrink-0 rounded px-1 text-left font-mono text-xs tabular-nums",
                "enabled:hover:bg-muted disabled:text-muted-foreground/50",
                isWrong && "text-destructive",
              )}
            >
              {line.time === null ? "--:--.--" : formatLrcTimestamp(line.time)}
            </button>

            {showWords ? (
              <span className="flex min-w-0 flex-1 flex-wrap px-1 text-base">
                {line.words.map((word, wordIndex) => (
                  <button
                    key={wordIndex}
                    type="button"
                    onClick={() => dispatch({ type: "setCursor", line: index, word: wordIndex })}
                    title={word.time === null ? "Sin marcar: marcar desde aquí" : formatLrcTimestamp(word.time)}
                    className={cn(
                      "rounded whitespace-pre transition-colors hover:bg-muted",
                      word.time === null ? "text-foreground/40" : "text-foreground",
                      isCursor && cursor.word === wordIndex && "bg-primary text-primary-foreground hover:bg-primary/80",
                    )}
                  >
                    {word.text}
                  </button>
                ))}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => dispatch({ type: "setCursor", line: index })}
                title="Marcar desde esta línea"
                className={cn(
                  "min-w-0 flex-1 truncate rounded px-1 text-left text-base transition-colors hover:bg-muted",
                  isPlaying ? "font-semibold text-foreground" : "text-foreground/60",
                  !line.text && "text-muted-foreground",
                )}
              >
                {line.text || "♪ (pausa)"}
              </button>
            )}

            {line.time !== null && (
              <span className="flex shrink-0 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Adelantar ${NUDGE_STEP} s`}
                  onClick={() => dispatch({ type: "nudge", index, delta: -NUDGE_STEP })}
                >
                  <Minus />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Retrasar ${NUDGE_STEP} s`}
                  onClick={() => dispatch({ type: "nudge", index, delta: NUDGE_STEP })}
                >
                  <Plus />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Quitar marca"
                  onClick={() => dispatch({ type: "clearTime", index })}
                >
                  <X />
                </Button>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
});
