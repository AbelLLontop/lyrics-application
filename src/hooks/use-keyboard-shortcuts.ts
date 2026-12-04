"use client";

import { useEffect, useRef } from "react";

/** Atajos por `KeyboardEvent.code` ("Space", "Enter", "Backspace", "ArrowLeft"…). */
export type KeyboardShortcuts = Partial<Record<string, (event: KeyboardEvent) => void>>;

const TEXT_INPUT = "input, textarea, select, [contenteditable='true'], [role='slider']";

/**
 * Atajos globales de teclado. Se ignoran mientras se escribe en un campo o se usa un slider,
 * y Espacio/Enter se dejan al botón enfocado (activación nativa).
 */
export function useKeyboardShortcuts(shortcuts: KeyboardShortcuts): void {
  const latest = useRef(shortcuts);
  useEffect(() => {
    latest.current = shortcuts;
  });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      const handler = latest.current[event.code];
      if (!handler) return;

      const target = event.target;
      if (target instanceof Element) {
        if (target.closest(TEXT_INPUT)) return;
        if ((event.code === "Space" || event.code === "Enter") && target.closest("button, a")) return;
      }
      event.preventDefault();
      handler(event);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
