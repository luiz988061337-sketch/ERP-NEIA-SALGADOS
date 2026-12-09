/**
 * E02.12.4 (2/4) — receitas-base compartilhadas: regras puras de cálculo.
 *
 * IMPORTANTE: o banco atual (migration 0075) NÃO possui receitas-base nem
 * composição entre fichas. `fichas_tecnicas.produto_id` é UNIQUE e
 * `ficha_itens` só referencia `insumos`. Este módulo NÃO persiste nada, NÃO
 * cria cadastros e NÃO substitui o banco: ele apenas modela e testa o grafo de
 * receitas que será suportado quando a migration proposta for autorizada.
 *
 * Regras:
 * - nenhum ingrediente, quantidade, custo ou rendimento é inventado;
 * - medida caseira sem conversão confirmada (ex.: colher) não vira grama;
 * - rendimento desconhecido não gera custo unitário;
 * - rendimento "estimado" é sinalizado, nunca tratado como confirmado;
 * - perdas de cada receita são aplicadas uma única vez, no próprio nível;
 * - custo parcial (algum insumo sem custo) nunca é declarado conhecido;
 * - referências circulares e duplicidades são detectadas, não somadas.
 *
 * Sem banco/React: testável em scripts/receitas-base-e02-12-4.test.mjs.
 */

import { converterUnidade, custoInformado } from "./insumos";

export type StatusRendimento = "confirmado" | "estimado" | "desconhecido";

export type InsumoReceita = {
  tipo?: "insumo";
  insumoId: string;
  nome?: string;
  /** `null` = quantidade ainda não convertida (ex.: colheres). */
  quantidade: number | null;
  unidade: string;
  unidadeBase?: string | null;
  custoMedio?: number | string | null;
  /** Ex.: "10 colheres" — preservado apenas como pendência, sem converter. */
  medidaCaseira?: string | null;
};

export type ComponenteReceita = {
  tipo: "receita";
  receitaId: string;
  /** Quantidade consumida, na unidade de rendimento da sub-receita (ou informada). */
  quantidade: number;
  unidade?: string | null;
  nome?: string;
};

export type ItemReceita = InsumoReceita | ComponenteReceita;

export type ReceitaBase = {
  id: string;
  nome: string;
  /** Rendimento total da receita. `null` quando desconhecido. */
  rendimento: number | null;
  unidadeRendimento: string;
  statusRendimento: StatusRendimento;
  perdaPct?: number | null;
  itens: ItemReceita[];
};

export type CatalogoReceitas = Record<string, ReceitaBase> | ReadonlyArray<ReceitaBase>;

export type ErroReceita = {
  tipo: "referencia_circular" | "receita_ausente";
  caminho: string[];
};

export type ResumoItemReceita = {
  origem: "insumo" | "receita";
  referenciaId: string;
  nome: string;
  custo: number | null;
  custoParcial: number;
  semCusto: boolean;
  semMedida: boolean;
  unidadeIncompativel: boolean;
};

export type ResumoReceita = {
  receitaId: string;
  nome: string;
  rendimento: number | null;
  unidadeRendimento: string;
  statusRendimento: StatusRendimento;
  itens: ResumoItemReceita[];
  /** Soma apenas dos itens com custo conhecido (pode ser parcial). */
  custoItens: number;
  custoPerdas: number;
  /** Custo total conhecido dos itens + perdas do próprio nível. */
  custoTotal: number;
  custoConhecido: boolean;
  /** `null` se não há rendimento válido/confirmado ou o custo é parcial. */
  custoPorUnidade: number | null;
  /** Custo dividido pelo rendimento, mesmo quando parcial ou estimado. */
  custoParcialPorUnidade: number | null;
  pendencias: string[];
  duplicidades: string[];
  erro?: ErroReceita;
};

export type ApropriacaoReceita = {
  receitaId: string;
  proporcao: number | null;
  custo: number | null;
  custoParcial: number | null;
  custoConhecido: boolean;
  pendencias: string[];
  erro?: ErroReceita;
};

export type ConsumoReceita = {
  receitaId: string;
  quantidade: number;
  unidade?: string | null;
  /**
   * Identidade da utilização (ex.: receita aplicada a um produto específico).
   * Sem ele, a identidade da receita é a chave — comportamento anterior.
   * Com ele, a mesma receita pode ser consumida em utilizações distintas.
   */
  usoId?: string | null;
};

export type ResumoProduto = {
  custo: number | null;
  custoParcial: number;
  custoConhecido: boolean;
  custo50: number | null;
  custo100: number | null;
  componentes: ApropriacaoReceita[];
  duplicidades: string[];
  pendencias: string[];
};

function numero(valor: unknown, padrao = 0): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : padrao;
}

