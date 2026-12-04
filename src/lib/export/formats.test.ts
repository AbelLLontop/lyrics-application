import { describe, expect, it } from "vitest";
import type { LrcDocument } from "@/lib/lrc/types";

import { exportDocument, toJson, toSrt, toVtt } from "./formats";
import { buildTimeline, LAST_LINE_SECONDS } from "./timeline";

const doc: LrcDocument = {
  metadata: { title: "Canción", artist: "Artista" },
  lines: [
    {
      id: "a",
      time: 1,
      text: "Hola mundo",
      words: [
        { text: "Hola ", time: 1 },
        { text: "mundo", time: 1.5 },
      ],
    },
    { id: "b", time: 3.25, text: "Segunda línea" },
    { id: "p", time: 6, text: "" },
    { id: "c", time: 62, text: "Final" },
  ],
};

describe("buildTimeline", () => {
  it("cada línea acaba donde empieza la siguiente y las pausas no generan línea", () => {
    const t = buildTimeline(doc, 70);
    expect(t.map((l) => [l.text, l.start, l.end])).toEqual([
      ["Hola mundo", 1, 3.25],
      ["Segunda línea", 3.25, 6],
      ["Final", 62, 62 + LAST_LINE_SECONDS],
    ]);
  });

  it("la última línea no pasa de la duración del audio", () => {
    expect(buildTimeline(doc, 63).at(-1)?.end).toBe(63);
  });

  it("incluye palabras con inicio y fin, sin espacios", () => {
    expect(buildTimeline(doc)[0].words).toEqual([
      { text: "Hola", start: 1, end: 1.5 },
      { text: "mundo", start: 1.5, end: 3 },
    ]);
  });
});

describe("formatos", () => {
  it("SRT", () => {
    expect(toSrt(doc, 70)).toBe(
      "1\n00:00:01,000 --> 00:00:03,250\nHola mundo\n\n" +
        "2\n00:00:03,250 --> 00:00:06,000\nSegunda línea\n\n" +
        "3\n00:01:02,000 --> 00:01:07,000\nFinal\n",
    );
  });

  it("WebVTT con marcas de karaoke por palabra", () => {
    expect(toVtt(doc, 70)).toBe(
      "WEBVTT\n\n" +
        "00:00:01.000 --> 00:00:03.250\nHola <00:00:01.500>mundo\n\n" +
        "00:00:03.250 --> 00:00:06.000\nSegunda línea\n\n" +
        "00:01:02.000 --> 00:01:07.000\nFinal\n",
    );
  });

  it("JSON con metadatos, líneas y palabras", () => {
    const json = JSON.parse(toJson(doc, 70.1234));
    expect(json).toMatchObject({ title: "Canción", artist: "Artista", album: null, duration: 70.123 });
    expect(json.lines[0]).toEqual({
      start: 1,
      end: 3.25,
      text: "Hola mundo",
      words: [
        { start: 1, end: 1.5, text: "Hola" },
        { start: 1.5, end: 3, text: "mundo" },
      ],
    });
    expect(json.lines[1].words).toBeUndefined();
  });

  it("palabras marcadas por sílabas: VTT con marca por sílaba y JSON con sílabas", () => {
    const bySyllable: LrcDocument = {
      metadata: {},
      lines: [
        {
          id: "s",
          time: 1,
          text: "quiereen mar",
          words: [
            { text: "quie", time: 1 },
            { text: "reen ", time: 1.5 },
            { text: "mar", time: 2 },
          ],
          endTime: 3,
        },
      ],
    };
    expect(toVtt(bySyllable)).toBe("WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nquie<00:00:01.500>reen <00:00:02.000>mar\n");
    const json = JSON.parse(toJson(bySyllable));
    expect(json.lines[0].words).toEqual([
      {
        start: 1,
        end: 2,
        text: "quiereen",
        syllables: [
          { start: 1, end: 1.5, text: "quie" },
          { start: 1.5, end: 2, text: "reen" },
        ],
      },
      { start: 2, end: 3, text: "mar" },
    ]);
  });

  it("exportDocument elige el formato", () => {
    expect(exportDocument("lrc", doc)).toContain("[00:01.00]<00:01.00>Hola <00:01.50>mundo");
    expect(exportDocument("srt", doc)).toBe(toSrt(doc));
  });
});
