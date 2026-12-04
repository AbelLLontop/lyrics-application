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

const run = (state: SyncEditorState, ...actions: SyncEditorAction[]) => actions.reduce(syncEditorReducer, state);
const taps = (...times: number[]): SyncEditorAction[] => times.map((time) => ({ type: "tap", time }));
const toWord: SyncEditorAction = { type: "setGranularity", granularity: "word" };
const toLine: SyncEditorAction = { type: "setGranularity", granularity: "line" };
const loaded = (texts: string[], ...actions: SyncEditorAction[]) =>
  run(initialSyncEditorState, { type: "load", lines: texts.map((text) => ({ text })) }, ...actions);
const lineTimes = (s: SyncEditorState) => s.lines.map((l) => l.time);
const wordTimes = (s: SyncEditorState, i: number) => s.lines[i].words.map((w) => w.time);

describe("de línea a palabra (afinado)", () => {
  it("cambiar a modo palabra conserva las líneas y sigue en la segunda palabra", () => {
    const s = loaded(["Hola mundo", "Adiós amigo"], ...taps(1, 3), toWord);
    expect(lineTimes(s)).toEqual([1, 3]);
    expect(wordTimes(s, 0)).toEqual([1, null]);
    expect(s.cursor).toEqual({ line: 0, word: 1 });
  });

  it("al terminar una línea salta a la siguiente palabra sin marcar, no a la primera", () => {
    const s = loaded(["Hola mundo", "Adiós amigo"], ...taps(1, 3), toWord, ...taps(1.5));
    expect(wordTimes(s, 0)).toEqual([1, 1.5]);
    expect(s.cursor).toEqual({ line: 1, word: 1 });
  });

  it("salta pausas y líneas de una sola palabra ya marcadas", () => {
    const s = loaded(["a b", "", "solo", "c d"], ...taps(1, 2, 3, 4), toWord, ...taps(1.5));
    expect(s.cursor).toEqual({ line: 3, word: 1 });
  });

  it("si una línea no estaba marcada, empieza por su primera palabra", () => {
    const s = loaded(["a b", "c d"], ...taps(1), toWord, ...taps(1.5));
    expect(s.cursor).toEqual({ line: 1, word: 0 });
    const done = run(s, ...taps(3, 3.5));
    expect(lineTimes(done)).toEqual([1, 3]);
    expect(wordTimes(done, 1)).toEqual([3, 3.5]);
    expect(done.cursor).toEqual({ line: 2, word: 0 });
  });

  it("volver a modo línea sigue desde la primera línea sin marcar", () => {
    const s = loaded(["a", "b", "c"], ...taps(1), toWord, toLine);
    expect(s.cursor).toEqual({ line: 1, word: 0 });
  });

  it("re-marcar una línea desplaza también sus palabras", () => {
    let s = loaded(["a b"], toWord, ...taps(1, 2));
    s = run(s, toLine, { type: "setCursor", line: 0 }, ...taps(5));
    expect(lineTimes(s)).toEqual([5]);
    expect(wordTimes(s, 0)).toEqual([5, 6]);
  });
});

describe("modo línea", () => {
  it("load crea líneas con palabras y cursor al inicio", () => {
    const s = loaded(["Hola mundo", ""]);
    expect(s.lines.map((l) => [l.text, l.time, l.words.map((w) => w.text)])).toEqual([
      ["Hola mundo", null, ["Hola ", "mundo"]],
      ["", null, []],
    ]);
    expect(s.cursor).toEqual({ line: 0, word: 0 });
  });

  it("load con tiempos marca la primera palabra y deja el cursor en lo primero sin marcar", () => {
    const s = run(initialSyncEditorState, { type: "load", lines: [{ text: "a b", time: 2 }, { text: "c" }] });
    expect(wordTimes(s, 0)).toEqual([2, null]);
    expect(s.cursor).toEqual({ line: 1, word: 0 });
  });

  it("tap marca la línea del cursor y avanza; no hace nada al final", () => {
    const s = loaded(["a", "b"], ...taps(1.2, 3.4));
    expect(lineTimes(s)).toEqual([1.2, 3.4]);
    expect(s.cursor.line).toBe(2);
    expect(syncEditorReducer(s, { type: "tap", time: 9 })).toBe(s);
  });

  it("setCursor se limita al rango; en modo línea ignora la palabra", () => {
    const s = loaded(["a b", "c"]);
    expect(run(s, { type: "setCursor", line: 99 }).cursor).toEqual({ line: 2, word: 0 });
    expect(run(s, { type: "setCursor", line: 0, word: 1 }).cursor).toEqual({ line: 0, word: 0 });
    expect(run(s, toWord, { type: "setCursor", line: 0, word: 9 }).cursor).toEqual({ line: 0, word: 1 });
  });

  it("nudge desplaza línea y palabras sin bajar de 0", () => {
    let s = loaded(["a b", "c"], toWord, ...taps(0.05, 0.5));
    s = run(s, { type: "nudge", index: 0, delta: 0.1 });
    expect(wordTimes(s, 0)).toEqual([0.15, 0.6]);
    s = run(s, { type: "nudge", index: 0, delta: -1 });
    expect(wordTimes(s, 0)).toEqual([0, 0]);
    expect(syncEditorReducer(s, { type: "nudge", index: 1, delta: 0.1 })).toBe(s);
  });
});

