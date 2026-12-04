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

/** Colores: variables CSS `--lyric-active`, `--lyric-past` y `--lyric-future` (las define `LyricsView`). */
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
        "w-full origin-left rounded-md py-1 text-left text-2xl leading-snug font-bold tracking-tight sm:text-3xl",
        "transition-[color,scale] duration-300 motion-reduce:transition-none",
        "hover:text-(--lyric-active) focus-visible:ring-2 focus-visible:ring-(--lyric-active) focus-visible:outline-none",
        status === "active" && "scale-[1.03] text-(--lyric-active) motion-reduce:scale-100",
        status === "past" && "text-(--lyric-past)",
        status === "future" && "text-(--lyric-future)",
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
        backgroundImage: `linear-gradient(90deg, var(--lyric-active) ${pct}, var(--lyric-future) ${pct})`,
      }}
    >
      {text}
    </span>
  );
}
