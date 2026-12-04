import type { LrcDocument, LrcMetadata } from "./types";

const METADATA_TAGS: Array<[keyof LrcMetadata, string]> = [
  ["title", "ti"],
  ["artist", "ar"],
  ["album", "al"],
  ["author", "au"],
  ["by", "by"],
  ["length", "length"],
];

/** Segundos → `mm:ss.xx` (centésimas, redondeado). Los minutos pueden pasar de 99. */
export function formatLrcTimestamp(seconds: number): string {
  const centis = Math.round(Math.max(0, seconds) * 100);
  const m = Math.floor(centis / 6000);
  const s = Math.floor((centis % 6000) / 100);
  const cs = centis % 100;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

/**
 * Convierte un documento a texto `.lrc`.
 * El `offset` no se escribe: los tiempos de `LrcDocument` ya lo tienen aplicado.
 */
export function serializeLrc(doc: LrcDocument): string {
  const out: string[] = [];
  for (const [key, tag] of METADATA_TAGS) {
    const value = doc.metadata[key];
    if (typeof value === "string" && value.trim()) out.push(`[${tag}:${value.trim()}]`);
  }
  if (out.length) out.push("");

  const lines = [...doc.lines].sort((a, b) => a.time - b.time);
  for (const line of lines) out.push(`[${formatLrcTimestamp(line.time)}]${line.text}`);

  return out.join("\n") + "\n";
}
