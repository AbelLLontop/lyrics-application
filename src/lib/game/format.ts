import { toLrcDocument, type EditorLine } from "@/lib/editor/sync-editor";
import { timedLineToJson, type JsonLine } from "@/lib/export/formats";
import { buildTimeline } from "@/lib/export/timeline";
import type { LrcMetadata } from "@/lib/lrc/types";

import { GAME_KEYS, type GameNote } from "./chart";

export const GAME_FORMAT = "lyrics-game";
/** Se sube si cambia la forma del archivo, para que el juego sepa cómo leerlo. */
export const GAME_FORMAT_VERSION = 1;
export const GAME_FILE_EXTENSION = "game.json";

interface GameChartInput {
  notes: readonly GameNote[];
  /** Toda la letra, marcada o no. */
  lines: readonly EditorLine[];
  metadata: LrcMetadata;
  duration?: number;
}

type GameLyric = JsonLine | { start: null; end: null; text: string };

/**
 * Archivo para el juego: las notas (qué tecla, cuándo y cuánto) y la letra completa. Un verso sin marcar
 * va igualmente, con `start` y `end` a null. Cada nota y cada verso ocupa un renglón, para poder leerlo.
 */
export function toGameJson({ notes, lines, metadata, duration }: GameChartInput): string {
  const doc = toLrcDocument(lines, metadata);
  const timeline = buildTimeline(doc, duration);
  // `buildTimeline` omite las pausas y conserva el orden del documento.
  const timedById = new Map(doc.lines.filter((l) => l.text.trim()).map((l, i) => [l.id, timeline[i]]));

  const lyrics = lines
    .filter((l) => l.text.trim())
    .map((line): GameLyric => {
      const timed = timedById.get(line.id);
      return timed ? timedLineToJson(timed) : { start: null, end: null, text: line.text };
    });
  const jsonNotes = notes.map((n) => ({
    time: round(n.time),
    key: n.key,
    type: n.duration > 0 ? "hold" : "tap",
    duration: round(n.duration),
  }));

  const fields = [
    `"format": ${JSON.stringify(GAME_FORMAT)}`,
    `"version": ${GAME_FORMAT_VERSION}`,
    `"title": ${JSON.stringify(metadata.title ?? null)}`,
    `"artist": ${JSON.stringify(metadata.artist ?? null)}`,
    `"duration": ${duration ? round(duration) : null}`,
    `"keys": ${JSON.stringify(GAME_KEYS)}`,
    `"notes": ${rows(jsonNotes)}`,
    `"lyrics": ${rows(lyrics)}`,
  ];
  return `{\n  ${fields.join(",\n  ")}\n}\n`;
}

/** Array JSON con un elemento por renglón. */
function rows(items: readonly object[]): string {
  if (items.length === 0) return "[]";
  return `[\n${items.map((item) => `    ${JSON.stringify(item)}`).join(",\n")}\n  ]`;
}

const round = (seconds: number) => Math.round(seconds * 1000) / 1000;
