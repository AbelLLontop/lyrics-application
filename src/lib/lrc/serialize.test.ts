import { describe, expect, it } from "vitest";
import { parseLrc } from "./parse";
import { formatLrcTimestamp, serializeLrc } from "./serialize";

describe("formatLrcTimestamp", () => {
  it("formatea con centésimas y ceros a la izquierda", () => {
    expect(formatLrcTimestamp(0)).toBe("00:00.00");
    expect(formatLrcTimestamp(3.5)).toBe("00:03.50");
    expect(formatLrcTimestamp(83.456)).toBe("01:23.46");
  });

  it("redondea sin producir 60 segundos", () => {
    expect(formatLrcTimestamp(59.996)).toBe("01:00.00");
  });

  it("admite más de 99 minutos y recorta negativos", () => {
    expect(formatLrcTimestamp(6000)).toBe("100:00.00");
    expect(formatLrcTimestamp(-1)).toBe("00:00.00");
  });
});

describe("serializeLrc", () => {
  const doc = {
    metadata: { title: "Canción", artist: "Artista", offset: 300 },
    lines: [
      { id: "b", time: 4.25, text: "Segunda" },
      { id: "a", time: 1, text: "Primera" },
      { id: "c", time: 6, text: "" },
    ],
  };

  it("escribe metadatos y líneas ordenadas, sin offset", () => {
    expect(serializeLrc(doc)).toBe(
      "[ti:Canción]\n[ar:Artista]\n\n[00:01.00]Primera\n[00:04.25]Segunda\n[00:06.00]\n",
    );
  });

  it("hace ida y vuelta con parseLrc", () => {
    const back = parseLrc(serializeLrc(doc));
    expect(back.metadata).toEqual({ title: "Canción", artist: "Artista" });
    expect(back.lines.map((l) => [l.time, l.text])).toEqual([
      [1, "Primera"],
      [4.25, "Segunda"],
      [6, ""],
    ]);
  });
});

describe("serializeLrc con tiempos por palabra", () => {
  it("escribe marcas <mm:ss.xx> y la marca final, y hace ida y vuelta", () => {
    const doc = {
      metadata: {},
      lines: [
        {
          id: "a",
          time: 1,
          text: "Hola mundo",
          words: [
            { text: "Hola ", time: 1 },
            { text: "mundo", time: 1.5 },
          ],
          endTime: 2.25,
        },
        { id: "b", time: 3, text: "Sin palabras" },
      ],
    };
    const text = serializeLrc(doc);
    expect(text).toBe("[00:01.00]<00:01.00>Hola <00:01.50>mundo <00:02.25>\n[00:03.00]Sin palabras\n");
    const back = parseLrc(text);
    expect(back.lines[0]).toMatchObject({ text: "Hola mundo", words: doc.lines[0].words, endTime: 2.25 });
    expect(back.lines[1].words).toBeUndefined();
  });
});
