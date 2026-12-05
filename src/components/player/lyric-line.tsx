"use client";

import { memo, useMemo } from "react";

import { getWordSpans, smoothProgress, wordProgress } from "@/lib/lrc/karaoke";
import type { LrcLine } from "@/lib/lrc/types";
import { cn } from "@/lib/utils";

export type LyricLineStatus = "past" | "active" | "future";

interface LyricLineProps {
  line: LrcLine;
  status: LyricLineStatus;
  /**
   * Tiempo actual, solo para la línea activa con tiempos por palabra; en el resto pásalo como 0
   * para que `memo` evite re-renderizarlas a cada frame.
   */
  time: number;
  /** Inicio de la línea siguiente: limita la duración de la última palabra. */
  nextLineTime?: number;
  onSelect: (time: number) => void;
  /**
   * Lo siguiente que se va a marcar, si está en esta línea: índice del fragmento (palabra o sílaba),
   * o -1 para la línea entera. Se resalta igual que en la lista de marcado.
   */
  cursorFragment?: number;
}

/** Cuánto puede salirse el relleno de la caja de su sílaba (tildes, colas de letra). */
const FILL_BLEED = "0.3em";

/** Resaltado de "lo siguiente a marcar": un fondo suave que no mueve el texto. */
const CURSOR_BOX =
  "rounded-[0.15em] bg-foreground/8 box-decoration-clone";

/**
 * Colores: variables CSS `--lyric-active`, `--lyric-upcoming`, `--lyric-past`, `--lyric-future` y
 * `--lyric-mark` (las define `LyricsView`). El verso que suena se enciende entero (`--lyric-upcoming`)
 * y, si tiene tiempos por palabra, cada palabra se pinta de `--lyric-active` en cuanto empieza a
 * cantarse (si se marcó por sílabas, cada sílaba se llena mientras dura); la palabra que suena lleva
 * además una raya de `--lyric-mark` debajo.
 */
