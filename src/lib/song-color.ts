/** Tonos (OKLCH) que dan acentos y resplandores agradables; se evitan amarillos y verdes apagados. */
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

/** Color de acento de la canción: claro, para puntos y detalles sobre el fondo casi negro. */
export function songAccent(seed: string): string {
  return `oklch(0.8 0.1 ${songHue(seed)})`;
}

/** Resplandor de fondo de la canción: muy translúcido, para que la letra siga mandando. */
export function songGlow(seed: string): string {
  return `oklch(0.55 0.16 ${songHue(seed)} / 0.16)`;
}
