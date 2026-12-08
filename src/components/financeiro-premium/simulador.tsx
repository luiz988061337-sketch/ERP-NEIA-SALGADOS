import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { Input } from "@/components/ui/input";
import { brl } from "@/lib/format";
import { simularCenario } from "@/lib/financeiro";
import { Panel } from "./layout";

export function SimuladorFinanceiro() {
  const [receita, setReceita] = useState("");
  const [custosFixos, setCustosFixos] = useState("");
  const [custosVariaveis, setCustosVariaveis] = useState("");
  const [metaLucro, setMetaLucro] = useState("");
  const sim = simularCenario({
    faturamento: receita,
    custosFixos,
    custosVariaveis,
    metaLucro,
  });
  const percentual = (valor: number | null) =>
    valor == null ? "—" : `${(valor * 100).toFixed(1)}%`;

  return (
    <div id="simulacoes-financeiro" className="fp-app fp-resumo-operacional">
      <Panel title="Simulador financeiro" icon={FlaskConical}>
        <p className="mb-3 text-sm text-muted-foreground">
          Preencha um cenário mensal para calcular a margem, o ponto de equilíbrio e o faturamento
          necessário para a meta de lucro.
        </p>
        <p className="mb-3 text-xs text-muted-foreground">
          Entradas manuais e resultado estimado — simulação local. Não altera preços, estoque,
          contas financeiras, caixa nem indicadores reais.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ["Faturamento projetado (R$)", receita, setReceita, sim.erros.faturamento],
            ["Custos fixos (R$)", custosFixos, setCustosFixos, sim.erros.custosFixos],
            ["Custos variáveis (R$)", custosVariaveis, setCustosVariaveis, sim.erros.custosVariaveis],
            ["Meta de lucro (R$) — opcional", metaLucro, setMetaLucro, sim.erros.metaLucro],
          ] as const).map(([label, valor, mudar, erro]) => (
            <label key={label} className="grid gap-1.5 text-sm font-semibold">
              {label}
              <Input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={valor}
                aria-invalid={erro ? true : undefined}
                onChange={(event) => mudar(event.target.value)}
              />
              {erro ? <span className="text-xs font-normal text-destructive">{erro}</span> : null}
            </label>
          ))}
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5" aria-live="polite">
          <div>
            <dt>Margem de contribuição</dt>
            <dd className="text-lg font-bold">
              {sim.margemContribuicao == null
                ? "—"
                : `${brl(sim.margemContribuicao)}${sim.motivo === "sem_receita" ? "" : ` · ${percentual(sim.margemPct)}`}`}
            </dd>
          </div>
          <div>
            <dt>Lucro projetado</dt>
            <dd className="text-lg font-bold">{sim.lucroProjetado == null ? "—" : brl(sim.lucroProjetado)}</dd>
          </div>
          <div>
            <dt>Ponto de equilíbrio</dt>
            <dd className="text-lg font-bold">{sim.pontoEquilibrio == null ? "—" : brl(sim.pontoEquilibrio)}</dd>
          </div>
          <div>
            <dt>Faturamento para a meta</dt>
            <dd className="text-lg font-bold">{sim.faturamentoParaMeta == null ? "—" : brl(sim.faturamentoParaMeta)}</dd>
          </div>
          <div>
            <dt>Situação da simulação</dt>
            <dd className="text-lg font-bold">
              {!sim.valida
                ? "Entradas inválidas"
                : sim.motivo === "margem_negativa"
                  ? "Margem negativa"
                  : sim.motivo === "margem_zero"
                    ? "Margem zero"
                    : sim.motivo === "sem_receita"
                      ? "Sem faturamento"
                      : sim.lucroProjetado != null && sim.lucroProjetado < 0
                        ? "Prejuízo"
                        : "Lucro"}
            </dd>
          </div>
        </dl>
        {sim.valida && sim.motivo === "margem_negativa" ? (
          <p className="mt-3 text-xs text-destructive">
            Custos variáveis maiores que o faturamento: o ponto de equilíbrio e o faturamento para a
            meta não existem com margem negativa. Nenhum valor é inventado.
          </p>
        ) : null}
        {sim.valida && sim.motivo === "sem_receita" ? (
          <p className="mt-3 text-xs text-muted-foreground">
            Sem faturamento projetado não há percentual de margem; o ponto de equilíbrio fica
            indisponível.
          </p>
        ) : null}
      </Panel>
    </div>
  );
}
