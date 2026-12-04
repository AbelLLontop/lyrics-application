"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LocateFixed } from "lucide-react";

import { Button } from "@/components/ui/button";
import { LyricLine } from "@/components/player/lyric-line";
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
  /** Tiempo actual en segundos: solo lo usa la línea activa si tiene tiempos por palabra. */
  currentTime: number;
  /** Salta al inicio de una línea. Debe ser estable (useCallback) para que el `memo` de las líneas funcione. */
  onSeek: (seconds: number) => void;
  className?: string;
}

/**
 * Letra con la línea activa resaltada (palabra a palabra si el LRC es mejorado) y autoscroll.
 * Se re-renderiza a cada frame, pero cada `LyricLine` está memoizada y solo la activa cambia.
 */
export function LyricsView({ lines, activeIndex, currentTime, onSeek, className }: LyricsViewProps) {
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

  const resumeFollowing = useCallback(() => {
    window.clearTimeout(resumeTimer.current);
    setIsFollowing(true);
  }, []);

  const selectLine = useCallback(
    (time: number) => {
      onSeek(time);
      resumeFollowing();
    },
    [onSeek, resumeFollowing],
  );

  return (
    <div className={cn("relative min-h-0", className)}>
      <ol
        ref={containerRef}
        aria-label="Letra"
        className="relative h-full space-y-2 overflow-x-hidden overflow-y-auto px-6 pt-[12dvh] pb-[50dvh] [scrollbar-width:thin]"
      >
        {lines.map((line, index) => {
          const status = index === activeIndex ? "active" : index < activeIndex ? "past" : "future";
          return (
            <li key={line.id} ref={(el) => void (lineRefs.current[index] = el)}>
              <LyricLine
                line={line}
                status={status}
                time={status === "active" && line.words ? currentTime : 0}
                nextLineTime={lines[index + 1]?.time}
                onSelect={selectLine}
              />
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
}
