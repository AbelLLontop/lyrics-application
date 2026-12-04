import type { LrcDocument, LrcLine, LrcMetadata, LrcWord } from "@/lib/lrc/types";

/** Palabra en edición: `time` es null hasta que se marca. `text` incluye su espacio final. */
export interface EditorWord {
  text: string;
  time: number | null;
}

/**
 * Línea en edición. Invariante: si la línea tiene palabras, `words[0].time === time`
 * (marcar la línea marca su primera palabra, y viceversa).
 */
export interface EditorLine {
  id: string;
  text: string;
  time: number | null;
  /** Palabras de `text` (vacío en pausas). `words.map(w => w.text).join("") === text`. */
  words: EditorWord[];
}

/**
 * "line": cada tap marca una línea. "word": afinado opcional; cada tap marca la siguiente palabra
 * sin marcar, respetando lo ya marcado por línea.
 */
export type SyncGranularity = "line" | "word";

/** Posición del próximo "tap". `line === lines.length` = no queda nada por marcar. */
export interface EditorCursor {
  line: number;
  word: number;
}

interface Snapshot {
  lines: EditorLine[];
  cursor: EditorCursor;
}

export interface SyncEditorState {
  lines: EditorLine[];
  cursor: EditorCursor;
  granularity: SyncGranularity;
  /** Estados anteriores para "deshacer" (taps, ajustes y borrados). */
  history: Snapshot[];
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

const MAX_HISTORY = 200;

export const initialSyncEditorState: SyncEditorState = {
  lines: [],
  cursor: { line: 0, word: 0 },
  granularity: "line",
  history: [],
  nextId: 0,
};

/** Separa una línea en palabras, cada una con su espacio final. */
export function splitWords(text: string): EditorWord[] {
  return (text.match(/\S+\s*/g) ?? []).map((w) => ({ text: w, time: null }));
}

const round = (t: number) => Math.round(t * 1000) / 1000;

function replaceLine(lines: EditorLine[], index: number, line: EditorLine): EditorLine[] {
  const next = lines.slice();
  next[index] = line;
  return next;
}

/** Fija el tiempo de la línea y de su primera palabra. */
function withLineTime(line: EditorLine, time: number | null): EditorLine {
  const words = line.words.length ? line.words.map((w, i) => (i === 0 ? { ...w, time } : w)) : line.words;
  return { ...line, time, words };
}

/** Desplaza la línea y todas sus palabras marcadas: conserva el ritmo interno de la línea. */
function shiftLine(line: EditorLine, delta: number): EditorLine {
  const shift = (t: number | null) => (t === null ? null : Math.max(0, round(t + delta)));
  return { ...line, time: shift(line.time), words: line.words.map((w) => ({ ...w, time: shift(w.time) })) };
}

function clearLine(line: EditorLine): EditorLine {
  return { ...line, time: null, words: line.words.map((w) => ({ ...w, time: null })) };
}

/** Primera posición sin marcar de una línea, o -1 si está completa. */
function firstUnmarked(line: EditorLine): number {
  if (line.words.length === 0) return line.time === null ? 0 : -1;
  return line.words.findIndex((w) => w.time === null);
}

/**
 * Siguiente posición a marcar desde la línea `from`.
 * En modo línea, la primera línea sin marcar; en modo palabra, la primera palabra sin marcar
 * (las líneas ya completas se saltan: no se repite lo que ya está hecho).
 */
export function nextCursor(lines: readonly EditorLine[], from: number, granularity: SyncGranularity): EditorCursor {
  for (let i = Math.max(0, from); i < lines.length; i++) {
    if (granularity === "line") {
      if (lines[i].time === null) return { line: i, word: 0 };
    } else {
      const word = firstUnmarked(lines[i]);
      if (word !== -1) return { line: i, word };
    }
  }
  return { line: lines.length, word: 0 };
}

/** Aplica un cambio guardando el estado anterior para poder deshacerlo. */
function commit(state: SyncEditorState, lines: EditorLine[], cursor: EditorCursor): SyncEditorState {
  const history = [...state.history, { lines: state.lines, cursor: state.cursor }].slice(-MAX_HISTORY);
  return { ...state, lines, cursor, history };
}

export function syncEditorReducer(state: SyncEditorState, action: SyncEditorAction): SyncEditorState {
  const { lines, cursor } = state;

  switch (action.type) {
    case "load": {
      const loaded = action.lines.map((line, i): EditorLine => {
        const time = line.time ?? null;
        const base = { id: `e${state.nextId + i}`, text: line.text, time };
        if (line.words) return { ...base, words: line.words.map((w) => ({ text: w.text, time: w.time })) };
        return withLineTime({ ...base, words: splitWords(line.text) }, time);
      });
      return {
        ...state,
        lines: loaded,
        cursor: nextCursor(loaded, 0, state.granularity),
        history: [],
        nextId: state.nextId + loaded.length,
      };
    }

    case "setGranularity":
      // Al cambiar de modo se sigue desde lo primero que falta: nunca se empieza de cero.
      return { ...state, granularity: action.granularity, cursor: nextCursor(lines, 0, action.granularity) };

    case "tap": {
      const line = lines[cursor.line];
      if (!line) return state;
      const time = Math.max(0, round(action.time));

      if (state.granularity === "line" || line.words.length === 0) {
        // Re-marcar una línea ya marcada la desplaza entera (con sus palabras).
        const updated = line.time === null ? withLineTime(line, time) : shiftLine(line, time - line.time);
        const nextLines = replaceLine(lines, cursor.line, updated);
        const next =
          state.granularity === "line"
            ? { line: cursor.line + 1, word: 0 }
            : nextCursor(nextLines, cursor.line + 1, "word");
        return commit(state, nextLines, next);
      }

      const updated =
        cursor.word === 0
          ? withLineTime(line, time)
          : { ...line, words: line.words.map((w, i) => (i === cursor.word ? { ...w, time } : w)) };
      const nextLines = replaceLine(lines, cursor.line, updated);
      // Dentro de la línea se avanza palabra a palabra; al acabarla, a lo siguiente sin marcar.
      const next =
        cursor.word + 1 < line.words.length
          ? { line: cursor.line, word: cursor.word + 1 }
          : nextCursor(nextLines, cursor.line + 1, "word");
      return commit(state, nextLines, next);
    }

    case "undo": {
      const previous = state.history[state.history.length - 1];
      if (!previous) return state;
      return { ...state, lines: previous.lines, cursor: previous.cursor, history: state.history.slice(0, -1) };
    }

    case "setCursor": {
      const index = Math.min(Math.max(0, action.line), lines.length);
      const words = lines[index]?.words.length ?? 0;
      const word = state.granularity === "word" ? Math.min(Math.max(0, action.word ?? 0), Math.max(0, words - 1)) : 0;
      return { ...state, cursor: { line: index, word } };
    }

    case "nudge": {
      const line = lines[action.index];
      if (!line || effectiveLineTime(line) === null) return state;
      return commit(state, replaceLine(lines, action.index, shiftLine(line, action.delta)), cursor);
    }

    case "clearTime": {
      const line = lines[action.index];
      if (!line || effectiveLineTime(line) === null) return state;
      return commit(state, replaceLine(lines, action.index, clearLine(line)), cursor);
    }

    case "clearAll": {
      if (!lines.some((l) => effectiveLineTime(l) !== null)) return state;
      return commit(state, lines.map(clearLine), { line: 0, word: 0 });
    }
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

/** ¿Tiene la línea tiempos por palabra más allá de la primera (la que marca la línea)? */
export function hasWordTimes(line: EditorLine): boolean {
  return line.words.some((w, i) => i > 0 && w.time !== null);
}

/**
 * Palabras para exportar: las no marcadas se unen a la anterior (las del principio, a la primera
 * marcada). Solo si la línea tiene tiempos por palabra; si no, se exporta como línea normal.
 */
function exportWords(line: EditorLine): LrcWord[] | undefined {
  if (!hasWordTimes(line)) return undefined;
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
  const last = result[result.length - 1];
  result[result.length - 1] = { ...last, text: last.text.trimEnd() };
  return result;
}

/** Líneas sincronizadas → documento LRC (las que no tienen tiempo se omiten). */
export function toLrcDocument(lines: readonly EditorLine[], metadata: LrcMetadata): LrcDocument {
  const result: LrcLine[] = [];
  for (const line of lines) {
    const time = effectiveLineTime(line);
    if (time === null) continue;
    const words = exportWords(line);
    result.push(words ? { id: line.id, time, text: line.text, words } : { id: line.id, time, text: line.text });
  }
  return { metadata, lines: result.sort((a, b) => a.time - b.time) };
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
