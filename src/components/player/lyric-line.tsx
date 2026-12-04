"use client";

import { memo, useMemo } from "react";

import { getWordSpans, wordProgress } from "@/lib/lrc/karaoke";
import type { LrcLine } from "@/lib/lrc/types";
import { cn } from "@/lib/utils";

export type LyricLineStatus = "past" | "active" | "future";

interface LyricLineProps {
  line: LrcLine;
  status: LyricLineStatus;
  /**
   * Tiempo actual, solo para la línea activa con tiempos por palabra; en el resto pásalo como 0
   * para que `memo` evite re-renderizarlas a cada frame.
   */
  time: number;
  /** Inicio de la línea siguiente: limita la duración de la última palabra. */
  nextLineTime?: number;
  onSelect: (time: number) => void;
}

export const LyricLine = memo(function LyricLine({ line, status, time, nextLineTime, onSelect }: LyricLineProps) {
  const spans = useMemo(() => getWordSpans(line, nextLineTime), [line, nextLineTime]);
  const isKaraoke = status === "active" && spans.length > 0;

  return (
    <button
      type="button"
      aria-current={status === "active" ? "true" : undefined}
      // Evita que el clic deje el foco en la línea: así Espacio sigue siendo play/pausa.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onSelect(line.time)}
      className={cn(
        "w-full origin-left rounded-md py-1 text-left text-2xl leading-snug font-bold transition-all duration-300 sm:text-3xl",
        "hover:text-foreground/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        status === "active" && "scale-[1.03] text-foreground",
        status === "past" && "text-foreground/40",
        status === "future" && "text-foreground/25",
      )}
    >
      {!line.text ? (
        <span aria-label="Instrumental">♪</span>
      ) : isKaraoke ? (
        // El texto accesible es la línea entera; los fragmentos solo pintan el progreso.
        <span aria-label={line.text}>
          {spans.map((span, i) => (
            <KaraokeWord key={i} text={span.text} progress={wordProgress(span, time)} />
          ))}
        </span>
      ) : (
        line.text
      )}
    </button>
  );
});

/** Palabra que se "llena" de izquierda a derecha según `progress` (0–1). */
function KaraokeWord({ text, progress }: { text: string; progress: number }) {
  const pct = `${(progress * 100).toFixed(1)}%`;
  return (
    <span
      aria-hidden
      className="bg-clip-text text-transparent"
      style={{
        backgroundImage: `linear-gradient(90deg, var(--foreground) ${pct}, color-mix(in oklch, var(--foreground) 35%, transparent) ${pct})`,
      }}
    >
      {text}
    </span>
  );
}
