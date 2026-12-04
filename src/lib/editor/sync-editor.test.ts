import { describe, expect, it } from "vitest";
import { parseLrc } from "@/lib/lrc/parse";
import { serializeLrc } from "@/lib/lrc/serialize";
import {
  countSectionNotes,
  findOutOfOrderLines,
  initialSyncEditorState,
  linesFromText,
  splitWords,
  syncEditorReducer,
  toLrcDocument,
  toPreviewLines,
  previewFragmentIndex,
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
    expect(s.cursor).toEqual({ line: 0, word: 1, syllable: 0 });
  });

  it("al terminar una línea sigue en orden por la primera palabra de la siguiente, sin saltos", () => {
    let s = loaded(["Hola mundo", "Adiós amigo"], ...taps(1, 3), toWord, ...taps(1.5));
    expect(wordTimes(s, 0)).toEqual([1, 1.5]);
    expect(s.cursor).toEqual({ line: 1, word: 0, syllable: 0 });
    // Volver a marcarla la sobrescribe (y con ella, el inicio de la línea).
    s = run(s, ...taps(3.2));
    expect(lineTimes(s)).toEqual([1, 3.2]);
    expect(s.cursor).toEqual({ line: 1, word: 1, syllable: 0 });
  });

  it("las pausas y las líneas ya marcadas también se recorren en orden", () => {
    const s = loaded(["a b", "", "solo", "c d"], ...taps(1, 2, 3, 4), toWord, ...taps(1.5));
    expect(s.cursor).toEqual({ line: 1, word: 0, syllable: 0 });
  });

  it("volver a marcar desde una palabra sobrescribe ese tramo en orden, aunque ya estuviera marcado", () => {
    let s = loaded(["a b c", "d e"], toWord, ...taps(1, 2, 3, 4, 5));
    s = run(s, { type: "setCursor", line: 0, word: 1 }, ...taps(2.2, 3.3, 4.4));
    expect(wordTimes(s, 0)).toEqual([1, 2.2, 3.3]);
    expect(wordTimes(s, 1)).toEqual([4.4, 5]);
    expect(s.cursor).toEqual({ line: 1, word: 1, syllable: 0 });
  });

  it("si una línea no estaba marcada, empieza por su primera palabra", () => {
    const s = loaded(["a b", "c d"], ...taps(1), toWord, ...taps(1.5));
    expect(s.cursor).toEqual({ line: 1, word: 0, syllable: 0 });
    const done = run(s, ...taps(3, 3.5));
    expect(lineTimes(done)).toEqual([1, 3]);
    expect(wordTimes(done, 1)).toEqual([3, 3.5]);
    expect(done.cursor).toEqual({ line: 2, word: 0, syllable: 0 });
  });

  it("volver a modo línea sigue desde la primera línea sin marcar", () => {
    const s = loaded(["a", "b", "c"], ...taps(1), toWord, toLine);
    expect(s.cursor).toEqual({ line: 1, word: 0, syllable: 0 });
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
    expect(s.cursor).toEqual({ line: 0, word: 0, syllable: 0 });
  });

  it("load con tiempos marca la primera palabra y deja el cursor en lo primero sin marcar", () => {
    const s = run(initialSyncEditorState, { type: "load", lines: [{ text: "a b", time: 2 }, { text: "c" }] });
    expect(wordTimes(s, 0)).toEqual([2, null]);
    expect(s.cursor).toEqual({ line: 1, word: 0, syllable: 0 });
  });

  it("tap marca la línea del cursor y avanza; no hace nada al final", () => {
    const s = loaded(["a", "b"], ...taps(1.2, 3.4));
    expect(lineTimes(s)).toEqual([1.2, 3.4]);
    expect(s.cursor.line).toBe(2);
    expect(syncEditorReducer(s, { type: "tap", time: 9 })).toBe(s);
  });

  it("setCursor se limita al rango; en modo línea ignora la palabra", () => {
    const s = loaded(["a b", "c"]);
    expect(run(s, { type: "setCursor", line: 99 }).cursor).toEqual({ line: 2, word: 0, syllable: 0 });
    expect(run(s, { type: "setCursor", line: 0, word: 1 }).cursor).toEqual({ line: 0, word: 0, syllable: 0 });
    expect(run(s, toWord, { type: "setCursor", line: 0, word: 9 }).cursor).toEqual({ line: 0, word: 1, syllable: 0 });
  });

  it("removeLine quita la línea, ajusta el cursor y se puede deshacer", () => {
    const s = loaded(["a", "b", "c", "d"], ...taps(1, 2));
    expect(s.cursor).toEqual({ line: 2, word: 0, syllable: 0 });
    const before = run(s, { type: "removeLine", index: 0 });
    expect(before.lines.map((l) => l.text)).toEqual(["b", "c", "d"]);
    expect(before.cursor).toEqual({ line: 1, word: 0, syllable: 0 });
    const same = run(s, { type: "removeLine", index: 2 });
    expect(same.lines.map((l) => l.text)).toEqual(["a", "b", "d"]);
    expect(same.cursor).toEqual({ line: 2, word: 0, syllable: 0 });
    expect(run(same, { type: "undo" }).lines.map((l) => l.text)).toEqual(["a", "b", "c", "d"]);
    const last = run(loaded(["a"], ...taps(1)), { type: "removeLine", index: 0 });
    expect(last.lines).toEqual([]);
    expect(last.cursor).toEqual({ line: 0, word: 0, syllable: 0 });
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
    expect(s.cursor).toEqual({ line: 0, word: 1, syllable: 0 });
    s = run(s, { type: "undo" });
    expect(lineTimes(s)).toEqual([1, null]);
    expect(s.cursor).toEqual({ line: 1, word: 0, syllable: 0 });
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

  it("linesFromText quita las anotaciones de sección entre corchetes", () => {
    const text = ["[Intro - 8 bars, no vocals]", "", "[Verse 1]", "Hola mundo", "  [Coro]  ", "Adiós"].join("\n");
    expect(linesFromText(text)).toEqual(["Hola mundo", "Adiós"]);
    expect(countSectionNotes(text)).toBe(3);
    expect(linesFromText("Esto [no] es una nota")).toEqual(["Esto [no] es una nota"]);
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
  it("toPreviewLines no une las palabras sin marcar: quedan pendientes", () => {
    const s = loaded(["a b c d", "e"], toWord, ...taps(1, 2), { type: "setCursor", line: 1 }, ...taps(5));
    const [first, second] = toPreviewLines(s.lines, 999);
    expect(first.words).toEqual([
      { text: "a ", time: 1 },
      { text: "b ", time: 2 },
      { text: "c ", time: 999 },
      { text: "d", time: 999 },
    ]);
    expect(second).toEqual({ id: s.lines[1].id, time: 5, text: "e" });
    // En modo palabra, una línea con solo su primera palabra marcada también se muestra por palabras.
    const onlyFirst = loaded(["x y"], ...taps(3));
    expect(toPreviewLines(onlyFirst.lines, 999)[0].words).toBeUndefined();
    expect(toPreviewLines(onlyFirst.lines, 999, "word")[0].words).toEqual([
      { text: "x ", time: 3 },
      { text: "y", time: 999 },
    ]);
    // Para exportar, en cambio, se unen a la anterior.
    expect(toLrcDocument(s.lines, {}).lines[0].words?.map((w) => w.text)).toEqual(["a ", "b c d"]);
  });

  it("detecta tiempos menores que una línea anterior", () => {
    const lines = [5, null, 3, 6, 4].map((time, i) => ({ id: `${i}`, text: "", time, words: [] }));
    expect([...findOutOfOrderLines(lines)]).toEqual([2, 4]);
  });
});

describe("modo sílaba", () => {
  const toSyllable: SyncEditorAction = { type: "setGranularity", granularity: "syllable" };
  const syllableTimes = (s: SyncEditorState, line: number, word: number) =>
    s.lines[line].words[word].syllables.map((x) => x.time);

  it("las palabras traen sus sílabas", () => {
    const s = loaded(["Que nos quiereeeennee"]);
    expect(s.lines[0].words[2].syllables.map((x) => x.text)).toEqual(["quie", "reeee", "nnee"]);
  });

  it("después de marcar por línea empieza en la segunda sílaba y avanza en orden", () => {
    let s = loaded(["cami no", "mar"], ...taps(1, 5), toSyllable);
    expect(s.cursor).toEqual({ line: 0, word: 0, syllable: 1 });
    s = run(s, ...taps(1.5));
    expect(s.cursor).toEqual({ line: 0, word: 1, syllable: 0 });
    s = run(s, ...taps(2));
    expect(syllableTimes(s, 0, 0)).toEqual([1, 1.5]);
    expect(s.lines[0].words[1].time).toBe(2);
    expect(s.cursor).toEqual({ line: 1, word: 0, syllable: 0 });
  });

  it("la primera sílaba marca la palabra y, si es la primera, la línea", () => {
    const s = loaded(["ca sa"], toSyllable, ...taps(3, 4));
    expect(lineTimes(s)).toEqual([3]);
    expect(s.lines[0].words.map((w) => w.time)).toEqual([3, 4]);
  });

  it("exporta sílabas como fragmentos y la ida y vuelta las conserva", () => {
    const s = loaded(["quiereeeennee mar"], toSyllable, ...taps(1, 1.5, 2, 3));
    const doc = toLrcDocument(s.lines, {});
    expect(doc.lines[0].words).toEqual([
      { text: "quie", time: 1 },
      { text: "reeee", time: 1.5 },
      { text: "nnee ", time: 2 },
      { text: "mar", time: 3 },
    ]);
    const back = run(initialSyncEditorState, { type: "load", lines: parseLrc(serializeLrc(doc)).lines });
    expect(back.lines[0].words.map((w) => w.text)).toEqual(["quiereeeennee ", "mar"]);
    expect(syllableTimes(back, 0, 0)).toEqual([1, 1.5, 2]);
    expect(back.lines[0].words[1].time).toBe(3);
  });

  it("sílabas sin marcar se unen a la anterior al exportar", () => {
    const s = loaded(["camino"], toSyllable, ...taps(1, 1.4));
    expect(toLrcDocument(s.lines, {}).lines[0].words).toEqual([
      { text: "ca", time: 1 },
      { text: "mino", time: 1.4 },
    ]);
  });

  it("la vista previa en modo sílaba deja pendientes las que faltan", () => {
    const s = loaded(["camino"], toSyllable, ...taps(1));
    expect(toPreviewLines(s.lines, 999, "syllable")[0].words).toEqual([
      { text: "ca", time: 1 },
      { text: "mi", time: 999 },
      { text: "no", time: 999 },
    ]);
  });

  it("setCursor elige sílaba y deshacer la restaura", () => {
    let s = loaded(["camino"], toSyllable, ...taps(1, 2, 3));
    s = run(s, { type: "setCursor", line: 0, word: 0, syllable: 1 }, ...taps(2.5));
    expect(syllableTimes(s, 0, 0)).toEqual([1, 2.5, 3]);
    expect(syllableTimes(run(s, { type: "undo" }), 0, 0)).toEqual([1, 2, 3]);
  });

  it("previewFragmentIndex apunta al mismo fragmento que muestra la vista previa", () => {
    const s = loaded(["nom bre de", "x"], ...taps(1), { type: "setGranularity", granularity: "syllable" });
    const line = s.lines[0];
    expect(previewFragmentIndex(line, { line: 0, word: 2, syllable: 0 }, "syllable")).toBe(2);
    const two = loaded(["nombre de"]).lines[0];
    expect(previewFragmentIndex(two, { line: 0, word: 1, syllable: 0 }, "syllable")).toBe(2);
    expect(previewFragmentIndex(two, { line: 0, word: 0, syllable: 1 }, "syllable")).toBe(1);
    expect(previewFragmentIndex(two, { line: 0, word: 1, syllable: 0 }, "word")).toBe(1);
    expect(previewFragmentIndex(two, { line: 0, word: 1, syllable: 0 }, "line")).toBe(-1);
    expect(previewFragmentIndex(loaded(["mar"]).lines[0], { line: 0, word: 0, syllable: 0 }, "word")).toBe(-1);
  });
});

describe("editar la letra sin perder las marcas", () => {
  const edit = (lines: string[]): SyncEditorAction => ({ type: "editText", lines });

  it("los versos iguales conservan sus marcas y los nuevos quedan sin marcar", () => {
    const s = loaded(["uno", "dos", "tres"], ...taps(1, 2, 3), edit(["uno", "nuevo", "dos", "tres"]));
    expect(s.lines.map((l) => l.text)).toEqual(["uno", "nuevo", "dos", "tres"]);
    expect(lineTimes(s)).toEqual([1, null, 2, 3]);
  });

  it("quitar un verso conserva el resto", () => {
    const s = loaded(["uno", "dos", "tres"], ...taps(1, 2, 3), edit(["uno", "tres"]));
    expect(lineTimes(s)).toEqual([1, 3]);
  });

  it("un verso corregido conserva su tiempo y el de las palabras que siguen ahí", () => {
    const s = loaded(["hola mundo cruel", "fin"], toWord, ...taps(1, 2, 3, 5), edit(["Hola, mundo bonito", "fin"]));
    expect(s.lines[0].text).toBe("Hola, mundo bonito");
    expect(wordTimes(s, 0)).toEqual([1, 2, null]);
    expect(lineTimes(s)).toEqual([1, 5]);
  });

  it("si se quita la primera palabra, el verso empieza en la siguiente", () => {
    const s = loaded(["ay mi amor"], toWord, ...taps(1, 2, 3), edit(["mi amor"]));
    expect(lineTimes(s)).toEqual([2]);
    expect(wordTimes(s, 0)).toEqual([2, 3]);
  });

  it("conserva las sílabas de una palabra que no cambió", () => {
    const toSyllable: SyncEditorAction = { type: "setGranularity", granularity: "syllable" };
    const s = loaded(["casa grande"], toSyllable, ...taps(1, 1.5, 2, 2.5), edit(["casa muy grande"]));
    expect(s.lines[0].words.map((w) => w.syllables.map((x) => x.time))).toEqual([[1, 1.5], [null], [2, 2.5]]);
  });

  it("se deshace de una vez y el cursor sigue en su verso", () => {
    let s = loaded(["uno", "dos", "tres"], ...taps(1));
    s = run(s, edit(["cero", "uno", "dos", "tres"]));
    expect(s.cursor.line).toBe(2);
    s = run(s, { type: "undo" });
    expect(s.lines.map((l) => l.text)).toEqual(["uno", "dos", "tres"]);
    expect(lineTimes(s)).toEqual([1, null, null]);
  });

  it("editLine cambia un solo verso", () => {
    const s = loaded(["hola mundo", "fin"], toWord, ...taps(1, 2), { type: "editLine", index: 0, text: "  hola   gente " });
    expect(s.lines[0].text).toBe("hola gente");
    expect(wordTimes(s, 0)).toEqual([1, null]);
    expect(s.lines[0].id).toBe("e0");
  });
});

describe("setFragmentTime (afinar con la onda)", () => {
  it("mueve una sílaba sin tocar el cursor y se puede deshacer", () => {
    const toSyllable: SyncEditorAction = { type: "setGranularity", granularity: "syllable" };
    let s = loaded(["casa mar"], toSyllable, ...taps(1, 1.5));
    const cursor = s.cursor;
    s = run(s, { type: "setFragmentTime", line: 0, word: 0, syllable: 1, time: 1.6 });
    expect(s.lines[0].words[0].syllables.map((x) => x.time)).toEqual([1, 1.6]);
    expect(s.cursor).toEqual(cursor);
    s = run(s, { type: "undo" });
    expect(s.lines[0].words[0].syllables.map((x) => x.time)).toEqual([1, 1.5]);
  });

  it("la primera palabra arrastra el inicio del verso; otra palabra, solo a sí misma", () => {
    let s = loaded(["hola mundo"], toWord, ...taps(1, 2));
    s = run(s, { type: "setFragmentTime", line: 0, word: 0, time: 0.8 });
    expect(lineTimes(s)).toEqual([0.8]);
    s = run(s, { type: "setFragmentTime", line: 0, word: 1, time: 2.2 });
    expect(wordTimes(s, 0)).toEqual([0.8, 2.2]);
  });

  it("puede marcar algo que no tenía tiempo", () => {
    const s = loaded(["hola mundo"], ...taps(1), { type: "setFragmentTime", line: 0, word: 1, time: 1.7 });
    expect(wordTimes(s, 0)).toEqual([1, 1.7]);
  });
});

describe("fin ajustado a mano (setFragmentEnd)", () => {
  const toSyllable: SyncEditorAction = { type: "setGranularity", granularity: "syllable" };
  const ended = () =>
    loaded(["ca mino", "fin"], toSyllable, ...taps(1, 1.5, 2, 6), {
      type: "setFragmentEnd",
      line: 0,
      word: 1,
      syllable: 1,
      end: 2.6,
    });

  it("se guarda en la sílaba, se deshace y null lo quita", () => {
    let s = ended();
    expect(s.lines[0].words[1].syllables[1].end).toBe(2.6);
    s = run(s, { type: "setFragmentEnd", line: 0, word: 1, syllable: 1, end: null });
    expect(s.lines[0].words[1].syllables[1]).toEqual({ text: "no", time: 2 });
    s = run(s, { type: "undo" });
    expect(s.lines[0].words[1].syllables[1].end).toBe(2.6);
  });

  it("al exportar, el fin del último fragmento es la marca final del verso (y vuelve al cargar)", () => {
    const doc = toLrcDocument(ended().lines, {});
    expect(doc.lines[0].endTime).toBe(2.6);
    expect(doc.lines[0].words?.at(-1)).toEqual({ text: "no", time: 2, end: 2.6 });
    const lrc = serializeLrc(doc);
    expect(lrc).toContain("<00:02.00>no <00:02.60>");
    const back = loaded([]);
    const reloaded = run(back, { type: "load", lines: parseLrc(lrc).lines });
    expect(reloaded.lines[0].words[1].syllables[1].end).toBe(2.6);
  });

  it("desplazar el verso desplaza también el fin", () => {
    const s = run(ended(), { type: "nudge", index: 0, delta: 0.5 });
    expect(s.lines[0].words[1].syllables[1].end).toBe(3.1);
  });

  it("la vista previa lleva el fin del fragmento", () => {
    const words = toPreviewLines(ended().lines, 1e9, "syllable")[0].words;
    expect(words?.at(-1)).toEqual({ text: "no", time: 2, end: 2.6 });
  });
});
