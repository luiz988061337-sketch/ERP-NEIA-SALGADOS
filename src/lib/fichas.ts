/**
 * E02.12.4 — regras puras de ficha técnica.
 *
 * O banco continua sendo a fonte canônica. Este módulo apenas interpreta a
 * ficha já carregada para o app: não cria ficha, não inventa ingrediente,
 * quantidade, rendimento nem custo. O schema 0075 usa `custo_medio` com
 * default 0; para insumos, 0 significa "custo não informado" e nunca deve ser
 * apresentado como custo real.
 *
 * Sem banco/React: testável em scripts/fichas-tecnicas-e02-12-4.test.mjs.
 */

import { converterUnidade, custoInformado } from "./insumos";

export type InsumoDaFicha = {
  custo_medio?: number | string | null;
  unidade_base?: string | null;
};

export type ItemFichaTecnica = {
  quantidade: number | string;
  unidade: string;
  insumos?: InsumoDaFicha | null;
};

export type FichaTecnica = {
  rendimento?: number | string | null;
  perda_pct?: number | string | null;
  por_cento?: boolean | null;
  ficha_itens?: ItemFichaTecnica[] | null;
};

export type SituacaoFicha =
  | "sem_ficha"
  | "sem_ingredientes"
  | "unidade_incompativel"
  | "custo_incompleto"
  | "rendimento_a_confirmar"
  | "completa";

export type ItemFichaResumo = {
  /** Quantidade convertida para a unidade base do insumo, por unidade do produto. */
  quantidadeBase: number | null;
  /** Mesma quantidade com a perda aplicada. */
  quantidadeComPerda: number | null;
  /** Custo por unidade base; null quando o insumo não tem custo informado. */
  custoUnitario: number | null;
  /** Custo do item (base + perda); null quando o custo é desconhecido. */
  custo: number | null;
  semCusto: boolean;
  unidadeIncompativel: boolean;
};

export type ResumoFicha = {
  temFicha: boolean;
  temIngredientes: boolean;
  itens: ItemFichaResumo[];
  custoInsumosBase: number;
  custoPerdas: number;
  /** Soma apenas dos itens com custo conhecido; pode ser parcial. */
  custoInsumos: number;
  itensSemCusto: number;
  itensSemConversao: number;
  custoConhecido: boolean;
  rendimento: number;
  /** `true` quando rendimento é exatamente 1 (padrão do sistema, não confirmado). */
  rendimentoPadrao: boolean;
  situacao: SituacaoFicha;
  pendencias: string[];
};

function numero(valor: unknown, padrao = 0): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : padrao;
}

/** Calcula um item isolado. Nunca inventa custo: ausente/0 vira `null`. */
export function calcularItemFicha(
  item: ItemFichaTecnica,
  ficha?: FichaTecnica | null,
): ItemFichaResumo {
  const quantidade = numero(item.quantidade);
  const unidadeBase = item.insumos?.unidade_base ?? item.unidade;
  const base = converterUnidade(quantidade, item.unidade, unidadeBase);
  const perdaPct = numero(ficha?.perda_pct);
  const porCento = Boolean(ficha?.por_cento);

  if (base == null) {
    return {
      quantidadeBase: null,
      quantidadeComPerda: null,
      custoUnitario: null,
      custo: null,
      semCusto: true,
      unidadeIncompativel: true,
    };
  }

  const quantidadeBase = porCento ? base / 100 : base;
  const quantidadeComPerda = quantidadeBase * (1 + perdaPct / 100);
  const custoUnitario = custoInformado(item.insumos?.custo_medio)
    ? numero(item.insumos?.custo_medio)
    : null;
  const custo = custoUnitario == null ? null : quantidadeComPerda * custoUnitario;

  return {
    quantidadeBase,
    quantidadeComPerda,
    custoUnitario,
    custo,
    semCusto: custoUnitario == null,
    unidadeIncompativel: false,
  };
}

/**
 * Resumo da ficha inteira. A situação é conservadora: qualquer ingrediente sem
 * custo ou unidade incompatível impede declarar o custo como conhecido; o
 * rendimento 1 é sinalizado como padrão a confirmar, nunca como confirmado.
 */
export function resumirFicha(ficha?: FichaTecnica | null): ResumoFicha {
  const temFicha = Boolean(ficha);
  const itensOrigem = Array.isArray(ficha?.ficha_itens) ? ficha.ficha_itens : [];
  const itens = itensOrigem.map((item) => calcularItemFicha(item, ficha));
  const temIngredientes = itens.length > 0;
  const itensSemCusto = itens.filter((item) => item.semCusto).length;
  const itensSemConversao = itens.filter((item) => item.unidadeIncompativel).length;

  let custoInsumosBase = 0;
  let custoPerdas = 0;
  for (const item of itens) {
    if (item.custoUnitario == null || item.quantidadeBase == null) continue;
    custoInsumosBase += item.quantidadeBase * item.custoUnitario;
    custoPerdas +=
      ((item.quantidadeComPerda ?? item.quantidadeBase) - item.quantidadeBase) * item.custoUnitario;
  }

  const rendimento = numero(ficha?.rendimento, 1) > 0 ? numero(ficha?.rendimento, 1) : 1;
  const rendimentoPadrao = temFicha && rendimento === 1;
  const custoConhecido = temIngredientes && itensSemCusto === 0 && itensSemConversao === 0;

  let situacao: SituacaoFicha;
  if (!temFicha) situacao = "sem_ficha";
  else if (!temIngredientes) situacao = "sem_ingredientes";
  else if (itensSemConversao > 0) situacao = "unidade_incompativel";
  else if (itensSemCusto > 0) situacao = "custo_incompleto";
  else if (rendimentoPadrao) situacao = "rendimento_a_confirmar";
  else situacao = "completa";

  const pendencias: string[] = [];
  if (!temFicha) pendencias.push("ficha técnica ausente");
  else if (!temIngredientes) pendencias.push("ficha sem ingredientes");
  if (itensSemConversao > 0) {
    pendencias.push(
      `${itensSemConversao} item(ns) com unidade incompatível com a unidade base do insumo`,
    );
  }
  if (itensSemCusto > 0) {
    pendencias.push(`${itensSemCusto} insumo(s) sem custo de aquisição informado`);
  }
  if (rendimentoPadrao && temIngredientes) {
    pendencias.push("rendimento padrão (1) a confirmar");
  }
  return {
    temFicha,
    temIngredientes,
    itens,
    custoInsumosBase,
    custoPerdas,
    custoInsumos: custoInsumosBase + custoPerdas,
    itensSemCusto,
    itensSemConversao,
    custoConhecido,
    rendimento,
    rendimentoPadrao,
    situacao,
    pendencias,
  };
}

/** Rótulo curto para a situação da ficha (apresentação). */
export function rotuloSituacaoFicha(situacao: SituacaoFicha): string {
  switch (situacao) {
    case "sem_ficha":
      return "ficha ausente";
    case "sem_ingredientes":
      return "ficha sem ingredientes";
    case "unidade_incompativel":
      return "unidade incompatível";
    case "custo_incompleto":
      return "custo de insumo não informado";
    case "rendimento_a_confirmar":
      return "rendimento 1 a confirmar";
    case "completa":
      return "ficha completa";
  }
}
