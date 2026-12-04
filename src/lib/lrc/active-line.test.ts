import { describe, expect, it } from "vitest";
import { findActiveLineIndex } from "./active-line";
import type { LrcLine } from "./types";

const lines: LrcLine[] = [1, 3.5, 6, 6, 10].map((time, i) => ({ id: `l${i}`, time, text: `${i}` }));

describe("findActiveLineIndex", () => {
  it("devuelve -1 antes de la primera línea", () => {
    expect(findActiveLineIndex(lines, 0)).toBe(-1);
    expect(findActiveLineIndex(lines, 0.999)).toBe(-1);
  });

  it("activa la línea justo en su marca de tiempo", () => {
    expect(findActiveLineIndex(lines, 1)).toBe(0);
    expect(findActiveLineIndex(lines, 3.5)).toBe(1);
  });

  it("mantiene la línea hasta la siguiente marca", () => {
    expect(findActiveLineIndex(lines, 3.49)).toBe(0);
    expect(findActiveLineIndex(lines, 9.99)).toBe(3);
  });

  it("con tiempos repetidos elige la última línea", () => {
    expect(findActiveLineIndex(lines, 6)).toBe(3);
  });

  it("se queda en la última línea al final", () => {
    expect(findActiveLineIndex(lines, 999)).toBe(4);
  });

  it("devuelve -1 sin líneas", () => {
    expect(findActiveLineIndex([], 5)).toBe(-1);
  });
});
