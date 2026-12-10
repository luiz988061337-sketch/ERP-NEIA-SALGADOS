import { supabaseLoose as supabase } from "@/lib/supabase-loose";
import { operarEstoqueRecuperavel } from "./operacao-estoque-recuperavel";
import type { StatusCusto } from "./custos-precificacao";

/**
 * E02.12.4.1 - adaptadores de persistencia para as telas existentes.
 *
 * Camada FINA: nao calcula custo/CMV (isso continua em `receitas-base.ts`,
 * `custos-precificacao.ts`, `custo-lotes.ts`, `cmv.ts` e `precificacao.ts`).
 * Apenas:
 *  - repassa os contratos das RPCs das migrations 0156-0160;
 *  - tipa a resposta para a tela saber se houve gravacao real;
 *  - nunca simula sucesso: `error` da RPC sempre volta para a tela.
 *
 * Nenhuma tela grava direto nas tabelas de historico: custo de lote, evento de
 * CMV e perda sao append-only e so mudam por RPC auditada.
 */

export type RespostaRpc = { data: unknown; error: unknown };

export type ResultadoRpc<T> =
  { ok: true; valor: T } | { ok: false; motivo: string; detalhe?: unknown };

function falha(motivo: string, detalhe?: unknown): ResultadoRpc<never> {
  return { ok: false, motivo, detalhe };
}

/**
 * True quando a RPC ainda não existe no banco publicado (a migration da etapa
 * ainda não foi aplicada). Permite aviso explícito em vez de erro genérico.
 */
export function ehRpcAusente(erro: unknown): boolean {
  if (!erro) return false;
  const objetoErro = erro as { code?: unknown; message?: unknown };
  const codigo = typeof objetoErro.code === "string" ? objetoErro.code : "";
  if (codigo === "PGRST202" || codigo === "42883" || codigo === "42P01") return true;
  const mensagem =
    typeof objetoErro.message === "string"
      ? objetoErro.message
      : typeof erro === "string"
        ? erro
        : "";
  return /PGRST202|42883|function .* does not exist|nao_encontrada|não encontrada/i.test(mensagem);
}

function objeto(dado: unknown): Record<string, unknown> | null {
  if (!dado || typeof dado !== "object" || Array.isArray(dado)) return null;
  return dado as Record<string, unknown>;
}

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() !== "" ? valor : null;
}

function numero(valor: unknown): number | null {
  if (typeof valor === "number" && Number.isFinite(valor)) return valor;
  if (typeof valor === "string" && valor.trim() !== "") {
    const convertido = Number(valor);
    return Number.isFinite(convertido) ? convertido : null;
  }
  return null;
}

const STATUS_CUSTO: readonly StatusCusto[] = ["confirmado", "estimado", "parcial", "desconhecido"];

export function lerStatusCusto(valor: unknown): StatusCusto {
  return typeof valor === "string" && (STATUS_CUSTO as readonly string[]).includes(valor)
    ? (valor as StatusCusto)
    : "desconhecido";
}

/* ============================================================
 * Receitas-base e fichas (0156)
 * ============================================================ */

export type NecessidadeInsumo = {
  insumoId: string;
  quantidadeBase: number;
  status: string;
};

export type RespostaNecessidades = {
  necessidades: NecessidadeInsumo[];
  /** `true` quando alguma linha veio com rendimento nao confirmado. */
  parcial: boolean;
};

export function lerNecessidades(dado: unknown): ResultadoRpc<RespostaNecessidades> {
  if (!Array.isArray(dado)) return falha("resposta_invalida", dado);
  const necessidades: NecessidadeInsumo[] = [];
  let parcial = false;
  for (const linha of dado) {
    const item = objeto(linha);
    const insumoId = texto(item?.["insumo_id"]);
    const quantidadeBase = numero(item?.["quantidade_base"]);
    if (!item || !insumoId || quantidadeBase === null) {
      return falha("linha_invalida", linha);
    }
    const status = texto(item["status"]) ?? "desconhecido";
    if (status !== "ok") parcial = true;
    necessidades.push({ insumoId, quantidadeBase, status });
  }
  return { ok: true, valor: { necessidades, parcial } };
}

