import { describe, expect, it } from "vitest";
import { parseLrc } from "@/lib/lrc/parse";
import { serializeLrc } from "@/lib/lrc/serialize";
import {
  findOutOfOrderLines,
  initialSyncEditorState,
  linesFromText,
  splitWords,
  syncEditorReducer,
  toLrcDocument,
  type SyncEditorAction,
  type SyncEditorState,
} from "./sync-editor";

const loaded = (texts: string[], granularity: "line" | "word" = "line"): SyncEditorState =>
  run(
    initialSyncEditorState,
    { type: "load", lines: texts.map((text) => ({ text })) },
    { type: "setGranularity", granularity },
  );

const run = (state: SyncEditorState, ...actions: SyncEditorAction[]) => actions.reduce(syncEditorReducer, state);
const taps = (...times: number[]): SyncEditorAction[] => times.map((time) => ({ type: "tap", time }));

describe("modo línea", () => {
  it("load crea líneas sin tiempo, con palabras, y cursor al inicio", () => {
    const s = loaded(["Hola mundo", ""]);
    expect(s.lines.map((l) => [l.text, l.time, l.words.map((w) => w.text)])).toEqual([
      ["Hola mundo", null, ["Hola ", "mundo"]],
      ["", null, []],
    ]);
    expect(s.cursor).toEqual({ line: 0, word: 0 });
  });

  it("load conserva tiempos y palabras existentes, con ids nuevos", () => {
    const s1 = loaded(["a"]);
    const s2 = run(s1, { type: "load", lines: [{ text: "x y", time: 2, words: [{ text: "x y", time: 2 }] }] });
    expect(s2.lines[0]).toMatchObject({ text: "x y", time: 2, words: [{ text: "x y", time: 2 }] });
    expect(s2.lines[0].id).not.toBe(s1.lines[0].id);
  });

  it("tap marca la línea del cursor y avanza; no hace nada al final", () => {
    const s = run(loaded(["a", "b"]), ...taps(1.2, 3.4));
    expect(s.lines.map((l) => l.time)).toEqual([1.2, 3.4]);
    expect(s.cursor.line).toBe(2);
    expect(syncEditorReducer(s, { type: "tap", time: 9 })).toBe(s);
  });

  it("re-marcar una línea desplaza sus palabras ya marcadas", () => {
    let s = run(loaded(["a b"], "word"), ...taps(1, 2));
    s = run(s, { type: "setGranularity", granularity: "line" }, { type: "setCursor", line: 0 }, ...taps(5));
    expect(s.lines[0].time).toBe(5);
    expect(s.lines[0].words.map((w) => w.time)).toEqual([5, 6]);
  });

  it("undo borra el último tap y retrocede", () => {
    const s = run(loaded(["a", "b"]), ...taps(1), { type: "undo" });
    expect(s.cursor.line).toBe(0);
    expect(s.lines[0].time).toBeNull();
    expect(syncEditorReducer(s, { type: "undo" })).toBe(s);
  });

  it("setCursor se limita al rango", () => {
    const s = loaded(["a b", "c"]);
    expect(run(s, { type: "setCursor", line: 99 }).cursor).toEqual({ line: 2, word: 0 });
    expect(run(s, { type: "setCursor", line: -3 }).cursor).toEqual({ line: 0, word: 0 });
    expect(run(s, { type: "setCursor", line: 0, word: 9 }).cursor).toEqual({ line: 0, word: 1 });
  });

  it("nudge desplaza línea y palabras sin bajar de 0, e ignora líneas sin marcar", () => {
    let s = run(loaded(["a b", "c"], "word"), ...taps(0.05, 0.5));
    s = run(s, { type: "nudge", index: 0, delta: 0.1 });
    expect(s.lines[0].time).toBeCloseTo(0.15);
    expect(s.lines[0].words[1].time).toBeCloseTo(0.6);
    s = run(s, { type: "nudge", index: 0, delta: -1 });
    expect(s.lines[0].time).toBe(0);
    expect(syncEditorReducer(s, { type: "nudge", index: 1, delta: 0.1 })).toBe(s);
  });

  it("clearAll borra todos los tiempos, también los de palabras", () => {
    const s = run(loaded(["a b"], "word"), ...taps(1, 2), { type: "clearAll" });
    expect(s.lines[0].time).toBeNull();
    expect(s.lines[0].words.every((w) => w.time === null)).toBe(true);
    expect(s.cursor).toEqual({ line: 0, word: 0 });
  });
});

