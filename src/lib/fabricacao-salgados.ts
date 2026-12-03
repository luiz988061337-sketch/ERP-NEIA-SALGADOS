import { supabaseLoose as supabase } from "@/lib/supabase-loose";

/**
 * E02.8.C/D — fachada canônica do lançamento múltiplo de fabricação.
 *
 * Permissão, identidade canônica, idempotência, transação e lotes são
 * responsabilidades das RPCs da minuta 0148. Esta fachada apenas repassa os
 * contratos e valida os dados antes de oferecer a confirmação na interface.
 */

export type RespostaRpcE02 = { data: unknown; error: unknown };

export type ItemFabricacao = {
  sabor: string;
  quantidade: number;
  sequencia?: number;
  /** Exceção individual; quando ausente, a RPC usa a validade padrão. */
  validade?: string | undefined;
};

export type EntradaFabricacao = {
  lancamento: readonly ItemFabricacao[];
  fabricacao: string;
  validade: string;
  codigoBase: string;
  chaveIdempotencia: string;
  fingerprint: string;
  observacao?: string | null;
};

export type ContratoFabricacao = {
  status: "ok";
  versao: number;
  recursos: {
    validade_individual: boolean;
    codigo_automatico: boolean;
    lotes_individualizados: boolean;
    lotes_repetidos: boolean;
  };
  sabores: { chave: string; produto_id: string | null }[];
};

/** Consulta real do contrato instalado; a ausência da RPC bloqueia a gravação. */
export async function consultarContratoFabricacaoMultipla(): Promise<RespostaRpcE02> {
  const { data, error } = await supabase.rpc("consultar_contrato_fabricacao_multipla", {});
  return { data, error };
}

export function lerContratoFabricacao(dado: unknown): ContratoFabricacao | null {
  if (!dado || typeof dado !== "object") return null;
  const valor = dado as Record<string, unknown>;
  const recursos = valor["recursos"];
  if (
    valor["status"] !== "ok" ||
    valor["versao"] !== 2 ||
    !recursos ||
    typeof recursos !== "object" ||
    !Array.isArray(valor["sabores"])
  )
    return null;
  const flags = recursos as Record<string, unknown>;
  if (
    flags["validade_individual"] !== true ||
    flags["codigo_automatico"] !== true ||
    flags["lotes_individualizados"] !== true
  )
    return null;
  const sabores = valor["sabores"].flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const sabor = item as Record<string, unknown>;
    return typeof sabor["chave"] === "string" &&
      (typeof sabor["produto_id"] === "string" || sabor["produto_id"] === null)
      ? [{ chave: sabor["chave"], produto_id: sabor["produto_id"] }]
      : [];
  });
  return {
    status: "ok",
    versao: 2,
    recursos: {
      validade_individual: true,
      codigo_automatico: true,
      lotes_individualizados: true,
      lotes_repetidos: flags["lotes_repetidos"] === true,
    },
    sabores,
  };
}

/** Base única por abertura/alteração; o sufixo canônico identifica o sabor. */
export function gerarBaseLoteFabricacao(fabricacao: string, id = globalThis.crypto.randomUUID()) {
  const data = /^\d{4}-\d{2}-\d{2}$/.test(fabricacao) ? fabricacao.replaceAll("-", "") : "SEM-DATA";
  return `FAB-${data}-${id.replaceAll("-", "").slice(0, 12).toUpperCase()}`;
}

export function codigoLoteFabricacao(base: string, sabor: string, sequencia = 1) {
  return `${base}-${sabor}${sequencia > 1 ? `-${sequencia}` : ""}`;
}

export function validarDadosFabricacao({
  lancamento,
  fabricacao,
  validade,
  codigoBase,
  hoje,
}: {
  lancamento: readonly ItemFabricacao[];
  fabricacao: string;
  validade: string;
  codigoBase: string;
  hoje: string;
}) {
  const dataValida = (valor: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
    const data = new Date(`${valor}T00:00:00Z`);
    return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
  };
  if (!dataValida(fabricacao) || fabricacao > hoje)
    return "Informe uma data de fabricação válida que não esteja no futuro.";
  if (!dataValida(validade) || validade < (fabricacao > hoje ? fabricacao : hoje))
    return "A validade padrão deve ser igual ou posterior à fabricação e à data atual.";
  if (!codigoBase || codigoBase.length > 48)
    return "A base automática dos códigos de lote é inválida.";
  if (!lancamento.length || lancamento.length > 64) return "Informe entre 1 e 64 lotes.";
  let total = 0;
  const codigos = new Set<string>();
  for (const item of lancamento) {
    const sequencia = item.sequencia ?? 1;
    const codigo = codigoLoteFabricacao(codigoBase, item.sabor, sequencia);
    if (
      !item.sabor ||
      !Number.isInteger(sequencia) ||
      sequencia < 1 ||
      sequencia > 64 ||
      codigos.has(codigo)
    )
      return "Há lote inválido ou duplicado no lançamento.";
    codigos.add(codigo);
    if (!Number.isSafeInteger(item.quantidade) || item.quantidade < 1)
      return "As quantidades preenchidas devem ser números inteiros maiores que zero.";
    if (item.quantidade > 2147483647 || total + item.quantidade > 2147483647)
      return "O lançamento excede o limite operacional de quantidade.";
    total += item.quantidade;
    const validadeLote = item.validade || validade;
    if (!dataValida(validadeLote) || validadeLote < (fabricacao > hoje ? fabricacao : hoje))
      return "Toda validade individual deve ser igual ou posterior à fabricação e à data atual.";
    if (codigo.length > 80) return "Um dos códigos automáticos excede 80 caracteres.";
  }
  return null;
}

/** Confirmação única: transação, idempotência e lotes separados ficam na RPC. */
export async function registrarFabricacaoMultipla(
  entrada: EntradaFabricacao,
): Promise<RespostaRpcE02> {
  const { data, error } = await supabase.rpc("registrar_fabricacao_multipla", {
    p_lancamento: entrada.lancamento,
    p_fabricacao: entrada.fabricacao,
    p_validade: entrada.validade,
    p_codigo_base: entrada.codigoBase,
    p_chave_idempotencia: entrada.chaveIdempotencia,
    p_fingerprint: entrada.fingerprint,
    p_observacao: entrada.observacao ?? null,
  });
  return { data, error };
}
