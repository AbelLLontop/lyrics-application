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
