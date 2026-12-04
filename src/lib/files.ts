const AUDIO_EXTENSIONS = [".mp3", ".m4a", ".ogg", ".wav", ".flac", ".aac"];

function extension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

export function isAudioFile(file: File): boolean {
  return file.type.startsWith("audio/") || AUDIO_EXTENSIONS.includes(extension(file.name));
}

export function isLrcFile(file: File): boolean {
  return extension(file.name) === ".lrc";
}

/** Separa una selección de archivos en el primer audio y el primer `.lrc`. */
export function classifyFiles(files: Iterable<File>): { audio?: File; lrc?: File; ignored: File[] } {
  const result: { audio?: File; lrc?: File; ignored: File[] } = { ignored: [] };
  for (const file of files) {
    if (!result.lrc && isLrcFile(file)) result.lrc = file;
    else if (!result.audio && isAudioFile(file)) result.audio = file;
    else result.ignored.push(file);
  }
  return result;
}

/**
 * Título y artista a partir del nombre del archivo: "Artista - Título.mp3".
 * Quita prefijos de pista ("01 ", "01. ") y etiquetas habituales ("(Official Video)", "[Lyrics]").
 */
export function guessMetadataFromFileName(fileName: string): { title?: string; artist?: string } {
  const base = fileName
    .replace(/\.[^.]+$/, "")
    .replace(/[_]+/g, " ")
    .replace(/\s*[([][^)\]]*(official|video|audio|lyrics?|letra|hd|4k)[^)\]]*[)\]]/gi, "")
    .replace(/^\s*\d{1,3}[\s.\-)]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!base) return {};

  const parts = base.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) {
    return { artist: parts[0].trim(), title: parts.slice(1).join(" - ").trim() };
  }
  return { title: base };
}
