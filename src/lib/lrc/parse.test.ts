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
