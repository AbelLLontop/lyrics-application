"use client";

import { memo, useEffect, useRef, useState } from "react";
import { AudioWaveform, Eraser, Minus, Pencil, Plus, Trash2 } from "lucide-react";

import {
  effectiveLineTime,
  type EditorCursor,
  type EditorLine,
  type SyncEditorAction,
  type SyncGranularity,
} from "@/lib/editor/sync-editor";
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
  /** Lleva el cursor a una línea (o palabra, o sílaba) para volver a marcar desde ahí. Debe ser estable. */
  onSelect: (line: number, word?: number, syllable?: number) => void;
  onSeek: (seconds: number) => void;
  /** Abre el verso en la onda ampliada para afinar sus marcas con el ratón. Debe ser estable. */
  onFineTune: (line: number) => void;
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
  onSelect,
  onSeek,
  onFineTune,
  className,
}: SyncLineListProps) {
  const containerRef = useRef<HTMLOListElement>(null);
  const rowRefs = useRef<Array<HTMLLIElement | null>>([]);
  // Verso cuyo texto se está corrigiendo aquí mismo (por id: sobrevive a que cambien los índices).
  const [editingId, setEditingId] = useState<string | null>(null);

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
      className={cn("relative overflow-y-auto pb-[40dvh] [scrollbar-width:none]", className)}
    >
      {lines.map((line, index) => {
        const isCursor = index === cursor.line;
        const showWords = granularity !== "line" && line.words.length > 0;
        const isPlaying = index === playingIndex;
        const isWrong = outOfOrder.has(index);
        const lineTime = effectiveLineTime(line);
        return (
          <li
            key={line.id}
            ref={(el) => void (rowRefs.current[index] = el)}
            aria-current={isCursor ? "step" : undefined}
            className="group relative grid grid-cols-[4.25rem_minmax(0,1fr)] items-baseline gap-x-2 py-1.5"
          >
            <button
              type="button"
              disabled={lineTime === null}
              onClick={() => lineTime !== null && onSeek(lineTime)}
              title={lineTime === null ? "Sin marcar" : "Escuchar desde aquí"}
              className={cn(
                "rounded-sm text-left text-xs tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
                lineTime === null ? "text-foreground/20" : "text-muted-foreground hover:text-foreground",
                isPlaying && "text-foreground",
                isWrong && "text-destructive",
              )}
            >
              {isCursor && lineTime === null ? (
                <span className="inline-block size-1.5 -translate-y-px rounded-full bg-(--song-accent)" aria-label="Siguiente" />
              ) : lineTime === null ? (
                "—"
              ) : (
                formatLrcTimestamp(lineTime)
              )}
            </button>

            {editingId === line.id ? (
              <LineTextInput
                text={line.text}
                onDone={(text) => {
                  setEditingId(null);
                  if (text !== null) dispatch({ type: "editLine", index, text });
                }}
              />
            ) : showWords && granularity === "syllable" ? (
              <span
                className="flex min-w-0 flex-wrap text-[0.95rem] leading-relaxed"
                onDoubleClick={() => setEditingId(line.id)}
              >
                {line.words.map((word, wordIndex) => {
                  const trailing = word.text.slice(word.text.trimEnd().length);
                  return (
                    // Una palabra = sus sílabas juntas, separadas por un punto discreto.
                    <span key={wordIndex} className="whitespace-pre">
                      {word.syllables.map((syllable, syllableIndex) => {
                        const isNext = isCursor && cursor.word === wordIndex && cursor.syllable === syllableIndex;
                        const isLast = syllableIndex === word.syllables.length - 1;
                        return (
                          <span key={syllableIndex}>
                            {syllableIndex > 0 && (
                              <span aria-hidden className="text-foreground/25">
                                ·
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelect(index, wordIndex, syllableIndex)}
                              title={
                                syllable.time === null
                                  ? "Sin marcar: marcar desde aquí"
                                  : `${formatLrcTimestamp(syllable.time)}: volver a marcar`
                              }
                              className={cn(
                                "rounded-sm underline-offset-[6px] transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
                                syllable.time === null ? "text-foreground/35" : "text-foreground/85",
                                syllable.time !== null &&
                                  "underline [text-decoration-color:var(--song-accent)] [text-decoration-thickness:2px]",
                                isNext && "bg-foreground/12 text-foreground",
                              )}
                            >
                              {isLast ? syllable.text.trimEnd() : syllable.text}
                            </button>
                          </span>
                        );
                      })}
                      {trailing}
                    </span>
                  );
                })}
              </span>
            ) : showWords ? (
              <span
                className="flex min-w-0 flex-wrap text-[0.95rem] leading-relaxed"
                onDoubleClick={() => setEditingId(line.id)}
              >
                {line.words.map((word, wordIndex) => {
                  const isNext = isCursor && cursor.word === wordIndex;
                  return (
                    <button
                      key={wordIndex}
                      type="button"
                      onClick={() => onSelect(index, wordIndex)}
                      title={word.time === null ? "Sin marcar: marcar desde aquí" : `${formatLrcTimestamp(word.time)}: volver a marcar`}
                      className={cn(
                        "rounded-sm whitespace-pre transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
                        word.time === null ? "text-foreground/35" : "text-foreground/85",
                        isNext && "bg-foreground/12 text-foreground",
                      )}
                    >
                      {/* Las marcadas llevan una raya del color de la canción debajo (sin el espacio final). */}
                      <span
                        className={cn(
                          "underline-offset-[6px]",
                          word.time !== null &&
                            "underline [text-decoration-color:var(--song-accent)] [text-decoration-thickness:2px]",
                        )}
                      >
                        {word.text.trimEnd()}
                      </span>
                      {word.text.slice(word.text.trimEnd().length)}
                    </button>
                  );
                })}
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onSelect(index)}
                onDoubleClick={() => setEditingId(line.id)}
                title="Volver a marcar desde esta línea (doble clic para corregir el texto)"
                className={cn(
                  "min-w-0 truncate rounded-sm text-left text-[0.95rem] transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
                  isPlaying || isCursor ? "text-foreground" : lineTime === null ? "text-foreground/40" : "text-foreground/60",
                  isPlaying && "font-semibold",
                )}
              >
                {line.text || "♪"}
              </button>
            )}

            {/* Flotan sobre el final del verso al pasar el ratón: no le quitan sitio al texto. */}
            <span className={cn("absolute top-1/2 right-0 flex -translate-y-1/2 bg-background pl-1 opacity-0 shadow-[-1rem_0_1rem_var(--background)] transition-opacity pointer-events-none group-hover:pointer-events-auto focus-within:pointer-events-auto group-hover:opacity-100 focus-within:opacity-100", editingId === line.id && "hidden")}>
              {[
                ...(lineTime !== null
                  ? [
                      { label: "Afinar con la onda", icon: AudioWaveform, fineTune: true },
                      { label: `Adelantar ${NUDGE_STEP} s`, icon: Minus, action: { type: "nudge", index, delta: -NUDGE_STEP } },
                      { label: `Retrasar ${NUDGE_STEP} s`, icon: Plus, action: { type: "nudge", index, delta: NUDGE_STEP } },
                      { label: "Quitar marca", icon: Eraser, action: { type: "clearTime", index } },
                    ]
                  : []),
                { label: "Corregir texto", icon: Pencil, edit: true },
                { label: "Eliminar verso", icon: Trash2, action: { type: "removeLine", index } },
              ].map(({ label, icon: Icon, action, edit, fineTune }: { label: string; icon: typeof Pencil; action?: unknown; edit?: boolean; fineTune?: boolean }) => (
                  <button
                    key={label}
                    type="button"
                    aria-label={label}
                    title={label}
                    onClick={() =>
                      fineTune ? onFineTune(index) : edit ? setEditingId(line.id) : dispatch(action as SyncEditorAction)
                    }
                    className="inline-flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                  >
                    <Icon className="size-3.5" />
                  </button>
                ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
});

/** Campo para corregir un verso: Enter o salir guardan; Escape cancela (`onDone(null)`). */
function LineTextInput({ text, onDone }: { text: string; onDone: (text: string | null) => void }) {
  const done = useRef(false);
  const finish = (value: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(value);
  };
  return (
    <input
      autoFocus
      defaultValue={text}
      aria-label="Texto del verso"
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(e.currentTarget.value);
        else if (e.key === "Escape") finish(null);
      }}
      onBlur={(e) => finish(e.currentTarget.value)}
      className="min-w-0 border-b border-(--song-accent) bg-transparent pb-0.5 text-[0.95rem] text-foreground focus-visible:outline-none"
    />
  );
}