/** Expansao proporcional de uma receita-base (massa/recheio compartilhado). */
export async function necessidadesReceita(
  receitaId: string,
  quantidade: number,
): Promise<ResultadoRpc<RespostaNecessidades>> {
  const { data, error } = await supabase.rpc("receita_necessidades", {
    p_receita_id: receitaId,
    p_quantidade: quantidade,
  });
  if (error) return falha("rpc_falhou", error);
  return lerNecessidades(data);
}

/** Expansao da ficha tecnica de um produto, respeitando componentes. */
export async function necessidadesFicha(
  fichaId: string,
  quantidadeProduto: number,
): Promise<ResultadoRpc<RespostaNecessidades>> {
  const { data, error } = await supabase.rpc("ficha_necessidades", {
    p_ficha_id: fichaId,
    p_quantidade_produto: quantidadeProduto,
  });
  if (error) return falha("rpc_falhou", error);
  return lerNecessidades(data);
}

export type ResultadoVersaoFicha = {
  fichaId: string;
  versao: number;
  versaoAnterior: number | null;
  registrada: boolean;
};

/**
 * Congela a ficha como versao historica antes de qualquer alteracao de
 * componentes. A versao anterior nunca e reescrita.
 */
export async function registrarVersaoFicha(
  fichaId: string,
  motivo?: string | null,
): Promise<ResultadoRpc<ResultadoVersaoFicha>> {
  const { data, error } = await supabase.rpc("registrar_versao_ficha", {
    p_ficha_id: fichaId,
    p_motivo: motivo ?? null,
  });
  if (error) return falha("rpc_falhou", error);
  const valor = objeto(data);
  const novaVersao = numero(valor?.["nova_versao"]);
  if (!valor || novaVersao === null) return falha("resposta_invalida", data);
  return {
    ok: true,
    valor: {
      fichaId,
      versao: novaVersao,
      versaoAnterior: numero(valor["versao_registrada"]),
      registrada: valor["registrada"] === true,
    },
  };
}

/* ============================================================
 * Custo historico de insumos (0157)
 * ============================================================ */

export type EntradaRecebimentoCompra = {
  itemId: string;
  quantidade: number;
  unidade: string;
  validade?: string | null;
  chaveIdempotencia?: string | null;
  /** Fator comprovado da unidade de compra para a unidade base. */
  fatorConversao?: number | null;
  desconto?: number;
  despesas?: number;
  documento?: string | null;
  /**
   * `true` somente quando o responsavel confirmou o valor da nota. Sem isso o
   * lote nasce com custo `estimado`, nunca `confirmado` por omissao.
   */
  custoConfirmado?: boolean;
};

export type ResultadoRecebimento = {
  status: "recebido" | "ja_recebido";
  loteId: string;
  quantidadeBase: number;
  custoUnitarioBase: number | null;
  custoStatus: StatusCusto;
};

export function lerRecebimento(dado: unknown): ResultadoRpc<ResultadoRecebimento> {
  const valor = objeto(dado);
  const status = texto(valor?.["status"]);
  const loteId = texto(valor?.["lote_id"]);
  const quantidadeBase = numero(valor?.["quantidade_base"]);
  if (!valor || !loteId || quantidadeBase === null) {
    return falha("resposta_invalida", dado);
  }
  if (status !== "recebido" && status !== "ja_recebido") {
    return falha(status ?? "resposta_invalida", dado);
  }
  return {
    ok: true,
    valor: {
      status,
      loteId,
      quantidadeBase,
      custoUnitarioBase: numero(valor["custo_unitario_base"]),
      custoStatus: lerStatusCusto(valor["custo_status"]),
    },
  };
}

/** Recebe o item de compra criando lote com custo historico imutavel. */
export async function receberCompraDetalhada(
  entrada: EntradaRecebimentoCompra,
  recuperavel = false,
): Promise<ResultadoRpc<ResultadoRecebimento>> {
  const { p_chave_idempotencia, ...dados } = {
    p_item_id: entrada.itemId,
    p_qtd: entrada.quantidade,
    p_unidade: entrada.unidade,
    p_validade: entrada.validade ?? null,
    p_chave_idempotencia: entrada.chaveIdempotencia ?? null,
    p_fator_conversao: entrada.fatorConversao ?? null,
    p_desconto: entrada.desconto ?? 0,
    p_despesas: entrada.despesas ?? 0,
    p_documento: entrada.documento ?? null,
    p_custo_confirmado: entrada.custoConfirmado ?? false,
  };
  if (recuperavel) {
    try {
      return await operarEstoqueRecuperavel("recebimento", dados, lerRecebimento);
    } catch (error) {
      return falha("rpc_falhou", error);
    }
  }
  const { data, error } = await supabase.rpc("receber_compra_item_detalhado", { ...dados, p_chave_idempotencia });
  if (error) return falha("rpc_falhou", error);
  return lerRecebimento(data);
}

