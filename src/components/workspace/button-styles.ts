import { cn } from "@/lib/utils";

/** Botón en forma de píldora: la acción principal de cada pantalla. */
export const pillButton = cn(
  "inline-flex h-9 items-center gap-2 rounded-full bg-foreground px-4 text-sm font-semibold text-background",
  "transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none",
  "disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4",
);

/** Botón de texto: acciones secundarias, sin caja. */
export const textButton = cn(
  "inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm whitespace-nowrap text-muted-foreground transition-colors",
  "hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
  "disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4",
);
