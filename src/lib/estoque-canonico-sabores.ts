import { supabase } from "@/integrations/supabase/client";

export type SaldoCanonicoProduto = {
  /** null = estoque físico nunca cadastrado; zero = cadastrado e zerado. */
  fisico: number | null;
  reservado: number;
  disponivel: number | null;
  comercialDisponivel: boolean;
};

type LinhaConsulta = {
  id: string;
  disponivel?: boolean | null;
  lotes: { restante: number; status: string }[] | null;
  movimentos: { id: string }[] | null;
  reservas_estoque:
    | {
        quantidade: number;
        status: string;
        reserva_consumos: { quantidade: number }[] | null;
      }[]
    | null;
};

/** Mesma regra do Estoque de Salgados: físico de lotes − toda reserva pendente. */
export function saldoCanonicoDaLinha(produto: LinhaConsulta): SaldoCanonicoProduto {
  const lotes = produto.lotes ?? [];
  const reservas = (produto.reservas_estoque ?? []).filter((reserva) => reserva.status === "ativa");
  const reservado = reservas.reduce((total, reserva) => {
    const consumido = (reserva.reserva_consumos ?? []).reduce(
      (soma, consumo) => soma + consumo.quantidade,
      0,
    );
    return total + Math.max(0, reserva.quantidade - consumido);
  }, 0);
  const cadastrado = lotes.length > 0 || (produto.movimentos?.length ?? 0) > 0 || reservado > 0;
  const fisico = lotes
    .filter((lote) => lote.status === "ativo" && lote.restante > 0)
    .reduce((total, lote) => total + lote.restante, 0);
  return {
    fisico: cadastrado ? fisico : null,
    reservado: cadastrado ? reservado : 0,
    disponivel: cadastrado ? fisico - reservado : null,
    comercialDisponivel: produto.disponivel !== false,
  };
}

/** Consulta somente leitura; não existe fallback para produtos.estoque. */
export async function consultarSaldosCanonicosProdutos(
  produtoIds: readonly string[],
  signal?: AbortSignal,
): Promise<Record<string, SaldoCanonicoProduto>> {
  if (!produtoIds.length) return {};
  let consulta = supabase
    .from("produtos")
    .select(
      `
      id,
      disponivel,
      lotes(restante, status),
      movimentos:estoque_movimentacoes(id),
      reservas_estoque(quantidade, status, reserva_consumos(quantidade))
    `,
    )
    .in("id", [...produtoIds])
    .limit(1, { referencedTable: "movimentos" });
  if (signal) consulta = consulta.abortSignal(signal);
  const { data, error } = await consulta;
  if (error) throw error;
  return Object.fromEntries(
    ((data ?? []) as unknown as LinhaConsulta[]).map((produto) => [
      produto.id,
      saldoCanonicoDaLinha(produto),
    ]),
  );
}
