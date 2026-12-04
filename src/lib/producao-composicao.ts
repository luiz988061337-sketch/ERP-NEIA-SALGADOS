/**
 * Conversão comercial → física na produção, sem inventar composição.
 *
 * Um item de combo/kit só entra no motor de produção quando existe composição
 * gravada em `pedido_item_componentes` e a soma fecha exatamente com a
 * quantidade física informada no item (tradição do checkout: 50, 100...) ou com
 * o número de combos vendidos × 50 (1 combo = 50 salgados). Caso contrário ele
 * é sinalizado como pendente e NÃO é contado como salgado físico — falha
 * fechada.
 *
 * A leitura é pura: nenhum dado é gravado e nenhuma regra financeira é tocada.
 */
import { somaComponentes, type ComponenteCombo } from "./combo-componentes";
import type { ItemProducao } from "./motor-producao";
import { PASSO_COMBO } from "./totals";

type ComponenteLinha = {
  produto_id?: string | null;
  produtoId?: string | null;
  quantidade?: number | null;
  tipo_comercial?: "salgado" | "bebida" | null;
  nome_snapshot?: string | null;
  produtos?: { nome?: string | null; categoria_id?: string | null } | null;
};

export type ItemComercialProducao = {
  id?: string | null;
  nome?: string | null;
  quantidade?: number | null;
  kit_chave?: string | null;
  kit_unidades_por_combo?: number | null;
  produtos?: { nome?: string | null; categoria_id?: string | null } | null;
  pedido_item_componentes?: readonly ComponenteLinha[] | null;
};

export type ItemSemComposicao = {
  nome: string;
  quantidade: number;
  motivo: string;
};

export type ComposicaoProducao = {
  itensFisicos: ItemProducao[];
  bebidasParaConferencia: { nome: string; quantidade: number }[];
  itensSemComposicao: ItemSemComposicao[];
  quantidadeComercial: number;
  quantidadeFisica: number;
};

function normalizar(texto: string | null | undefined) {
  return (texto ?? "").toLocaleLowerCase("pt-BR");
}

function pareceCombo(item: ItemComercialProducao, categoriaSlug: string | null) {
  const nome = normalizar(item.nome);
  const slug = normalizar(categoriaSlug);
  return (
    /\b(combo|kit)\b/.test(nome) ||
    slug.includes("combo") ||
    /multiplos|múltiplos/.test(nome) ||
    /combo_50/.test(slug)
  );
}

/**
 * Expande itens comerciais em itens físicos por sabor.
 * Itens avulsos continuam valendo sua própria quantidade; combos/kits exigem
 * composição gravada e consistente.
 */
export function expandirComposicaoProducao(
  itens: readonly ItemComercialProducao[] | null | undefined,
  slugPorCategoria: ReadonlyMap<string, string | null | undefined>,
): ComposicaoProducao {
  const itensFisicos: ItemProducao[] = [];
  const bebidasParaConferencia: ComposicaoProducao["bebidasParaConferencia"] = [];
  const itensSemComposicao: ItemSemComposicao[] = [];
  let quantidadeComercial = 0;

  for (const item of itens ?? []) {
    const nome = String(item.nome ?? "").trim();
    const quantidade = Math.max(0, Math.trunc(Number(item.quantidade ?? 0) || 0));
    quantidadeComercial += quantidade;
    const categoriaSlug = item.produtos?.categoria_id
      ? (slugPorCategoria.get(item.produtos.categoria_id) ?? null)
      : null;
    const linhas = item.pedido_item_componentes ?? [];
    const kit = !!item.kit_chave;

    if (linhas.length > 0) {
      const brutos = linhas.map((linha) => ({
        produtoId: String(linha.produto_id ?? linha.produtoId ?? "").trim(),
        quantidade: Math.trunc(Number(linha.quantidade ?? 0) || 0),
      }));
      const composicao: ComponenteCombo[] = brutos.map(({ produtoId, quantidade: qtd }) => ({
        produtoId,
        quantidade: qtd,
      }));
      const soma = somaComponentes(composicao);
      const fechaUnidades = quantidade > 0 && soma === quantidade;
      const fechaCombos = quantidade > 0 && soma === quantidade * PASSO_COMBO;
      const fechaKit = kit && Number.isSafeInteger(item.kit_unidades_por_combo) &&
        soma === quantidade * (item.kit_unidades_por_combo ?? 0) &&
        linhas.every((linha) => linha.tipo_comercial === "bebida" || linha.tipo_comercial === "salgado") &&
        linhas.some((linha) => linha.tipo_comercial === "bebida") &&
        linhas.some((linha) => linha.tipo_comercial === "salgado");
      const valida =
        composicao.length > 0 &&
        brutos.every((c) => !!c.produtoId && c.quantidade > 0) &&
        soma > 0 &&
        (kit ? fechaKit : soma % PASSO_COMBO === 0 && (fechaUnidades || fechaCombos));

      if (!valida) {
        itensSemComposicao.push({
          nome: nome || "Item sem nome",
          quantidade,
          motivo: "composição gravada inconsistente",
        });
        continue;
      }

      for (const linha of linhas) {
        const quantidadeComponente = Math.max(0, Math.trunc(Number(linha.quantidade ?? 0) || 0));
        if (quantidadeComponente <= 0) continue;
        const produtoId = String(linha.produto_id ?? linha.produtoId ?? "");
        const nomeComponente = linha.nome_snapshot || linha.produtos?.nome || `Componente ${produtoId.slice(0, 8)}`;
        if (kit && linha.tipo_comercial === "bebida") {
          bebidasParaConferencia.push({ nome: nomeComponente, quantidade: quantidadeComponente });
          continue;
        }
        const categoriaId = linha.produtos?.categoria_id;
        itensFisicos.push({
          nome: nomeComponente,
          quantidade: quantidadeComponente,
          categoriaSlug: categoriaId ? (slugPorCategoria.get(categoriaId) ?? null) : null,
        });
      }
      continue;
    }

    if (kit || pareceCombo(item, categoriaSlug)) {
      itensSemComposicao.push({
        nome: nome || "Item sem nome",
        quantidade,
        motivo: "composição operacional não cadastrada",
      });
      continue;
    }

    itensFisicos.push({ nome, quantidade, categoriaSlug });
  }

  return {
    itensFisicos,
    bebidasParaConferencia,
    itensSemComposicao,
    quantidadeComercial,
    quantidadeFisica: itensFisicos.reduce((total, item) => total + item.quantidade, 0),
  };
}
