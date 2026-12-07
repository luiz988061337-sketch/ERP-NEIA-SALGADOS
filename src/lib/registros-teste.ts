import { useMemo } from "react";
import {
  useQuery,
  type QueryFunctionContext,
  type QueryKey,
} from "@tanstack/react-query";
import { useSession } from "@/lib/session";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

async function consultarIdsTeste(signal: AbortSignal): Promise<string[]> {
  const { data, error } = await supabase.rpc("pedidos_teste_ids").abortSignal(signal);
  if (error) throw new Error(error.message);
  if (!Array.isArray(data) || !data.every((id) => typeof id === "string" && UUID.test(id))) {
    throw new Error("A classificação dos pedidos está indisponível.");
  }
  return data;
}

export function usePedidosTeste(ativo = true) {
  const { user } = useSession();
  const consulta = useQuery({
    queryKey: ["pedidos-teste-ids", user?.id],
    enabled: ativo && !!user,
    queryFn: ({ signal }) => consultarIdsTeste(signal),
    staleTime: 0,
    refetchInterval: 30_000,
    refetchOnReconnect: "always",
  });
  const ids = consulta.isSuccess ? consulta.data : undefined;
  const conjunto = useMemo(() => ids ? new Set(ids) : undefined, [ids]);
  return {
    ...consulta,
    data: conjunto,
    revisao: ids,
    usuarioId: user?.id,
  };
}

const SEM_TESTE = new Set<string>();

export function useConsultaIndicadores<T>({
  queryKey, enabled = true, refetchInterval, refetchIntervalInBackground, queryFn, filtrarTeste = true,
}: {
  queryKey: QueryKey;
  enabled?: boolean;
  refetchInterval?: number | false;
  refetchIntervalInBackground?: boolean;
  queryFn: (contexto: QueryFunctionContext, ids: ReadonlySet<string>) => Promise<T>;
  /**
   * `false` desliga a classificação de teste (prévia/demonstração sem sessão).
   * O modo real sempre filtra com a identificação canônica do banco.
   */
  filtrarTeste?: boolean;
}) {
  const filtro = usePedidosTeste(enabled && filtrarTeste);
  const consulta = useQuery<T>({
    queryKey: [
      ...queryKey,
      filtrarTeste ? filtro.usuarioId : null,
      filtrarTeste ? filtro.revisao : null,
    ],
    enabled: enabled && (!filtrarTeste || filtro.data !== undefined),
    refetchInterval: refetchInterval ?? false,
    refetchIntervalInBackground: refetchIntervalInBackground ?? false,
    queryFn: (contexto) => {
      if (!filtrarTeste) return queryFn(contexto, SEM_TESTE);
      if (!filtro.data) throw new Error("A classificação dos pedidos está indisponível.");
      return queryFn(contexto, filtro.data);
    },
  });
  if (!filtrarTeste) return consulta;
  return {
    ...consulta,
    data: filtro.data && consulta.isSuccess ? consulta.data : undefined,
    isError: filtro.isError || consulta.isError,
    isPending: !filtro.isError && (!filtro.data || consulta.isPending),
    refetch: () => filtro.isError ? filtro.refetch() : consulta.refetch(),
  };
}

export function semRegistrosTeste<T>(
  linhas: readonly T[],
  obterId: (linha: T) => string | null | undefined,
  idsTeste: ReadonlySet<string>,
): T[] {
  return linhas.filter((linha) => !pedidoDeTeste(obterId(linha), idsTeste));
}

export function pedidoDeTeste(
  id: string | null | undefined,
  idsTeste: ReadonlySet<string>,
): boolean {
  return id != null && idsTeste.has(id);
}
