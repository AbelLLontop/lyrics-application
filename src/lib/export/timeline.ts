import { getWordSpans } from "@/lib/lrc/karaoke";
import type { LrcDocument } from "@/lib/lrc/types";

/** Duración de la última línea si no hay nada después que marque su final. */
export const LAST_LINE_SECONDS = 5;

export interface TimedSyllable {
  text: string;
  start: number;
  end: number;
}

export interface TimedWord {
  text: string;
  start: number;
  end: number;
  /** Solo si la palabra se marcó por sílabas (más de un fragmento). */
  syllables?: TimedSyllable[];
}

export interface TimedLine {
  text: string;
  start: number;
  end: number;
  /** Solo si la línea tiene tiempos por palabra. */
  words?: TimedWord[];
}

/**
 * Convierte el documento en intervalos [inicio, fin] por línea (y palabra), que es lo que necesitan
 * los subtítulos y los generadores de vídeo. Cada línea dura hasta la siguiente marca; las pausas
 * (líneas vacías) solo sirven para cortar la anterior y no se incluyen. La última línea termina
 * en su `endTime`, o `LAST_LINE_SECONDS` después, sin pasar de la duración del audio.
 */
export function buildTimeline(doc: LrcDocument, duration?: number): TimedLine[] {
  const lines = doc.lines;
  const result: TimedLine[] = [];

  lines.forEach((line, i) => {
    if (!line.text.trim()) return;
    const next = lines[i + 1]?.time;
    const fallbackEnd = line.endTime ?? line.time + LAST_LINE_SECONDS;
    let end = next ?? (duration ? Math.min(fallbackEnd, duration) : fallbackEnd);
    end = Math.max(end, line.time);

    const timed: TimedLine = { text: line.text, start: line.time, end };
    if (line.words?.length) {
      // Los fragmentos son palabras o sílabas: una palabra acaba en el fragmento que termina en espacio.
      const spans = getWordSpans(line, next ?? end);
      const words: TimedWord[] = [];
      let group: TimedSyllable[] = [];
      spans.forEach((span, j) => {
        group.push({ text: span.text.trim(), start: span.start, end: Math.min(span.end, end) });
        if (!/\s$/.test(span.text) && j < spans.length - 1) return;
        const word: TimedWord = {
          text: group.map((g) => g.text).join(""),
          start: group[0].start,
          end: group[group.length - 1].end,
        };
        if (group.length > 1) word.syllables = group;
        words.push(word);
        group = [];
      });
      timed.words = words;
    }
    result.push(timed);
  });

  return result;
}
