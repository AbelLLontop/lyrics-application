import type { LrcDocument, LrcLine, LrcMetadata, LrcWord } from "@/lib/lrc/types";

import { splitSyllables } from "./syllables";

/** Sílaba en edición: `time` es null hasta que se marca. `text` incluye el espacio final de la palabra. */
export interface EditorSyllable {
  text: string;
  time: number | null;
  /** Fin ajustado a mano (al estirar o encoger su franja en la onda); sin él dura hasta lo siguiente. */
  end?: number;
}

/**
 * Palabra en edición: `time` es null hasta que se marca. `text` incluye su espacio final.
 * Invariante: `syllables[0].time === time` y `syllables.map(s => s.text).join("") === text`.
 */
export interface EditorWord {
  text: string;
  time: number | null;
  syllables: EditorSyllable[];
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
 * Qué marca cada tap: una línea, una palabra o una sílaba. Marcar algo marca también el comienzo de lo
 * que lo contiene (la primera sílaba marca su palabra; la primera palabra, su línea). En todos los
 * modos el cursor avanza en orden y lo que se vuelve a marcar se sobrescribe (nunca hay saltos).
 */
export type SyncGranularity = "line" | "word" | "syllable";

/** Posición del próximo "tap". `line === lines.length` = no queda nada por marcar. */
export interface EditorCursor {
  line: number;
  word: number;
  syllable: number;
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

/** Fragmento con tiempo, como en el LRC mejorado: una palabra o un trozo de palabra. */
type Fragment = { text: string; time: number | null; end?: number };

export type SyncEditorAction =
  | {
      type: "load";
      /** `words`: fragmentos del LRC mejorado (palabras o sílabas, según cómo se marcaron). */
      lines: Array<{ text: string; time?: number | null; words?: ReadonlyArray<Fragment>; endTime?: number }>;
    }
  | { type: "setGranularity"; granularity: SyncGranularity }
  | { type: "tap"; time: number }
  | { type: "undo" }
  | { type: "setCursor"; line: number; word?: number; syllable?: number }
  | { type: "nudge"; index: number; delta: number }
  | { type: "clearTime"; index: number }
  | { type: "removeLine"; index: number }
  /** Cambia el texto de un verso conservando las marcas de las palabras que siguen igual. */
  | { type: "editLine"; index: number; text: string }
  /** Sustituye la letra entera (ya convertida en líneas) conservando las marcas de lo que no cambió. */
  | { type: "editText"; lines: readonly string[] }
  /** Fija a mano el tiempo de una palabra o sílaba (al arrastrarla en la onda). La sílaba 0 es la palabra. */
  | { type: "setFragmentTime"; line: number; word: number; syllable?: number; time: number }
  /** Fija (o, con `null`, quita) cuándo acaba una sílaba; en modo palabra, la última sílaba de la palabra. */
  | { type: "setFragmentEnd"; line: number; word: number; syllable: number; end: number | null }
  | { type: "clearAll" };

const MAX_HISTORY = 200;
const START: EditorCursor = { line: 0, word: 0, syllable: 0 };

export const initialSyncEditorState: SyncEditorState = {
  lines: [],
  cursor: START,
  granularity: "line",
  history: [],
  nextId: 0,
};

/** Palabra con sus sílabas; `time` marca la palabra (y su primera sílaba). */
function makeWord(text: string, time: number | null = null): EditorWord {
  return { text, time, syllables: splitSyllables(text).map((s, i) => ({ text: s, time: i === 0 ? time : null })) };
}

/** Separa una línea en palabras, cada una con su espacio final y sus sílabas. */
export function splitWords(text: string): EditorWord[] {
  return (text.match(/\S+\s*/g) ?? []).map((w) => makeWord(w));
}

/**
 * Fragmentos de un LRC mejorado → palabras. Un fragmento puede traer varias palabras (las no marcadas
 * se unen a la anterior al exportar) o solo un trozo de palabra (una sílaba): se separa por espacios y
 * se agrupa hasta cada fin de palabra.
 */
function wordsFromFragments(fragments: ReadonlyArray<Fragment>): EditorWord[] {
  const pieces: Fragment[] = [];
  for (const fragment of fragments) {
    const before = pieces.length;
    (fragment.text.match(/\S+\s*|\s+/g) ?? []).forEach((text, i) => {
      if (!text.trim() && pieces.length) pieces[pieces.length - 1].text += text;
      else if (text.trim()) pieces.push({ text, time: i === 0 ? fragment.time : null });
    });
    // El fin del fragmento es el de su último trozo.
    if (fragment.end !== undefined && pieces.length > before) pieces[pieces.length - 1].end = fragment.end;
  }
  const words: EditorWord[] = [];
  let group: Fragment[] = [];
  pieces.forEach((piece, i) => {
    group.push(piece);
    if (!/\s$/.test(piece.text) && i < pieces.length - 1) return;
    words.push(
      group.length === 1
        ? withSyllableEnd(makeWord(group[0].text, group[0].time), group[0].end)
        : { text: group.map((g) => g.text).join(""), time: group[0].time, syllables: group.map((g) => ({ ...g })) },
    );
    group = [];
  });
  return words;
}

const round = (t: number) => Math.round(t * 1000) / 1000;

/** Pone (o quita, con `undefined`) el fin ajustado de la última sílaba de una palabra. */
function withSyllableEnd(word: EditorWord, end: number | undefined): EditorWord {
  if (end === undefined) return word;
  const last = word.syllables.length - 1;
  return { ...word, syllables: word.syllables.map((s, i) => (i === last ? { ...s, end } : s)) };
}

/** Una sílaba sin fin ajustado (sin la propiedad, para que las comparaciones sigan siendo simples). */
function withoutEnd(syllable: EditorSyllable): EditorSyllable {
  return syllable.end === undefined ? syllable : { text: syllable.text, time: syllable.time };
}

function replaceLine(lines: EditorLine[], index: number, line: EditorLine): EditorLine[] {
  const next = lines.slice();
  next[index] = line;
  return next;
}

/** Fija el tiempo de una palabra (y de su primera sílaba). */
function withWordTime(word: EditorWord, time: number | null): EditorWord {
  return { ...word, time, syllables: word.syllables.map((s, i) => (i === 0 ? { ...s, time } : s)) };
}

/** Fija el tiempo de la línea y de su primera palabra. */
function withLineTime(line: EditorLine, time: number | null): EditorLine {
  const words = line.words.map((w, i) => (i === 0 ? withWordTime(w, time) : w));
  return { ...line, time, words };
}

/** Marca la sílaba `syllable` de la palabra `word`; la primera sílaba marca la palabra y, si es la primera, la línea. */
function markSyllable(line: EditorLine, word: number, syllable: number, time: number): EditorLine {
  if (syllable === 0) {
    if (word === 0) return withLineTime(line, time);
    return { ...line, words: line.words.map((w, i) => (i === word ? withWordTime(w, time) : w)) };
  }
  return {
    ...line,
    words: line.words.map((w, i) =>
      i === word ? { ...w, syllables: w.syllables.map((s, j) => (j === syllable ? { ...s, time } : s)) } : w,
    ),
  };
}

/** Desplaza la línea y todo lo marcado dentro: conserva su ritmo interno. */
function shiftLine(line: EditorLine, delta: number): EditorLine {
  const shift = (t: number | null) => (t === null ? null : Math.max(0, round(t + delta)));
  return {
    ...line,
    time: shift(line.time),
    words: line.words.map((w) => ({
      ...w,
      time: shift(w.time),
      syllables: w.syllables.map((s) =>
        s.end === undefined ? { ...s, time: shift(s.time) } : { ...s, time: shift(s.time), end: shift(s.end) ?? 0 },
      ),
    })),
  };
}

function clearLine(line: EditorLine): EditorLine {
  return {
    ...line,
    time: null,
    words: line.words.map((w) => ({ ...w, time: null, syllables: w.syllables.map((s) => ({ ...withoutEnd(s), time: null })) })),
  };
}

/** Primera posición sin marcar de una línea en el modo dado, o null si está completa. */
function firstUnmarked(line: EditorLine, granularity: SyncGranularity): EditorCursor | null {
  if (granularity === "line" || line.words.length === 0) return line.time === null ? { line: 0, word: 0, syllable: 0 } : null;
  for (let w = 0; w < line.words.length; w++) {
    const word = line.words[w];
    if (granularity === "word") {
      if (word.time === null) return { line: 0, word: w, syllable: 0 };
      continue;
    }
    const s = word.syllables.findIndex((syllable) => syllable.time === null);
    if (s !== -1) return { line: 0, word: w, syllable: s };
  }
  return null;
}

/** Posición inmediatamente siguiente, en orden: la sílaba o palabra de al lado, o la línea siguiente. */
function following(lines: readonly EditorLine[], cursor: EditorCursor, granularity: SyncGranularity): EditorCursor {
  const words = lines[cursor.line]?.words ?? [];
  if (granularity === "syllable" && cursor.syllable + 1 < (words[cursor.word]?.syllables.length ?? 0)) {
    return { ...cursor, syllable: cursor.syllable + 1 };
  }
  if (granularity !== "line" && cursor.word + 1 < words.length) return { line: cursor.line, word: cursor.word + 1, syllable: 0 };
  return { line: cursor.line + 1, word: 0, syllable: 0 };
}

/**
 * Primera posición sin marcar desde la línea `from`: solo para decidir dónde empezar (al cargar o
 * al cambiar de modo). Después, los taps avanzan en orden con `following`.
 */
export function nextCursor(lines: readonly EditorLine[], from: number, granularity: SyncGranularity): EditorCursor {
  for (let i = Math.max(0, from); i < lines.length; i++) {
    const found = firstUnmarked(lines[i], granularity);
    if (found) return { ...found, line: i };
  }
  return { line: lines.length, word: 0, syllable: 0 };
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
        if (line.words) {
          const words = wordsFromFragments(line.words);
          // El fin del verso (`…palabra <mm:ss.xx>`) es el de su última sílaba.
          if (line.endTime !== undefined && words.length) {
            words[words.length - 1] = withSyllableEnd(words[words.length - 1], line.endTime);
          }
          return { ...base, words };
        }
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
        // Re-marcar una línea ya marcada la desplaza entera (con sus palabras y sílabas).
        const updated = line.time === null ? withLineTime(line, time) : shiftLine(line, time - line.time);
        return commit(state, replaceLine(lines, cursor.line, updated), following(lines, cursor, state.granularity));
      }

