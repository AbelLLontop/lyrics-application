/**
 * Afinar un verso con el ratón sobre su forma de onda: qué marcas se dibujan, qué tramo del audio se
 * ve y hasta dónde se puede arrastrar cada marca. TypeScript puro.
 */
import { LAST_WORD_MAX_SECONDS } from "@/lib/lrc/karaoke";

import { effectiveLineTime, type EditorLine } from "./sync-editor";

/** Una palabra o sílaba sobre la onda. Las sin marcar (`marked: false`) se reparten entre sus vecinas. */
export interface TimingMarker {
  word: number;
  /** 0 = la palabra entera (o su primera sílaba). */
  syllable: number;
  text: string;
  time: number;
  marked: boolean;
  /** Sílaba que guarda el fin (por palabras, la última de la palabra). */
  endSyllable: number;
  /** Fin ajustado a mano, si lo tiene. */
  end?: number;
}

/** Duración que se ve y se arrastra de una marca. */
export interface MarkerSpan {
  end: number;
  /** ¿Fin ajustado a mano? Si no, es el de siempre (hasta lo siguiente). */
  custom: boolean;
  /** Hasta dónde se puede estirar: el comienzo de lo siguiente marcado (o el final del tramo). */
  max: number;
}

export interface TimeWindow {
  start: number;
  end: number;
}

/** Margen que se ve antes y después del verso, en segundos. */
const WINDOW_MARGIN = 0.5;
/** Duración mínima del tramo visible. */
const MIN_WINDOW = 1.5;
/** Si es el último verso marcado, cuánto se ve tras su última marca. */
const TAIL_SECONDS = 2;
/** Separación mínima entre dos marcas al arrastrar. */
export const MIN_GAP = 0.03;

/** Tiempos marcados de un verso, de sus palabras o de sus sílabas. */
function fragmentsOf(line: EditorLine, bySyllable: boolean) {
  return line.words.flatMap((word, w) =>
    bySyllable
      ? word.syllables.map((s, k) => ({ word: w, syllable: k, endSyllable: k, text: s.text.trim(), time: s.time, end: s.end }))
      : [
          {
            word: w,
            syllable: 0,
            endSyllable: word.syllables.length - 1,
            text: word.text.trim(),
            time: word.time,
            end: word.syllables[word.syllables.length - 1]?.end,
          },
        ],
  );
}

/**
 * Tramo del audio que se ve: del comienzo del verso hasta el siguiente verso (o un poco después de su
 * última marca), con margen; siempre abarca todo lo marcado del verso. `extra` amplía el tramo esos
 * segundos por cada lado (para ver más contexto). `null` si el verso aún no tiene tiempo.
 */
export function timingWindow(
  line: EditorLine,
  nextLineTime: number | null,
  duration: number,
  extra = 0,
): TimeWindow | null {
  const first = effectiveLineTime(line);
  if (first === null) return null;
  const marked = fragmentsOf(line, true)
    .map((f) => f.time)
    .filter((t): t is number => t !== null);
  const last = Math.max(first, ...marked);
  const until = Math.max(nextLineTime ?? last + TAIL_SECONDS, last + WINDOW_MARGIN);
  const start = Math.max(0, first - WINDOW_MARGIN - extra);
  let end = until + WINDOW_MARGIN + extra;
  if (duration > 0) end = Math.min(end, duration);
  return { start, end: Math.max(end, start + MIN_WINDOW) };
}

/**
 * Marcas de un verso. Lo sin marcar se coloca repartido entre lo marcado de alrededor (o hasta el final
 * del tramo), para poder arrastrarlo a su sitio.
 */
export function timingMarkers(line: EditorLine, bySyllable: boolean, window: TimeWindow): TimingMarker[] {
  const fragments = fragmentsOf(line, bySyllable);
  const markers: TimingMarker[] = [];
  let i = 0;
  while (i < fragments.length) {
    const fragment = fragments[i];
    if (fragment.time !== null) {
      markers.push({ ...fragment, time: fragment.time, marked: true });
      i++;
      continue;
    }
    // Un tramo seguido sin marcar: se reparte entre el anterior marcado y el siguiente.
    let j = i;
    while (j < fragments.length && fragments[j].time === null) j++;
    const from = markers.length ? markers[markers.length - 1].time : window.start;
    const to = fragments[j]?.time ?? window.end - WINDOW_MARGIN / 2;
    const count = j - i;
    for (let k = 0; k < count; k++) {
      markers.push({ ...fragments[i + k], time: from + ((to - from) * (k + 1)) / (count + 1), marked: false });
    }
    i = j;
  }
  return markers;
}

/** Hasta dónde se puede arrastrar la marca `index`: entre sus vecinas marcadas, sin cruzarlas. */
export function dragBounds(markers: readonly TimingMarker[], index: number, window: TimeWindow): TimeWindow {
  let start = window.start;
  for (let i = index - 1; i >= 0; i--) {
    if (markers[i].marked) {
      start = markers[i].time + MIN_GAP;
      break;
    }
  }
  let end = window.end;
  for (let i = index + 1; i < markers.length; i++) {
    if (markers[i].marked) {
      end = markers[i].time - MIN_GAP;
      break;
    }
  }
  return { start, end: Math.max(start, end) };
}

/**
 * Cuánto dura la marca `index`: su fin ajustado o, si no, lo mismo que en el karaoke (hasta lo
 * siguiente marcado; la última, como mucho `LAST_WORD_MAX_SECONDS` sin pasar del verso siguiente).
 */
export function markerSpan(
  markers: readonly TimingMarker[],
  index: number,
  window: TimeWindow,
  nextLineTime: number | null,
): MarkerSpan {
  const marker = markers[index];
  const next = markers[index + 1];
  const following = markers.slice(index + 1).find((m) => m.marked);
  const max = Math.max(marker.time, (following?.time ?? window.end) - MIN_GAP / 2);
  if (marker.end !== undefined && marker.end > marker.time) {
    return { end: Math.min(marker.end, following?.time ?? Infinity), custom: true, max };
  }
  const natural =
    next?.marked ? next.time : Math.min(nextLineTime ?? Infinity, marker.time + LAST_WORD_MAX_SECONDS, window.end);
  return { end: Math.max(marker.time, natural), custom: false, max };
}
