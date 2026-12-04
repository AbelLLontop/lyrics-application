import { describe, expect, it } from "vitest";
import { getWordSpans, LAST_WORD_MAX_SECONDS, PENDING_TIME, wordProgress } from "./karaoke";
import type { LrcLine } from "./types";

const line: LrcLine = {
  id: "a",
  time: 1,
  text: "Hola mundo",
  words: [
    { text: "Hola ", time: 1 },
    { text: "mundo", time: 1.5 },
  ],
};

describe("getWordSpans", () => {
  it("cada palabra termina donde empieza la siguiente", () => {
    expect(getWordSpans(line, 10)[0]).toEqual({ text: "Hola ", start: 1, end: 1.5 });
  });

  it("la última usa endTime si existe", () => {
    expect(getWordSpans({ ...line, endTime: 2.2 }, 10)[1].end).toBe(2.2);
  });

  it("sin endTime, la última llega a la línea siguiente con un máximo", () => {
    expect(getWordSpans(line, 2)[1].end).toBe(2);
    expect(getWordSpans(line, 30)[1].end).toBe(1.5 + LAST_WORD_MAX_SECONDS);
    expect(getWordSpans(line)[1].end).toBe(1.5 + LAST_WORD_MAX_SECONDS);
  });

  it("si lo siguiente está pendiente, el fragmento acaba como si fuera el último", () => {
    const line = {
      id: "p",
      time: 1,
      text: "nombre de",
      words: [
        { text: "nom", time: 1 },
        { text: "bre ", time: 1.4 },
        { text: "de", time: PENDING_TIME },
      ],
    };
    expect(getWordSpans(line, 20)[1].end).toBe(1.4 + LAST_WORD_MAX_SECONDS);
    expect(getWordSpans(line, 1.6)[1].end).toBe(1.6);
  });

  it("devuelve [] para líneas sin palabras", () => {
    expect(getWordSpans({ id: "b", time: 0, text: "x" })).toEqual([]);
  });
});

describe("wordProgress", () => {
  const span = { text: "x", start: 1, end: 2 };
  it("va de 0 a 1 dentro del intervalo", () => {
    expect(wordProgress(span, 0.5)).toBe(0);
    expect(wordProgress(span, 1.25)).toBe(0.25);
    expect(wordProgress(span, 3)).toBe(1);
  });

  it("tolera intervalos vacíos", () => {
    expect(wordProgress({ text: "x", start: 1, end: 1 }, 1)).toBe(0);
    expect(wordProgress({ text: "x", start: 1, end: 1 }, 1.01)).toBe(1);
  });
});

describe("fin ajustado a mano", () => {
  it("una sílaba con `end` acaba ahí y no se alarga hasta la siguiente", () => {
    const line = { id: "l", time: 1, text: "cami no", words: [{ text: "cami ", time: 1, end: 1.4 }, { text: "no", time: 3 }] };
    expect(getWordSpans(line).map((s) => [s.start, s.end])).toEqual([
      [1, 1.4],
      [3, 4.5],
    ]);
  });

  it("nunca pasa del comienzo del siguiente y se ignora si es anterior al inicio", () => {
    const line = { id: "l", time: 1, text: "a b", words: [{ text: "a ", time: 1, end: 5 }, { text: "b", time: 2, end: 0.5 }] };
    expect(getWordSpans(line, 10).map((s) => s.end)).toEqual([2, 3.5]);
  });
});
