"use client";

import { useRef, useState } from "react";
import { CheckCircle2, FileText, Music, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface FileDropzoneProps {
  audioName?: string;
  lrcName?: string;
  onFiles: (files: File[]) => void;
  /** Versión reducida para cuando ya hay archivos cargados. */
  compact?: boolean;
  /** Textos de la versión grande; por defecto, los del reproductor. */
  title?: string;
  description?: string;
  /** Texto del chip del .lrc cuando aún no hay archivo. */
  lrcPlaceholder?: string;
  /** En la versión compacta, muestra los chips con los archivos cargados. */
  showChips?: boolean;
  className?: string;
}

export function FileDropzone({
  audioName,
  lrcName,
  onFiles,
  compact,
  title = "Arrastra aquí tu canción y su letra",
  description = "Un archivo de audio (.mp3) y uno de letra sincronizada (.lrc). Nada sale de tu navegador.",
  lrcPlaceholder = "Falta la letra",
  showChips = true,
  className,
}: FileDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="audio/*,.mp3,.lrc"
      multiple
      className="sr-only"
      tabIndex={-1}
      aria-hidden
      onChange={(e) => {
        if (e.target.files?.length) onFiles(Array.from(e.target.files));
        e.target.value = ""; // permite volver a elegir el mismo archivo
      }}
    />
  );

  const dropHandlers = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(true);
    },
    onDragLeave: () => setIsDragging(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files.length) onFiles(Array.from(e.dataTransfer.files));
    },
  };

  if (compact) {
    return (
      <div className={cn("flex flex-wrap items-center gap-2", className)} {...dropHandlers}>
        {input}
        {showChips && <FileChip icon={Music} label={audioName} placeholder="Sin audio" />}
        {showChips && <FileChip icon={FileText} label={lrcName} placeholder={lrcPlaceholder} />}
        <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
          <Upload />
          {showChips ? "Cambiar archivos" : "Cambiar"}
        </Button>
      </div>
    );
  }

  return (
    <div
      {...dropHandlers}
      className={cn(
        "flex flex-col items-center gap-4 rounded-xl border-2 border-dashed p-10 text-center transition-colors",
        isDragging ? "border-primary bg-primary/5" : "border-border",
        className,
      )}
    >
      {input}
      <Upload className="size-10 text-muted-foreground" aria-hidden />
      <div className="space-y-1">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <Button onClick={() => inputRef.current?.click()}>Elegir archivos</Button>
      <div className="flex flex-wrap justify-center gap-2">
        <FileChip icon={Music} label={audioName} placeholder="Falta el audio" />
        <FileChip icon={FileText} label={lrcName} placeholder={lrcPlaceholder} />
      </div>
    </div>
  );
}

function FileChip({
  icon: Icon,
  label,
  placeholder,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label?: string;
  placeholder: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-64 items-center gap-1.5 rounded-full border px-3 py-1 text-xs",
        label ? "border-primary/30 text-foreground" : "text-muted-foreground",
      )}
      title={label}
    >
      {label ? <CheckCircle2 className="size-3.5 shrink-0 text-primary" /> : <Icon className="size-3.5 shrink-0" />}
      <span className="truncate">{label ?? placeholder}</span>
    </span>
  );
}