function mapa(catalogo: CatalogoReceitas): Map<string, ReceitaBase> {
  const lista = Array.isArray(catalogo) ? [...catalogo] : Object.values(catalogo);
  return new Map(lista.map((receita) => [receita.id, receita]));
}

function chaveItem(item: ItemReceita): string {
  return item.tipo === "receita" ? `receita:${item.receitaId}` : `insumo:${item.insumoId}`;
}

function rendimentoValido(receita: ReceitaBase): boolean {
  return rendimentoValidoValores(receita.statusRendimento, receita.rendimento);
}

function rendimentoValidoValores(
  status: StatusRendimento,
  rendimento: number | null | undefined,
): boolean {
  return (
    status !== "desconhecido" &&
    rendimento != null &&
    Number.isFinite(Number(rendimento)) &&
    Number(rendimento) > 0
  );
}

/** Calcula uma receita e suas sub-receitas, sem persistir nada. */
export function calcularReceita(
  receitaId: string,
  catalogo: CatalogoReceitas,
  visitados: ReadonlySet<string> = new Set<string>(),
): ResumoReceita {
  const receitas = mapa(catalogo);
  const receita = receitas.get(receitaId);

  if (!receita) {
    return {
      receitaId,
      nome: receitaId,
      rendimento: null,
      unidadeRendimento: "un",
      statusRendimento: "desconhecido",
      itens: [],
      custoItens: 0,
      custoPerdas: 0,
      custoTotal: 0,
      custoConhecido: false,
      custoPorUnidade: null,
      custoParcialPorUnidade: null,
      pendencias: ["receita-base ausente no catálogo"],
      duplicidades: [],
      erro: { tipo: "receita_ausente", caminho: [receitaId] },
    };
  }

  if (visitados.has(receitaId)) {
    return {
      receitaId,
      nome: receita.nome,
      rendimento: receita.rendimento ?? null,
      unidadeRendimento: receita.unidadeRendimento,
      statusRendimento: receita.statusRendimento,
      itens: [],
      custoItens: 0,
      custoPerdas: 0,
      custoTotal: 0,
      custoConhecido: false,
      custoPorUnidade: null,
      custoParcialPorUnidade: null,
      pendencias: ["referência circular entre receitas"],
      duplicidades: [],
      erro: { tipo: "referencia_circular", caminho: [...visitados, receitaId] },
    };
  }

  const caminho = new Set(visitados);
  caminho.add(receitaId);

  const itens: ResumoItemReceita[] = [];
  const pendencias: string[] = [];
  const duplicidades: string[] = [];
  const vistos = new Set<string>();
  let custoItens = 0;
  let algumErro: ErroReceita | undefined;
  let algumSemCusto = false;
  let algumSemMedida = false;
  let algumaIncompatibilidade = false;
  let algumaSubDesconhecida = false;

  for (const item of receita.itens) {
    const chave = chaveItem(item);
    if (vistos.has(chave)) {
      duplicidades.push(`${receita.nome}: ${chave} declarado mais de uma vez (ignorado)`);
      continue;
    }
    vistos.add(chave);

    if (item.tipo === "receita") {
      const sub = calcularReceita(item.receitaId, catalogo, caminho);
      if (sub.erro?.tipo === "referencia_circular") {
        algumErro = sub.erro;
        pendencias.push(`referência circular: ${sub.erro.caminho.join(" → ")}`);
        itens.push({
          origem: "receita",
          referenciaId: item.receitaId,
          nome: item.nome ?? sub.nome,
          custo: null,
          custoParcial: 0,
          semCusto: true,
          semMedida: false,
          unidadeIncompativel: false,
        });
        algumSemCusto = true;
        continue;
      }
      if (sub.erro?.tipo === "receita_ausente") {
        pendencias.push(`sub-receita ausente: ${item.receitaId}`);
      }

      const unidadeConsumo = item.unidade ?? sub.unidadeRendimento;
      let consumoBase: number | null = item.quantidade;
      if (sub.rendimento != null && unidadeConsumo !== sub.unidadeRendimento) {
        consumoBase = converterUnidade(item.quantidade, unidadeConsumo, sub.unidadeRendimento);
      }
      const rendimentoOk = rendimentoValidoValores(sub.statusRendimento, sub.rendimento);

      if (consumoBase == null) {
        algumaIncompatibilidade = true;
        pendencias.push(
          `${sub.nome}: unidade ${unidadeConsumo} incompatível com ${sub.unidadeRendimento}`,
        );
        itens.push({
          origem: "receita",
          referenciaId: item.receitaId,
          nome: item.nome ?? sub.nome,
          custo: null,
          custoParcial: 0,
          semCusto: true,
          semMedida: false,
          unidadeIncompativel: true,
        });
        algumSemCusto = true;
        continue;
      }

      if (!rendimentoOk) {
        algumaSubDesconhecida = true;
        pendencias.push(`${sub.nome}: rendimento não confirmado/informado — apropriação bloqueada`);
        itens.push({
          origem: "receita",
          referenciaId: item.receitaId,
          nome: item.nome ?? sub.nome,
          custo: null,
          custoParcial: 0,
          semCusto: true,
          semMedida: false,
          unidadeIncompativel: false,
        });
        algumSemCusto = true;
        continue;
      }

      const proporcao = consumoBase / Number(sub.rendimento);
      const custoParcial = sub.custoTotal * proporcao;
      const custo = sub.custoConhecido ? custoParcial : null;
      if (!sub.custoConhecido) algumSemCusto = true;
      if (custo != null) custoItens += custo;

      itens.push({
        origem: "receita",
        referenciaId: item.receitaId,
        nome: item.nome ?? sub.nome,
        custo,
        custoParcial,
        semCusto: !sub.custoConhecido,
        semMedida: false,
        unidadeIncompativel: false,
      });
      continue;
    }

    const nome = item.nome ?? item.insumoId;
    if (item.quantidade == null) {
      algumSemMedida = true;
      pendencias.push(
        `${nome}: ${item.medidaCaseira ?? "medida caseira"} sem conversão confirmada — não convertida`,
      );
      itens.push({
        origem: "insumo",
        referenciaId: item.insumoId,
        nome,
        custo: null,
        custoParcial: 0,
        semCusto: true,
        semMedida: true,
        unidadeIncompativel: false,
      });
      algumSemCusto = true;
      continue;
    }

    const base = converterUnidade(
      numero(item.quantidade),
      item.unidade,
      item.unidadeBase ?? item.unidade,
    );
    if (base == null) {
      algumaIncompatibilidade = true;
      pendencias.push(
        `${nome}: unidade ${item.unidade} incompatível com ${item.unidadeBase ?? item.unidade}`,
      );
      itens.push({
        origem: "insumo",
        referenciaId: item.insumoId,
        nome,
        custo: null,
        custoParcial: 0,
        semCusto: true,
        semMedida: false,
        unidadeIncompativel: true,
      });
      algumSemCusto = true;
      continue;
    }

    const custoUnitario = custoInformado(item.custoMedio) ? numero(item.custoMedio) : null;
    if (custoUnitario == null) {
      algumSemCusto = true;
      pendencias.push(`${nome}: custo de aquisição não informado`);
      itens.push({
        origem: "insumo",
        referenciaId: item.insumoId,
        nome,
        custo: null,
        custoParcial: 0,
        semCusto: true,
        semMedida: false,
        unidadeIncompativel: false,
      });
      continue;
    }

    const custo = base * custoUnitario;
    custoItens += custo;
    itens.push({
      origem: "insumo",
      referenciaId: item.insumoId,
      nome,
      custo,
      custoParcial: custo,
      semCusto: false,
      semMedida: false,
      unidadeIncompativel: false,
    });
  }

  const perdaPct = numero(receita.perdaPct);
  const custoPerdas = custoItens * (perdaPct / 100);
  const custoTotal = custoItens + custoPerdas;
  const semItens = receita.itens.length === 0;
  const custoConhecido =
    !semItens &&
    !algumSemCusto &&
    !algumSemMedida &&
    !algumaIncompatibilidade &&
    !algumaSubDesconhecida &&
    !algumErro;

  if (semItens) pendencias.push(`${receita.nome}: receita sem itens`);
  if (receita.statusRendimento === "desconhecido" || receita.rendimento == null) {
    pendencias.push(`${receita.nome}: rendimento desconhecido — sem custo unitário`);
  } else if (receita.statusRendimento === "estimado") {
    pendencias.push(`${receita.nome}: rendimento estimado (não confirmado)`);
  }

  const rendimentoOk = rendimentoValido(receita);
  const custoParcialPorUnidade = rendimentoOk ? custoTotal / Number(receita.rendimento) : null;
  const custoPorUnidade =
    custoConhecido && rendimentoOk ? custoTotal / Number(receita.rendimento) : null;

  return {
    receitaId,
    nome: receita.nome,
    rendimento: receita.rendimento ?? null,
    unidadeRendimento: receita.unidadeRendimento,
    statusRendimento: receita.statusRendimento,
    itens,
    custoItens,
    custoPerdas,
    custoTotal,
    custoConhecido,
    custoPorUnidade,
    custoParcialPorUnidade,
    pendencias,
    duplicidades,
    ...(algumErro ? { erro: algumErro } : {}),
  };
}

