"use client";

import { useEffect, useState } from "react";

/** Muestras de un audio ya decodificado: un `Float32Array` por canal. */
export interface DecodedAudio {
  channels: Float32Array[];
  sampleRate: number;
}

/**
 * Decodifica un archivo de audio en el navegador (para dibujar su forma de onda con `computePeaks`).
 * Devuelve `null` mientras se decodifica o si el navegador no puede hacerlo.
 */
export function useDecodedAudio(file: File | null): DecodedAudio | null {
  const [result, setResult] = useState<{ file: File; audio: DecodedAudio } | null>(null);

  useEffect(() => {
    if (!file) return;
    let cancelled = false;
    // Contexto sin salida de sonido: solo se usa para decodificar.
    const context = new OfflineAudioContext(1, 1, 44100);
    file
      .arrayBuffer()
      .then((data) => context.decodeAudioData(data))
      .then((buffer) => {
        if (cancelled) return;
        const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
        setResult({ file, audio: { channels, sampleRate: buffer.sampleRate } });
      })
      .catch(() => {
        // Sin forma de onda la barra sigue funcionando como una línea simple.
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  return result && result.file === file ? result.audio : null;
}
