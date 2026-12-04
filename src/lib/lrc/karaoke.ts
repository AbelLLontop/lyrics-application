import type { LrcLine } from "./types";

/**
 * Si el archivo no marca el fin de la última palabra, se asume que dura como mucho esto.
 * Evita que la última palabra se "llene" durante todo un solo instrumental.
 */
export const LAST_WORD_MAX_SECONDS = 1.5;

export interface WordSpan {
  text: string;
  start: number;
  end: number;
}

/**
 * Intervalo de cada palabra de una línea con tiempos por palabra.
 * El fin de una palabra es el inicio de la siguiente; el de la última, `line.endTime`
 * o, si no hay, el inicio de la línea siguiente con un máximo de `LAST_WORD_MAX_SECONDS`.
 */
export function getWordSpans(line: LrcLine, nextLineTime?: number): WordSpan[] {
  const words = line.words ?? [];
  return words.map((word, i) => {
    const next = words[i + 1]?.time;
    const fallback = Math.min(nextLineTime ?? Infinity, word.time + LAST_WORD_MAX_SECONDS);
    const end = next ?? line.endTime ?? fallback;
    return { text: word.text, start: word.time, end: Math.max(end, word.time) };
  });
}

/** Progreso de 0 a 1 de una palabra en el instante `time`. */
export function wordProgress(span: WordSpan, time: number): number {
  if (time <= span.start) return 0;
  if (time >= span.end) return 1;
  return (time - span.start) / (span.end - span.start);
}
