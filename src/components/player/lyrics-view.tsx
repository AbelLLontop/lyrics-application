"use client";

import { memo, useEffect, useRef, useState } from "react";
import { LocateFixed } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { LrcLine } from "@/lib/lrc/types";
import { cn } from "@/lib/utils";

/** Tras un scroll manual, cuánto tiempo se respeta antes de volver a seguir la letra. */
const MANUAL_SCROLL_PAUSE_MS = 4000;
/** Posición vertical (fracción del alto visible) donde se coloca la línea activa. */
const ACTIVE_LINE_ANCHOR = 0.4;

interface LyricsViewProps {
  lines: LrcLine[];
  /** Línea que está sonando; -1 antes de la primera. */
  activeIndex: number;
  /** Salta al inicio de una línea. Debe ser estable (useCallback) para que `memo` funcione. */
  onSeek: (seconds: number) => void;
  className?: string;
}

/**
 * Letra con la línea activa resaltada y autoscroll que la mantiene a la vista.
 * Memoizado: el padre se re-renderiza a cada frame, pero esto solo cambia con `activeIndex`.
 */
export const LyricsView = memo(function LyricsView({ lines, activeIndex, onSeek, className }: LyricsViewProps) {
  const containerRef = useRef<HTMLOListElement>(null);
  const lineRefs = useRef<Array<HTMLLIElement | null>>([]);
  const [isFollowing, setIsFollowing] = useState(true);
  const resumeTimer = useRef<number | undefined>(undefined);

  // Un scroll manual (rueda, táctil, teclado) pausa el seguimiento durante un rato.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const pause = () => {
      setIsFollowing(false);
      window.clearTimeout(resumeTimer.current);
      resumeTimer.current = window.setTimeout(() => setIsFollowing(true), MANUAL_SCROLL_PAUSE_MS);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(e.key)) pause();
    };

    container.addEventListener("wheel", pause, { passive: true });
    container.addEventListener("touchmove", pause, { passive: true });
    container.addEventListener("keydown", onKeyDown);
    return () => {
      container.removeEventListener("wheel", pause);
      container.removeEventListener("touchmove", pause);
      container.removeEventListener("keydown", onKeyDown);
      window.clearTimeout(resumeTimer.current);
    };
  }, []);

  // Lleva la línea activa a la zona de lectura.
  useEffect(() => {
    const container = containerRef.current;
    const line = lineRefs.current[Math.max(activeIndex, 0)];
    if (!isFollowing || !container || !line) return;

    const top = Math.max(0, line.offsetTop - container.clientHeight * ACTIVE_LINE_ANCHOR + line.offsetHeight / 2);
    // Saltos largos (seek, carga inicial) van directos; el avance normal de línea, suave.
    const isJump = Math.abs(top - container.scrollTop) > container.clientHeight;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollTo({ top, behavior: isJump || reduceMotion ? "auto" : "smooth" });
  }, [activeIndex, isFollowing]);

  function resumeFollowing() {
    window.clearTimeout(resumeTimer.current);
    setIsFollowing(true);
  }

  return (
    <div className={cn("relative min-h-0", className)}>
      <ol
        ref={containerRef}
        aria-label="Letra"
        className="relative h-full space-y-2 overflow-x-hidden overflow-y-auto px-6 pt-[12dvh] pb-[50dvh] [scrollbar-width:thin]"
      >
        {lines.map((line, index) => {
          const isActive = index === activeIndex;
          const isPast = index < activeIndex;
          return (
            <li key={line.id} ref={(el) => void (lineRefs.current[index] = el)}>
              <button
                type="button"
                aria-current={isActive ? "true" : undefined}
                // Evita que el clic deje el foco en la línea: así Espacio sigue siendo play/pausa.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onSeek(line.time);
                  resumeFollowing();
                }}
                className={cn(
                  "w-full origin-left rounded-md py-1 text-left text-2xl leading-snug font-bold transition-all duration-300 sm:text-3xl",
                  "hover:text-foreground/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  isActive && "scale-[1.03] text-foreground",
                  isPast && "text-foreground/40",
                  !isActive && !isPast && "text-foreground/25",
                )}
              >
                {line.text || <span aria-label="Instrumental">♪</span>}
              </button>
            </li>
          );
        })}
      </ol>

      {!isFollowing && (
        <Button
          size="sm"
          variant="secondary"
          className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-md"
          onClick={resumeFollowing}
        >
          <LocateFixed />
          Volver a la línea actual
        </Button>
      )}
    </div>
  );
});
