"use client";

import { cn } from "@/lib/utils";

/** Velocidades disponibles: más lento para marcar pasajes rápidos. */
export const PLAYBACK_RATES = [1, 0.75, 0.5] as const;

const formatRate = (rate: number) => `${String(rate).replace(".", ",")}×`;

interface SpeedButtonProps {
  rate: number;
  onChange: (rate: number) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Cambia la velocidad en ciclo (1× → 0,75× → 0,5×). A menos de 1× se pinta del color de la canción
 * para que no se olvide. El tono no cambia y los tiempos marcados son los de la canción.
 */
export function SpeedButton({ rate, onChange, disabled, className }: SpeedButtonProps) {
  const index = PLAYBACK_RATES.findIndex((r) => r === rate);
  const next = PLAYBACK_RATES[(index + 1) % PLAYBACK_RATES.length];
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onChange(next)}
      disabled={disabled}
      aria-label={`Velocidad ${formatRate(rate)}. Cambiar a ${formatRate(next)}`}
      title="Velocidad: más lento para marcar pasajes rápidos (sin cambiar el tono)"
      className={cn(
        "inline-flex h-8 min-w-11 items-center justify-center rounded-full px-2 text-xs font-medium tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none disabled:opacity-40",
        rate < 1 ? "bg-(--song-accent)/15 text-(--song-accent)" : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      {formatRate(rate)}
    </button>
  );
}
