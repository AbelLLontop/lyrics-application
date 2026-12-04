"use client";

import { Download } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { pillButton } from "@/components/workspace/button-styles";
import { downloadTextFile, safeFileName } from "@/lib/download";
import { EXPORT_FORMATS, exportDocument } from "@/lib/export/formats";
import type { LrcDocument } from "@/lib/lrc/types";

interface ExportMenuProps {
  document: LrcDocument;
  /** Duración del audio: limita el final de la última línea en SRT/VTT/JSON. */
  duration?: number;
  /** Nombre del audio, por si no hay título. */
  audioName?: string;
}

/** Botón "Descargar" con todos los formatos. */
export function ExportMenu({ document, duration, audioName }: ExportMenuProps) {
  const { title, artist } = document.metadata;
  const base = safeFileName(
    artist && title ? `${artist} - ${title}` : title || audioName?.replace(/\.[^.]+$/, "") || "letra",
    "letra",
  );
  const disabled = document.lines.length === 0;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        title={disabled ? "Marca al menos un verso para descargar" : undefined}
        className={pillButton}
      >
        <Download />
        Descargar
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-80 p-1.5">
        {EXPORT_FORMATS.map((info) => (
          <DropdownMenuItem
            key={info.format}
            className="flex-col items-start gap-0.5 py-2"
            onClick={() =>
              downloadTextFile(
                `${base}.${info.extension}`,
                exportDocument(info.format, document, duration || undefined),
                info.mimeType,
              )
            }
          >
            <span className="font-medium">
              {info.label} <span className="text-xs font-normal text-muted-foreground">.{info.extension}</span>
            </span>
            <span className="text-xs whitespace-normal text-muted-foreground">{info.description}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
