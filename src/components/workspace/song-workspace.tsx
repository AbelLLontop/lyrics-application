"use client";

import { useCallback, useMemo, useState } from "react";
import { AlertCircle, AudioLines, Download, Eraser, FileText, Music, Undo2, Upload } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { SyncLineList } from "@/components/workspace/sync-line-list";
import { AudioControls } from "@/components/player/audio-controls";
import { LyricsView } from "@/components/player/lyrics-view";
import { SpeedButton } from "@/components/player/speed-button";
import { usePlaybackTime, useSong } from "@/components/song/song-provider";
import { ExportMenu } from "@/components/workspace/export-menu";
import { FileDropzone } from "@/components/player/file-dropzone";
import { GamePanel } from "@/components/workspace/game-panel";
import { LyricsInput } from "@/components/workspace/lyrics-input";
import { LineTimingEditor } from "@/components/workspace/line-timing-editor";
import { pillButton, textButton } from "@/components/workspace/button-styles";
import { useGameKeys } from "@/hooks/use-game-keys";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useDecodedAudio } from "@/hooks/use-decoded-audio";
import { computePeaks } from "@/lib/audio/peaks";
import { downloadTextFile, songFileName } from "@/lib/download";
import { isAudioFile, isLrcFile } from "@/lib/files";
import {
  effectiveLineTime,
  findOutOfOrderLines,
  hasSyllableTimes,
  countSectionNotes,
  linesFromText,
  mergeLines,
  nextCursor,
  previewFragmentIndex,
  toPreviewLines,
  type EditorLine,
  type SyncGranularity,
} from "@/lib/editor/sync-editor";
import type { GameKey } from "@/lib/game/chart";
import { GAME_FILE_EXTENSION, toGameJson } from "@/lib/game/format";
import { findActiveLineIndex } from "@/lib/lrc/active-line";
import { PENDING_TIME } from "@/lib/lrc/karaoke";
import type { LrcLine } from "@/lib/lrc/types";
import { songAccent, songGlow } from "@/lib/song-color";
import { cn } from "@/lib/utils";

/** Salto de ← / → y de los botones de retroceder/avanzar, en segundos. */
const SEEK_STEP = 3;
/** Al elegir una línea, el audio se coloca este tiempo antes para oírla entrar. */
const PREROLL_SECONDS = 1;
/** Barras de la forma de onda. */
const WAVEFORM_BARS = 110;

/** Tiempo de lo aún sin marcar en la vista previa: nunca llega a sonar. */
const UNMARKED_TIME = PENDING_TIME;

/**
 * La app entera: se sube la canción y, a partir de ahí, siempre dos paneles: la letra para pegar o
 * marcar (izquierda) y la vista previa en vivo (derecha). En pantallas pequeñas se alternan.
 */
