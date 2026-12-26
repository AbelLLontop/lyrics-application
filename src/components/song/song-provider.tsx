"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState } from "react";

import { useAudioPlayer, type AudioPlayer } from "@/hooks/use-audio-player";
import {
  initialSyncEditorState,
  syncEditorReducer,
  toLrcDocument,
  type SyncEditorAction,
  type SyncEditorState,
} from "@/lib/editor/sync-editor";
import {
  gameChartReducer,
  initialGameChartState,
  type GameChartAction,
  type GameChartState,
} from "@/lib/game/chart";
import { classifyFiles, guessMetadataFromFileName } from "@/lib/files";
import { LrcParseError, parseLrc } from "@/lib/lrc/parse";
import type { LrcDocument, LrcMetadata } from "@/lib/lrc/types";

type LyricsInput = Extract<SyncEditorAction, { type: "load" }>["lines"];

export interface SongContextValue {
  audioFile: File | null;
  metadata: LrcMetadata;
  setMetadata: (metadata: LrcMetadata) => void;
  /** Nombre del .lrc cargado; null si la letra se escribió en el editor. */
  lyricsName: string | null;
  /** Letra y marcas: la única fuente de verdad, la editan el editor y la lee el reproductor. */
  editor: SyncEditorState;
  dispatch: (action: SyncEditorAction) => void;
  /** Notas de la sección Game (flechas y Espacio), independientes de las marcas de la letra. */
  game: GameChartState;
  dispatchGame: (action: GameChartAction) => void;
  /** Documento LRC derivado de `editor` (solo líneas marcadas). */
  document: LrcDocument;
  /** Reemplaza la letra (texto escrito o .lrc) y borra el historial de deshacer. */
  replaceLyrics: (lines: LyricsInput, name: string | null) => void;
  /** Carga un audio y/o un .lrc. Pide confirmación antes de reemplazar marcas existentes. */
  loadFiles: (files: File[]) => Promise<void>;
  error: string | null;
  player: Omit<AudioPlayer, "audioRef" | "currentTime" | "error">;
  /** Tiempo exacto del audio en este instante (para taps; para pintar, `usePlaybackTime`). */
  getCurrentTime: () => number;
}

const SongContext = createContext<SongContextValue | null>(null);
/** Aparte, porque cambia a cada frame: así quien no lo necesita no se re-renderiza. */
const PlaybackTimeContext = createContext(0);

/**
 * Estado de la canción compartido por todas las rutas: audio, letra, marcas y reproducción.
 * Vive en el layout, así que cambiar entre Reproductor y Editor no pierde nada ni corta el audio.
 */
export function SongProvider({ children }: { children: React.ReactNode }) {
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [metadata, setMetadata] = useState<LrcMetadata>({});
  const [lyricsName, setLyricsName] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editor, dispatch] = useReducer(syncEditorReducer, initialSyncEditorState);
  const [game, dispatchGame] = useReducer(gameChartReducer, initialGameChartState);
  const { audioRef, currentTime, error: playbackError, ...player } = useAudioPlayer(audioFile);

  const document = useMemo(() => toLrcDocument(editor.lines, metadata), [editor.lines, metadata]);
  const hasMarks = document.lines.length > 0;

  const replaceLyrics = useCallback((lines: LyricsInput, name: string | null) => {
    dispatch({ type: "load", lines });
    // Un LRC con tiempos por palabra se sigue editando palabra a palabra.
    // Fragmentos que no acaban en espacio (salvo el último) son trozos de palabra: se marcó por sílabas.
    const bySyllable = lines.some((l) => l.words?.some((w, i, all) => i < all.length - 1 && !/\s$/.test(w.text)));
    dispatch({
      type: "setGranularity",
      granularity: bySyllable ? "syllable" : lines.some((l) => l.words) ? "word" : "line",
    });
    setLyricsName(name);
  }, []);

  const loadFiles = useCallback(
    async (files: File[]) => {
      const { audio, lrc, ignored } = classifyFiles(files);
      const errors: string[] = [];
      if (audio) {
        setAudioFile(audio);
        // Sin título todavía: se deduce del nombre ("Artista - Título.mp3"); el .lrc, si viene, manda.
        setMetadata((current) => (current.title || current.artist ? current : guessMetadataFromFileName(audio.name)));
      }
      if (lrc) {
        try {
          const doc = parseLrc(await lrc.text());
          const ok =
            !hasMarks || window.confirm(`Cargar «${lrc.name}» reemplazará la letra y las marcas actuales. ¿Continuar?`);
          if (ok) {
            const { title, artist, album } = doc.metadata;
            if (title || artist) setMetadata({ title, artist, album });
            replaceLyrics(doc.lines, lrc.name);
          }
        } catch (err) {
          errors.push(`${lrc.name}: ${err instanceof LrcParseError ? err.message : "no se pudo leer el archivo."}`);
        }
      }
      if (ignored.length) errors.push(`Se ignoró: ${ignored.map((f) => f.name).join(", ")}. Usa un .mp3 y un .lrc.`);
      setLoadError(errors.length ? errors.join(" ") : null);
    },
    [hasMarks, replaceLyrics],
  );

  // Avisa antes de cerrar la pestaña si se ha marcado algo desde la última carga.
  const hasUnsavedEdits = editor.history.length > 0 || game.history.length > 0;
  useEffect(() => {
    if (!hasUnsavedEdits) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedEdits]);

  const getCurrentTime = useCallback(() => audioRef.current?.currentTime ?? 0, [audioRef]);

  const { isReady, isPlaying, duration, toggle, seek, playbackRate, setPlaybackRate } = player;
  const value = useMemo<SongContextValue>(
    () => ({
      audioFile,
      metadata,
      setMetadata,
      lyricsName,
      editor,
      dispatch,
      game,
      dispatchGame,
      document,
      replaceLyrics,
      loadFiles,
      error: loadError ?? playbackError,
      player: { isReady, isPlaying, duration, toggle, seek, playbackRate, setPlaybackRate },
      getCurrentTime,
    }),
    [
      audioFile,
      metadata,
      lyricsName,
      editor,
      game,
      document,
      replaceLyrics,
      loadFiles,
      loadError,
      playbackError,
      isReady,
      isPlaying,
      duration,
      toggle,
      seek,
      playbackRate,
      setPlaybackRate,
      getCurrentTime,
    ],
  );

  return (
    <SongContext.Provider value={value}>
      <PlaybackTimeContext.Provider value={currentTime}>
        {/* Un único <audio> para toda la app. */}
        <audio ref={audioRef} preload="metadata" className="hidden" />
        {children}
      </PlaybackTimeContext.Provider>
    </SongContext.Provider>
  );
}

export function useSong(): SongContextValue {
  const value = useContext(SongContext);
  if (!value) throw new Error("useSong debe usarse dentro de <SongProvider>.");
  return value;
}

/** Tiempo de reproducción actual, en segundos (se actualiza a cada frame mientras suena). */
export function usePlaybackTime(): number {
  return useContext(PlaybackTimeContext);
}
