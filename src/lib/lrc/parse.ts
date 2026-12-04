import type { LrcDocument, LrcLine, LrcMetadata } from "./types";

/** `[mm:ss]`, `[mm:ss.xx]`, `[mm:ss.xxx]` y `[mm:ss:xx]`. */
const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const LEADING_TIME_TAGS = /^(?:\s*\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\])+/;
const META_TAG = /^\[([a-zA-Z#]+):(.*)\]\s*$/;
/** Marcas por palabra del LRC mejorado (fase 4): `<mm:ss.xx>`. */
const WORD_TAG = /<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g;

const METADATA_KEYS: Record<string, keyof LrcMetadata> = {
  ti: "title",
  ar: "artist",
  al: "album",
  au: "author",
  by: "by",
  length: "length",
};

export class LrcParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LrcParseError";
  }
}

function toSeconds(min: string, sec: string, fraction?: string): number {
  // "5" → 0.5, "50" → 0.50, "500" → 0.500
  const frac = fraction ? Number(fraction) / 10 ** fraction.length : 0;
  return Number(min) * 60 + Number(sec) + frac;
}

/**
 * Parsea el contenido de un archivo `.lrc`.
 * Lanza `LrcParseError` si no encuentra ninguna línea con marca de tiempo.
 */
export function parseLrc(source: string): LrcDocument {
  const metadata: LrcMetadata = {};
  const timed: Array<{ time: number; text: string; order: number }> = [];

  const rawLines = source.replace(/^﻿/, "").split(/\r?\n/);

  rawLines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;

    const leading = line.match(LEADING_TIME_TAGS);
    if (leading) {
      const text = line.slice(leading[0].length).replace(WORD_TAG, "").replace(/\s+/g, " ").trim();
      for (const match of leading[0].matchAll(TIME_TAG)) {
        timed.push({ time: toSeconds(match[1], match[2], match[3]), text, order: index });
      }
      return;
    }

    const meta = line.match(META_TAG);
    if (meta) {
      const key = meta[1].toLowerCase();
      const value = meta[2].trim();
      if (key === "offset") {
        const offset = Number(value);
        if (Number.isFinite(offset)) metadata.offset = offset;
      } else if (METADATA_KEYS[key] && value) {
        (metadata as Record<string, string>)[METADATA_KEYS[key]] = value;
      }
    }
    // Cualquier otra línea (comentarios, basura) se ignora.
  });

  if (timed.length === 0) {
    throw new LrcParseError("El archivo no contiene líneas con marcas de tiempo [mm:ss.xx].");
  }

  const offsetSeconds = (metadata.offset ?? 0) / 1000;

  const lines: LrcLine[] = timed
    // Orden estable: por tiempo y, a igual tiempo, por posición en el archivo.
    .sort((a, b) => a.time - b.time || a.order - b.order)
    .map((entry, i) => ({
      id: `l${i}`,
      time: Math.max(0, entry.time - offsetSeconds),
      text: entry.text,
    }));

  return { metadata, lines };
}