      // En orden, sílaba a sílaba o palabra a palabra: volver a marcar un tramo lo sobrescribe sin saltos.
      const syllable = state.granularity === "syllable" ? cursor.syllable : 0;
      const updated = markSyllable(line, cursor.word, syllable, time);
      return commit(state, replaceLine(lines, cursor.line, updated), following(lines, cursor, state.granularity));
    }

    case "undo": {
      const previous = state.history[state.history.length - 1];
      if (!previous) return state;
      return { ...state, lines: previous.lines, cursor: previous.cursor, history: state.history.slice(0, -1) };
    }

    case "setCursor": {
      const index = Math.min(Math.max(0, action.line), lines.length);
      const words = lines[index]?.words ?? [];
      const clamp = (value: number | undefined, length: number) => Math.min(Math.max(0, value ?? 0), Math.max(0, length - 1));
      const word = state.granularity === "line" ? 0 : clamp(action.word, words.length);
      const syllable = state.granularity === "syllable" ? clamp(action.syllable, words[word]?.syllables.length ?? 0) : 0;
      return { ...state, cursor: { line: index, word, syllable } };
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

    case "removeLine": {
      if (!lines[action.index]) return state;
      const nextLines = lines.filter((_, i) => i !== action.index);
      // El cursor sigue apuntando a la misma línea (o a la que ocupa su lugar).
      const line = action.index < cursor.line ? cursor.line - 1 : cursor.line;
      const next =
        action.index === cursor.line ? { line: Math.min(line, nextLines.length), word: 0, syllable: 0 } : { ...cursor, line };
      return commit(state, nextLines, next);
    }

    case "setFragmentTime": {
      const line = lines[action.line];
      const word = line?.words[action.word];
      const syllable = action.syllable ?? 0;
      if (!word || !word.syllables[syllable]) return state;
      const updated = markSyllable(line, action.word, syllable, Math.max(0, round(action.time)));
      return commit(state, replaceLine(lines, action.line, updated), cursor);
    }

    case "setFragmentEnd": {
      const line = lines[action.line];
      const syllable = line?.words[action.word]?.syllables[action.syllable];
      if (!syllable) return state;
      const updated =
        action.end === null ? withoutEnd(syllable) : { ...syllable, end: Math.max(0, round(action.end)) };
      const words = line.words.map((w, i) =>
        i === action.word ? { ...w, syllables: w.syllables.map((s, k) => (k === action.syllable ? updated : s)) } : w,
      );
      return commit(state, replaceLine(lines, action.line, { ...line, words }), cursor);
    }

    case "editLine": {
      const line = lines[action.index];
      const text = normalizeLine(action.text);
      if (!line || text === line.text) return state;
      const next = action.index === cursor.line ? cursorWithin(mergeLine(line, text), cursor) : cursor;
      return commit(state, replaceLine(lines, action.index, mergeLine(line, text)), next);
    }

    case "editText": {
      const unchanged = action.lines.length === lines.length && action.lines.every((t, i) => t === lines[i].text);
      if (unchanged) return state;
      const merged = mergeLines(lines, action.lines, (k) => `e${state.nextId + k}`);
      let next: EditorCursor;
      if (cursor.line >= lines.length) {
        next = nextCursor(merged.lines, 0, state.granularity);
      } else {
        // La línea del cursor (o la primera que sobrevive después de ella).
        const kept = merged.map.slice(cursor.line).find((j) => j !== -1);
        const target = kept ?? merged.lines.length;
        next =
          merged.map[cursor.line] === target && merged.lines[target]
            ? cursorWithin(merged.lines[target], { ...cursor, line: target })
            : { line: target, word: 0, syllable: 0 };
      }
      return { ...commit(state, merged.lines, next), nextId: state.nextId + merged.added };
    }

    case "clearAll": {
      if (!lines.some((l) => effectiveLineTime(l) !== null)) return state;
      return commit(state, lines.map(clearLine), START);
    }
  }
}

