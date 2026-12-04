import { describe, expect, it } from "vitest";
import { classifyFiles, guessMetadataFromFileName } from "./files";

describe("guessMetadataFromFileName", () => {
  it("separa artista y título", () => {
    expect(guessMetadataFromFileName("Bad Bunny - Tití Me Preguntó.mp3")).toEqual({
      artist: "Bad Bunny",
      title: "Tití Me Preguntó",
    });
  });

  it("quita número de pista y etiquetas de vídeo", () => {
    expect(guessMetadataFromFileName("03. Artista – Canción (Official Video) [HD].mp3")).toEqual({
      artist: "Artista",
      title: "Canción",
    });
  });

  it("sin guion, todo es el título", () => {
    expect(guessMetadataFromFileName("mi_cancion_favorita.wav")).toEqual({ title: "mi cancion favorita" });
  });

  it("no rompe guiones dentro de palabras", () => {
    expect(guessMetadataFromFileName("Jay-Z - Song.mp3")).toEqual({ artist: "Jay-Z", title: "Song" });
  });
});

describe("classifyFiles", () => {
  it("separa audio, lrc e ignorados", () => {
    const f = (name: string, type = "") => new File([""], name, { type });
    const { audio, lrc, ignored } = classifyFiles([f("a.txt"), f("b.LRC"), f("c.mp3"), f("d.wav", "audio/wav")]);
    expect(audio?.name).toBe("c.mp3");
    expect(lrc?.name).toBe("b.LRC");
    expect(ignored.map((x) => x.name)).toEqual(["a.txt", "d.wav"]);
  });
});
