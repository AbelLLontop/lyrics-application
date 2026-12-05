"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, ZoomIn, ZoomOut } from "lucide-react";

import { usePlaybackTime } from "@/components/song/song-provider";
import { SpeedButton } from "@/components/player/speed-button";
import { pillButton, textButton } from "@/components/workspace/button-styles";
import type { DecodedAudio } from "@/hooks/use-decoded-audio";
import { computePeaks } from "@/lib/audio/peaks";
import { dragBounds, markerSpan, MIN_GAP, timingMarkers, timingWindow, type TimeWindow } from "@/lib/editor/fine-tune";
import type { EditorLine, SyncEditorAction } from "@/lib/editor/sync-editor";
import { formatLrcTimestamp } from "@/lib/lrc/serialize";
import { cn } from "@/lib/utils";

/** Barras de la onda ampliada. */
const BARS = 220;
/** Paso de ← / → sobre una marca (con Mayús, ×10). */
const KEY_STEP = 0.01;
/** Segundos de más por cada lado al alejar; el último es el máximo. */
const ZOOM_STEPS = [0, 1, 2, 4, 8];
/** A partir de aquí (fracción del ancho), el nombre de una marca se alinea a su izquierda para no salirse. */
const RIGHT_EDGE = 0.85;

interface LineTimingEditorProps {
  line: EditorLine;
  lineIndex: number;
  /** Por sílabas o por palabras. */
  bySyllable: boolean;
  /** Comienzo del verso siguiente marcado, si hay. */
  nextLineTime: number | null;
  duration: number;
  audio: DecodedAudio | null;
  isPlaying: boolean;
  toggle: () => void;
  seek: (seconds: number) => void;
  playbackRate: number;
  setPlaybackRate: (rate: number) => void;
  dispatch: (action: SyncEditorAction) => void;
  onClose: () => void;
}

/**
 * Un verso visto de cerca: su tramo de la onda con una marca por palabra o sílaba, que se arrastra con
 * el ratón (o ← → con el foco) hasta el punto exacto. Lo sin marcar aparece punteado, repartido entre
 * sus vecinas, y se marca al soltarlo. Cada arrastre es un paso de "deshacer".
 */
/** Duración de la salida del panel (igual que su `duration-200`). */
const CLOSE_MS = 200;

