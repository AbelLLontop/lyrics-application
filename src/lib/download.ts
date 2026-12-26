/** Descarga un texto como archivo desde el navegador. */
export function downloadTextFile(fileName: string, content: string, mimeType = "text/plain;charset=utf-8"): void {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revocar tras el clic: algunos navegadores leen el blob de forma asíncrona.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Nombre (sin extensión) para descargar una canción: "Artista - Título", o el del audio si no hay título. */
export function songFileName({ title, artist }: { title?: string; artist?: string }, audioName?: string): string {
  return safeFileName(
    artist && title ? `${artist} - ${title}` : title || audioName?.replace(/\.[^.]+$/, "") || "letra",
    "letra",
  );
}

/** Nombre de archivo seguro en Windows/macOS/Linux. */
export function safeFileName(name: string, fallback = "archivo"): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
  return cleaned || fallback;
}
