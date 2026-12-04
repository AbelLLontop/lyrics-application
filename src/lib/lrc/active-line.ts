import type { LrcLine } from "./types";

/**
 * Índice de la línea que está sonando en `time` (segundos): la última con `line.time <= time`.
 * Devuelve -1 antes de la primera línea. `lines` debe estar ordenado por tiempo (como lo deja `parseLrc`).
 * Búsqueda binaria: se llama en cada frame.
 */
export function findActiveLineIndex(lines: readonly LrcLine[], time: number): number {
  let low = 0;
  let high = lines.length - 1;
  let result = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= time) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return result;
}
