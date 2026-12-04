/** Una línea de letra con su marca de tiempo, en segundos. */
export interface LrcLine {
  /** Identificador estable para usar como `key` en React. */
  id: string;
  /** Momento en que empieza la línea, en segundos (ya con `offset` aplicado). */
  time: number;
  /** Texto de la línea sin marcas de tiempo. Puede ser "" (pausa instrumental). */
  text: string;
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