export type EntradaConsumoInsumo = {
  insumoId: string;
  quantidade: number;
  referencia: string;
  chaveIdempotencia?: string | null;
  loteFabricacaoId?: string | null;
  tipo?: "consumo" | "perda";
};

export type ResultadoConsumoInsumo = {
  status: "consumido" | "consumido_parcial" | "ja_consumido";
  movimentoId: string | null;
  custoTotal: number | null;
  custoStatus: StatusCusto;
  /** Lotes custeados que atenderam a baixa (FEFO). */
  alocacoes: { loteId: string; quantidade: number; custoUnitario: number | null; custo: number }[];
  /** Quantidade sem lote com custo: o status nunca vira `confirmado`. */
  custoIncompleto: boolean;
};

export function lerConsumoInsumo(dado: unknown): ResultadoRpc<ResultadoConsumoInsumo> {
  const valor = objeto(dado);
  const status = texto(valor?.["status"]);
  if (!valor || !status) return falha("resposta_invalida", dado);
  const alocacoes = Array.isArray(valor["alocacoes"]) ? valor["alocacoes"] : [];
  const semCusto = Array.isArray(valor["lotes_sem_custo"]) ? valor["lotes_sem_custo"] : [];
  const custoStatus = lerStatusCusto(valor["custo_status"]);
  return {
    ok: true,
    valor: {
      status: status as ResultadoConsumoInsumo["status"],
      movimentoId: texto(valor["movimento_id"]),
      custoTotal: numero(valor["custo_total"]),
      custoStatus,
      alocacoes: alocacoes.flatMap((linha) => {
        const lote = objeto(linha);
        const loteId = texto(lote?.["lote_id"]);
        const quantidade = numero(lote?.["quantidade"]);
        if (!lote || !loteId || quantidade === null) return [];
        return [
          {
            loteId,
            quantidade,
            custoUnitario: numero(lote["custo_unitario"]),
            custo: numero(lote["custo"]) ?? 0,
          },
        ];
      }),
      custoIncompleto: custoStatus !== "confirmado" || semCusto.length > 0,
    },
  };
}

/**
 * Unico caminho de baixa de insumo (FEFO por validade e custo do lote). Nao
 * crie uma segunda rotina de movimentacao: telas devem chamar esta RPC.
 */
export async function consumirInsumoFefo(
  entrada: EntradaConsumoInsumo,
  recuperavel = false,
): Promise<ResultadoRpc<ResultadoConsumoInsumo>> {
  const { p_chave_idempotencia, ...dados } = {
    p_insumo_id: entrada.insumoId,
    p_quantidade: entrada.quantidade,
    p_referencia: entrada.referencia,
    p_chave_idempotencia: entrada.chaveIdempotencia ?? null,
    p_lote_fabricacao_id: entrada.loteFabricacaoId ?? null,
    p_tipo: entrada.tipo ?? "consumo",
  };
  if (recuperavel) {
    try {
      return await operarEstoqueRecuperavel("perda", dados, lerConsumoInsumo);
    } catch (error) {
      return falha("rpc_falhou", error);
    }
  }
  const { data, error } = await supabase.rpc("consumir_insumo_fefo", { ...dados, p_chave_idempotencia });
  if (error) return falha("rpc_falhou", error);
  return lerConsumoInsumo(data);
}

/* ============================================================
 * Fabricacao multipla com custo (0158)
 * ============================================================ */

export type ItemFabricacaoCusto = {
  sabor: string;
  quantidade: number;
  sequencia?: number | undefined;
  validade?: string | undefined;
};

export type EntradaFabricacaoCusto = {
  lancamento: readonly (ItemFabricacaoCusto & { categoria?: string | undefined })[];
  fabricacao: string;
  validade: string;
  codigoBase: string;
  chaveIdempotencia: string;
  fingerprint: string;
  observacao?: string | null | undefined;
  custoOperacional?: number | undefined;
  custoOperacionalConfirmado?: boolean | undefined;
  criterioRateio?: string | null | undefined;
};

