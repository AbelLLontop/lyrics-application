import { describe, expect, it } from "vitest";
import { LrcParseError, parseLrc } from "./parse";

describe("parseLrc", () => {
  it("parsea metadatos y líneas básicas", () => {
    const doc = parseLrc(
      ["[ti:Canción]", "[ar:Artista]", "[al:Álbum]", "[00:01.50]Hola", "[00:03.25]Mundo"].join("\n"),
    );
    expect(doc.metadata).toEqual({ title: "Canción", artist: "Artista", album: "Álbum" });
    expect(doc.lines.map((l) => [l.time, l.text])).toEqual([
      [1.5, "Hola"],
      [3.25, "Mundo"],
    ]);
  });

  it("acepta distintas precisiones de fracción", () => {
    const doc = parseLrc("[00:01]a\n[00:02.5]b\n[00:03.123]c\n[01:04:20]d");
    expect(doc.lines.map((l) => l.time)).toEqual([1, 2.5, 3.123, 64.2]);
  });

  it("expande líneas con varias marcas y las ordena", () => {
    const doc = parseLrc("[00:10.00][00:30.00]Coro\n[00:20.00]Verso");
    expect(doc.lines.map((l) => [l.time, l.text])).toEqual([
      [10, "Coro"],
      [20, "Verso"],
      [30, "Coro"],
    ]);
  });

  it("aplica el offset (positivo adelanta la letra) sin bajar de 0", () => {
    const doc = parseLrc("[offset:+500]\n[00:00.20]a\n[00:02.00]b");
    expect(doc.metadata.offset).toBe(500);
    expect(doc.lines.map((l) => l.time)).toEqual([0, 1.5]);
  });

  it("tolera BOM, CRLF, líneas vacías y líneas sin texto", () => {
    const doc = parseLrc("﻿[00:01.00]Uno\r\n\r\n[00:02.00]\r\n[00:03.00]Tres\r\n");
    expect(doc.lines.map((l) => l.text)).toEqual(["Uno", "", "Tres"]);
  });

  it("quita las marcas por palabra del LRC mejorado", () => {
    const doc = parseLrc("[00:01.00]<00:01.00>Hola <00:01.50>mundo");
    expect(doc.lines[0].text).toBe("Hola mundo");
  });

  it("genera ids únicos", () => {
    const doc = parseLrc("[00:01.00]a\n[00:01.00]b");
    expect(new Set(doc.lines.map((l) => l.id)).size).toBe(2);
  });

  it("falla si no hay líneas sincronizadas", () => {
    expect(() => parseLrc("[ti:Solo metadatos]\nletra sin tiempos")).toThrow(LrcParseError);
  });
});

describe("parseLrc con LRC mejorado", () => {
  it("extrae palabras con su tiempo y la marca final", () => {
    const [line] = parseLrc("[00:01.00]<00:01.00>Hola <00:01.50>mundo <00:02.00>").lines;
    expect(line.text).toBe("Hola mundo");
    expect(line.words).toEqual([
      { text: "Hola ", time: 1 },
      { text: "mundo", time: 1.5 },
    ]);
    expect(line.endTime).toBe(2);
  });

  it("el texto antes de la primera marca empieza con la línea", () => {
    const [line] = parseLrc("[00:04.00]Ka<00:04.30>ra<00:04.60>oke").lines;
    expect(line.words).toEqual([
      { text: "Ka", time: 4 },
      { text: "ra", time: 4.3 },
      { text: "oke", time: 4.6 },
    ]);
    expect(line.text).toBe("Karaoke");
    expect(line.endTime).toBeUndefined();
  });

  it("normaliza espacios entre fragmentos", () => {
    const [line] = parseLrc("[00:01.00]<00:01.00>  Uno   <00:02.00> dos<00:03.00>   tres  ").lines;
    expect(line.words?.map((w) => w.text)).toEqual(["Uno ", "dos", " tres"]);
    expect(line.text).toBe("Uno dos tres");
  });

  it("desplaza las palabras en líneas repetidas y aplica el offset", () => {
    const lines = parseLrc("[offset:500]\n[00:10.00][00:40.00]<00:10.00>Co<00:10.50>ro").lines;
    expect(lines.map((l) => l.words?.map((w) => w.time))).toEqual([
      [9.5, 10],
      [39.5, 40],
    ]);
  });

  it("las líneas sin marcas por palabra no tienen words", () => {
    expect(parseLrc("[00:01.00]Normal").lines[0].words).toBeUndefined();
  });
});