/** Apropria a fração consumida de uma receita (ex.: 1/1600 da massa). */
export function apropriarReceita(
  receitaId: string,
  quantidadeConsumida: number,
  unidadeConsumida: string | null | undefined,
  catalogo: CatalogoReceitas,
): ApropriacaoReceita {
  const resumo = calcularReceita(receitaId, catalogo);
  const pendencias = [...resumo.pendencias];
  if (resumo.erro) {
    return {
      receitaId,
      proporcao: null,
      custo: null,
      custoParcial: null,
      custoConhecido: false,
      pendencias,
      erro: resumo.erro,
    };
  }

  const unidade = unidadeConsumida ?? resumo.unidadeRendimento;
  let consumo = quantidadeConsumida;
  if (unidade !== resumo.unidadeRendimento) {
    const convertido = converterUnidade(quantidadeConsumida, unidade, resumo.unidadeRendimento);
    if (convertido == null) {
      pendencias.push(`unidade ${unidade} incompatível com ${resumo.unidadeRendimento} da receita`);
      return {
        receitaId,
        proporcao: null,
        custo: null,
        custoParcial: null,
        custoConhecido: false,
        pendencias,
      };
    }
    consumo = convertido;
  }

  if (!(Number(resumo.rendimento) > 0)) {
    pendencias.push("rendimento da receita desconhecido — apropriação bloqueada");
    return {
      receitaId,
      proporcao: null,
      custo: null,
      custoParcial: null,
      custoConhecido: false,
      pendencias,
    };
  }

  const proporcao = consumo / Number(resumo.rendimento);
  const custoParcial = resumo.custoTotal * proporcao;
  return {
    receitaId,
    proporcao,
    custo: resumo.custoConhecido ? custoParcial : null,
    custoParcial,
    custoConhecido: resumo.custoConhecido,
    pendencias,
  };
}

