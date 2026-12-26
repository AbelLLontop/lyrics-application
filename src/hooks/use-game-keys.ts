"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { GameKey } from "@/lib/game/chart";

const KEY_BY_CODE: Partial<Record<string, GameKey>> = {
  ArrowLeft: "left",
  ArrowDown: "down",
  ArrowUp: "up",
  ArrowRight: "right",
  Space: "space",
};

/** Donde las flechas y Espacio tienen su propio uso: escribir o moverse por un menú. */
const OWN_KEYS = "input, textarea, select, [contenteditable='true'], [role='menu']";

/** Teclas pulsadas ahora mismo y el instante (segundos de la canción) en que se pulsó cada una. */
export type HeldKeys = Partial<Record<GameKey, number>>;

interface UseGameKeysOptions {
  /** Si es false no empiezan notas nuevas (las que ya se mantienen se cierran al soltar). */
  enabled: boolean;
  /** Instante exacto de la canción. Debe ser estable. */
  getTime: () => number;
  /** Una tecla pulsada y soltada. Debe ser estable. */
  onNote: (key: GameKey, start: number, end: number) => void;
}

/**
 * Captura cuándo se pulsa y se suelta cada tecla del juego; admite varias a la vez. Mientras graba, se
 * queda con las flechas y Espacio aunque el foco esté en un botón o en la barra de posición.
 */
export function useGameKeys({ enabled, getTime, onNote }: UseGameKeysOptions) {
  const heldRef = useRef<HeldKeys>({});
  const [held, setHeld] = useState<HeldKeys>({});

  const press = useCallback(
    (key: GameKey) => {
      if (!enabled || heldRef.current[key] !== undefined) return;
      heldRef.current = { ...heldRef.current, [key]: getTime() };
      setHeld(heldRef.current);
    },
    [enabled, getTime],
  );

  const release = useCallback(
    (key: GameKey) => {
      const { [key]: start, ...rest } = heldRef.current;
      if (start === undefined) return;
      heldRef.current = rest;
      setHeld(rest);
      onNote(key, start, getTime());
    },
    [getTime, onNote],
  );

  /** Cierra lo que siga pulsado: antes de saltar a otro punto, o si la ventana pierde el foco. */
  const releaseAll = useCallback(() => {
    for (const key of Object.keys(heldRef.current) as GameKey[]) release(key);
  }, [release]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const key = KEY_BY_CODE[event.code];
      if (!key || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof Element && event.target.closest(OWN_KEYS)) return;
      if (!enabled && heldRef.current[key] === undefined) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) press(key);
    }
    function onKeyUp(event: KeyboardEvent) {
      const key = KEY_BY_CODE[event.code];
      if (!key || heldRef.current[key] === undefined) return;
      // En Firefox, Espacio activa el botón enfocado al soltarse.
      event.preventDefault();
      release(key);
    }
    // En captura: antes que la barra de posición, que también usa las flechas.
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", releaseAll);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", releaseAll);
    };
  }, [enabled, press, release, releaseAll]);

  return { held, press, release, releaseAll };
}
