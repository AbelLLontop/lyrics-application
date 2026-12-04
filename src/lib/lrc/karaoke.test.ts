import { describe, expect, it } from "vitest";
import { getWordSpans, LAST_WORD_MAX_SECONDS, wordProgress } from "./karaoke";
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
