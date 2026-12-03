export const operacoesMovimentacao = {
  entrada_manual: "Entrada",
  entrada_producao: "Entrada da produção",
  perda: "Perda",
  ajuste: "Inventário",
  venda: "Retirada",
  reserva: "Reserva",
  liberacao: "Liberação",
  cancelamento: "Cancelamento",
  vencimento: "Vencimento",
  devolucao: "Devolução",
  degustacao: "Degustação",
} as const;

export type TipoMovimentacao = keyof typeof operacoesMovimentacao;

export type MovimentoSalgado = {
  id: string;
  produto_id: string;
  usuario_id: string | null;
  tipo: TipoMovimentacao;
  quantidade: number;
  saldo_anterior: number;
  saldo_posterior: number;
  observacao: string | null;
  created_at: string;
  referencia_id: string | null;
  referencia_tipo: string | null;
  lotes: { codigo: string; validade: string | null; produzido_em: string | null } | null;
};

export const gruposOperacaoMovimentacao = {
  entradas: ["entrada_manual", "entrada_producao", "devolucao"],
  saidas: ["venda", "degustacao"],
  reservas: ["reserva", "liberacao", "cancelamento"],
  perdas: ["perda", "vencimento"],
  ajustes: ["ajuste"],
} as const satisfies Record<string, readonly TipoMovimentacao[]>;

export type GrupoOperacaoMovimentacao = keyof typeof gruposOperacaoMovimentacao;

export function tiposDoFiltroOperacao(filtro: string): readonly TipoMovimentacao[] | null {
  if (!filtro) return null;
  if (filtro in gruposOperacaoMovimentacao)
    return gruposOperacaoMovimentacao[filtro as GrupoOperacaoMovimentacao];
  return filtro in operacoesMovimentacao ? [filtro as TipoMovimentacao] : [];
}

export function naturezaMovimentacao(tipo: TipoMovimentacao) {
  return (gruposOperacaoMovimentacao.reservas as readonly TipoMovimentacao[]).includes(tipo)
    ? "Reserva comercial"
    : "Movimentação física";
}

/** Indicadores físicos: reservas/liberações nunca entram nas quatro somas. */
export function calcularIndicadoresMovimentacoes(
  movimentos: readonly Pick<MovimentoSalgado, "tipo" | "quantidade">[],
) {
  const soma = (tipos: readonly TipoMovimentacao[]) =>
    movimentos
      .filter((movimento) => tipos.includes(movimento.tipo))
      .reduce((total, movimento) => total + Math.abs(movimento.quantidade), 0);
  return {
    entradas: soma(gruposOperacaoMovimentacao.entradas),
    saidas: soma(gruposOperacaoMovimentacao.saidas),
    perdas: soma(gruposOperacaoMovimentacao.perdas),
    ajustes: soma(gruposOperacaoMovimentacao.ajustes),
  };
}

export type LancamentoMovimentacao = {
  id: string;
  movimentos: MovimentoSalgado[];
  /** Lançamento da RPC 0148 identificado pela mesma referência de idempotência. */
  fabricacao: boolean;
};

/**
 * Agrupa sem alterar os registros: os itens continuam individualmente visíveis
 * e selecionáveis. Uma entrada manual isolada permanece um evento comum.
 */
export function agruparMovimentacoesSalgados(
  movimentos: readonly MovimentoSalgado[],
): LancamentoMovimentacao[] {
  const grupos = new Map<string, MovimentoSalgado[]>();
  for (const movimento of movimentos) {
    const chave =
      movimento.tipo === "entrada_manual" &&
      movimento.referencia_tipo === "lote_manual" &&
      movimento.referencia_id
        ? `fabricacao:${movimento.referencia_id}`
        : `movimento:${movimento.id}`;
    const atual = grupos.get(chave);
    if (atual) atual.push(movimento);
    else grupos.set(chave, [movimento]);
  }
  return [...grupos.entries()].map(([id, itens]) => ({
    id,
    movimentos: itens,
    fabricacao:
      itens.length > 1 || itens.some((item) => item.observacao?.includes("Fabricação múltipla")),
  }));
}