export const LyricLine = memo(function LyricLine({
  line,
  status,
  time,
  nextLineTime,
  onSelect,
  cursorFragment,
}: LyricLineProps) {
  const spans = useMemo(() => getWordSpans(line, nextLineTime), [line, nextLineTime]);
  const isKaraoke = status === "active" && spans.length > 0;
  // Por fragmentos si suena con karaoke o si lo siguiente a marcar es un fragmento de esta línea.
  const byFragment = isKaraoke || (cursorFragment !== undefined && cursorFragment >= 0 && spans.length > 0);
  // Los fragmentos son palabras o sílabas; una palabra acaba en el fragmento que termina en espacio.
  const words = useMemo(() => groupIntoWords(spans.map((span) => span.text)), [spans]);
  // Verso marcado por sílabas (alguna palabra tiene varias): entonces todas se llenan mientras duran,
  // también las de una sola sílaba ("del"), que duran hasta que empieza la siguiente.
  const bySyllable = words.some(({ first, last }) => last > first);
  // Por sílabas, el relleno avanza con velocidad continua (sin frenazos al cambiar de sílaba).
  const progress = !isKaraoke
    ? []
    : bySyllable
      ? smoothProgress(spans, time)
      : spans.map((span) => wordProgress(span, time));
  // El fragmento que suena: el último que ya empezó, mientras no haya terminado.
  const lastStarted = progress.findLastIndex((p) => p > 0);
  const current = lastStarted !== -1 && progress[lastStarted] < 1 ? lastStarted : -1;

  return (
    <button
      type="button"
      aria-current={status === "active" ? "true" : undefined}
      // Evita que el clic deje el foco en la línea: así Espacio sigue siendo play/pausa.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onSelect(line.time)}
      className={cn(
        "relative w-full rounded-md py-1.5 text-left text-3xl leading-[1.12] font-extrabold tracking-[-0.03em] text-balance sm:text-[2.6rem]",
        "transition-colors duration-500 ease-out motion-reduce:transition-none",
        "hover:text-(--lyric-upcoming) focus-visible:ring-2 focus-visible:ring-(--lyric-active)/40 focus-visible:outline-none",
        status === "active" && (isKaraoke ? "text-(--lyric-upcoming)" : "text-(--lyric-active)"),
        status === "past" && "text-(--lyric-past)",
        status === "future" && "text-(--lyric-future)",
      )}
    >
      {!line.text ? (
        <span aria-label="Instrumental">♪</span>
      ) : byFragment ? (
        // El texto accesible es la línea entera; los fragmentos solo pintan el progreso.
        <span aria-label={line.text}>
          {words.map(({ first, last }) => {
            const isCurrent = current >= first && current <= last;
            const lastText = spans[last].text;
            const trailing = lastText.slice(lastText.trimEnd().length);
            return (
              <span key={first} aria-hidden>
                {/* La raya es un elemento aparte, no `underline`: así el relleno por sílaba (una copia
                    superpuesta) no la duplica. */}
                <span className="relative">
                  <span
                    className={cn(
                      "absolute inset-x-0 -bottom-[0.06em] h-[3px] rounded-full bg-(--lyric-mark) transition-opacity duration-200 motion-reduce:transition-none",
                      isCurrent ? "opacity-100" : "opacity-0",
                    )}
                  />
                  {spans.slice(first, last + 1).map((span, k) => {
                    const i = first + k;
                    const text = i === last ? span.text.trimEnd() : span.text;
                    const fill = progress[i] ?? 0;
                    // Por sílabas, cada una se llena de izquierda a derecha mientras dura; marcado por
                    // palabras, cada palabra se pinta de golpe al empezar.
                    const fragment =
                      isKaraoke && bySyllable ? (
                        // El relleno es una copia encima, recortada con `clip-path`: no toca la maquetación
                        // (el interletrado sigue igual) y el recorte puede salirse de la caja para incluir
                        // las tildes que sobresalen de su letra («í», «Á»), que `bg-clip-text` cortaría.
                        <span className="relative">
                          {text}
                          {fill > 0 && (
                            <span
                              aria-hidden
                              className="pointer-events-none absolute top-0 left-0 whitespace-pre text-(--lyric-active) [line-height:normal]"
                              // El avance recorre solo el texto (si recorriera también el margen, cada
                              // sílaba empezaría tarde y acabaría antes de tiempo: tirones entre sílabas).
                              // El margen solo se abre en los bordes: a la izquierda siempre, a la
                              // derecha al completarse.
                              style={{
                                clipPath: `inset(-${FILL_BLEED} ${fill >= 1 ? `-${FILL_BLEED}` : `${(1 - fill) * 100}%`} -${FILL_BLEED} -${FILL_BLEED})`,
                              }}
                            >
                              {text}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span
                          className={cn(
                            "transition-colors duration-200 ease-out motion-reduce:transition-none",
                            fill > 0 && "text-(--lyric-active)",
                          )}
                        >
                          {text}
                        </span>
                      );
                    return (
                      <span key={i} className={cn(i === cursorFragment && CURSOR_BOX)}>
                        {fragment}
                      </span>
                    );
                  })}
                </span>
                {trailing}
              </span>
            );
          })}
        </span>
      ) : (
        line.text
      )}
      {/* Verso entero siguiente a marcar: un punto discreto a la izquierda, como en la lista. */}
      {cursorFragment === -1 && (
        <span
          aria-hidden
          className="absolute top-[calc(0.375rem+0.56em)] -left-4 size-2 -translate-y-1/2 rounded-full bg-(--lyric-mark)"
        />
      )}
    </button>
  );
});

/** Agrupa fragmentos en palabras: cada palabra va del primero al que termina en espacio (o al último). */
function groupIntoWords(texts: readonly string[]): Array<{ first: number; last: number }> {
  const groups: Array<{ first: number; last: number }> = [];
  let first = 0;
  texts.forEach((text, i) => {
    if (/\s$/.test(text) || i === texts.length - 1) {
      groups.push({ first, last: i });
      first = i + 1;
    }
  });
  return groups;
}
