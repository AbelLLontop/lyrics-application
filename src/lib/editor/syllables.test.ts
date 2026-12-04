import { describe, expect, it } from "vitest";

import { splitSyllables } from "./syllables";

const cases: Array<[string, string[]]> = [
  ["caminando", ["ca", "mi", "nan", "do"]],
  ["canción", ["can", "ción"]],
  ["orilla", ["o", "ri", "lla"]],
  ["perro", ["pe", "rro"]],
  ["hablar", ["ha", "blar"]],
  ["noches", ["no", "ches"]],
  ["obstáculo", ["obs", "tá", "cu", "lo"]],
  ["transporte", ["trans", "por", "te"]],
  ["instrumento", ["ins", "tru", "men", "to"]],
  ["guitarra", ["gui", "ta", "rra"]],
  ["queremos", ["que", "re", "mos"]],
  ["agua", ["a", "gua"]],
  ["pingüino", ["pin", "güi", "no"]],
  ["día", ["dí", "a"]],
  ["poeta", ["po", "e", "ta"]],
  ["ciudad", ["ciu", "dad"]],
  ["hoy", ["hoy"]],
  ["muy", ["muy"]],
  ["mar", ["mar"]],
  ["playa", ["pla", "ya"]],
  ["Metimos", ["Me", "ti", "mos"]],
];

describe("splitSyllables", () => {
  it.each(cases)("%s", (word, expected) => {
    expect(splitSyllables(word)).toEqual(expected);
  });

  it("las vocales alargadas quedan enteras en su sílaba", () => {
    expect(splitSyllables("quiereeeennee")).toEqual(["quie", "reeee", "nnee"]);
    expect(splitSyllables("veranooo")).toEqual(["ve", "ra", "nooo"]);
    expect(splitSyllables("volvemooos")).toEqual(["vol", "ve", "mooos"]);
  });

  it("conserva signos y el espacio final", () => {
    expect(splitSyllables("(contra ")).toEqual(["(con", "tra "]);
    expect(splitSyllables("cualquiera, ")).toEqual(["cual", "quie", "ra, "]);
    expect(splitSyllables("y ")).toEqual(["y "]);
  });

  it("siempre reconstruye la palabra exacta", () => {
    for (const word of ["desvíiio)", "¡Hola! ", "rock'n'roll", "123", "", "Ñandú"]) {
      expect(splitSyllables(word).join("")).toBe(word);
    }
  });
});
