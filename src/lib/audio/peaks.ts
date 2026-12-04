/**
 * Resume un audio en `bars` alturas (0–1) para dibujar su forma de onda: el pico absoluto de cada
 * tramo, mezclando canales, y normalizado al mayor. TypeScript puro: recibe las muestras ya decodificadas.
 * `from`/`to` (índices de muestra) limitan el resumen a un tramo, para ver de cerca una parte.
 */
export function computePeaks(
  channels: readonly Float32Array[],
  bars: number,
  from = 0,
  to: number = channels[0]?.length ?? 0,
): number[] {
  const total = channels[0]?.length ?? 0;
  const first = Math.max(0, Math.floor(from));
  const length = Math.min(total, Math.floor(to)) - first;
  if (bars <= 0 || length <= 0) return [];

  const peaks = new Array<number>(bars).fill(0);
  const size = length / bars;
  for (let bar = 0; bar < bars; bar++) {
    const start = first + Math.floor(bar * size);
    const end = Math.max(start + 1, first + Math.floor((bar + 1) * size));
    let max = 0;
    for (const data of channels) {
      for (let i = start; i < end && i < first + length; i++) {
        const value = Math.abs(data[i]);
        if (value > max) max = value;
      }
    }
    peaks[bar] = max;
  }

  const loudest = Math.max(...peaks);
  return loudest > 0 ? peaks.map((p) => p / loudest) : peaks;
}
