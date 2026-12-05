"use client";

import { useCallback, useId, useState } from "react";


interface FileDropzoneProps {
  onFiles: (files: File[]) => void;
  /**
   * Contenido de la zona. Recibe `open` para el botón de elegir archivos y `isDragging` para reaccionar
   * mientras se arrastra algo encima.
   */
  children: (props: { open: () => void; isDragging: boolean }) => React.ReactNode;
  className?: string;
  /** Tipos que ofrece el selector de archivos. */
  accept: string;
}

/** Zona donde elegir o soltar archivos (la canción o un .lrc). Su aspecto lo decide quien la usa. */
export function FileDropzone({ onFiles, children, className, accept }: FileDropzoneProps) {
  const inputId = useId();
  const [isDragging, setIsDragging] = useState(false);
  const open = useCallback(() => document.getElementById(inputId)?.click(), [inputId]);

  return (
    <div
      onDragOver={(e) => {
        // Solo archivos: un texto arrastrado (p. ej. dentro del cuadro de la letra) sigue su curso normal.
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        // Solo al salir de la zona, no al pasar de un hijo a otro.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsDragging(false);
      }}
      onDrop={(e) => {
        setIsDragging(false);
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        onFiles(Array.from(e.dataTransfer.files));
      }}
      className={className}
      data-dragging={isDragging || undefined}
    >
      <input
        id={inputId}
        type="file"
        accept={accept}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          if (e.target.files?.length) onFiles(Array.from(e.target.files));
          e.target.value = ""; // permite volver a elegir el mismo archivo
        }}
      />
      {children({ open, isDragging })}
    </div>
  );
}