/** Ajusta un cursor a una línea cuyo texto cambió: misma palabra si sigue existiendo. */
function cursorWithin(line: EditorLine, cursor: EditorCursor): EditorCursor {
  const word = Math.min(cursor.word, Math.max(0, line.words.length - 1));
  const syllables = line.words[word]?.syllables.length ?? 0;
  return { line: cursor.line, word, syllable: Math.min(cursor.syllable, Math.max(0, syllables - 1)) };
}

/** Un verso escrito a mano: sin espacios sobrantes. */
function normalizeLine(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** Pares [i, j] de la subsecuencia común más larga entre `a` y `b` (en orden). */
function commonPairs<T>(a: readonly T[], b: readonly T[], key: (x: T) => string): Array<[number, number]> {
  const ka = a.map(key);
  const kb = b.map(key);
  const n = ka.length;
  const m = kb.length;
  // lengths[i][j] = LCS de a[i..] y b[j..].
  const lengths = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lengths[i][j] = ka[i] === kb[j] ? lengths[i + 1][j + 1] + 1 : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  const pairs: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (ka[i] === kb[j]) pairs.push([i++, j++]);
    else if (lengths[i + 1][j] >= lengths[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

/** Clave de una palabra para reconocerla tras una corrección: sin mayúsculas ni signos. */
const wordKey = (word: EditorWord) => word.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * El verso `line` con el texto `text`: las palabras que siguen ahí (aunque cambien mayúsculas o
 * signos) conservan su marca, y sus sílabas también si se separan igual. El verso conserva su tiempo.
 */
export function mergeLine(line: EditorLine, text: string): EditorLine {
  if (text === line.text) return line;
  const words = splitWords(text);
  for (const [i, j] of commonPairs(line.words, words, wordKey)) {
    const old = line.words[i];
    const fresh = makeWord(words[j].text, old.time);
    if (fresh.syllables.length === old.syllables.length) {
      fresh.syllables = fresh.syllables.map((s, k) => {
        const { time, end } = old.syllables[k];
        return end === undefined ? { ...s, time } : { ...s, time, end };
      });
    }
    words[j] = fresh;
  }
  // Si se quitó la primera palabra, el verso empieza donde empieza la nueva primera.
  return withLineTime({ ...line, text, words }, words[0]?.time ?? line.time);
}

/**
 * Aplica una letra corregida a las líneas ya marcadas sin perder el trabajo: los versos iguales se
 * conservan tal cual; entre ellos, los cambiados se emparejan por orden con los antiguos de su hueco
 * (`mergeLine`) y los que sobran son versos nuevos, sin marcar. `map[i]` = nuevo índice de la línea
 * antigua `i`, o -1 si se quitó; `added` = cuántos ids nuevos se usaron.
 */
export function mergeLines(
  lines: readonly EditorLine[],
  texts: readonly string[],
  newId: (k: number) => string,
): { lines: EditorLine[]; map: number[]; added: number } {
  const result: EditorLine[] = [];
  const map = new Array<number>(lines.length).fill(-1);
  let added = 0;
  let i = 0;
  let j = 0;
  const fillGap = (untilOld: number, untilNew: number) => {
    for (; j < untilNew; j++) {
      if (i < untilOld) {
        map[i] = result.length;
        result.push(mergeLine(lines[i++], texts[j]));
      } else {
        result.push(withLineTime({ id: newId(added++), text: texts[j], time: null, words: splitWords(texts[j]) }, null));
      }
    }
    i = untilOld;
  };
  for (const [oi, nj] of commonPairs(lines, texts.map((text) => ({ text })), (l) => l.text)) {
    fillGap(oi, nj);
    map[oi] = result.length;
    result.push(lines[oi]);
    i = oi + 1;
    j = nj + 1;
  }
  fillGap(lines.length, texts.length);
  return { lines: result, map, added };
}

/**
 * ¿Es una anotación de sección entre corchetes ("[Verse 1 - 16 bars]", "[Coro]")? No se canta: se
 * quita al convertir el texto en líneas.
 */
export function isSectionNote(line: string): boolean {
  return /^\[[^\]]*\]$/.test(line.trim());
}

/** Cuántas anotaciones de sección se quitarán de un texto. */
export function countSectionNotes(text: string): number {
  return text.split(/\r?\n/).filter(isSectionNote).length;
}

/**
 * Convierte texto plano en líneas: una por renglón, sin espacios sobrantes.
 * Se quitan los renglones vacíos del principio y del final, y varios vacíos seguidos
 * se reducen a uno (sirve para marcar una pausa instrumental). Las anotaciones de sección
 * (`isSectionNote`) se quitan.
 */
export function linesFromText(text: string): string[] {
  const result: string[] = [];
  for (const raw of text.replace(/^﻿/, "").split(/\r?\n/)) {
    if (isSectionNote(raw)) continue;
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

/** ¿Tiene la línea sílabas marcadas más allá de la primera de cada palabra? */
export function hasSyllableTimes(line: EditorLine): boolean {
  return line.words.some((w) => w.syllables.some((s, i) => i > 0 && s.time !== null));
}

/** ¿Tiene la línea tiempos dentro (palabras más allá de la primera, o sílabas)? */
export function hasWordTimes(line: EditorLine): boolean {
  return line.words.some((w, i) => i > 0 && w.time !== null) || hasSyllableTimes(line);
}

/** Fragmentos de una línea: por sílaba o por palabra. */
function fragmentsOf(line: EditorLine, bySyllable: boolean): Fragment[] {
  if (bySyllable) return line.words.flatMap((w) => w.syllables);
  // Por palabras, el fin de una palabra es el de su última sílaba.
  return line.words.map(({ text, time, syllables }) => {
    const end = syllables[syllables.length - 1]?.end;
    return end === undefined ? { text, time } : { text, time, end };
  });
}

/** ¿Tiene el verso algún fin ajustado a mano? */
function hasEnds(line: EditorLine): boolean {
  return line.words.some((w) => w.syllables.some((s) => s.end !== undefined));
}

/** LrcWord de un fragmento marcado, con su fin si lo tiene. */
const toLrcWord = (text: string, time: number, end: number | undefined): LrcWord =>
  end === undefined ? { text, time } : { text, time, end };

/**
 * Fragmentos para exportar (palabras, o sílabas si se marcaron): los no marcados se unen al anterior
 * (los del principio, al primero marcado). Solo si la línea tiene tiempos dentro; si no, se exporta
 * como línea normal.
 */
function exportWords(line: EditorLine): LrcWord[] | undefined {
  if (!hasWordTimes(line) && !hasEnds(line)) return undefined;
  const result: LrcWord[] = [];
  let pending = "";
  for (const fragment of fragmentsOf(line, hasSyllableTimes(line))) {
    if (fragment.time !== null) {
      result.push(toLrcWord(pending + fragment.text, fragment.time, fragment.end));
      pending = "";
    } else if (result.length) {
      // Se une al anterior: el fin pasa a ser el suyo.
      const last = result[result.length - 1];
      result[result.length - 1] = toLrcWord(last.text + fragment.text, last.time, fragment.end);
    } else {
      pending += fragment.text;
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
    const lrcLine: LrcLine = words ? { id: line.id, time, text: line.text, words } : { id: line.id, time, text: line.text };
    // En .lrc el fin del último fragmento se escribe como marca final del verso.
    const lastEnd = words?.[words.length - 1].end;
    if (lastEnd !== undefined) lrcLine.endTime = lastEnd;
    result.push(lrcLine);
  }
  return { metadata, lines: result.sort((a, b) => a.time - b.time) };
}

/**
 * Líneas para la vista previa mientras se marca. A diferencia de `toLrcDocument` (que une lo no marcado
 * al fragmento anterior para exportar), aquí cada palabra o sílaba conserva su sitio: lo que aún no
 * tiene tiempo recibe `pendingTime` (un instante que nunca llega), así no se enciende antes de marcarlo.
 * En modo palabra o sílaba toda línea se muestra a ese nivel, aunque de momento solo tenga marcado su
 * comienzo.
 */
export function toPreviewLines(
  lines: readonly EditorLine[],
  pendingTime: number,
  granularity: SyncGranularity = "line",
): LrcLine[] {
  const result: LrcLine[] = [];
  for (const line of lines) {
    const time = effectiveLineTime(line);
    if (time === null) continue;
    const bySyllable = granularity === "syllable" || hasSyllableTimes(line);
    const fragments =
      granularity !== "line" || hasWordTimes(line) || hasEnds(line) ? fragmentsOf(line, bySyllable) : [];
    const words =
      fragments.length > 1 || (fragments.length === 1 && hasEnds(line))
        ? fragments.map((f) => toLrcWord(f.text, f.time ?? pendingTime, f.time === null ? undefined : f.end))
        : undefined;
    result.push(words ? { id: line.id, time, text: line.text, words } : { id: line.id, time, text: line.text });
  }
  return result.sort((a, b) => a.time - b.time);
}

/**
 * Índice, entre los fragmentos que `toPreviewLines` da a la línea, de la posición del cursor; -1 si
 * la línea se muestra entera (modo línea, o una sola palabra).
 */
export function previewFragmentIndex(line: EditorLine, cursor: EditorCursor, granularity: SyncGranularity): number {
  if (granularity === "line") return -1;
  const bySyllable = granularity === "syllable" || hasSyllableTimes(line);
  if (fragmentsOf(line, bySyllable).length <= 1) return -1;
  if (!bySyllable) return cursor.word;
  const before = line.words.slice(0, cursor.word).reduce((sum, w) => sum + w.syllables.length, 0);
  return before + (granularity === "syllable" ? cursor.syllable : 0);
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
