import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SongProvider } from "@/components/song/song-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Letras sincronizadas",
  description: "Sincroniza la letra de tu canción y descárgala en LRC, SRT, VTT o JSON.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}>
      <body className="flex h-dvh flex-col">
        <SongProvider>{children}</SongProvider>
      </body>
    </html>
  );
}
