// E02.10.5 - exclusão dos registros de teste nos indicadores de negócio.
//
// A tabela `registros_teste` não é legível pelo cliente (RLS sem políticas e
// privilégios revogados). A RPC `pedidos_teste_ids()` devolve apenas os IDs
// marcados como teste. Este módulo concentra a leitura e o filtro para que
// todos os indicadores de negócio usem a mesma regra, sem tocar no ledger
// financeiro nem no extrato de caixa.
import { useQuery } from "@tanstack/react-query";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";

const TTL_MS = 60_000;
const CHAVE_QUERY = ["pedidos-teste-ids"] as const;

let cache: { ids: Set<string>; expiraEm: number } | null = null;

export async function carregarPedidosTeste(): Promise<Set<string>> {
  if (cache && cache.expiraEm > Date.now()) return cache.ids;
  const { data, error } = await supabase.rpc("pedidos_teste_ids");
  // Falha aberta: se a função ainda não existir no ambiente, os indicadores
  // continuam operando com os dados disponíveis. Após a janela de publicação
  // a função existe e o filtro passa a valer.
  if (error) return new Set<string>();
  const ids = Array.isArray(data) ? data.map((id) => String(id)) : [];
  const conjunto = new Set(ids);
  cache = { ids: conjunto, expiraEm: Date.now() + TTL_MS };
  return conjunto;
}

export function usePedidosTeste() {
  return useQuery({
    queryKey: CHAVE_QUERY,
    queryFn: carregarPedidosTeste,
    staleTime: TTL_MS,
  });
}

export function semRegistrosTeste<T>(
  linhas: readonly T[],
  obterId: (linha: T) => string | null | undefined,
  idsTeste: ReadonlySet<string> | null | undefined,
): T[] {
  if (!idsTeste || idsTeste.size === 0) return [...linhas];
  return linhas.filter((linha) => {
    const id = obterId(linha);
    return !id || !idsTeste.has(id);
  });
}

export function pedidoDeTeste(
  id: string | null | undefined,
  idsTeste: ReadonlySet<string> | null | undefined,
): boolean {
  return Boolean(id && idsTeste && idsTeste.has(id));
}
