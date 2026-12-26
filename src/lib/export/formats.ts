import { serializeLrc } from "@/lib/lrc/serialize";
import type { LrcDocument } from "@/lib/lrc/types";

import { buildTimeline, type TimedLine } from "./timeline";

export type ExportFormat = "lrc" | "srt" | "vtt" | "json";

export interface ExportFormatInfo {
  format: ExportFormat;
  extension: string;
  mimeType: string;
  label: string;
  description: string;
}

export const EXPORT_FORMATS: readonly ExportFormatInfo[] = [
  {
    format: "lrc",
    extension: "lrc",
    mimeType: "text/plain;charset=utf-8",
    label: "LRC",
    description: "Reproductores de música y apps de letras. Incluye las palabras si las marcaste.",
  },
  {
    format: "srt",
    extension: "srt",
    mimeType: "application/x-subrip;charset=utf-8",
    label: "SRT",
    description: "Subtítulos para editores de vídeo (Premiere, DaVinci, CapCut…) y YouTube.",
  },
  {
    format: "vtt",
    extension: "vtt",
    mimeType: "text/vtt;charset=utf-8",
    label: "WebVTT",
    description: "Subtítulos para la web. Incluye el karaoke por palabra si lo marcaste.",
  },
  {
    format: "json",
    extension: "json",
    mimeType: "application/json;charset=utf-8",
    label: "JSON",
    description: "Inicio y fin de cada línea y palabra, para scripts o modelos que generan vídeo.",
  },
];

/** Segundos → `hh:mm:ss<sep>mmm`. */
function timestamp(seconds: number, separator: "," | "."): string {
  const ms = Math.round(Math.max(0, seconds) * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}${separator}${pad(ms % 1000, 3)}`;
}

export function toSrt(doc: LrcDocument, duration?: number): string {
  return buildTimeline(doc, duration)
    .map((line, i) => `${i + 1}\n${timestamp(line.start, ",")} --> ${timestamp(line.end, ",")}\n${line.text}\n`)
    .join("\n");
}

/** WebVTT; con tiempos por palabra (o sílaba) usa las marcas de karaoke `<hh:mm:ss.mmm>` dentro del texto. */
export function toVtt(doc: LrcDocument, duration?: number): string {
  const cues = buildTimeline(doc, duration).map((line) => {
    const tag = (start: number, first: boolean) => (first ? "" : `<${timestamp(start, ".")}>`);
    const text = line.words
      ? line.words
          .map((w, i) =>
            (w.syllables ?? [w]).map((s, j) => tag(s.start, i === 0 && j === 0) + s.text).join(""),
          )
          .join(" ")
      : line.text;
    return `${timestamp(line.start, ".")} --> ${timestamp(line.end, ".")}\n${text}\n`;
  });
  return ["WEBVTT\n", ...cues].join("\n");
}

export interface JsonLine {
  start: number;
  end: number;
  text: string;
  words?: (JsonSpan & { syllables?: JsonSpan[] })[];
}

type JsonSpan = { start: number; end: number; text: string };

const round = (t: number) => Math.round(t * 1000) / 1000;

/** Una línea tal como va en JSON: tiempos al milisegundo y sin campos vacíos. */
export function timedLineToJson(line: TimedLine): JsonLine {
  return {
    start: round(line.start),
    end: round(line.end),
    text: line.text,
    ...(line.words && {
      words: line.words.map((w) => ({
        start: round(w.start),
        end: round(w.end),
        text: w.text,
        ...(w.syllables && {
          syllables: w.syllables.map((s) => ({ start: round(s.start), end: round(s.end), text: s.text })),
        }),
      })),
    }),
  };
}

export function toJson(doc: LrcDocument, duration?: number): string {
  const lines = buildTimeline(doc, duration).map(timedLineToJson);
  const { title, artist, album } = doc.metadata;
  return (
    JSON.stringify(
      {
        title: title ?? null,
        artist: artist ?? null,
        album: album ?? null,
        duration: duration ? round(duration) : null,
        lines,
      },
      null,
      2,
    ) + "\n"
  );
}

export function exportDocument(format: ExportFormat, doc: LrcDocument, duration?: number): string {
  switch (format) {
    case "lrc":
      return serializeLrc(doc);
    case "srt":
      return toSrt(doc, duration);
    case "vtt":
      return toVtt(doc, duration);
    case "json":
      return toJson(doc, duration);
  }
}