describe("deshacer", () => {
  it("deshace taps en orden, también cruzando líneas y cambios de modo", () => {
    let s = loaded(["a b", "c d"], ...taps(1, 3), toWord, ...taps(1.5));
    s = run(s, { type: "undo" });
    expect(wordTimes(s, 0)).toEqual([1, null]);
    expect(s.cursor).toEqual({ line: 0, word: 1 });
    s = run(s, { type: "undo" });
    expect(lineTimes(s)).toEqual([1, null]);
    expect(s.cursor).toEqual({ line: 1, word: 0 });
  });

  it("deshace ajustes y borrados", () => {
    let s = loaded(["a"], ...taps(1), { type: "nudge", index: 0, delta: 0.1 }, { type: "clearTime", index: 0 });
    expect(lineTimes(s)).toEqual([null]);
    s = run(s, { type: "undo" });
    expect(lineTimes(s)).toEqual([1.1]);
    s = run(s, { type: "undo" });
    expect(lineTimes(s)).toEqual([1]);
  });

  it("sin historial no hace nada; cargar letra vacía el historial", () => {
    const s = loaded(["a"]);
    expect(syncEditorReducer(s, { type: "undo" })).toBe(s);
    const reloaded = run(loaded(["a"], ...taps(1)), { type: "load", lines: [{ text: "b" }] });
    expect(reloaded.history).toEqual([]);
  });

  it("clearAll borra todo y se puede deshacer", () => {
    const s = loaded(["a b"], toWord, ...taps(1, 2), { type: "clearAll" });
    expect(wordTimes(s, 0)).toEqual([null, null]);
    expect(wordTimes(run(s, { type: "undo" }), 0)).toEqual([1, 2]);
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
  it("omite líneas sin tiempo, ordena y no añade palabras a las líneas marcadas solo por línea", () => {
    const s = loaded(["a b", "b", "c"], ...taps(5), { type: "setCursor", line: 2 }, ...taps(2));
    const doc = toLrcDocument(s.lines, { title: "T" });
    expect(doc.lines.map((l) => [l.time, l.text])).toEqual([
      [2, "c"],
      [5, "a b"],
    ]);
    expect(doc.lines.every((l) => l.words === undefined)).toBe(true);
    expect(serializeLrc(doc)).toBe("[ti:T]\n\n[00:02.00]c\n[00:05.00]a b\n");
  });

  it("exporta palabras y une las no marcadas a la anterior", () => {
    const s = loaded(["uno dos tres"], ...taps(1), toWord, { type: "setCursor", line: 0, word: 2 }, ...taps(3));
    expect(toLrcDocument(s.lines, {}).lines[0].words).toEqual([
      { text: "uno dos ", time: 1 },
      { text: "tres", time: 3 },
    ]);
  });

  it("ida y vuelta: exportar, parsear y volver a cargar conserva las palabras", () => {
    const s = loaded(["Hola mundo"], toWord, ...taps(1, 1.5));
    const doc = parseLrc(serializeLrc(toLrcDocument(s.lines, {})));
    expect(doc.lines[0].words).toEqual([
      { text: "Hola ", time: 1 },
      { text: "mundo", time: 1.5 },
    ]);
    const reloaded = run(initialSyncEditorState, { type: "load", lines: doc.lines });
    expect(wordTimes(reloaded, 0)).toEqual([1, 1.5]);
  });
});

describe("findOutOfOrderLines", () => {
  it("detecta tiempos menores que una línea anterior", () => {
    const lines = [5, null, 3, 6, 4].map((time, i) => ({ id: `${i}`, text: "", time, words: [] }));
    expect([...findOutOfOrderLines(lines)]).toEqual([2, 4]);
  });
});
