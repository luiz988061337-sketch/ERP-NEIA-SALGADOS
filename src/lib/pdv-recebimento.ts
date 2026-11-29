/**
 * Separação explícita entre criar pedido, receber e concluir retirada.
 *
 * Esta camada é pura: não escreve, não chama RPC e não decide permissões.
 * Ela apenas traduz a intenção do operador para o contrato canônico 0142/0144.
 * A autoridade financeira continua sendo a RPC `registrar_venda_pdv_atomica`.
 */

export type ModoRecebimentoPdv = "agora" | "retirada";

export type LinhaPagamentoInterface = {
  meio: string;
  /** Valor em reais, como digitado no campo. */
  valor: string;
  /** Valor entregue em reais, somente para dinheiro. */
  entregue?: string;
  /** Confirmação efetiva do recebimento pelo operador. */
  confirmado: boolean;
};

export type LinhaPagamentoEfetiva = {
  meio: string;
  valorCentavos: number;
  valorEntregueCentavos?: number | null;
  confirmado?: boolean;
  /** Valor entregue em reais, para exibição do troco. */
  entregueReais?: number;
};

export type MotivoRecebimentoPdv =
  | "total_invalido"
  | "forma_prevista_invalida"
  | "pagamento_requerido"
  | "confirmacao_requerida"
  | "valor_entregue_invalido"
  | "pagamento_acima_do_total"
  | "sem_saldo_na_retirada"
  | "caixa_fechado";

export type AvaliacaoRecebimentoPdv = {
  ok: boolean;
  motivo?: MotivoRecebimentoPdv;
  modo: ModoRecebimentoPdv;
  pagamentosEfetivos: LinhaPagamentoEfetiva[];
  valorRecebidoCentavos: number;
  saldoRestanteCentavos: number;
  formaPrevista: string;
  exigeCaixa: boolean;
};

export const MEIOS_PAGAMENTO_PDV = ["dinheiro", "pix", "credito", "debito"] as const;

const MENSAGENS: Record<MotivoRecebimentoPdv, string> = {
  total_invalido: "Informe itens na comanda antes de registrar o pedido.",
  forma_prevista_invalida: "Escolha a forma prevista de pagamento na retirada.",
  pagamento_requerido: "Informe e confirme ao menos um pagamento para Receber agora.",
  confirmacao_requerida: "Confirme efetivamente cada pagamento antes de finalizar.",
  valor_entregue_invalido: "Informe o valor entregue em dinheiro sem valor menor que o devido.",
  pagamento_acima_do_total: "Os pagamentos recebidos passaram do total do pedido.",
  sem_saldo_na_retirada: "Sem saldo a receber: use Receber agora para quitar o pedido.",
  caixa_fechado: "Abra o caixa antes de receber em dinheiro.",
};

export function mensagemRecebimentoPdv(motivo?: MotivoRecebimentoPdv): string {
  return motivo ? MENSAGENS[motivo] : "";
}

function centavos(valor: string | number | undefined): number {
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero < 0) return 0;
  return Math.round(numero * 100);
}

/**
 * Troco canônico da comanda: dinheiro entregue menos valor líquido do
 * pagamento, em centavos. Nunca altera o valor do pedido nem gera movimento
 * financeiro antes da finalização atômica.
 */
export function trocoRecebimentoPdv(
  valor: string | number | undefined,
  entregue: string | number | undefined,
): number {
  return Math.max(0, centavos(entregue) - centavos(valor));
}

/**
 * Avalia a comanda antes da chamada atômica.
 *
 * - `agora`: toda linha é um recebimento efetivo e a soma fecha com o total.
 * - `retirada`: linhas confirmadas são recebimentos antecipados (podem ser
 *   parciais ou zero); o saldo restante fica pendente, sem evento e sem caixa.
 */
