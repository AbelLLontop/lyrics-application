import type { LrcDocument, LrcMetadata } from "@/lib/lrc/types";

/** Línea en edición: `time` es null hasta que se marca. */
export interface EditorLine {
  id: string;
  text: string;
  time: number | null;
}

export interface SyncEditorState {
  lines: EditorLine[];
  /** Índice de la próxima línea que recibirá un "tap". `lines.length` = todas marcadas. */
  cursor: number;
  nextId: number;
}

export type SyncEditorAction =
  | { type: "load"; lines: Array<{ text: string; time?: number | null }> }
  | { type: "tap"; time: number }
  | { type: "undo" }
  | { type: "setCursor"; index: number }
  | { type: "nudge"; index: number; delta: number }
  | { type: "clearTime"; index: number }
  | { type: "clearAll" };

export const initialSyncEditorState: SyncEditorState = { lines: [], cursor: 0, nextId: 0 };

const clampIndex = (index: number, length: number) => Math.min(Math.max(0, index), length);

function updateLine(state: SyncEditorState, index: number, patch: Partial<EditorLine>): SyncEditorState {
  if (index < 0 || index >= state.lines.length) return state;
  const lines = state.lines.slice();
  lines[index] = { ...lines[index], ...patch };
  return { ...state, lines };
}

export function syncEditorReducer(state: SyncEditorState, action: SyncEditorAction): SyncEditorState {
  switch (action.type) {
    case "load": {
      const lines = action.lines.map((line, i) => ({
        id: `e${state.nextId + i}`,
        text: line.text,
        time: line.time ?? null,
      }));
      return { lines, cursor: 0, nextId: state.nextId + lines.length };
    }
    case "tap": {
      if (state.cursor >= state.lines.length) return state;
      const next = updateLine(state, state.cursor, { time: Math.max(0, action.time) });
      return { ...next, cursor: state.cursor + 1 };
    }
    case "undo": {
      if (state.cursor === 0) return state;
      const index = state.cursor - 1;
      return { ...updateLine(state, index, { time: null }), cursor: index };
    }
    case "setCursor":
      return { ...state, cursor: clampIndex(action.index, state.lines.length) };
    case "nudge": {
      const time = state.lines[action.index]?.time;
      if (time == null) return state;
      return updateLine(state, action.index, { time: Math.max(0, Math.round((time + action.delta) * 1000) / 1000) });
    }
    case "clearTime":
      return updateLine(state, action.index, { time: null });
    case "clearAll":
      return { ...state, lines: state.lines.map((l) => ({ ...l, time: null })), cursor: 0 };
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

/** Líneas sincronizadas → documento LRC (las que no tienen tiempo se omiten). */
export function toLrcDocument(state: SyncEditorState, metadata: LrcMetadata): LrcDocument {
  const lines = state.lines
    .filter((l): l is EditorLine & { time: number } => l.time !== null)
    .map((l) => ({ id: l.id, time: l.time, text: l.text }))
    .sort((a, b) => a.time - b.time);
  return { metadata, lines };
}

/** Líneas cuyo tiempo es menor que el de una línea anterior: casi siempre un error al marcar. */
export function findOutOfOrderLines(lines: readonly EditorLine[]): Set<number> {
  const result = new Set<number>();
  let maxTime = -Infinity;
  lines.forEach((line, i) => {
    if (line.time === null) return;
    if (line.time < maxTime) result.add(i);
    else maxTime = line.time;
  });
  return result;
}