export function SongWorkspace() {
  const {
    audioFile,
    metadata,
    lyricsName,
    editor: state,
    dispatch,
    game,
    dispatchGame,
    document,
    replaceLyrics,
    loadFiles,
    error,
    player,
    getCurrentTime,
  } = useSong();
  const currentTime = usePlaybackTime();
  const { toggle, seek: seekAudio, isReady, isPlaying, duration } = player;

  // Letra (marcar versos, palabras o sílabas) o Game (grabar flechas y Espacio) sobre la misma canción.
  const [mode, setMode] = useState<"lyrics" | "game">("lyrics");
  const isGame = mode === "game";
  const addNote = useCallback(
    (key: GameKey, start: number, end: number) => dispatchGame({ type: "add", key, start, end }),
    [dispatchGame],
  );
  const gameKeys = useGameKeys({ enabled: isGame && isPlaying, getTime: getCurrentTime, onNote: addNote });
  const { releaseAll } = gameKeys;
  /** Saltar cierra antes la nota que se esté manteniendo: no puede durar hasta el nuevo punto. */
  const seek = useCallback(
    (time: number) => {
      releaseAll();
      seekAudio(time);
    },
    [releaseAll, seekAudio],
  );

  // Borrador de la letra: existe mientras se escribe o corrige el texto.
  const [draft, setDraft] = useState<string | null>(null);
  // Verso abierto en la onda ampliada (por id: sobrevive a que cambien los índices).
  const [fineTuneId, setFineTuneId] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<"sync" | "preview">("sync");
  // Aviso de un archivo que no toca en este paso (un .lrc en el inicio, un audio al abrir la letra).
  const [fileNotice, setFileNotice] = useState<string | null>(null);
  const isEditingText = draft !== null || state.lines.length === 0;
  const draftText = draft ?? state.lines.map((l) => l.text).join("\n");
  const draftLines = useMemo(() => linesFromText(draftText), [draftText]);
  // Mientras se corrige el texto, la vista previa ya lo muestra aplicado, con las marcas que conserva.
  const shownLines = useMemo(
    () => (isEditingText ? mergeLines(state.lines, draftLines, (k) => `draft-${k}`).lines : state.lines),
    [isEditingText, state.lines, draftLines],
  );
  // Vista previa: lo ya marcado, sincronizado, seguido de la letra que falta (que nunca se activa).
  const syncedPreview = useMemo(
    () => toPreviewLines(shownLines, UNMARKED_TIME, state.granularity),
    [shownLines, state.granularity],
  );
  const previewLines = useMemo(
    () => withPendingLines(syncedPreview, shownLines, UNMARKED_TIME),
    [shownLines, syncedPreview],
  );

  const decoded = useDecodedAudio(audioFile);
  const peaks = useMemo(() => (decoded ? computePeaks(decoded.channels, WAVEFORM_BARS) : null), [decoded]);
  const marks = useMemo(
    () =>
      isGame
        ? game.notes.map((n) => n.time)
        : state.lines.map(effectiveLineTime).filter((t): t is number => t !== null),
    [isGame, game.notes, state.lines],
  );

  const outOfOrder = useMemo(() => findOutOfOrderLines(state.lines), [state.lines]);
  const markedCount = state.lines.filter((l) => effectiveLineTime(l) !== null).length;
  const playingIndex = findPlayingIndex(state.lines, currentTime);
  const nextLine = state.lines[state.cursor.line];
  const nextWord = state.granularity !== "line" ? nextLine?.words[state.cursor.word] : undefined;
  const nextSyllable = state.granularity === "syllable" ? nextWord?.syllables[state.cursor.syllable] : undefined;
  const isDone = !nextLine;
  const previewCursor = useMemo(
    () =>
      nextLine && !isEditingText && !isGame
        ? { lineId: nextLine.id, fragment: previewFragmentIndex(nextLine, state.cursor, state.granularity) }
        : undefined,
    [nextLine, isEditingText, isGame, state.cursor, state.granularity],
  );
  const syncedIndex = findActiveLineIndex(syncedPreview, currentTime);
  const previewIndex = syncedIndex === -1 ? -1 : previewLines.indexOf(syncedPreview[syncedIndex]);

  /** Coloca el audio justo antes de la línea `index` (o en la última marcada antes de ella). */
  const seekBefore = useCallback(
    (lines: readonly EditorLine[], index: number) => {
      for (let i = Math.min(index, lines.length - 1); i >= 0; i--) {
        const time = effectiveLineTime(lines[i]);
        if (time !== null) return seek(i === index ? Math.max(0, time - PREROLL_SECONDS) : time);
      }
      seek(0);
    },
    [seek],
  );

  /** Clic en la vista previa: solo salta si la línea ya está marcada. */
  const seekPreview = useCallback((time: number) => time < UNMARKED_TIME && seek(time), [seek]);

  const selectPosition = useCallback(
    (line: number, word?: number, syllable?: number) => {
      dispatch({ type: "setCursor", line, word, syllable });
      // Una palabra o sílaba ya marcada se escucha desde justo antes; si no, desde antes de su línea.
      const target = word !== undefined ? state.lines[line]?.words[word] : undefined;
      const wordTime = syllable !== undefined ? target?.syllables[syllable]?.time : target?.time;
      if (wordTime != null) seek(Math.max(0, wordTime - PREROLL_SECONDS));
      else seekBefore(state.lines, line);
    },
    [dispatch, seek, seekBefore, state.lines],
  );

  const openFineTune = useCallback((index: number) => setFineTuneId(state.lines[index]?.id ?? null), [state.lines]);
  const closeFineTune = useCallback(() => setFineTuneId(null), []);
  const fineTuneIndex = fineTuneId === null || isEditingText ? -1 : state.lines.findIndex((l) => l.id === fineTuneId);
  const fineTuneLine = state.lines[fineTuneIndex];
  const fineTuneNext =
    fineTuneIndex === -1
      ? null
      : (state.lines
          .slice(fineTuneIndex + 1)
          .map(effectiveLineTime)
          .find((t): t is number => t !== null) ?? null);

  function changeGranularity(granularity: SyncGranularity) {
    if (granularity === state.granularity) return;
    dispatch({ type: "setGranularity", granularity });
    // Lleva el audio a lo primero que falta en el nuevo modo.
    const target = nextCursor(state.lines, 0, granularity);
    if (target.line < state.lines.length) seekBefore(state.lines, target.line);
  }

  /**
   * Inicio: la canción. Un .lrc suelto aquí no se carga (aparecería de la nada después): se abre en el
   * paso de la letra. Si llega junto con la canción (arrastrando los dos), se cargan juntos.
   */
  async function handleSongFiles(files: File[]) {
    if (!files.some(isAudioFile)) {
      setFileNotice(
        files.some(isLrcFile)
          ? "Primero elige la canción (MP3, WAV o M4A). El .lrc lo abres en el siguiente paso."
          : "Elige un archivo de audio: MP3, WAV o M4A.",
      );
      return;
    }
    setFileNotice(null);
    await loadFiles(files);
  }

  /** Paso de la letra: solo el .lrc (la canción ya está elegida). */
  async function handleLrcFiles(files: File[]) {
    const lrc = files.filter(isLrcFile);
    if (lrc.length === 0) {
      setFileNotice("Elige un archivo .lrc. La canción ya está cargada.");
      return;
    }
    setFileNotice(null);
    await loadFiles(lrc);
    // Un .lrc trae la letra: no hace falta escribirla.
    setDraft(null);
  }

  /** Aplica la letra corregida: lo que no cambió conserva sus marcas (y se puede deshacer). */
  function applyDraft() {
    if (state.lines.length === 0) replaceLyrics(draftLines.map((text) => ({ text })), null);
    else dispatch({ type: "editText", lines: draftLines });
    setDraft(null);
  }

  /** Al pasar a Game, la letra que se estaba escribiendo se aplica: el juego la lleva entera. */
  function changeMode(next: "lyrics" | "game") {
    if (next === mode) return;
    releaseAll();
    if (next === "game" && draft !== null) {
      if (draftLines.length > 0) applyDraft();
      else setDraft(null);
    }
    setMode(next);
  }

  function downloadGame() {
    downloadTextFile(
      `${songFileName(metadata, audioFile?.name)}.${GAME_FILE_EXTENSION}`,
      toGameJson({ notes: game.notes, lines: state.lines, metadata, duration: duration || undefined }),
      "application/json;charset=utf-8",
    );
  }

  function undo() {
    if (isGame) dispatchGame({ type: "undo" });
    else dispatch({ type: "undo" });
  }

  function tap() {
    if (isReady) dispatch({ type: "tap", time: getCurrentTime() });
  }

  useKeyboardShortcuts(
    !audioFile
      ? {}
      : isGame
        ? { Enter: toggle, Backspace: undo }
        : isEditingText
      ? {}
      : {
          Space: toggle,
          Enter: tap,
          Backspace: undo,
          ArrowLeft: () => seek(getCurrentTime() - SEEK_STEP),
          ArrowRight: () => seek(getCurrentTime() + SEEK_STEP),
        },
  );

  const tapLabel = isEditingText
    ? "Pega la letra primero"
    : isDone
      ? "Todo marcado"
      : nextSyllable
        ? `Marcar «${nextSyllable.text.trim()}»`
        : nextWord
          ? `Marcar «${nextWord.text.trim()}»`
        : "Marcar verso";

  const notice = fileNotice ?? error;
  const songName = metadata.title || audioFile?.name.replace(/\.[^.]+$/, "") || "";
  const colorSeed = metadata.title || lyricsName || audioFile?.name || "";
  const songStyle = {
    "--song-accent": songAccent(colorSeed),
    "--song-glow": songGlow(colorSeed),
  } as React.CSSProperties;

  if (!audioFile) {
    return (
      <main className="relative flex min-h-0 flex-1 flex-col">
        <Glow />
        <header className="relative flex items-center gap-2 px-6 py-4 text-sm font-semibold sm:px-10">
          <AudioLines className="size-4 text-muted-foreground" aria-hidden />
          Letras sincronizadas
        </header>
        {notice && (
          <div className="relative px-6 sm:px-10">
            <ErrorAlert message={notice} />
          </div>
        )}
        <FileDropzone
          onFiles={handleSongFiles}
          accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac,.aac"
          className="group/drop relative flex flex-1 flex-col justify-center px-6 pb-16 sm:px-16 lg:px-24"
        >
          {({ open, isDragging }) => (
            <>
              <h1 className="sr-only">Sincroniza la letra de tu canción</h1>
              <ol
                aria-hidden
                className="space-y-1 text-4xl leading-[1.1] font-extrabold tracking-[-0.035em] sm:text-6xl"
              >
                <li className={cn("transition-colors", isDragging ? "text-(--song-accent)" : "text-foreground")}>
                  {isDragging ? "Suéltala aquí." : "Sube tu canción."}
                </li>
                <li className="text-foreground/30">Pega la letra.</li>
                <li className="text-foreground/20">Marca cada verso mientras suena.</li>
                <li className="text-foreground/12">Descárgala en LRC, SRT, VTT o JSON.</li>
              </ol>
              <div className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-3">
                <button type="button" className={cn(pillButton, "h-11 px-5 text-base")} onClick={open}>
                  <Upload />
                  Elegir canción
                </button>
                <p className="max-w-md text-sm text-muted-foreground">
                  O arrástrala aquí. MP3, WAV o M4A. Nada sale de tu navegador.
                </p>
              </div>
            </>
          )}
        </FileDropzone>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden" style={songStyle}>
      <Glow />
      <header className="relative flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
        <div className="flex min-w-40 flex-1 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-(--song-accent)/14 text-(--song-accent)">
            <Music className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 leading-tight">
            <h1 className="truncate text-sm font-bold" title={audioFile.name}>
              {songName}
            </h1>
            <p className="truncate text-xs text-muted-foreground">{metadata.artist || "Artista desconocido"}</p>
          </div>
        </div>
        <div className="flex items-center gap-5" role="group" aria-label="Sección">
          <Tab selected={!isGame} onSelect={() => changeMode("lyrics")}>
            Letra
          </Tab>
          <Tab selected={isGame} onSelect={() => changeMode("game")}>
            Game
          </Tab>
        </div>
        <div className="flex items-center gap-1 sm:min-w-72 sm:justify-end">
          {/* Mientras se escribe la letra, abrir un .lrc está en el propio panel. */}
          {!isEditingText && !isGame && (
            <>
              <FileDropzone onFiles={handleLrcFiles} accept=".lrc">
                {({ open }) => (
                  <button type="button" className={textButton} onClick={open} title="Reemplaza la letra y las marcas">
                    <FileText />
                    Abrir .lrc
                  </button>
                )}
              </FileDropzone>
              <button type="button" className={textButton} onClick={() => setDraft(draftText)}>
                Editar letra
              </button>
            </>
          )}
          <span className="ml-2">
            {isGame ? (
              <button
                type="button"
                className={pillButton}
                onMouseDown={(e) => e.preventDefault()}
                onClick={downloadGame}
                disabled={game.notes.length === 0}
                title={game.notes.length === 0 ? "Graba al menos una nota para descargar" : "Notas y letra en un solo archivo"}
              >
                <Download />
                Descargar .{GAME_FILE_EXTENSION}
              </button>
            ) : (
            <ExportMenu document={document} duration={duration} audioName={audioFile.name} />
            )}
          </span>
        </div>
      </header>

      {notice && (
        <div className="relative px-5 pb-3">
          <ErrorAlert message={notice} />
        </div>
      )}

      {/* Selector solo en pantallas pequeñas; desde `sm` se ven los dos paneles. */}
      <div className="relative flex gap-5 border-t border-border px-5 pt-3 sm:hidden" role="group" aria-label="Panel">
        {(
          [
            ["sync", isGame ? "Grabar" : isEditingText ? "Letra" : "Marcar"],
            ["preview", "Vista previa"],
          ] as const
        ).map(([value, label]) => (
          <Tab key={value} selected={mobilePanel === value} onSelect={() => setMobilePanel(value)}>
            {label}
          </Tab>
        ))}
      </div>

      <div className="relative grid min-h-0 flex-1 sm:grid-cols-[minmax(17rem,24rem)_minmax(0,1fr)] sm:border-t sm:border-border">
        <section
          aria-label={isGame ? "Game" : isEditingText ? "Letra" : "Marcar tiempos"}
          className={cn(
            "flex min-h-0 flex-col gap-3 px-5 pt-4 sm:border-r sm:border-border",
            mobilePanel !== "sync" && "max-sm:hidden",
          )}
        >
          {isGame ? (
            <GamePanel
              notes={game.notes}
              held={gameKeys.held}
              currentTime={currentTime}
              isPlaying={isPlaying}
              onPress={gameKeys.press}
              onRelease={gameKeys.release}
              onRemove={(id) => dispatchGame({ type: "remove", id })}
            />
          ) : isEditingText ? (
            <LyricsInput
              text={draftText}
              sectionNotes={countSectionNotes(draftText)}
              onTextChange={setDraft}
              lineCount={draftLines.length}
              onDone={applyDraft}
              isNew={state.lines.length === 0}
              onCancel={state.lines.length > 0 ? () => setDraft(null) : undefined}
              onFiles={handleLrcFiles}
            />
          ) : (
            <>
              <div className="flex items-center gap-5" role="group" aria-label="Qué marcar">
                {(
                  [
                    ["line", "Versos"],
                    ["word", "Palabras"],
                    ["syllable", "Sílabas"],
                  ] as const
                ).map(([value, label]) => (
                  <Tab key={value} selected={state.granularity === value} onSelect={() => changeGranularity(value)}>
                    {label}
                  </Tab>
                ))}
                <span className="ml-auto text-xs text-muted-foreground tabular-nums" title="Versos marcados">
                  {markedCount}/{state.lines.length}
                </span>
              </div>

              {isDone ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="size-1.5 rounded-full bg-(--song-accent)" aria-hidden />
                  <p className="text-foreground">
                    {state.granularity === "line"
                      ? "Todo marcado. Ya puedes descargarla."
                      : state.granularity === "word"
                        ? "Todo marcado, palabra a palabra."
                        : "Todo marcado, sílaba a sílaba."}
                  </p>
                  {state.granularity === "line" && (
                    <button type="button" className={cn(textButton, "h-7 px-0 text-(--song-accent) hover:text-foreground")} onClick={() => changeGranularity("word")}>
                      Afinar palabras para karaoke
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {state.granularity === "line"
                    ? "Lo resaltado es lo siguiente que marcas: pulsa Enter justo cuando empiece a sonar. La raya de color sigue a la música."
                    : state.granularity === "word"
                      ? "Lo resaltado es la siguiente palabra: pulsa Enter justo cuando empiece a sonar. ¿Va muy rápido? Baja la velocidad o afina el verso con la onda (pasa el ratón por él)."
                      : "Lo resaltado es la siguiente sílaba: pulsa Enter justo cuando empiece a sonar. ¿Va muy rápido? Baja la velocidad o afina el verso con la onda (pasa el ratón por él)."}
                </p>
              )}

              {outOfOrder.size > 0 && (
                <p className="text-xs text-destructive">
                  {outOfOrder.size === 1 ? "Un verso tiene" : `${outOfOrder.size} versos tienen`} un tiempo anterior al
                  del verso previo. Haz clic en él y vuelve a marcarlo.
                </p>
              )}

              <SyncLineList
                lines={state.lines}
                cursor={state.cursor}
                granularity={state.granularity}
                playingIndex={playingIndex}
                outOfOrder={outOfOrder}
                dispatch={dispatch}
                onSelect={selectPosition}
                onSeek={seek}
                onFineTune={openFineTune}
                className="-mx-1 min-h-0 flex-1 px-1"
              />
            </>
          )}
        </section>

        <section
          aria-label="Vista previa"
          className={cn("min-h-0 px-5 sm:px-10 lg:px-14", mobilePanel !== "preview" && "max-sm:hidden")}
        >
          {previewLines.length > 0 ? (
            <LyricsView
              lines={previewLines}
              activeIndex={previewIndex}
              currentTime={currentTime}
              onSeek={seekPreview}
              cursor={previewCursor}
              className="h-full"
            />
          ) : (
            <p className="pt-[12dvh] text-3xl font-extrabold tracking-[-0.03em] text-foreground/17 sm:text-[2.6rem]">
              Aquí aparecerá tu letra.
            </p>
          )}
        </section>

        {!isGame && fineTuneLine && effectiveLineTime(fineTuneLine) !== null && (
          <LineTimingEditor
            key={fineTuneLine.id}
            line={fineTuneLine}
            lineIndex={fineTuneIndex}
            bySyllable={state.granularity === "syllable" || hasSyllableTimes(fineTuneLine)}
            nextLineTime={fineTuneNext}
            duration={duration}
            audio={decoded}
            isPlaying={player.isPlaying}
            toggle={toggle}
            seek={seek}
            playbackRate={player.playbackRate}
            setPlaybackRate={player.setPlaybackRate}
            dispatch={dispatch}
            onClose={closeFineTune}
          />
        )}
      </div>

      <footer className="relative flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border bg-black/25 px-5 py-3 sm:flex-nowrap">
        <AudioControls
          {...player}
          seek={seek}
          currentTime={currentTime}
          skipSeconds={SEEK_STEP}
          peaks={peaks}
          marks={marks}
          className="w-full sm:w-auto sm:flex-1"
        />
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <SpeedButton rate={player.playbackRate} onChange={player.setPlaybackRate} disabled={!isReady} />
          <button
            type="button"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none disabled:opacity-30 [&_svg]:size-4"
            onMouseDown={(e) => e.preventDefault()}
            onClick={undo}
            disabled={(isGame ? game : state).history.length === 0}
            aria-label="Deshacer"
            title="Deshacer (⌫)"
          >
            <Undo2 />
          </button>
          {isGame ? (
            <button
              type="button"
              className={textButton}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => dispatchGame({ type: "clearFrom", time: getCurrentTime() })}
              disabled={!game.notes.some((n) => n.time >= currentTime)}
              title="Quita las notas desde este punto hasta el final (se puede deshacer)"
            >
              <Eraser />
              Borrar desde aquí
            </button>
          ) : (
            <button
              type="button"
              className="inline-flex h-10 min-w-0 flex-1 items-center justify-between gap-3 rounded-full border border-foreground/15 pr-2 pl-4 text-sm font-medium transition-colors hover:border-foreground/30 hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none disabled:opacity-40 sm:min-w-44 sm:flex-none"
              onMouseDown={(e) => e.preventDefault()}
              onClick={tap}
              disabled={!isReady || isDone || isEditingText}
              aria-label={isDone || isEditingText ? tapLabel : `${tapLabel}: ${nextWord?.text ?? nextLine?.text ?? ""}`}
            >
              <span className="truncate">{tapLabel}</span>
              <kbd className="rounded-md border border-foreground/15 px-1.5 py-0.5 text-[11px] font-normal text-muted-foreground">
                Enter
              </kbd>
            </button>
          )}
        </div>
      </footer>
    </main>
  );
}

/** Resplandor del color de la canción detrás de todo. */
function Glow() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_70%_30%,var(--song-glow),transparent_70%)]"
    />
  );
}

