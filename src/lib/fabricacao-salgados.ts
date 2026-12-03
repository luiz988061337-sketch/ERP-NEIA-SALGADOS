import { supabaseLoose as supabase } from "@/lib/supabase-loose";

/**
 * E02.8.D — integração: fachada canônica do lançamento múltiplo de fabricação.
 *
 * O RPC `registrar_fabricacao_multipla` ainda não existe nos tipos gerados do
 * Supabase (o contrato da 0148 foi produzido localmente e só entra no client via
 * geração futura). Este módulo é a fonte única de entrada do cliente para a
 * fabricação múltipla, consumida pelo Admin e por qualquer integração futura
 * (produção, reservas e cardápio) sem duplicar chamadas ou contratos.
 *
 * Nenhuma regra de negócio vive aqui: permissão, idempotência, transação e
 * lotes são responsabilidade exclusiva da RPC (minuta `0148`).
 */

/** Resposta canônica de RPC do ERP (Pdv0144 e E02.8 compartilham o contrato). */
export type RespostaRpcE02 = { data: unknown; error: unknown };

/** Cliente estrutural mínimo para o RPC de fabricação múltipla. */
export type ClienteRpcE02 = {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<RespostaRpcE02>;
};

export type ItemFabricacao = { sabor: string; quantidade: number };

export type EntradaFabricacao = {
  /** Lista de sabores com quantidade individual (cada sabor vira um lote). */
  lancamento: readonly ItemFabricacao[];
  /** Data da fabricação (ISO `yyyy-mm-dd`). */
  fabricacao: string;
  /** Data de validade (ISO `yyyy-mm-dd`). */
  validade: string;
  /** Base do código do lote (1..80); cada sabor recebe `<base>-<sabor>`. */
  codigoBase: string;
  chaveIdempotencia: string;
  fingerprint: string;
  observacao?: string | null;
};

/**
 * Confirmação única do operador: transação, idempotência e lotes separados
 * ficam a cargo da RPC. O Admin gera chave/fingerprint por confirmação (anti-
 * duplicidade) e esta fachada apenas repassa o contrato.
 */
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