/**
 * Custo de um produto que usa uma ou mais receitas-base. Entradas repetidas da
 * mesma receita na MESMA utilização são duplicidade e contadas uma única vez;
 * `usoId` distinto preserva utilizações legítimas diferentes.
 */
export function calcularProduto(
  consumos: ReadonlyArray<ConsumoReceita>,
  catalogo: CatalogoReceitas,
): ResumoProduto {
  const componentes: ApropriacaoReceita[] = [];
  const duplicidades: string[] = [];
  const pendencias: string[] = [];
  const vistos = new Set<string>();

  for (const consumo of consumos) {
    // Duplicidade só quando a MESMA utilização repete a receita. `usoId`
    // distinto representa aplicação legítima diferente (ex.: outro produto).
    const chave = `${consumo.receitaId}:${consumo.usoId ?? "unico"}`;
    if (vistos.has(chave)) {
      duplicidades.push(
        `receita ${consumo.receitaId} declarada mais de uma vez na mesma utilização (ignorada)`,
      );
      continue;
    }
    vistos.add(chave);
    const apropriacao = apropriarReceita(
      consumo.receitaId,
      consumo.quantidade,
      consumo.unidade,
      catalogo,
    );
    componentes.push(apropriacao);
    for (const pendencia of apropriacao.pendencias) {
      if (!pendencias.includes(pendencia)) pendencias.push(pendencia);
    }
  }

  const custoParcial = componentes.reduce((soma, item) => soma + (item.custoParcial ?? 0), 0);
  const custoConhecido =
    componentes.length > 0 &&
    duplicidades.length === 0 &&
    componentes.every((item) => item.custoConhecido && item.custo != null);
  const custo = custoConhecido
    ? componentes.reduce((soma, item) => soma + (item.custo ?? 0), 0)
    : null;

  return {
    custo,
    custoParcial,
    custoConhecido,
    custo50: custo == null ? null : custo * 50,
    custo100: custo == null ? null : custo * 100,
    componentes,
    duplicidades,
    pendencias,
  };
}

/**
 * Receitas afetadas (direta ou indiretamente) por um insumo. Usado para saber
 * quais fichas precisam ser reavaliadas quando o custo do insumo muda.
 */
export function receitasAfetadasPorInsumo(insumoId: string, catalogo: CatalogoReceitas): string[] {
  const receitas = [...mapa(catalogo).values()];
  const afetadas = new Set<string>();
  let mudou = true;

  while (mudou) {
    mudou = false;
    for (const receita of receitas) {
      if (afetadas.has(receita.id)) continue;
      const usaInsumo = receita.itens.some(
        (item) =>
          (item.tipo === "insumo" || item.tipo == null) &&
          (item as InsumoReceita).insumoId === insumoId,
      );
      const usaReceitaAfetada = receita.itens.some(
        (item) => item.tipo === "receita" && afetadas.has((item as ComponenteReceita).receitaId),
      );
      if (usaInsumo || usaReceitaAfetada) {
        afetadas.add(receita.id);
        mudou = true;
      }
    }
  }

  return [...afetadas].sort();
}
