/** Teclas del juego, en el orden de los carriles. */
export const GAME_KEYS = ["left", "down", "up", "right", "space"] as const;
export type GameKey = (typeof GAME_KEYS)[number];

/** A partir de esta duración (segundos) una pulsación cuenta como mantenida; más corta, es un toque. */
export const HOLD_MIN_SECONDS = 0.25;
/** Dos pulsaciones de la misma tecla que empiezan así de cerca son la misma nota, vuelta a grabar. */
const SAME_NOTE_SECONDS = 0.07;

export interface GameNote {
  id: number;
  key: GameKey;
  /** Momento en que se pulsa, en segundos. */
  time: number;
  /** Segundos que se mantiene pulsada; 0 = toque. */
  duration: number;
}

export interface GameChartState {
  /** Ordenadas por `time`. */
  notes: GameNote[];
  /** Estados anteriores para "deshacer". */
  history: GameNote[][];
  nextId: number;
}

export type GameChartAction =
  | { type: "add"; key: GameKey; start: number; end: number }
  | { type: "remove"; id: number }
  /** Quita todo lo que empieza a partir de `time`. */
  | { type: "clearFrom"; time: number }
  | { type: "undo" };

export const initialGameChartState: GameChartState = { notes: [], history: [], nextId: 1 };

export function gameChartReducer(state: GameChartState, action: GameChartAction): GameChartState {
  switch (action.type) {
    case "add": {
      const held = action.end - action.start;
      const note: GameNote = {
        id: state.nextId,
        key: action.key,
        time: action.start,
        duration: held >= HOLD_MIN_SECONDS ? held : 0,
      };
      // Volver a grabar un tramo reemplaza lo que había en ese carril; los demás carriles no se tocan.
      const kept = state.notes.filter((n) => n.key !== note.key || !collides(n, note));
      const notes = [...kept, note].sort((a, b) => a.time - b.time);
      return { notes, history: [...state.history, state.notes], nextId: state.nextId + 1 };
    }
    case "remove":
      return withNotes(
        state,
        state.notes.filter((n) => n.id !== action.id),
      );
    case "clearFrom":
      return withNotes(
        state,
        state.notes.filter((n) => n.time < action.time),
      );
    case "undo": {
      const previous = state.history.at(-1);
      if (!previous) return state;
      return { ...state, notes: previous, history: state.history.slice(0, -1) };
    }
  }
}

function withNotes(state: GameChartState, notes: GameNote[]): GameChartState {
  if (notes.length === state.notes.length) return state;
  return { ...state, notes, history: [...state.history, state.notes] };
}

function collides(a: GameNote, b: GameNote): boolean {
  if (Math.abs(a.time - b.time) < SAME_NOTE_SECONDS) return true;
  return a.time < b.time + b.duration && a.time + a.duration > b.time;
}
