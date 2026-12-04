/**
 * Fragmento con tiempo propio dentro de una línea (LRC mejorado: `<mm:ss.xx>`).
 * Suele ser una palabra con su espacio final, pero puede ser una sílaba.
 */
export interface LrcWord {
  /** Texto tal como se muestra, incluidos los espacios que lo separan del siguiente. */
  text: string;
  /** Inicio del fragmento, en segundos (ya con `offset` aplicado). */
  time: number;
  /**
   * Fin propio, si se ajustó a mano (p. ej. una sílaba final que no debe alargarse). Sin él, el
   * fragmento dura hasta que empieza el siguiente. En `.lrc` solo se conserva el del último (`endTime`).
   */
  end?: number;
}

/** Una línea de letra con su marca de tiempo, en segundos. */
export interface LrcLine {
  /** Identificador estable para usar como `key` en React. */
  id: string;
  /** Momento en que empieza la línea, en segundos (ya con `offset` aplicado). */
  time: number;
  /** Texto de la línea sin marcas de tiempo. Puede ser "" (pausa instrumental). */
  text: string;
  /** Tiempos por palabra (LRC mejorado). Si existe, `words.map(w => w.text).join("") === text`. */
  words?: LrcWord[];
  /** Fin de la última palabra, si el archivo lo indica con una marca final (`…palabra <mm:ss.xx>`). */
  endTime?: number;
}

export interface LrcMetadata {
  title?: string;
  artist?: string;
  album?: string;
  author?: string;
  /** Autor del archivo LRC (`[by:]`). */
  by?: string;
  /** Duración declarada (`[length:]`), tal cual viene en el archivo. */
  length?: string;
  /** Ajuste global en milisegundos (`[offset:]`). Ya aplicado a `LrcLine.time`. */
  offset?: number;
}

export interface LrcDocument {
  metadata: LrcMetadata;
  /** Líneas ordenadas por `time` ascendente. */
  lines: LrcLine[];
}
