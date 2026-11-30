/**
 * Shell mínimo do ensaio de layout E01.1. Reproduz apenas a moldura real de
 * `src/routes/__root.tsx` que dá altura útil ao PDV; não substitui o
 * AdminShell aprovado nem adiciona menu próprio.
 */
import type { ReactNode } from "react";

export function AdminShell({ children }: { children: ReactNode }) {
  return (
    <div className="pdv-app-frame flex min-h-screen flex-col">
      <main className="flex-1">{children}</main>
    </div>
  );
}
