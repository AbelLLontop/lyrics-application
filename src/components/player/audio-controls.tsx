"use client";

import { useState } from "react";
import { Pause, Play, RotateCcw, RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { formatTime } from "@/lib/format-time";
import type { AudioPlayer } from "@/hooks/use-audio-player";

type AudioControlsProps = Pick<
  AudioPlayer,
  "isReady" | "isPlaying" | "currentTime" | "duration" | "toggle" | "seek"
> & {
  /** Segundos de los botones de retroceder/avanzar. */
  skipSeconds?: number;
};

const firstValue = (value: number | readonly number[]) => (Array.isArray(value) ? value[0] : value) as number;

export function AudioControls({
  isReady,
  isPlaying,
  currentTime,
  duration,
  toggle,
  seek,
  skipSeconds = 5,
}: AudioControlsProps) {
  // Mientras se arrastra, el slider muestra su propio valor en vez del tiempo real.
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const shown = scrubbing ?? currentTime;

  return (
    <div className="flex items-center gap-2 sm:gap-4">
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => seek(currentTime - skipSeconds)}
          disabled={!isReady}
          aria-label={`Retroceder ${skipSeconds} segundos`}
        >
          <RotateCcw />
        </Button>
        <Button
          size="icon-lg"
          className="size-11 rounded-full transition-transform active:scale-95"
          onClick={toggle}
          disabled={!isReady}
          aria-label={isPlaying ? "Pausar" : "Reproducir"}
        >
          {isPlaying ? <Pause className="size-5 fill-current" /> : <Play className="size-5 translate-x-px fill-current" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => seek(currentTime + skipSeconds)}
          disabled={!isReady}
          aria-label={`Avanzar ${skipSeconds} segundos`}
        >
          <RotateCw />
        </Button>
      </div>

      <span className="w-10 text-right font-mono text-xs tabular-nums text-muted-foreground">
        {formatTime(shown)}
      </span>
      <Slider
        aria-label="Posición de la canción"
        className="flex-1"
        min={0}
        max={duration || 1}
        step={0.1}
        value={Math.min(shown, duration || 1)}
        disabled={!isReady}
        onValueChange={(value) => setScrubbing(firstValue(value))}
        onValueCommitted={(value) => {
          seek(firstValue(value));
          setScrubbing(null);
        }}
      />
      <span className="w-10 font-mono text-xs tabular-nums text-muted-foreground">{formatTime(duration)}</span>
    </div>
  );
}
