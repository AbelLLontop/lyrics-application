"use client";

import { memo, useRef, useState } from "react";

import { formatTime } from "@/lib/format-time";
import { cn } from "@/lib/utils";

/** Barras de reserva mientras se decodifica el audio (o si no se puede): una línea discreta. */
const PLACEHOLDER_BARS = 110;
const BAR_WIDTH = 2;
const BAR_GAP = 3;
const HEIGHT = 28;
/** Salto de las flechas del teclado, en segundos. */
const KEY_STEP = 5;

interface WaveformSeekBarProps {
  /** Alturas 0–1 (`computePeaks`); `null` mientras no hay forma de onda. */
  peaks: number[] | null;
  currentTime: number;
  duration: number;
  onSeek: (seconds: number) => void;
  /** Tiempos ya marcados: se señalan bajo la onda. */
  marks?: readonly number[];
  disabled?: boolean;
  className?: string;
}

/**
 * Barra de posición dibujada como forma de onda. La parte reproducida se pinta encima recortando una
 * segunda copia de las barras, así lo único que cambia a cada frame es un ancho.
 */
export function WaveformSeekBar({
  peaks,
  currentTime,
  duration,
  onSeek,
  marks = [],
  disabled,
  className,
}: WaveformSeekBarProps) {
  const ref = useRef<HTMLDivElement>(null);
  // Mientras se arrastra, se muestra la posición del puntero en vez del tiempo real.
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const shown = scrubbing ?? currentTime;
  const progress = duration > 0 ? Math.min(1, Math.max(0, shown / duration)) : 0;

  const timeAt = (clientX: number) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * duration;
  };

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Posición de la canción"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={`${formatTime(shown)} de ${formatTime(duration)}`}
      aria-disabled={disabled || undefined}
      onPointerDown={(e) => {
        if (disabled || e.button !== 0) return;
        // Sin foco tras el clic: Espacio y Enter siguen siendo atajos globales.
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setScrubbing(timeAt(e.clientX));
      }}
      onPointerMove={(e) => {
        if (scrubbing !== null) setScrubbing(timeAt(e.clientX));
      }}
      onPointerUp={(e) => {
        if (scrubbing === null) return;
        onSeek(timeAt(e.clientX));
        setScrubbing(null);
      }}
      onPointerCancel={() => setScrubbing(null)}
      onKeyDown={(e) => {
        if (disabled) return;
        const target =
          e.key === "ArrowLeft" || e.key === "ArrowDown"
            ? currentTime - KEY_STEP
            : e.key === "ArrowRight" || e.key === "ArrowUp"
              ? currentTime + KEY_STEP
              : e.key === "Home"
                ? 0
                : e.key === "End"
                  ? duration
                  : null;
        if (target === null) return;
        e.preventDefault();
        onSeek(Math.min(duration, Math.max(0, target)));
      }}
      className={cn(
        "group relative h-9 cursor-pointer touch-none rounded-sm select-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
        disabled && "pointer-events-none opacity-50",
        className,
      )}
    >
      <Bars peaks={peaks} className="text-foreground/16 transition-colors group-hover:text-foreground/24" />
      <div className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${progress * 100}%` }}>
        {/* La copia ocupa el ancho total de la barra aunque su recorte sea más estrecho. */}
        <div className="h-full" style={{ width: progress > 0 ? `${100 / progress}%` : 0 }}>
          <Bars peaks={peaks} className="text-foreground" />
        </div>
      </div>
      {duration > 0 &&
        marks.map((time, i) => (
          <span
            key={i}
            aria-hidden
            className="absolute -bottom-1 size-1 -translate-x-1/2 rounded-full bg-(--song-accent)"
            style={{ left: `${Math.min(100, (time / duration) * 100)}%` }}
          />
        ))}
    </div>
  );
}

/** Las barras en sí: memoizadas, solo cambian al cargar otra canción. */
const Bars = memo(function Bars({ peaks, className }: { peaks: number[] | null; className?: string }) {
  const values = peaks ?? Array.from({ length: PLACEHOLDER_BARS }, () => 0.12);
  const step = BAR_WIDTH + BAR_GAP;
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${values.length * step} ${HEIGHT}`}
      preserveAspectRatio="none"
      className={cn("absolute inset-0 size-full fill-current", className)}
    >
      {values.map((value, i) => {
        const h = Math.max(2, value * HEIGHT);
        return <rect key={i} x={i * step} y={(HEIGHT - h) / 2} width={BAR_WIDTH} height={h} rx={1} />;
      })}
    </svg>
  );
});
