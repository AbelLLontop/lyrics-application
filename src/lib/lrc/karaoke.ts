import type { LrcLine } from "./types";

/**
 * Si el archivo no marca el fin de la última palabra, se asume que dura como mucho esto.
 * Evita que la última palabra se "llene" durante todo un solo instrumental.
 */
export const LAST_WORD_MAX_SECONDS = 1.5;

/**
 * Tiempo de un fragmento que aún no está marcado (lo usa la vista previa mientras se marca): nunca
 * llega a sonar, y el fragmento anterior no lo toma como su final.
 */
export const PENDING_TIME = Number.MAX_SAFE_INTEGER;

export interface WordSpan {
  text: string;
  start: number;
  end: number;
}

/**
 * Intervalo de cada palabra de una línea con tiempos por palabra.
 * El fin de una palabra es su `end` si se ajustó a mano; si no, el inicio de la siguiente; el de la última, `line.endTime`
 * o, si no hay, el inicio de la línea siguiente con un máximo de `LAST_WORD_MAX_SECONDS`. Si la
 * siguiente está pendiente (`PENDING_TIME`), se trata como la última.
 */
export function getWordSpans(line: LrcLine, nextLineTime?: number): WordSpan[] {
  const words = line.words ?? [];
  return words.map((word, i) => {
    const nextTime = words[i + 1]?.time;
    const next = nextTime !== undefined && nextTime < PENDING_TIME ? nextTime : undefined;
    const fallback = Math.min(nextLineTime ?? Infinity, word.time + LAST_WORD_MAX_SECONDS);
    // Un fin ajustado a mano manda, sin pasar del comienzo del siguiente.
    const own = word.end !== undefined && word.end > word.time ? Math.min(word.end, next ?? Infinity) : undefined;
    const end = own ?? next ?? line.endTime ?? fallback;
    return { text: word.text, start: word.time, end: Math.max(end, word.time) };
  });
}

/** Progreso de 0 a 1 de una palabra en el instante `time`. */
export function wordProgress(span: WordSpan, time: number): number {
  if (time <= span.start) return 0;
  if (time >= span.end) return 1;
  return (time - span.start) / (span.end - span.start);
}
