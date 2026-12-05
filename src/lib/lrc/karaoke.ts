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

/**
 * Progreso de 0 a 1 de cada fragmento de un verso marcado por sílabas, con **velocidad continua**.
 *
 * Con `wordProgress` cada sílaba se llena a velocidad constante (su ancho entre su duración), y al
 * pasar de una sílaba corta a una larga la velocidad cambia de golpe: se nota como un frenazo. Aquí el
 * avance de todo el verso (medido en letras) sigue una curva cúbica monótona que pasa exactamente por
 * el comienzo de cada sílaba: cada una empieza y acaba justo en su marca, pero entre medias la
 * velocidad sube o baja poco a poco. Las pausas (un fin ajustado antes de la siguiente) frenan y
 * arrancan suavemente.
 */
export function smoothProgress(spans: readonly WordSpan[], time: number): number[] {
  const lengths = spans.map((span) => Math.max(1, span.text.trim().length));
  const offsets: number[] = [];
  let total = 0;
  for (const length of lengths) {
    offsets.push(total);
    total += length;
  }

  // Puntos (tiempo, letras ya cantadas): el comienzo de cada fragmento y, si hay pausa, su final.
  const xs: number[] = [];
  const ys: number[] = [];
  const add = (x: number, y: number) => {
    if (xs.length && x <= xs[xs.length - 1]) {
      ys[ys.length - 1] = Math.max(ys[ys.length - 1], y);
      return;
    }
    xs.push(x);
    ys.push(y);
  };
  spans.forEach((span, i) => {
    add(span.start, offsets[i]);
    const next = spans[i + 1];
    if (!next || span.end < next.start) add(span.end, offsets[i] + lengths[i]);
  });

  const sung = monotoneCubic(xs, ys, time);
  return spans.map((_, i) => Math.min(1, Math.max(0, (sung - offsets[i]) / lengths[i])));
}

/**
 * Interpolación cúbica monótona (Fritsch–Butland): pasa por todos los puntos, nunca retrocede ni se
 * pasa, y su pendiente (la velocidad) es continua. Fuera del rango, el valor del extremo.
 */
export function monotoneCubic(xs: readonly number[], ys: readonly number[], x: number): number {
  const n = xs.length;
  if (n === 0) return 0;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];

  const slopes = xs.slice(0, -1).map((x0, k) => (ys[k + 1] - ys[k]) / (xs[k + 1] - x0));
  const tangent = (k: number) => {
    if (k === 0) return slopes[0];
    if (k === n - 1) return slopes[n - 2];
    const [d0, d1] = [slopes[k - 1], slopes[k]];
    if (d0 <= 0 || d1 <= 0) return 0;
    const [h0, h1] = [xs[k] - xs[k - 1], xs[k + 1] - xs[k]];
    return (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  };

  let k = 0;
  while (x > xs[k + 1]) k++;
  const h = xs[k + 1] - xs[k];
  const t = (x - xs[k]) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * ys[k] +
    (t3 - 2 * t2 + t) * h * tangent(k) +
    (-2 * t3 + 3 * t2) * ys[k + 1] +
    (t3 - t2) * h * tangent(k + 1)
  );
}
