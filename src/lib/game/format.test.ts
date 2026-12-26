import { describe, expect, it } from "vitest";

import { initialSyncEditorState, syncEditorReducer } from "@/lib/editor/sync-editor";

import { toGameJson } from "./format";

const { lines } = syncEditorReducer(initialSyncEditorState, {
  type: "load",
  lines: [{ text: "Primer verso", time: 1 }, { text: "", time: 3 }, { text: "Sin marcar" }],
});

describe("toGameJson", () => {
  it("incluye notas, y toda la letra aunque falten tiempos", () => {
    const json = JSON.parse(
      toGameJson({
        notes: [
          { id: 1, key: "left", time: 1.23456, duration: 0 },
          { id: 2, key: "space", time: 2, duration: 1.5 },
        ],
        lines,
        metadata: { title: "Canción «A»" },
        duration: 60,
      }),
    );
    expect(json).toEqual({
      format: "lyrics-game",
      version: 1,
      title: "Canción «A»",
      artist: null,
      duration: 60,
      keys: ["left", "down", "up", "right", "space"],
      notes: [
        { time: 1.235, key: "left", type: "tap", duration: 0 },
        { time: 2, key: "space", type: "hold", duration: 1.5 },
      ],
      lyrics: [
        { start: 1, end: 3, text: "Primer verso" },
        { start: null, end: null, text: "Sin marcar" },
      ],
    });
  });

  it("sin letra sigue siendo JSON válido", () => {
    expect(JSON.parse(toGameJson({ notes: [], lines: [], metadata: {} }))).toMatchObject({ notes: [], lyrics: [] });
  });
});
