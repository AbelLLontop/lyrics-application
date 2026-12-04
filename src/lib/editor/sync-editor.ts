import type { LrcDocument, LrcLine, LrcMetadata, LrcWord } from "@/lib/lrc/types";

/** Palabra en edición: `time` es null hasta que se marca. `text` incluye su espacio final. */
export interface EditorWord {
  text: string;
  time: number | null;
}

/** Línea en edición: `time` es null hasta que se marca. */
export interface EditorLine {
  id: string;
  text: string;
  time: number | null;
  /** Palabras de `text` (vacío en pausas). `words.map(w => w.text).join("") === text`. */
  words: EditorWord[];
}

/** Marcar línea a línea, o palabra a palabra (LRC mejorado). */
export type SyncGranularity = "line" | "word";

/** Posición del próximo "tap". `line === lines.length` = todo marcado. `word` solo cuenta en modo palabra. */
export interface EditorCursor {
  line: number;
  word: number;
}

export interface SyncEditorState {
  lines: EditorLine[];
  cursor: EditorCursor;
  granularity: SyncGranularity;
  nextId: number;
}

export type SyncEditorAction =
  | {
      type: "load";
      lines: Array<{ text: string; time?: number | null; words?: ReadonlyArray<{ text: string; time: number | null }> }>;
    }
  | { type: "setGranularity"; granularity: SyncGranularity }
  | { type: "tap"; time: number }
  | { type: "undo" }
  | { type: "setCursor"; line: number; word?: number }
  | { type: "nudge"; index: number; delta: number }
  | { type: "clearTime"; index: number }
  | { type: "clearAll" };

export const initialSyncEditorState: SyncEditorState = {
  lines: [],
  cursor: { line: 0, word: 0 },
  granularity: "line",
  nextId: 0,
};

/** Separa una línea en palabras, cada una con su espacio final. */
export function splitWords(text: string): EditorWord[] {
  return (text.match(/\S+\s*/g) ?? []).map((w) => ({ text: w, time: null }));
}

const round = (t: number) => Math.round(t * 1000) / 1000;

function setLine(lines: EditorLine[], index: number, patch: Partial<EditorLine>): EditorLine[] {
  const next = lines.slice();
  next[index] = { ...next[index], ...patch };
  return next;
}

function setWordTime(line: EditorLine, word: number, time: number | null): EditorWord[] {
  return line.words.map((w, i) => (i === word ? { ...w, time } : w));
}

/** Desplaza la línea y todas sus palabras marcadas: conserva el ritmo interno de la línea. */
function shiftLine(line: EditorLine, delta: number): Partial<EditorLine> {
  return {
    time: line.time === null ? null : Math.max(0, round(line.time + delta)),
    words: line.words.map((w) => (w.time === null ? w : { ...w, time: Math.max(0, round(w.time + delta)) })),
  };
}

const lastWordIndex = (line: EditorLine | undefined) => Math.max(0, (line?.words.length ?? 1) - 1);

