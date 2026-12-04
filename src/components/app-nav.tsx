"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AudioLines } from "lucide-react";

import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/", label: "Reproductor" },
  { href: "/editor", label: "Editor" },
] as const;

export function AppNav() {
  const pathname = usePathname();

  return (
    <nav className="border-b" aria-label="Principal">
      <div className="mx-auto flex h-12 w-full max-w-3xl items-center gap-6 px-4">
        <span className="flex items-center gap-2 font-semibold">
          <AudioLines className="size-5 text-primary" aria-hidden />
          Letras
        </span>
        <ul className="flex gap-4 text-sm">
          {LINKS.map(({ href, label }) => {
            const active = pathname === href;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "transition-colors hover:text-foreground",
                    active ? "font-medium text-foreground" : "text-muted-foreground",
                  )}
                >
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
