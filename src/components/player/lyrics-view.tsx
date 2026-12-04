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
  /** Lo siguiente que se va a marcar (línea y fragmento, o -1 para la línea entera), para resaltarlo. */
  cursor?: { lineId: string; fragment: number };
  className?: string;
}

/**
 * Letra con la línea activa resaltada (palabra a palabra si el LRC es mejorado) y autoscroll.
 * Se re-renderiza a cada frame, pero cada `LyricLine` está memoizada y solo la activa cambia.
 */
export function LyricsView({ lines, activeIndex, currentTime, onSeek, cursor, className }: LyricsViewProps) {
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
    if (!isFollowing || !container) return;

    const scrollToActive = (smoothIfNear: boolean) => {
      const line = lineRefs.current[Math.max(activeIndex, 0)];
      if (!line) return;
      const top = Math.max(0, line.offsetTop - container.clientHeight * ACTIVE_LINE_ANCHOR + line.offsetHeight / 2);
      // Saltos largos (seek, carga inicial) van directos; el avance normal de línea, suave.
      const isJump = Math.abs(top - container.scrollTop) > container.clientHeight;
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      container.scrollTo({ top, behavior: smoothIfNear && !isJump && !reduceMotion ? "smooth" : "auto" });
    };

    scrollToActive(true);
    // Si cambia el tamaño (girar el móvil, redimensionar), se recoloca sin animación.
    // La primera notificación llega al empezar a observar: se ignora para no cortar la animación.
    let isInitial = true;
    const observer = new ResizeObserver(() => {
      if (isInitial) isInitial = false;
      else scrollToActive(false);
    });
    observer.observe(container);
    return () => observer.disconnect();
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
    <div
      className={cn(
        "relative min-h-0",
        // Lo cantado en blanco (la palabra actual, subrayada), el resto del verso activo a medias, lo demás en grises.
        "[--lyric-active:#f5f5f3] [--lyric-upcoming:rgb(245_245_243/0.5)] [--lyric-past:rgb(245_245_243/0.3)] [--lyric-future:rgb(245_245_243/0.17)] [--lyric-mark:var(--song-accent,#f5f5f3)]",
        className,
      )}
    >
      <ol
        ref={containerRef}
        aria-label="Letra"
        className="relative h-full space-y-3 overflow-x-hidden overflow-y-auto pr-1 pl-6 pt-[12dvh] pb-[50dvh] [mask-image:linear-gradient(to_bottom,transparent,#000_10%,#000_80%,transparent)] [scrollbar-width:none]"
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
                cursorFragment={cursor?.lineId === line.id ? cursor.fragment : undefined}
              />
            </li>
          );
        })}
      </ol>

      {!isFollowing && (
        <Button
          size="sm"
          variant="secondary"
          className="absolute bottom-4 left-1 rounded-full"
          onClick={resumeFollowing}
        >
          <LocateFixed />
          Volver a la línea actual
        </Button>
      )}
    </div>
  );
}