export function LineTimingEditor({
  line,
  lineIndex,
  bySyllable,
  nextLineTime,
  duration,
  audio,
  isPlaying,
  toggle,
  seek,
  playbackRate,
  setPlaybackRate,
  dispatch,
  onClose,
}: LineTimingEditorProps) {
  const currentTime = usePlaybackTime();
  const stageRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ index: number; time: number } | null>(null);
  // Fin que se está estirando o encogiendo (la franja de abajo).
  const [endDrag, setEndDrag] = useState<{ index: number; end: number } | null>(null);
  // ¿Se está escuchando el tramo desde "Escuchar"? Entonces se para al final del tramo.
  const listening = useRef(false);

  const [zoom, setZoom] = useState(0);
  // Al cerrar, el panel baja y se desvanece antes de desmontarse.
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(onClose, CLOSE_MS);
    return () => clearTimeout(timer);
  }, [closing, onClose]);
  // El tramo sigue al verso (si se marca más con el panel abierto, crece), pero se congela mientras se
  // arrastra algo: así no se mueve bajo el ratón.
  const live = useMemo(
    () => timingWindow(line, nextLineTime, duration, ZOOM_STEPS[zoom]),
    [line, nextLineTime, duration, zoom],
  );
  const [frozen, setFrozen] = useState<TimeWindow | null>(null);
  const range = frozen ?? live;
  const markers = useMemo(() => (range ? timingMarkers(line, bySyllable, range) : []), [line, bySyllable, range]);
  const peaks = useMemo(
    () =>
      audio && range
        ? computePeaks(audio.channels, BARS, range.start * audio.sampleRate, range.end * audio.sampleRate)
        : null,
    [audio, range],
  );

  const wasPlaying = useRef(false);
  useEffect(() => {
    // Se deja de "escuchar el tramo" al pausar (no antes de que empiece a sonar).
    if (wasPlaying.current && !isPlaying) listening.current = false;
    wasPlaying.current = isPlaying;
    if (isPlaying && listening.current && range && currentTime >= range.end) {
      listening.current = false;
      toggle();
    }
  }, [currentTime, isPlaying, toggle, range]);

  if (!range) return null;
  const span = range.end - range.start;
  const percent = (t: number) => `${((t - range.start) / span) * 100}%`;

  function timeAt(clientX: number) {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || !range) return 0;
    return range.start + Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * span;
  }

  function commitTime(index: number, time: number) {
    const { word, syllable } = markers[index];
    dispatch({ type: "setFragmentTime", line: lineIndex, word, syllable, time });
  }

  function commitEnd(index: number, end: number | null) {
    const { word, endSyllable } = markers[index];
    dispatch({ type: "setFragmentEnd", line: lineIndex, word, syllable: endSyllable, end });
  }

  function close() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) onClose();
    else setClosing(true);
  }

  function listen() {
    if (isPlaying) return toggle();
    seek(range!.start);
    listening.current = true;
    toggle();
  }

  // Lo que suena ahora: la última marca ya alcanzada.
  const playing = markers.findLastIndex((m) => m.marked && m.time <= currentTime);
  const showPlayhead = currentTime >= range.start && currentTime <= range.end;

  return (
    <div
      role="dialog"
      aria-label={`Afinar «${line.text}»`}
      className={cn(
        "absolute inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 px-5 pt-3 pb-4 shadow-[0_-1.5rem_3rem_var(--background)] backdrop-blur",
        // Entra subiendo suave y sale bajando un poco más rápido (lo que se cierra no debe hacerse esperar).
        closing
          ? "pointer-events-none animate-out fade-out slide-out-to-bottom-8 fill-mode-forwards duration-200 ease-in"
          : "animate-in fade-in slide-in-from-bottom-8 duration-300 ease-out",
        "motion-reduce:animate-none",
      )}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-foreground">{line.text}</p>
          <p className="text-xs text-muted-foreground">
            Arrastra cada {bySyllable ? "sílaba" : "palabra"} a donde empieza a sonar y estira su franja de abajo
            hasta donde acaba (doble clic: como antes). Clic en la onda para escuchar desde ahí.
          </p>
        </div>
        <div className="flex items-center" role="group" aria-label="Zoom">
          {(
            [
              ["Alejar: ver más audio", ZoomOut, 1],
              ["Acercar", ZoomIn, -1],
            ] as const
          ).map(([label, Icon, step]) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              disabled={zoom + step < 0 || zoom + step >= ZOOM_STEPS.length}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setZoom(zoom + step)}
              className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none disabled:opacity-30 [&_svg]:size-4"
            >
              <Icon />
            </button>
          ))}
        </div>
        <SpeedButton rate={playbackRate} onChange={setPlaybackRate} />
        <button
          type="button"
          className={cn(textButton, "gap-1.5")}
          onMouseDown={(e) => e.preventDefault()}
          onClick={listen}
        >
          {isPlaying ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current" />}
          {isPlaying ? "Pausar" : "Escuchar"}
        </button>
        <button type="button" className={pillButton} onMouseDown={(e) => e.preventDefault()} onClick={close}>
          Listo
        </button>
      </div>

      <div
        ref={stageRef}
        className="relative mt-3 h-44 cursor-pointer touch-none select-none"
        onPointerDown={(e) => {
          if (e.button === 0 && !(e.target as Element).closest("[role='slider']")) seek(timeAt(e.clientX));
        }}
      >
        {/* Onda del tramo en medio: arriba van los nombres de las marcas y abajo, cuánto dura cada una. */}
        <svg
          aria-hidden
          viewBox={`0 0 ${BARS} 100`}
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-8 h-24 w-full text-foreground/20"
        >
          {(peaks ?? []).map((p, i) => {
            const h = Math.max(2, p * 96);
            return <rect key={i} x={i + 0.15} y={50 - h / 2} width={0.7} height={h} rx={0.35} fill="currentColor" />;
          })}
        </svg>

        {showPlayhead && (
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-8 h-24 w-px bg-foreground"
            style={{ left: percent(currentTime) }}
          />
        )}

        {/* Duración de cada marca: una franja de su comienzo a su fin, con un asa para estirarla. */}
        {markers.map((marker, index) => {
          if (!marker.marked || drag?.index === index) return null;
          const spanInfo = markerSpan(markers, index, range, nextLineTime);
          const isStretching = endDrag?.index === index;
          const end = isStretching ? endDrag.end : spanInfo.end;
          const custom = isStretching || spanInfo.custom;
          const min = marker.time + MIN_GAP;
          const label = `Duración de «${marker.text}»`;
          return (
            <div key={`end-${marker.word}-${marker.syllable}`}>
              {isStretching && (
                <span
                  aria-hidden
                  className="pointer-events-none absolute bottom-8 h-24 bg-(--song-accent)/10"
                  style={{ left: percent(marker.time), width: percent(range.start + end - marker.time) }}
                />
              )}
              <span
                aria-hidden
                className={cn(
                  "pointer-events-none absolute bottom-3 h-1.5 rounded-full",
                  custom ? "bg-(--song-accent)" : "bg-(--song-accent)/30",
                )}
                style={{ left: percent(marker.time), width: `calc(${percent(range.start + end - marker.time)} - 3px)` }}
              />
              <div
                role="slider"
                tabIndex={0}
                aria-label={label}
                aria-valuemin={min}
                aria-valuemax={spanInfo.max}
                aria-valuenow={end}
                aria-valuetext={`${(end - marker.time).toFixed(2).replace(".", ",")} s${custom ? "" : " (hasta lo siguiente)"}`}
                title={`${label}: ${(end - marker.time).toFixed(2).replace(".", ",")} s. Arrastra para cambiarla; doble clic para volver a como estaba.`}
                className="group/end absolute bottom-0.5 z-10 flex h-7 w-5 -translate-x-full cursor-ew-resize items-center justify-center focus-visible:outline-none"
                style={{ left: percent(end) }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.preventDefault();
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setFrozen(range);
                  setEndDrag({ index, end });
                }}
                onPointerMove={(e) => {
                  if (!isStretching) return;
                  setEndDrag({ index, end: Math.min(spanInfo.max, Math.max(min, timeAt(e.clientX))) });
                }}
                onPointerUp={() => {
                  if (!endDrag || !isStretching) return;
                  if (Math.abs(endDrag.end - spanInfo.end) > 0.005) commitEnd(index, endDrag.end);
                  // Para oírlo enseguida: desde un poco antes de la sílaba.
                  if (!isPlaying) seek(Math.max(range.start, marker.time - 0.3));
                  setEndDrag(null);
                  setFrozen(null);
                }}
                onPointerCancel={() => {
                  setEndDrag(null);
                  setFrozen(null);
                }}
                onDoubleClick={() => spanInfo.custom && commitEnd(index, null)}
                onKeyDown={(e) => {
                  if (e.key === "Delete") {
                    e.preventDefault();
                    if (spanInfo.custom) commitEnd(index, null);
                    return;
                  }
                  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                  e.preventDefault();
                  const step = (e.shiftKey ? 10 : 1) * KEY_STEP * (e.key === "ArrowLeft" ? -1 : 1);
                  commitEnd(index, Math.min(spanInfo.max, Math.max(min, end + step)));
                }}
              >
                <span
                  className={cn(
                    "h-4 w-1.5 rounded-full transition-transform group-hover/end:scale-y-125 group-focus-visible/end:ring-2 group-focus-visible/end:ring-(--song-accent)",
                    custom ? "bg-foreground" : "bg-foreground/40",
                  )}
                />
              </div>
            </div>
          );
        })}

        {markers.map((marker, index) => {
          const time = drag?.index === index ? drag.time : marker.time;
          const bounds = dragBounds(markers, index, range);
          const isDragging = drag?.index === index;
          return (
            <div
              key={`${marker.word}-${marker.syllable}`}
              role="slider"
              tabIndex={0}
              aria-label={marker.text}
              aria-valuemin={bounds.start}
              aria-valuemax={bounds.end}
              aria-valuenow={time}
              aria-valuetext={marker.marked ? formatLrcTimestamp(time) : "sin marcar"}
              title={`${marker.text}: ${marker.marked ? formatLrcTimestamp(time) : "sin marcar, arrástrala a su sitio"}`}
              className={cn(
                "group/marker absolute top-0 bottom-8 cursor-ew-resize focus-visible:outline-none",
                isDragging && "z-10",
              )}
              style={{ left: percent(time) }}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                setFrozen(range);
                setDrag({ index, time: marker.time });
              }}
              onPointerMove={(e) => {
                if (!isDragging) return;
                const t = Math.min(bounds.end, Math.max(bounds.start, timeAt(e.clientX)));
                setDrag({ index, time: t });
              }}
              onPointerUp={() => {
                if (!drag || !isDragging) return;
                const moved = Math.abs(drag.time - marker.time) > 0.005;
                if (moved || !marker.marked) commitTime(index, drag.time);
                // Para oírlo enseguida: el audio queda un poco antes de la marca.
                if (!isPlaying) seek(Math.max(range.start, drag.time - 0.3));
                setDrag(null);
                setFrozen(null);
              }}
              onPointerCancel={() => {
                setDrag(null);
                setFrozen(null);
              }}
              onKeyDown={(e) => {
                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                e.preventDefault();
                const step = (e.shiftKey ? 10 : 1) * KEY_STEP * (e.key === "ArrowLeft" ? -1 : 1);
                commitTime(index, Math.min(bounds.end, Math.max(bounds.start, marker.time + step)));
              }}
            >
              {/* Línea de la marca: del nombre hasta abajo de la onda. */}
              <span
                aria-hidden
                className={cn(
                  "absolute top-0 bottom-8 left-0 w-0.5 -translate-x-1/2",
                  marker.marked
                    ? "bg-(--song-accent)"
                    : "bg-[repeating-linear-gradient(to_bottom,var(--foreground)_0_3px,transparent_3px_7px)] opacity-30",
                )}
              />
              {/* Nombre: empieza en la marca. Alternan dos alturas para que no se pisen. */}
              <span
                className={cn(
                  "absolute rounded-sm px-1.5 py-0.5 text-xs whitespace-nowrap transition-colors",
                  // Cerca del borde derecho, el nombre va a la izquierda de su marca para no salirse.
                  (time - range.start) / span > RIGHT_EDGE ? "right-0" : "left-0",
                  index % 2 ? "top-6" : "top-0",
                  index === playing
                    ? "bg-(--song-accent) text-background"
                    : marker.marked
                      ? "bg-(--song-accent)/15 text-foreground"
                      : "bg-foreground/5 text-muted-foreground",
                  "group-hover/marker:ring-1 group-hover/marker:ring-(--song-accent) group-focus-visible/marker:ring-2 group-focus-visible/marker:ring-(--song-accent)",
                )}
              >
                {marker.text}
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground tabular-nums">
        <span>{formatLrcTimestamp(range.start)}</span>
        <span>{formatLrcTimestamp(range.end)}</span>
      </div>
    </div>
  );
}
