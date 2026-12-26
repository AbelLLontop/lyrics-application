"use client";

import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Space, type LucideIcon } from "lucide-react";

import type { HeldKeys } from "@/hooks/use-game-keys";
import { GAME_KEYS, type GameKey, type GameNote } from "@/lib/game/chart";
import { formatLrcTimestamp } from "@/lib/lrc/serialize";
import { cn } from "@/lib/utils";

/** Altura (en % del panel) de la línea donde se pulsa: arriba lo que viene, abajo lo recién grabado. */
const HIT_LINE = 66;
/** Velocidad a la que bajan las notas, en % del alto por segundo. */
const SPEED = 30;
/** Margen, en segundos, para que las notas no aparezcan ni desaparezcan a la vista. */
const EDGE_SECONDS = 0.3;
const SECONDS_AHEAD = HIT_LINE / SPEED + EDGE_SECONDS;
const SECONDS_BEHIND = (100 - HIT_LINE) / SPEED + EDGE_SECONDS;

const LANES: Record<GameKey, { icon: LucideIcon; label: string }> = {
  left: { icon: ArrowLeft, label: "Flecha izquierda" },
  down: { icon: ArrowDown, label: "Flecha abajo" },
  up: { icon: ArrowUp, label: "Flecha arriba" },
  right: { icon: ArrowRight, label: "Flecha derecha" },
  space: { icon: Space, label: "Espacio" },
};

interface GamePanelProps {
  notes: readonly GameNote[];
  held: HeldKeys;
  currentTime: number;
  isPlaying: boolean;
  /** Tocar un carril equivale a pulsar su tecla (pantallas táctiles). */
  onPress: (key: GameKey) => void;
  onRelease: (key: GameKey) => void;
  onRemove: (id: number) => void;
}

/** Sección Game: un carril por tecla; las notas bajan y se graban al cruzar la línea. */
export function GamePanel({ notes, held, currentTime, isPlaying, onPress, onRelease, onRemove }: GamePanelProps) {
  const topOf = (time: number) => HIT_LINE - (time - currentTime) * SPEED;
  const visible = notes.filter(
    (n) => n.time < currentTime + SECONDS_AHEAD && n.time + n.duration > currentTime - SECONDS_BEHIND,
  );

  return (
    <>
      <div className="flex items-start gap-4 text-xs text-muted-foreground">
        <p className="flex-1">
          {isPlaying
            ? "Grabando: pulsa las flechas y Espacio al ritmo. Mantén la tecla para una nota larga."
            : "Pulsa Enter para reproducir y grabar. En pausa, haz clic en una nota para quitarla."}
        </p>
        <span className="shrink-0 tabular-nums">{notes.length === 1 ? "1 nota" : `${notes.length} notas`}</span>
      </div>

      <div className="relative -mx-2 min-h-64 flex-1 overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,#000_12%,#000_88%,transparent)]">
        <div
          aria-hidden
          className="absolute inset-x-0 h-px bg-foreground/15"
          style={{ top: `${HIT_LINE}%` }}
        />
        <div className="absolute inset-0 grid grid-cols-5">
          {GAME_KEYS.map((key) => {
            const { icon: Icon, label } = LANES[key];
            const heldSince = held[key];
            return (
              <div key={key} className="relative">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={label}
                  disabled={!isPlaying}
                  onMouseDown={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    onPress(key);
                  }}
                  onPointerUp={() => onRelease(key)}
                  onPointerCancel={() => onRelease(key)}
                  className="absolute inset-0 touch-none"
                >
                  <span
                    className={cn(
                      "absolute left-1/2 flex size-11 -translate-1/2 items-center justify-center rounded-full border transition-colors duration-75 motion-reduce:transition-none [&_svg]:size-5",
                      heldSince !== undefined
                        ? "border-(--song-accent) bg-(--song-accent)/25 text-foreground"
                        : "border-foreground/20 bg-background text-muted-foreground",
                    )}
                    style={{ top: `${HIT_LINE}%` }}
                  >
                    <Icon aria-hidden />
                  </span>
                </button>

                {heldSince !== undefined && currentTime > heldSince && (
                  <Tail top={topOf(currentTime)} bottom={topOf(heldSince)} className="bg-(--song-accent)" />
                )}

                {visible
                  .filter((n) => n.key === key)
                  .map((note) => (
                    <div key={note.id} className="pointer-events-none">
                      {note.duration > 0 && (
                        <Tail
                          top={topOf(note.time + note.duration)}
                          bottom={topOf(note.time)}
                          className="bg-foreground/35"
                        />
                      )}
                      <button
                        type="button"
                        disabled={isPlaying}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => onRemove(note.id)}
                        title="Quitar nota"
                        aria-label={`Quitar ${label.toLowerCase()} en ${formatLrcTimestamp(note.time)}`}
                        className="absolute left-1/2 flex size-8 -translate-1/2 items-center justify-center rounded-full bg-foreground text-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none enabled:pointer-events-auto enabled:hover:bg-destructive [&_svg]:size-4"
                        style={{ top: `${topOf(note.time)}%` }}
                      >
                        <Icon aria-hidden />
                      </button>
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** Cuerpo de una nota mantenida, de su final (arriba) a su comienzo (abajo). */
function Tail({ top, bottom, className }: { top: number; bottom: number; className: string }) {
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute left-1/2 w-2.5 -translate-x-1/2 rounded-full", className)}
      style={{ top: `${top}%`, height: `${bottom - top}%` }}
    />
  );
}