describe("modo palabra", () => {
  it("cada tap marca una palabra; la primera fija también la línea", () => {
    const s = run(loaded(["Hola mundo", "Adiós"], "word"), ...taps(1, 1.5));
    expect(s.lines[0].time).toBe(1);
    expect(s.lines[0].words.map((w) => w.time)).toEqual([1, 1.5]);
    expect(s.cursor).toEqual({ line: 1, word: 0 });
  });

  it("las pausas (líneas vacías) se marcan con un solo tap", () => {
    const s = run(loaded(["a", "", "b"], "word"), ...taps(1, 2));
    expect(s.lines[1].time).toBe(2);
    expect(s.cursor).toEqual({ line: 2, word: 0 });
  });

  it("undo retrocede palabra a palabra, cruzando líneas y pausas", () => {
    let s = run(loaded(["a b", "", "c"], "word"), ...taps(1, 2, 3, 4));
    s = run(s, { type: "undo" });
    expect(s.cursor).toEqual({ line: 2, word: 0 });
    expect(s.lines[2].time).toBeNull();
    s = run(s, { type: "undo" });
    expect(s.cursor).toEqual({ line: 1, word: 0 });
    expect(s.lines[1].time).toBeNull();
    s = run(s, { type: "undo" });
    expect(s.cursor).toEqual({ line: 0, word: 1 });
    expect(s.lines[0].words.map((w) => w.time)).toEqual([1, null]);
    expect(s.lines[0].time).toBe(1);
    s = run(s, { type: "undo" });
    expect(s.lines[0].time).toBeNull();
    expect(syncEditorReducer(s, { type: "undo" })).toBe(s);
  });

  it("cambiar de modo lleva el cursor al inicio de la línea", () => {
    const s = run(loaded(["a b c"], "word"), ...taps(1, 2), { type: "setGranularity", granularity: "line" });
    expect(s.cursor).toEqual({ line: 0, word: 0 });
  });
});

describe("splitWords / linesFromText", () => {
  it("splitWords conserva el espacio final de cada palabra", () => {
    expect(splitWords("Hola  mundo cruel").map((w) => w.text)).toEqual(["Hola  ", "mundo ", "cruel"]);
    expect(splitWords("")).toEqual([]);
  });

  it("linesFromText recorta, colapsa vacíos y quita bordes", () => {
    expect(linesFromText("\n\n  Hola   mundo \r\n\n\n\nOtra\n\n")).toEqual(["Hola mundo", "", "Otra"]);
  });
});

describe("toLrcDocument", () => {
  it("omite líneas sin tiempo y ordena", () => {
    const s = run(loaded(["a", "b", "c"]), ...taps(5), { type: "setCursor", line: 2 }, ...taps(2));
    const doc = toLrcDocument(s, { title: "T" });
    expect(doc.lines.map((l) => [l.time, l.text])).toEqual([
      [2, "c"],
      [5, "a"],
    ]);
    expect(doc.lines.every((l) => l.words === undefined)).toBe(true);
    expect(doc.metadata.title).toBe("T");
  });

  it("exporta palabras y une las no marcadas a la anterior", () => {
    const s = run(
      loaded(["uno dos tres"], "word"),
      ...taps(1),
      { type: "setCursor", line: 0, word: 2 },
      ...taps(3),
    );
    const [line] = toLrcDocument(s, {}).lines;
    expect(line.words).toEqual([
      { text: "uno dos ", time: 1 },
      { text: "tres", time: 3 },
    ]);
  });

  it("si solo hay palabras marcadas a partir de la segunda, la línea toma ese tiempo", () => {
    const s = run(loaded(["uno dos"], "word"), { type: "setCursor", line: 0, word: 1 }, ...taps(2));
    const [line] = toLrcDocument(s, {}).lines;
    expect(line.time).toBe(2);
    expect(line.words).toEqual([{ text: "uno dos", time: 2 }]);
  });

  it("ida y vuelta: exportar, parsear y volver a cargar conserva las palabras", () => {
    const s = run(loaded(["Hola mundo"], "word"), ...taps(1, 1.5));
    const doc = parseLrc(serializeLrc(toLrcDocument(s, {})));
    expect(doc.lines[0].words).toEqual([
      { text: "Hola ", time: 1 },
      { text: "mundo", time: 1.5 },
    ]);
    const reloaded = run(initialSyncEditorState, { type: "load", lines: doc.lines });
    expect(reloaded.lines[0].words.map((w) => w.time)).toEqual([1, 1.5]);
  });
});

describe("findOutOfOrderLines", () => {
  it("detecta tiempos menores que una línea anterior", () => {
    const lines = [5, null, 3, 6, 4].map((time, i) => ({ id: `${i}`, text: "", time, words: [] }));
    expect([...findOutOfOrderLines(lines)]).toEqual([2, 4]);
  });
});
