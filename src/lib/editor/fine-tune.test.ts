import { describe, expect, it } from "vitest";

import { dragBounds, markerSpan, MIN_GAP, timingMarkers, timingWindow } from "./fine-tune";
import { initialSyncEditorState, syncEditorReducer, type SyncEditorAction } from "./sync-editor";

const lineWith = (text: string, granularity: "word" | "syllable", times: number[]) => {
  const actions: SyncEditorAction[] = [
    { type: "load", lines: [{ text }] },
    { type: "setGranularity", granularity },
    ...times.map((time): SyncEditorAction => ({ type: "tap", time })),
  ];
  return actions.reduce(syncEditorReducer, initialSyncEditorState).lines[0];
};

describe("timingWindow", () => {
  it("va del verso al siguiente, con margen", () => {
    const line = lineWith("hola mundo", "word", [10, 11]);
    expect(timingWindow(line, 13, 60)).toEqual({ start: 9.5, end: 13.5 });
  });

  it("sin verso siguiente, un poco tras la última marca; nunca pasa del final", () => {
    const line = lineWith("hola mundo", "word", [10, 11]);
    expect(timingWindow(line, null, 60)).toEqual({ start: 9.5, end: 13.5 });
    expect(timingWindow(line, null, 12)).toEqual({ start: 9.5, end: 12 });
  });

  it("abarca todo lo marcado aunque pase del verso siguiente, y `extra` lo amplía", () => {
    const line = lineWith("a b c", "word", [10, 11, 15]);
    expect(timingWindow(line, 12, 60)?.end).toBe(16);
    expect(timingWindow(line, 12, 60, 1)).toEqual({ start: 8.5, end: 17 });
  });

  it("null si el verso no tiene tiempo", () => {
    expect(timingWindow(lineWith("hola", "word", []), 5, 60)).toBeNull();
  });
});

describe("timingMarkers", () => {
  it("por sílabas, lo sin marcar se reparte entre sus vecinas", () => {
    const line = lineWith("casa mar", "syllable", [1]);
    const markers = timingMarkers(line, true, { start: 0.5, end: 4 });
    expect(markers.map((m) => [m.text, m.marked])).toEqual([
      ["ca", true],
      ["sa", false],
      ["mar", false],
    ]);
    expect(markers[1].time).toBeGreaterThan(1);
    expect(markers[2].time).toBeGreaterThan(markers[1].time);
    expect(markers[2].time).toBeLessThan(4);
  });

  it("por palabras usa solo las palabras", () => {
    const line = lineWith("hola mundo", "word", [1, 2]);
    expect(timingMarkers(line, false, { start: 0.5, end: 3 }).map((m) => [m.text, m.time])).toEqual([
      ["hola", 1],
      ["mundo", 2],
    ]);
  });
});

describe("dragBounds", () => {
  it("no deja cruzar a las marcas vecinas", () => {
    const line = lineWith("uno dos tres", "word", [1, 2, 3]);
    const window = { start: 0.5, end: 4 };
    const markers = timingMarkers(line, false, window);
    expect(dragBounds(markers, 1, window)).toEqual({ start: 1 + MIN_GAP, end: 3 - MIN_GAP });
    expect(dragBounds(markers, 0, window)).toEqual({ start: 0.5, end: 2 - MIN_GAP });
  });
});

describe("markerSpan", () => {
  const window = { start: 0.5, end: 6 };

  it("por defecto dura hasta la siguiente marca; la última, como mucho 1,5 s", () => {
    const line = lineWith("hola mundo", "word", [1, 2]);
    const markers = timingMarkers(line, false, window);
    expect(markerSpan(markers, 0, window, null)).toMatchObject({ end: 2, custom: false });
    expect(markerSpan(markers, 1, window, null)).toMatchObject({ end: 3.5, custom: false });
    expect(markerSpan(markers, 1, window, 2.8)).toMatchObject({ end: 2.8 });
  });

  it("con fin ajustado usa el suyo; se estira como mucho hasta la siguiente", () => {
    const base = lineWith("hola mundo", "word", [1, 2]);
    const line = syncEditorReducer(
      { ...initialSyncEditorState, lines: [base] },
      { type: "setFragmentEnd", line: 0, word: 1, syllable: 1, end: 2.4 },
    ).lines[0];
    const markers = timingMarkers(line, false, window);
    expect(markers[1].endSyllable).toBe(1);
    expect(markerSpan(markers, 1, window, null)).toMatchObject({ end: 2.4, custom: true });
    expect(markerSpan(markers, 0, window, null).max).toBeCloseTo(2 - MIN_GAP / 2);
  });
});