export type CustoPorLote = {
  loteId: string;
  status: StatusCusto;
  custoInsumos: number | null;
  custoOperacional: number | null;
  custoTotal: number | null;
  custoUnitario: number | null;
};

export type ResultadoFabricacaoCusto = {
  lotes: { loteId: string; sabor: string; quantidade: number }[];
  custos: CustoPorLote[];
};

export function lerFabricacaoCusto(dado: unknown): ResultadoRpc<ResultadoFabricacaoCusto> {
  const valor = objeto(dado);
  if (!valor || !Array.isArray(valor["lotes"]) || !Array.isArray(valor["custos"])) {
    return falha("resposta_invalida", dado);
  }
  const lotes = valor["lotes"].flatMap((linha) => {
    const lote = objeto(linha);
    const loteId = texto(lote?.["lote_id"]);
    const sabor = texto(lote?.["sabor"]);
    const quantidade = numero(lote?.["quantidade"]);
    if (!lote || !loteId || !sabor || quantidade === null) return [];
    return [{ loteId, sabor, quantidade }];
  });
  const custos = valor["custos"].flatMap((linha) => {
    const custo = objeto(linha);
    const loteId = texto(custo?.["lote_id"]);
    if (!custo || !loteId) return [];
    return [
      {
        loteId,
        status: lerStatusCusto(custo["status"]),
        custoInsumos: numero(custo["custo_insumos"]),
        custoOperacional: numero(custo["custo_operacional"]),
        custoTotal: numero(custo["custo_total"]),
        custoUnitario: numero(custo["custo_unitario"]),
      },
    ];
  });
  if (lotes.length === 0 && custos.length === 0) return falha("resposta_vazia", dado);
  return { ok: true, valor: { lotes, custos } };
}

/**
 * Um unico evento transacional: registra os lotes de fabricacao (0148) e
 * consome os insumos com custo historico na mesma transacao (0158). Replay da
 * mesma chave nao gera segunda baixa.
 */
export async function registrarFabricacaoComCusto(
  entrada: EntradaFabricacaoCusto,
  recuperavel = false,
): Promise<ResultadoRpc<ResultadoFabricacaoCusto>> {
  const { p_chave_idempotencia, ...dados } = {
    p_lancamento: entrada.lancamento,
    p_fabricacao: entrada.fabricacao,
    p_validade: entrada.validade,
    p_codigo_base: entrada.codigoBase,
    p_chave_idempotencia: entrada.chaveIdempotencia,
    p_fingerprint: entrada.fingerprint,
    p_observacao: entrada.observacao ?? null,
    p_custo_operacional: entrada.custoOperacional ?? 0,
    p_custo_operacional_confirmado: entrada.custoOperacionalConfirmado ?? false,
    p_criterio_rateio: entrada.criterioRateio ?? null,
  };
  if (recuperavel) {
    try {
      return await operarEstoqueRecuperavel("fabricacao", dados, lerFabricacaoCusto);
    } catch (error) {
      return falha("rpc_falhou", error);
    }
  }
  const { data, error } = await supabase.rpc("registrar_fabricacao_multipla_custo", { ...dados, p_chave_idempotencia });
  if (error) return falha("rpc_falhou", error);
  return lerFabricacaoCusto(data);
}

/* ============================================================
 * CMV (0159)
 * ============================================================ */

export type ResultadoAlocacao = {
  status: "alocado" | "ja_alocado";
  alocacaoId: string;
};

/**
 * Liga a reserva (modelo 0088, sem lote) ao lote fabricado. E rastreabilidade,
 * NAO movimenta estoque: a baixa fisica continua em `reservar_estoque_atomica`.
 */
export async function alocarReservaLote(
  reservaId: string,
  loteId: string,
  quantidade: number,
  chaveIdempotencia?: string | null,
): Promise<ResultadoRpc<ResultadoAlocacao>> {
  const { data, error } = await supabase.rpc("alocar_reserva_lote", {
    p_reserva_id: reservaId,
    p_lote_id: loteId,
    p_quantidade: quantidade,
    p_chave_idempotencia: chaveIdempotencia ?? null,
  });
  if (error) return falha("rpc_falhou", error);
  const valor = objeto(data);
  const status = texto(valor?.["status"]);
  const alocacaoId = texto(valor?.["alocacao_id"]);
  if (!valor || !alocacaoId || (status !== "alocado" && status !== "ja_alocado")) {
    return falha(status ?? "resposta_invalida", data);
  }
  return { ok: true, valor: { status, alocacaoId } };
}

