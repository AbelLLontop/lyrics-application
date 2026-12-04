import type { LrcDocument, LrcLine, LrcMetadata, LrcWord } from "./types";

/** `[mm:ss]`, `[mm:ss.xx]`, `[mm:ss.xxx]` y `[mm:ss:xx]`. */
const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const LEADING_TIME_TAGS = /^(?:\s*\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\])+/;
const META_TAG = /^\[([a-zA-Z#]+):(.*)\]\s*$/;
/** Marcas por palabra del LRC mejorado: `<mm:ss.xx>` (con grupos para `split`). */
const WORD_TAG = /<(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?>/;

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

interface ParsedText {
  text: string;
  /** `time: null` = el fragmento empieza con la línea (texto antes de la primera marca). */
  words?: Array<{ text: string; time: number | null }>;
  endTime?: number;
}

/** Separa el texto de una línea en fragmentos con tiempo, si tiene marcas `<mm:ss.xx>`. */
function parseLineText(raw: string): ParsedText {
  const parts = raw.split(WORD_TAG);
  if (parts.length === 1) return { text: raw.replace(/\s+/g, " ").trim() };

  // parts = [texto0, m, s, f, texto1, m, s, f, texto2, …]
  const segments: Array<{ text: string; time: number | null }> = [];
  let endTime: number | undefined;
  if (parts[0].trim()) segments.push({ text: parts[0], time: null });

  for (let i = 1; i < parts.length; i += 4) {
    const time = toSeconds(parts[i], parts[i + 1], parts[i + 2]);
    const text = parts[i + 3] ?? "";
    const isLast = i + 4 >= parts.length;
    if (text.trim()) segments.push({ text, time });
    else if (isLast) endTime = time;
    else if (text && segments.length) segments[segments.length - 1].text += text;
  }

  // Normaliza espacios igual que en líneas sin marcas: uno solo entre palabras, nada en los bordes.
  const words: Array<{ text: string; time: number | null }> = [];
  for (const segment of segments) {
    let text = segment.text.replace(/\s+/g, " ");
    const previous = words[words.length - 1];
    if (!previous || previous.text.endsWith(" ")) text = text.trimStart();
    if (text) words.push({ text, time: segment.time });
  }
  if (words.length) words[words.length - 1].text = words[words.length - 1].text.trimEnd();

  const text = words.map((w) => w.text).join("");
  return words.length ? { text, words, endTime } : { text, endTime };
}

/**
 * Parsea el contenido de un archivo `.lrc` (estándar o mejorado con `<mm:ss.xx>` por palabra).
 * Lanza `LrcParseError` si no encuentra ninguna línea con marca de tiempo.
 */
export function parseLrc(source: string): LrcDocument {
  const metadata: LrcMetadata = {};
  const timed: Array<Omit<LrcLine, "id"> & { order: number }> = [];

  const rawLines = source.replace(/^﻿/, "").split(/\r?\n/);

  rawLines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;

    const leading = line.match(LEADING_TIME_TAGS);
    if (leading) {
      const parsed = parseLineText(line.slice(leading[0].length));
      const lineTimes = [...leading[0].matchAll(TIME_TAG)].map((m) => toSeconds(m[1], m[2], m[3]));

      for (const time of lineTimes) {
        // Las marcas por palabra son absolutas y valen para la primera marca de línea;
        // en las repeticiones (`[00:10][00:40]coro`) se desplazan lo mismo que la línea.
        const shift = time - lineTimes[0];
        timed.push({
          time,
          text: parsed.text,
          words: parsed.words?.map((w) => ({ text: w.text, time: w.time === null ? time : w.time + shift })),
          endTime: parsed.endTime === undefined ? undefined : parsed.endTime + shift,
          order: index,
        });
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
  const shift = (t: number) => Math.max(0, t - offsetSeconds);

  const lines: LrcLine[] = timed
    // Orden estable: por tiempo y, a igual tiempo, por posición en el archivo.
    .sort((a, b) => a.time - b.time || a.order - b.order)
    .map((entry, i) => {
      const line: LrcLine = { id: `l${i}`, time: shift(entry.time), text: entry.text };
      if (entry.words) line.words = entry.words.map((w): LrcWord => ({ text: w.text, time: shift(w.time) }));
      if (entry.endTime !== undefined) line.endTime = shift(entry.endTime);
      return line;
    });

  return { metadata, lines };
}
