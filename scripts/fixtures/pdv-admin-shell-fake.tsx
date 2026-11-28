/** Shell mínimo somente para o ensaio do formulário de pagamento do PDV. */
import type { ReactNode } from "react";

export function AdminShell({ children }: { children: ReactNode }) {
  return <div data-testid="admin-shell">{children}</div>;
}