/** Pestaña de texto con subrayado: para elegir entre dos o tres vistas sin cajas. */
function Tab({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onSelect}
      className={cn(
        "relative pb-1.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
        "after:absolute after:inset-x-0 after:bottom-0 after:h-px after:transition-colors",
        selected ? "text-foreground after:bg-foreground" : "text-muted-foreground after:bg-transparent hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function ErrorAlert({ message }: { message: string }) {
  return (
    <Alert variant="destructive">
      <AlertCircle />
      <AlertTitle>Hubo un problema</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

/** Línea marcada que suena ahora: la de mayor tiempo que no supera `time`. */
function findPlayingIndex(lines: readonly EditorLine[], time: number): number {
  let best = -1;
  let bestTime = -Infinity;
  lines.forEach((line, i) => {
    const lineTime = effectiveLineTime(line);
    if (lineTime !== null && lineTime <= time && lineTime >= bestTime) {
      best = i;
      bestTime = lineTime;
    }
  });
  return best;
}

/**
 * Vista previa = lo marcado (en orden de tiempo) con cada verso sin marcar en su sitio: justo después
 * del último verso marcado que lo precede en la letra. Conservan su id para resaltar el siguiente.
 */
function withPendingLines(synced: readonly LrcLine[], lines: readonly EditorLine[], pendingTime: number): LrcLine[] {
  const pendingAfter = new Map<string | null, LrcLine[]>();
  let previous: string | null = null;
  for (const line of lines) {
    if (effectiveLineTime(line) !== null) {
      previous = line.id;
      continue;
    }
    const group = pendingAfter.get(previous) ?? [];
    group.push({ id: line.id, time: pendingTime, text: line.text });
    pendingAfter.set(previous, group);
  }
  return [
    ...(pendingAfter.get(null) ?? []),
    ...synced.flatMap((line) => [line, ...(pendingAfter.get(line.id) ?? [])]),
  ];
}
