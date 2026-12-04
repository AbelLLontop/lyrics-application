import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import { SongProvider } from "@/components/song/song-provider";
import "./globals.css";

/** Una sola familia para toda la app: muy gruesa en la letra, normal en la interfaz. */
const schibsted = Schibsted_Grotesk({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Letras sincronizadas",
  description: "Sincroniza la letra de tu canción y descárgala en LRC, SRT, VTT o JSON.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${schibsted.variable} dark h-full antialiased`}>
      <body className="flex h-dvh flex-col overflow-hidden">
        <SongProvider>{children}</SongProvider>
      </body>
    </html>
  );
}
