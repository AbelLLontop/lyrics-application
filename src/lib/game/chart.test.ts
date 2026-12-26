import { describe, expect, it } from "vitest";

import { gameChartReducer, initialGameChartState, type GameChartAction, type GameKey } from "./chart";

const run = (...actions: GameChartAction[]) => actions.reduce(gameChartReducer, initialGameChartState);
const add = (key: GameKey, start: number, end = start + 0.1): GameChartAction => ({ type: "add", key, start, end });
const summary = (state: ReturnType<typeof run>) => state.notes.map((n) => [n.key, n.time, n.duration]);

describe("gameChartReducer", () => {
  it("una pulsación corta es un toque y una larga, mantenida", () => {
    expect(summary(run(add("left", 1), add("space", 2, 3.5)))).toEqual([
      ["left", 1, 0],
      ["space", 2, 1.5],
    ]);
  });

  it("ordena por inicio aunque se suelten en otro orden y admite teclas a la vez", () => {
    expect(summary(run(add("up", 1.5), add("left", 1, 3), add("right", 1.5))).map(([key]) => key)).toEqual([
      "left",
      "up",
      "right",
    ]);
  });

  it("volver a grabar reemplaza la nota de ese carril, no las demás", () => {
    expect(summary(run(add("left", 1), add("up", 1), add("left", 1.05)))).toEqual([
      ["up", 1, 0],
      ["left", 1.05, 0],
    ]);
    expect(summary(run(add("left", 1, 3), add("left", 2)))).toEqual([["left", 2, 0]]);
  });

  it("repetir rápido la misma tecla conserva cada nota", () => {
    expect(run(add("left", 1, 2), add("left", 2.03), add("left", 2.15)).notes).toHaveLength(3);
  });

  it("si se retrocede mientras se mantiene, queda un toque", () => {
    expect(summary(run(add("down", 5, 2)))).toEqual([["down", 5, 0]]);
  });

  it("quitar, borrar desde un punto y deshacer", () => {
    const state = run(add("left", 1), add("up", 2), add("down", 3));
    const removed = gameChartReducer(state, { type: "remove", id: state.notes[1].id });
    expect(removed.notes.map((n) => n.key)).toEqual(["left", "down"]);
    const cleared = gameChartReducer(state, { type: "clearFrom", time: 2 });
    expect(cleared.notes.map((n) => n.key)).toEqual(["left"]);
    expect(gameChartReducer(cleared, { type: "undo" }).notes).toEqual(state.notes);
    expect(gameChartReducer(state, { type: "clearFrom", time: 9 })).toBe(state);
  });
});
