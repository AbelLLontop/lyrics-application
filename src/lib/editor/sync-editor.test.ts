import { describe, expect, it } from "vitest";
import {
  findOutOfOrderLines,
  initialSyncEditorState,
  linesFromText,
  syncEditorReducer as reduce,
  toLrcDocument,
  type SyncEditorState,
} from "./sync-editor";

const loaded = (texts: string[]): SyncEditorState =>
  reduce(initialSyncEditorState, { type: "load", lines: texts.map((text) => ({ text })) });

describe("syncEditorReducer", () => {
  it("load crea líneas sin tiempo y cursor en 0", () => {
    const s = loaded(["a", "b"]);
    expect(s.lines.map((l) => [l.text, l.time])).toEqual([
      ["a", null],
      ["b", null],
    ]);
    expect(s.cursor).toBe(0);
  });

  it("load conserva tiempos existentes y genera ids nuevos", () => {
    const s1 = loaded(["a"]);
    const s2 = reduce(s1, { type: "load", lines: [{ text: "x", time: 2 }] });
    expect(s2.lines[0]).toMatchObject({ text: "x", time: 2 });
    expect(s2.lines[0].id).not.toBe(s1.lines[0].id);
  });

  it("tap marca la línea del cursor y avanza; no hace nada al final", () => {
    let s = loaded(["a", "b"]);
    s = reduce(s, { type: "tap", time: 1.2 });
    s = reduce(s, { type: "tap", time: 3.4 });
    expect(s.lines.map((l) => l.time)).toEqual([1.2, 3.4]);
    expect(s.cursor).toBe(2);
    expect(reduce(s, { type: "tap", time: 9 })).toBe(s);
  });

  it("undo borra el último tap y retrocede el cursor", () => {
    let s = reduce(loaded(["a", "b"]), { type: "tap", time: 1 });
    s = reduce(s, { type: "undo" });
    expect(s.cursor).toBe(0);
    expect(s.lines[0].time).toBeNull();
    expect(reduce(s, { type: "undo" })).toBe(s);
  });

  it("setCursor se limita al rango", () => {
    const s = loaded(["a", "b"]);
    expect(reduce(s, { type: "setCursor", index: 99 }).cursor).toBe(2);
    expect(reduce(s, { type: "setCursor", index: -3 }).cursor).toBe(0);
  });

  it("nudge ajusta sin bajar de 0 e ignora líneas sin tiempo", () => {
    let s = reduce(loaded(["a", "b"]), { type: "tap", time: 0.05 });
    s = reduce(s, { type: "nudge", index: 0, delta: 0.1 });
    expect(s.lines[0].time).toBeCloseTo(0.15);
    s = reduce(s, { type: "nudge", index: 0, delta: -1 });
    expect(s.lines[0].time).toBe(0);
    expect(reduce(s, { type: "nudge", index: 1, delta: 0.1 })).toBe(s);
  });

  it("clearAll borra todos los tiempos", () => {
    let s = reduce(loaded(["a", "b"]), { type: "tap", time: 1 });
    s = reduce(s, { type: "clearAll" });
    expect(s.lines.every((l) => l.time === null)).toBe(true);
    expect(s.cursor).toBe(0);
  });
});

describe("linesFromText", () => {
  it("recorta, colapsa vacíos y quita bordes", () => {
    expect(linesFromText("\n\n  Hola   mundo \r\n\n\n\nOtra\n\n")).toEqual(["Hola mundo", "", "Otra"]);
  });
});

describe("toLrcDocument", () => {
  it("omite líneas sin tiempo y ordena", () => {
    let s = loaded(["a", "b", "c"]);
    s = reduce(s, { type: "tap", time: 5 });
    s = reduce(s, { type: "setCursor", index: 2 });
    s = reduce(s, { type: "tap", time: 2 });
    const doc = toLrcDocument(s, { title: "T" });
    expect(doc.lines.map((l) => [l.time, l.text])).toEqual([
      [2, "c"],
      [5, "a"],
    ]);
    expect(doc.metadata.title).toBe("T");
  });
});

describe("findOutOfOrderLines", () => {
  it("detecta tiempos menores que una línea anterior", () => {
    const lines = [5, null, 3, 6, 4].map((time, i) => ({ id: `${i}`, text: "", time }));
    expect([...findOutOfOrderLines(lines)]).toEqual([2, 4]);
  });
});
