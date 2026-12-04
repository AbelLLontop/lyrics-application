"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface AudioPlayer {
  /** Ref que debe asignarse a un único elemento `<audio>`. */
  audioRef: React.RefObject<HTMLAudioElement | null>;
  isReady: boolean;
  isPlaying: boolean;
  /** Segundos. Se actualiza a cada frame mientras suena. */
  currentTime: number;
  /** Segundos; 0 hasta que se cargan los metadatos. */
  duration: number;
  error: string | null;
  toggle: () => void;
  seek: (seconds: number) => void;
  /** Velocidad (1 = normal). El tono se conserva; los tiempos siguen siendo los de la canción. */
  playbackRate: number;
  setPlaybackRate: (rate: number) => void;
}

/**
 * Controla un `<audio>` a partir de un archivo local.
 * Crea y revoca el object URL del archivo, y pausa el audio al desmontarse
 * (o cuando Next.js oculta la ruta con `<Activity>`).
 */
export function useAudioPlayer(file: Blob | null): AudioPlayer {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [playbackRate, setRate] = useState(1);

  // Sincroniza el archivo con el elemento <audio> (sistema externo).
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !file) return;

    const url = URL.createObjectURL(file);
    audio.src = url;

    return () => {
      audio.pause();
      audio.removeAttribute("src");
      audio.load(); // dispara "emptied" → resetea el estado
      URL.revokeObjectURL(url);
    };
  }, [file]);

  // Refleja los eventos del elemento en el estado de React.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onLoaded = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      setIsReady(true);
      setError(null);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onTime = () => setCurrentTime(audio.currentTime);
    const onEmptied = () => {
      setIsReady(false);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
    };
    const onError = () => {
      // Al quitar el src también salta "error"; solo importa si hay un archivo cargado.
      if (audio.getAttribute("src")) {
        setError("No se pudo reproducir el archivo de audio. ¿Es un MP3 válido?");
        setIsReady(false);
      }
    };

    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("durationchange", onLoaded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onPause);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("seeked", onTime);
    audio.addEventListener("emptied", onEmptied);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("durationchange", onLoaded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onPause);
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("seeked", onTime);
      audio.removeEventListener("emptied", onEmptied);
      audio.removeEventListener("error", onError);
    };
  }, []);

  // "timeupdate" llega ~4 veces por segundo: mientras suena, leemos el tiempo a cada frame.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isPlaying) return;

    let frame = requestAnimationFrame(function tick() {
      setCurrentTime(audio.currentTime);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [isPlaying]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !audio.getAttribute("src")) return;
    if (audio.paused) {
      audio.play().catch(() => setError("El navegador no permitió reproducir el audio."));
    } else {
      audio.pause();
    }
  }, []);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !audio.getAttribute("src")) return;
    const max = Number.isFinite(audio.duration) ? audio.duration : seconds;
    const clamped = Math.min(Math.max(0, seconds), max);
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  // Al cargar otro archivo el elemento vuelve a `defaultPlaybackRate`: se fijan los dos.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.preservesPitch = true;
    audio.defaultPlaybackRate = playbackRate;
    audio.playbackRate = playbackRate;
  }, [playbackRate, file, isReady]);

  const setPlaybackRate = useCallback((rate: number) => setRate(rate), []);

  return { audioRef, isReady, isPlaying, currentTime, duration, error, toggle, seek, playbackRate, setPlaybackRate };
}
