"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { formatTime } from "@/lib/format-time";
import type { AudioPlayer } from "@/hooks/use-audio-player";

type AudioControlsProps = Pick<
  AudioPlayer,
  "isReady" | "isPlaying" | "currentTime" | "duration" | "toggle" | "seek"
>;

const firstValue = (value: number | readonly number[]) => (Array.isArray(value) ? value[0] : value) as number;

export function AudioControls({ isReady, isPlaying, currentTime, duration, toggle, seek }: AudioControlsProps) {
  // Mientras se arrastra, el slider muestra su propio valor en vez del tiempo real.
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const shown = scrubbing ?? currentTime;

  return (
    <div className="flex items-center gap-4">
      <Button
        size="icon-lg"
        className="rounded-full"
        onClick={toggle}
        disabled={!isReady}
        aria-label={isPlaying ? "Pausar" : "Reproducir"}
      >
        {isPlaying ? <Pause className="fill-current" /> : <Play className="fill-current" />}
      </Button>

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
