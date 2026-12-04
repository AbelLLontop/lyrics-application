"use client";

import { Pause, Play, RotateCcw, RotateCw } from "lucide-react";

import { WaveformSeekBar } from "@/components/player/waveform-seek-bar";
import { formatTime } from "@/lib/format-time";
import type { AudioPlayer } from "@/hooks/use-audio-player";
import { cn } from "@/lib/utils";

type AudioControlsProps = Pick<
  AudioPlayer,
  "isReady" | "isPlaying" | "currentTime" | "duration" | "toggle" | "seek"
> & {
  /** Segundos de los botones de retroceder/avanzar. */
  skipSeconds?: number;
  /** Forma de onda (`computePeaks`); sin ella, la barra es una línea simple. */
  peaks?: number[] | null;
  /** Tiempos marcados, señalados bajo la onda. */
  marks?: readonly number[];
  className?: string;
};

const iconButton =
  "inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none disabled:opacity-40 [&_svg]:size-4";

export function AudioControls({
  isReady,
  isPlaying,
  currentTime,
  duration,
  toggle,
  seek,
  skipSeconds = 5,
  peaks = null,
  marks,
  className,
}: AudioControlsProps) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3 sm:gap-4", className)}>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          className={iconButton}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => seek(currentTime - skipSeconds)}
          disabled={!isReady}
          aria-label={`Retroceder ${skipSeconds} segundos`}
        >
          <RotateCcw />
        </button>
        <button
          type="button"
          className="inline-flex size-10 items-center justify-center rounded-full bg-foreground text-background transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none active:scale-95 disabled:opacity-40 motion-reduce:transition-none"
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggle}
          disabled={!isReady}
          aria-label={isPlaying ? "Pausar" : "Reproducir"}
        >
          {isPlaying ? <Pause className="size-4 fill-current" /> : <Play className="size-4 translate-x-px fill-current" />}
        </button>
        <button
          type="button"
          className={iconButton}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => seek(currentTime + skipSeconds)}
          disabled={!isReady}
          aria-label={`Avanzar ${skipSeconds} segundos`}
        >
          <RotateCw />
        </button>
      </div>

      <span className="w-9 shrink-0 text-right text-xs text-muted-foreground tabular-nums">{formatTime(currentTime)}</span>
      <WaveformSeekBar
        peaks={peaks}
        currentTime={currentTime}
        duration={duration}
        onSeek={seek}
        marks={marks}
        disabled={!isReady}
        className="min-w-0 flex-1"
      />
      <span className="w-9 shrink-0 text-xs text-muted-foreground tabular-nums">{formatTime(duration)}</span>
    </div>
  );
}