export function syncEditorReducer(state: SyncEditorState, action: SyncEditorAction): SyncEditorState {
  const { lines, cursor } = state;

  switch (action.type) {
    case "load": {
      const loaded = action.lines.map((line, i) => ({
        id: `e${state.nextId + i}`,
        text: line.text,
        time: line.time ?? null,
        words: line.words ? line.words.map((w) => ({ text: w.text, time: w.time })) : splitWords(line.text),
      }));
      return { ...state, lines: loaded, cursor: { line: 0, word: 0 }, nextId: state.nextId + loaded.length };
    }

    case "setGranularity":
      return { ...state, granularity: action.granularity, cursor: { line: cursor.line, word: 0 } };

    case "tap": {
      const line = lines[cursor.line];
      if (!line) return state;
      const time = Math.max(0, action.time);

      if (state.granularity === "line" || line.words.length === 0) {
        // Re-marcar una línea con palabras ya marcadas las desplaza con ella.
        const patch = line.time === null ? { time } : { ...shiftLine(line, time - line.time), time };
        return { ...state, lines: setLine(lines, cursor.line, patch), cursor: { line: cursor.line + 1, word: 0 } };
      }

      const patch: Partial<EditorLine> = { words: setWordTime(line, cursor.word, time) };
      if (cursor.word === 0) patch.time = time;
      const isLastWord = cursor.word >= line.words.length - 1;
      return {
        ...state,
        lines: setLine(lines, cursor.line, patch),
        cursor: isLastWord ? { line: cursor.line + 1, word: 0 } : { line: cursor.line, word: cursor.word + 1 },
      };
    }

    case "undo": {
      if (state.granularity === "line") {
        if (cursor.line === 0) return state;
        const index = cursor.line - 1;
        const line = lines[index];
        const cleared = { time: null, words: line.words.map((w) => ({ ...w, time: null })) };
        return { ...state, lines: setLine(lines, index, cleared), cursor: { line: index, word: 0 } };
      }

      // Modo palabra: retrocede una posición (palabra o pausa) y borra su marca.
      let target: EditorCursor;
      if (cursor.word > 0) target = { line: cursor.line, word: cursor.word - 1 };
      else if (cursor.line > 0) target = { line: cursor.line - 1, word: lastWordIndex(lines[cursor.line - 1]) };
      else return state;

      const line = lines[target.line];
      const patch: Partial<EditorLine> = line.words.length ? { words: setWordTime(line, target.word, null) } : {};
      if (target.word === 0) patch.time = null;
      return { ...state, lines: setLine(lines, target.line, patch), cursor: target };
    }

    case "setCursor": {
      const lineIndex = Math.min(Math.max(0, action.line), lines.length);
      const word = Math.min(Math.max(0, action.word ?? 0), lastWordIndex(lines[lineIndex]));
      return { ...state, cursor: { line: lineIndex, word: lines[lineIndex] ? word : 0 } };
    }

    case "nudge": {
      const line = lines[action.index];
      if (!line || (line.time === null && line.words.every((w) => w.time === null))) return state;
      return { ...state, lines: setLine(lines, action.index, shiftLine(line, action.delta)) };
    }

    case "clearTime": {
      const line = lines[action.index];
      if (!line) return state;
      return { ...state, lines: setLine(lines, action.index, { time: null, words: line.words.map((w) => ({ ...w, time: null })) }) };
    }

    case "clearAll":
      return {
        ...state,
        lines: lines.map((l) => ({ ...l, time: null, words: l.words.map((w) => ({ ...w, time: null })) })),
        cursor: { line: 0, word: 0 },
      };
  }
}

/**
 * Convierte texto plano en líneas: una por renglón, sin espacios sobrantes.
 * Se quitan los renglones vacíos del principio y del final, y varios vacíos seguidos
 * se reducen a uno (sirve para marcar una pausa instrumental).
 */
export function linesFromText(text: string): string[] {
  const result: string[] = [];
  for (const raw of text.replace(/^﻿/, "").split(/\r?\n/)) {
    const line = raw.trim().replace(/\s+/g, " ");
    if (!line && (result.length === 0 || result[result.length - 1] === "")) continue;
    result.push(line);
  }
  while (result.length && result[result.length - 1] === "") result.pop();
  return result;
}

/** Tiempo efectivo de una línea: el suyo o, si solo tiene palabras marcadas, el de la primera. */
export function effectiveLineTime(line: EditorLine): number | null {
  return line.time ?? line.words.find((w) => w.time !== null)?.time ?? null;
}

/**
 * Palabras para exportar: las no marcadas se unen a la anterior (las del principio, a la primera
 * marcada). Devuelve undefined si la línea no tiene ninguna palabra marcada.
 */
function exportWords(line: EditorLine): LrcWord[] | undefined {
  const result: LrcWord[] = [];
  let pending = "";
  for (const word of line.words) {
    if (word.time !== null) {
      result.push({ text: pending + word.text, time: word.time });
      pending = "";
    } else if (result.length) {
      const last = result[result.length - 1];
      result[result.length - 1] = { ...last, text: last.text + word.text };
    } else {
      pending += word.text;
    }
  }
  if (!result.length) return undefined;
  const last = result[result.length - 1];
  result[result.length - 1] = { ...last, text: last.text.trimEnd() };
  return result;
}

/** Líneas sincronizadas → documento LRC (las que no tienen tiempo se omiten). */
export function toLrcDocument(state: SyncEditorState, metadata: LrcMetadata): LrcDocument {
  const lines: LrcLine[] = [];
  for (const line of state.lines) {
    const time = effectiveLineTime(line);
    if (time === null) continue;
    const words = exportWords(line);
    lines.push(words ? { id: line.id, time, text: line.text, words } : { id: line.id, time, text: line.text });
  }
  return { metadata, lines: lines.sort((a, b) => a.time - b.time) };
}

/** Líneas cuyo tiempo es menor que el de una línea anterior: casi siempre un error al marcar. */
export function findOutOfOrderLines(lines: readonly EditorLine[]): Set<number> {
  const result = new Set<number>();
  let maxTime = -Infinity;
  lines.forEach((line, i) => {
    const time = effectiveLineTime(line);
    if (time === null) return;
    if (time < maxTime) result.add(i);
    else maxTime = time;
  });
  return result;
}
