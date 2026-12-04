import { describe, expect, it } from "vitest";

import { computePeaks } from "./peaks";

describe("computePeaks", () => {
  it("toma el pico absoluto de cada tramo y normaliza al mayor", () => {
    const data = new Float32Array([0.1, -0.5, 0.2, 0.25, 0, -1, 0.5, 0.5]);
    expect(computePeaks([data], 4)).toEqual([0.5, 0.25, 1, 0.5]);
  });

  it("mezcla canales quedándose con el más fuerte", () => {
    const left = new Float32Array([0.2, 0, 0, 0]);
    const right = new Float32Array([0, 0, 0, -0.4]);
    expect(computePeaks([left, right], 2)).toEqual([0.5, 1]);
  });

  it("silencio y entradas vacías", () => {
    expect(computePeaks([new Float32Array(4)], 2)).toEqual([0, 0]);
    expect(computePeaks([], 10)).toEqual([]);
    expect(computePeaks([new Float32Array(4)], 0)).toEqual([]);
  });

  it("más barras que muestras no se sale del audio", () => {
    expect(computePeaks([new Float32Array([1, 0.5])], 4)).toEqual([1, 1, 0.5, 0.5]);
  });

  it("resume solo un tramo, normalizado a su propio pico", () => {
    const data = new Float32Array([1, 0, 0.2, 0.1, 0.05, 0]);
    expect(computePeaks([data], 2, 2, 6)).toEqual([1, 0.25]);
  });
});
