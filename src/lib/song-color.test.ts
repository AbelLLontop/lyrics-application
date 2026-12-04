import { describe, expect, it } from "vitest";
import { songAccent, songGlow, songHue } from "./song-color";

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

describe("songAccent y songGlow", () => {
  it("comparten el tono de la canción", () => {
    const hue = songHue("Noches de verano");
    expect(songAccent("Noches de verano")).toBe(`oklch(0.8 0.1 ${hue})`);
    expect(songGlow("Noches de verano")).toBe(`oklch(0.55 0.16 ${hue} / 0.16)`);
  });
});
