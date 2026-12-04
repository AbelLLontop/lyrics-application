import { describe, expect, it } from "vitest";
import { songBackground, songHue } from "./song-color";

describe("songHue", () => {
  it("es estable e ignora mayúsculas y espacios en los bordes", () => {
    expect(songHue("Mi canción")).toBe(songHue("  mi CANCIÓN ".replace("CANCIÓN", "canción")));
    expect(songHue("Mi canción")).toBe(songHue("Mi canción"));
  });

  it("usa un tono por defecto sin semilla", () => {
    expect(songHue("")).toBe(265);
  });

  it("reparte canciones distintas entre varios tonos", () => {
    const hues = new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map(songHue));
    expect(hues.size).toBeGreaterThan(3);
  });
});

describe("songBackground", () => {
  it("devuelve un color oklch", () => {
    expect(songBackground("x")).toMatch(/^oklch\(0\.42 0\.12 \d+\)$/);
  });
});