export type ResultadoCmv = {
  status: string;
  eventoId: string | null;
  custo: number | null;
  custoStatus: StatusCusto;
  perdaId: string | null;
};

export function lerResultadoCmv(dado: unknown): ResultadoRpc<ResultadoCmv> {
  const valor = objeto(dado);
  const status = texto(valor?.["status"]);
  if (!valor || !status) return falha("resposta_invalida", dado);
  return {
    ok: true,
    valor: {
      status,
      eventoId: texto(valor["evento_id"] ?? valor["cmv_evento_id"]),
      custo: numero(valor["custo"]),
      custoStatus: lerStatusCusto(valor["cmv_status"] ?? valor["custo_status"]),
      perdaId: texto(valor["perda_id"]),
    },
  };
}

/**
 * Reconhece o CMV do pedido na efetivacao da venda (entrega/retirada), pelo
 * custo historico dos lotes alocados. Pedido nao efetivado devolve
 * `venda_nao_efetivada`; um pedido nunca gera CMV duas vezes.
 */
export async function reconhecerCmvPedido(
  pedidoId: string,
  chave: string,
  motivo?: string | null,
): Promise<ResultadoRpc<ResultadoCmv>> {
  const { data, error } = await supabase.rpc("reconhecer_cmv_pedido", {
    p_pedido_id: pedidoId,
    p_chave: chave,
    p_motivo: motivo ?? null,
  });
  if (error) return falha("rpc_falhou", error);
  return lerResultadoCmv(data);
}

/**
 * Cancela o CMV por evento novo (`corrige`), nunca por UPDATE/DELETE.
 * A perda e registrada separadamente do CMV e so quando ha autorizacao.
 */
export async function cancelarCmvPedido(
  pedidoId: string,
  chave: string,
  motivo: string,
  reclassificarPerda = true,
): Promise<ResultadoRpc<ResultadoCmv>> {
  const { data, error } = await supabase.rpc("cancelar_cmv_pedido", {
    p_pedido_id: pedidoId,
    p_chave: chave,
    p_motivo: motivo,
    p_autorizado: true,
    p_reclassificar_perda: reclassificarPerda,
  });
  if (error) return falha("rpc_falhou", error);
  return lerResultadoCmv(data);
}

export type ApuradoCmvPeriodo = {
  /** CMV confirmado do período; `null` quando o apurado não é confiável. */
  cmv: number | null;
  /** Soma dos eventos de CMV do período, mesmo quando o status não é `confirmado`. */
  cmvParcial: number;
  perdas: number;
  receita: number;
  status: StatusCusto;
  pedidos: number;
  pedidosTesteExcluidos: string[];
};

export function lerApuradoCmv(dado: unknown): ResultadoRpc<ApuradoCmvPeriodo> {
  const valor = objeto(dado);
  if (!valor) return falha("resposta_invalida", dado);
  const excluidos = Array.isArray(valor["excluidos_teste"])
    ? valor["excluidos_teste"].filter((id): id is string => typeof id === "string")
    : [];
  return {
    ok: true,
    valor: {
      cmv: numero(valor["cmv"]),
      cmvParcial: numero(valor["cmv_parcial"]) ?? 0,
      perdas: numero(valor["perdas"]) ?? 0,
      receita: numero(valor["receita"]) ?? 0,
      status: lerStatusCusto(valor["cmv_status"] ?? valor["status"]),
      pedidos: numero(valor["pedidos"]) ?? 0,
      pedidosTesteExcluidos: excluidos,
    },
  };
}

/**
 * Indicador de CMV do periodo para o Financeiro. Pedidos marcados como teste
 * ficam fora. `status` diferente de `confirmado` impede declarar lucro final.
 */
export async function apurarCmvPeriodo(
  inicio: string,
  fim: string,
): Promise<ResultadoRpc<ApuradoCmvPeriodo>> {
  const { data, error } = await supabase.rpc("cmv_apurado_periodo", {
    p_inicio: inicio,
    p_fim: fim,
  });
  if (error) return falha("rpc_falhou", error);
  return lerApuradoCmv(data);
}
