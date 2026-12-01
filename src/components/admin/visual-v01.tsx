import type { ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import "./visual-v01.css";
import "./e02-7-paleta.css";

export function CabecalhoVisual({ titulo, descricao, acoes }: {
  titulo: string;
  descricao?: string;
  acoes?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <header>
        <h1 className="font-display">{titulo}</h1>
        {descricao && <p>{descricao}</p>}
      </header>
      {acoes}
    </div>
  );
}

export function PainelVisual({ titulo, icone: Icone, children }: {
  titulo: string;
  icone: LucideIcon;
  children: ReactNode;
}) {
  return (
    <section className="visual-v01-card space-y-3">
      <h2 className="visual-v01-titulo font-display"><Icone size={19} aria-hidden />{titulo}</h2>
      {children}
    </section>
  );
}

export function IndicadorVisual({ titulo, valor, detalhe, icone: Icone }: {
  titulo: string;
  valor: ReactNode;
  detalhe?: string | undefined;
  icone: LucideIcon;
}) {
  return (
    <section className="visual-v01-card">
      <p className="visual-v01-titulo"><Icone size={17} aria-hidden />{titulo}</p>
      <b className="visual-v01-valor">{valor}</b>
      {detalhe && <p className="text-sm text-muted-foreground">{detalhe}</p>}
    </section>
  );
}

export function BlocoVisual({ className, ...props }: ComponentProps<"section">) {
  return <section className={["visual-v01", className].filter(Boolean).join(" ")} {...props} />;
}