export function avaliarRecebimentoPdv(args: {
  modo: ModoRecebimentoPdv;
  totalCentavos: number;
  pagamentos: LinhaPagamentoInterface[];
  formaPrevista: string;
  caixaAberta: boolean;
  /** Flag 0144 desligada mantém o comportamento legado (sem checkbox). */
  exigirConfirmacao?: boolean;
}): AvaliacaoRecebimentoPdv {
  const {
    modo,
    totalCentavos,
    pagamentos,
    formaPrevista,
    caixaAberta,
    exigirConfirmacao = true,
  } = args;
  const base: AvaliacaoRecebimentoPdv = {
    ok: false,
    modo,
    pagamentosEfetivos: [],
    valorRecebidoCentavos: 0,
    saldoRestanteCentavos: Math.max(0, totalCentavos),
    formaPrevista,
    exigeCaixa: false,
  };

  if (!Number.isFinite(totalCentavos) || totalCentavos <= 0) {
    return { ...base, motivo: "total_invalido" };
  }

  const meioPrevisto = String(formaPrevista || "").trim().toLowerCase();
  if (modo === "retirada" && !MEIOS_PAGAMENTO_PDV.includes(meioPrevisto as never)) {
    return { ...base, motivo: "forma_prevista_invalida" };
  }

  const efetivos: LinhaPagamentoEfetiva[] = [];
  // Uma linha pendente não invalida os recebimentos já confirmados: ela apenas
  // impede a finalização e deixa o saldo restante visível para o operador.
  let aguardandoConfirmacao = false;
  for (const p of pagamentos) {
    const valorCentavos = centavos(p.valor);
    if (valorCentavos <= 0) continue;
    const meio = String(p.meio || "").trim().toLowerCase();
    if (!MEIOS_PAGAMENTO_PDV.includes(meio as never)) {
      aguardandoConfirmacao = true;
      continue;
    }
    if (exigirConfirmacao && p.confirmado !== true) {
      aguardandoConfirmacao = true;
      continue;
    }
    const entregueReais = Number(p.entregue);
    const entregueCentavos = centavos(p.entregue);
    if (
      exigirConfirmacao &&
      meio === "dinheiro" &&
      (!Number.isFinite(entregueReais) || entregueCentavos < valorCentavos)
    ) {
      return { ...base, motivo: "valor_entregue_invalido" };
    }
    const linha: LinhaPagamentoEfetiva = {
      meio,
      valorCentavos,
    };
    if (meio === "dinheiro") {
      linha.valorEntregueCentavos = exigirConfirmacao ? entregueCentavos : valorCentavos;
      linha.entregueReais = exigirConfirmacao ? entregueReais : valorCentavos / 100;
    } else {
      linha.confirmado = true;
    }
    efetivos.push(linha);
  }

  const valorRecebidoCentavos = efetivos.reduce((soma, p) => soma + p.valorCentavos, 0);
  const saldoRestanteCentavos = totalCentavos - valorRecebidoCentavos;
  const exigeCaixa = exigirConfirmacao && efetivos.some((p) => p.meio === "dinheiro");
  const resultado: AvaliacaoRecebimentoPdv = {
    ok: true,
    modo,
    pagamentosEfetivos: efetivos,
    valorRecebidoCentavos,
    saldoRestanteCentavos,
    formaPrevista: meioPrevisto,
    exigeCaixa,
  };

  // A pendência é avaliada depois dos bloqueios de valor e antes do caixa,
  // preservando os totais já confirmados em qualquer situação.
  if (saldoRestanteCentavos < 0) {
    return { ...resultado, ok: false, motivo: "pagamento_acima_do_total" };
  }
  if (aguardandoConfirmacao) {
    return { ...resultado, ok: false, motivo: "confirmacao_requerida" };
  }
  if (exigeCaixa && !caixaAberta) return { ...resultado, ok: false, motivo: "caixa_fechado" };

  if (modo === "agora") {
    if (efetivos.length === 0) return { ...resultado, ok: false, motivo: "pagamento_requerido" };
    if (saldoRestanteCentavos < 0) {
      return { ...resultado, ok: false, motivo: "pagamento_acima_do_total" };
    }
    if (saldoRestanteCentavos > 0) {
      return { ...resultado, ok: false, motivo: "pagamento_requerido" };
    }
    return resultado;
  }

  if (saldoRestanteCentavos < 0) {
    return { ...resultado, ok: false, motivo: "pagamento_acima_do_total" };
  }
  if (saldoRestanteCentavos === 0) {
    return { ...resultado, ok: false, motivo: "sem_saldo_na_retirada" };
  }
  return resultado;
}

/**
 * Ao alternar para "Pagar na retirada", linhas sugeridas automaticamente e
 * ainda não confirmadas não são adiantamentos: são descartadas. Linhas
 * informadas/confirmadas pelo operador são preservadas e continuam sujeitas à
 * confirmação efetiva. Voltar para "Receber agora" nunca descarta valores.
 */
export function pagamentosAoAlternarModo<
  T extends { confirmado: boolean; valorAutomatico?: boolean },
>(pagamentos: T[], destino: ModoRecebimentoPdv): T[] {
  if (destino !== "retirada") return pagamentos;
  return pagamentos.filter((pagamento) => pagamento.confirmado || pagamento.valorAutomatico !== true);
}

/** Rótulo curto usado no PDV para o estado financeiro da comanda. */
export function rotuloSituacaoPagamentoPdv(args: {
  temItens: boolean;
  modo: ModoRecebimentoPdv;
  valorRecebidoCentavos: number;
  totalCentavos: number;
}): string {
  if (!args.temItens) return "Comanda vazia";
  if (args.valorRecebidoCentavos <= 0 && args.modo === "retirada") return "Aguardando pagamento";
  if (args.valorRecebidoCentavos < args.totalCentavos) return "Aguardando pagamento";
  return "Pagamento confirmado";
}
