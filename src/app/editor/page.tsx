import type { Metadata } from "next";

import { EditorScreen } from "@/components/editor/editor-screen";

export const metadata: Metadata = {
  title: "Editor · Letras sincronizadas",
};

export default function EditorPage() {
  return <EditorScreen />;
}
