/** Tonos (OKLCH) que funcionan bien con texto blanco encima; se evitan amarillos y verdes apagados. */
const HUES = [20, 45, 150, 175, 205, 235, 265, 290, 320, 350] as const;
const DEFAULT_HUE = 265;

/** Hash FNV-1a de 32 bits: estable entre sesiones y navegadores. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Tono de color estable para una canción (p. ej. a partir de su título o nombre de archivo). */
export function songHue(seed: string): number {
  const key = seed.trim().toLowerCase();
  return key ? HUES[hash(key) % HUES.length] : DEFAULT_HUE;
}

/** Fondo para la vista de letra: oscuro para que el texto blanco tenga contraste ≥ 4.5:1. */
export function songBackground(seed: string): string {
  return `oklch(0.42 0.12 ${songHue(seed)})`;
}
