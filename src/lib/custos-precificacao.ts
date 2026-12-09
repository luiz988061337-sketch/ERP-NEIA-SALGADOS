/**
 * E02.12.4 (3/4) — composição de custos e precificação: regras puras.
 *
 * Consolida a metodologia sobre os contratos existentes (fichas, insumos,
 * receitas-base e precificação). Não persiste nada, não grava preço e não
 * substitui o banco: devolve a composição e os indicadores para a UI/simulador.
 *
 * Princípios:
 * - custo ausente NUNCA vira zero confirmado;
 * - custo conhecido, estimado, parcial e desconhecido são distinguidos;
 * - perdas já embutidas na ficha/receita não são somadas de novo;
 * - taxa comercial não entra no custo, mas entra na margem;
 * - rateio fixo é aplicado uma única vez e separado do custo variável;
 * - congelado não recebe automaticamente fritura/forno/óleo;
 * - combo não tem custo físico independente dos componentes;
 * - margem (sobre preço) é diferente de markup (sobre custo);
 * - o cálculo nunca altera o preço comercial.
 *
 * Sem banco/React: testável em scripts/custos-precificacao-e02-12-4.test.mjs.
 */

import type { ResumoFicha } from "./fichas";
import {
  calcularProduto,
  type CatalogoReceitas,
  type ConsumoReceita,
  type ResumoProduto,
} from "./receitas-base";

export type Modalidade = "congelado" | "frito" | "assado" | "porcao_50" | "porcao_100" | "combo";

export type StatusCusto = "confirmado" | "estimado" | "parcial" | "desconhecido";

export type OrigemValor = StatusCusto | "nao_aplicavel";

export type GrupoCusto =
  | "insumo"
  | "componente"
  | "embalagem"
  | "mao_obra"
  | "oleo"
  | "energia"
  | "outros"
  | "rateio"
  | "taxa";

export type ClassificacaoCusto = "direto" | "indireto" | "fixo" | "variavel";

export type LinhaCusto = {
  chave: string;
  rotulo: string;
  valor: number;
  origem: OrigemValor;
  grupo: GrupoCusto;
  classificacao: ClassificacaoCusto;
  contaNoCustoTotal: boolean;
  contaNoCustoVariavel: boolean;
  detalhe?: string;
};

export type ValorOperacional = {
  valor: number | null;
  confirmado?: boolean;
  detalhe?: string;
};

export type EntradaComposicao = {
  modalidade: Modalidade;
  precoAtual: number;
  margemDesejadaPct?: number;
  taxaCanalPct?: number;
  /** Origem dos insumos: ficha do produto OU receitas compartilhadas (nunca as duas). */
  ficha?: ResumoFicha | null;
  fichaConfirmada?: boolean;
  receitas?: {
    consumos: ReadonlyArray<ConsumoReceita>;
    catalogo: CatalogoReceitas;
    confirmado?: boolean;
  } | null;
  embalagem?: ValorOperacional | null;
  maoDeObra?: ValorOperacional | null;
  oleo?: ValorOperacional | null;
  energiaGas?: ValorOperacional | null;
  outros?: ValorOperacional | null;
  rateioFixo?: ValorOperacional | null;
  /** Taxa fixa por venda (R$), além do percentual sobre o preço. */
  taxaCanalFixa?: number | null;
};

export type OpcoesSimulacao = {
  /** Substitui o custo de insumos apenas na simulação (não grava nada). */
  custoInsumos?: number | null;
  /** Preço hipotético para simular margem/markup (não altera o preço real). */
  preco?: number | null;
  margemDesejadaPct?: number | null;
};

export type ResultadoPrecificacao = {
  modalidade: Modalidade;
  status: StatusCusto;
  linhas: LinhaCusto[];
  pendencias: string[];
  duplicidades: string[];
  /** Soma dos valores conhecidos das linhas que compõem o custo. */
  custoTotal: number;
  custoDireto: number;
  custoIndireto: number;
  custoFixo: number;
  custoVariavel: number;
  /** Perdas já contidas na ficha/receita; informativo, não somado de novo. */
  perdasJaIncluidas: number;
  custoPorUnidade: number;
  custo50: number;
  custo100: number;
  precoAtual: number;
  precoConsiderado: number;
  /** Valor total das taxas comerciais (percentual sobre o preço + fixa). */
  taxaValor: number;
  /** Parcela percentual da taxa (sobre o preço). */
  taxaPercentualValor: number;
  /** Parcela fixa por venda. */
  taxaFixa: number;
  /** Base explícita usada nas fórmulas de preço. */
  baseTaxas: string;
  margemContribuicaoReais: number | null;
  margemContribuicaoPct: number | null;
  margemAposRateioReais: number | null;
  margemAposRateioPct: number | null;
  margemDefinitiva: boolean;
  markupPct: number | null;
  markupMultiplicador: number | null;
  precoMinimo: number | null;
  precoSugerido: number | null;
  podeAplicarPreco: boolean;
  bloqueios: string[];
  simulado: boolean;
};

function numero(valor: unknown, padrao = 0): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : padrao;
}

function percentual(valor: unknown): number {
  return Math.min(Math.max(numero(valor), 0), 100);
}

function linha(
  chave: string,
  rotulo: string,
  grupo: GrupoCusto,
  classificacao: ClassificacaoCusto,
  valor: number | null,
  info: {
    confirmado?: boolean | undefined;
    aplicavel?: boolean | undefined;
    contaNoCustoTotal?: boolean | undefined;
    contaNoCustoVariavel?: boolean | undefined;
    detalhe?: string | undefined;
    parcial?: boolean | undefined;
  } = {},
): LinhaCusto {
  const aplicavel = info.aplicavel !== false;
  let origem: OrigemValor;
  let montante = 0;

  if (!aplicavel) {
    origem = "nao_aplicavel";
  } else if (info.parcial) {
    origem = "parcial";
    montante = Math.max(numero(valor), 0);
  } else if (valor == null || !Number.isFinite(Number(valor)) || Number(valor) <= 0) {
    origem = "desconhecido";
  } else {
    montante = Number(valor);
    origem = info.confirmado ? "confirmado" : "estimado";
  }

  return {
    chave,
    rotulo,
    valor: montante,
    origem,
    grupo,
    classificacao,
    contaNoCustoTotal: info.contaNoCustoTotal ?? true,
    contaNoCustoVariavel: info.contaNoCustoVariavel ?? false,
    ...(info.detalhe ? { detalhe: info.detalhe } : {}),
  };
}

function valorOperacional(
  chave: string,
  rotulo: string,
  grupo: GrupoCusto,
  classificacao: ClassificacaoCusto,
  entrada: ValorOperacional | null | undefined,
  opts: {
    aplicavel?: boolean | undefined;
    opcionalSemValor?: boolean | undefined;
    contaNoCustoVariavel?: boolean | undefined;
    detalheAusente?: string | undefined;
  } = {},
): LinhaCusto {
  if (opts.aplicavel === false) {
    return linha(chave, rotulo, grupo, classificacao, null, {
      aplicavel: false,
      contaNoCustoVariavel: opts.contaNoCustoVariavel,
    });
  }
  if (!entrada || entrada.valor == null) {
    if (opts.opcionalSemValor) {
      return linha(chave, rotulo, grupo, classificacao, null, {
        aplicavel: false,
        contaNoCustoVariavel: opts.contaNoCustoVariavel,
      });
    }
    return linha(chave, rotulo, grupo, classificacao, null, {
      contaNoCustoVariavel: opts.contaNoCustoVariavel,
      detalhe: opts.detalheAusente ?? entrada?.detalhe,
    });
  }
  return linha(chave, rotulo, grupo, classificacao, entrada.valor, {
    confirmado: entrada.confirmado,
    contaNoCustoVariavel: opts.contaNoCustoVariavel,
    detalhe: entrada.detalhe,
  });
}

function origemInsumos(entrada: EntradaComposicao): {
  linha: LinhaCusto;
  perdas: number;
  pendencias: string[];
  duplicidades: string[];
  resumoProduto?: ResumoProduto;
} {
  const pendencias: string[] = [];
  const duplicidades: string[] = [];

  if (entrada.ficha && entrada.receitas) {
    duplicidades.push(
      "ficha e receitas-base informadas ao mesmo tempo: apenas receitas foram usadas",
    );
  }

  if (entrada.receitas) {
    const produto = calcularProduto(entrada.receitas.consumos, entrada.receitas.catalogo);
    pendencias.push(...produto.pendencias);
    duplicidades.push(...produto.duplicidades);
    const conhecido = produto.custoConhecido;
    const l = linha(
      "insumos",
      "Insumos (receitas-base)",
      "insumo",
      "variavel",
      produto.custoParcial,
      {
        confirmado: entrada.receitas.confirmado,
        contaNoCustoVariavel: true,
        parcial: !conhecido && produto.custoParcial > 0,
        detalhe: conhecido ? undefined : "custo parcial: há componente sem custo/rendimento",
      },
    );
    return { linha: l, perdas: 0, pendencias, duplicidades, resumoProduto: produto };
  }

  if (entrada.ficha) {
    pendencias.push(...entrada.ficha.pendencias);
    const l = linha(
      "insumos",
      "Insumos (ficha técnica)",
      "insumo",
      "variavel",
      entrada.ficha.custoInsumos,
      {
        confirmado: entrada.fichaConfirmada,
        contaNoCustoVariavel: true,
        parcial: !entrada.ficha.custoConhecido && entrada.ficha.custoInsumos > 0,
        detalhe: entrada.ficha.custoConhecido
          ? undefined
          : "custo parcial: há ingrediente sem custo",
      },
    );
    return {
      linha: l,
      perdas: entrada.ficha.custoPerdas,
      pendencias,
      duplicidades,
    };
  }

  pendencias.push("sem ficha técnica ou receita-base para os insumos");
  return {
    linha: linha("insumos", "Insumos", "insumo", "variavel", null, {
      contaNoCustoVariavel: true,
    }),
    perdas: 0,
    pendencias,
    duplicidades,
  };
}

function aplicarPerdasUmaVez(perdas: number): number {
  // A ficha/receita já entrega o custo com perdas. Este módulo não reaplica.
  return Math.max(numero(perdas), 0);
}

function fecharResultado(args: {
  modalidade: Modalidade;
  linhas: LinhaCusto[];
  pendencias: string[];
  duplicidades: string[];
  perdasJaIncluidas: number;
  precoAtual: number;
  precoConsiderado: number;
  taxaPct: number;
  taxaFixa: number;
  margemDesejadaPct: number;
  simulado: boolean;
}): ResultadoPrecificacao {
  const {
    modalidade,
    linhas,
    pendencias,
    duplicidades,
    perdasJaIncluidas,
    precoAtual,
    precoConsiderado,
    simulado,
  } = args;
  const taxaPct = percentual(args.taxaPct);
  const taxaFixa = Math.max(0, numero(args.taxaFixa));
  const margemDesejadaPct = percentual(args.margemDesejadaPct);

  const presentes = linhas.filter((l) => l.contaNoCustoTotal && l.origem !== "nao_aplicavel");
  const custoTotal = presentes.reduce(
    (soma, l) => soma + (l.origem === "nao_aplicavel" ? 0 : l.valor),
    0,
  );
  const custoDireto = linhas
    .filter((l) => l.contaNoCustoTotal && l.classificacao === "direto")
    .reduce((s, l) => s + l.valor, 0);
  const custoIndireto = linhas
    .filter((l) => l.contaNoCustoTotal && l.classificacao === "indireto")
    .reduce((s, l) => s + l.valor, 0);
  const custoFixo = linhas
    .filter((l) => l.contaNoCustoTotal && l.classificacao === "fixo")
    .reduce((s, l) => s + l.valor, 0);
  const custoVariavel = linhas
    .filter((l) => l.contaNoCustoVariavel && l.origem !== "nao_aplicavel")
    .reduce((s, l) => s + l.valor, 0);

  const temParcial = presentes.some((l) => l.origem === "parcial");
  const temDesconhecido = presentes.some((l) => l.origem === "desconhecido");
  const temEstimado = presentes.some((l) => l.origem === "estimado");
  const todosConfirmados =
    presentes.length > 0 && presentes.every((l) => l.origem === "confirmado");
  const insumosDesconhecido = linhas.some(
    (l) => l.chave === "insumos" && l.origem === "desconhecido",
  );

  let status: StatusCusto;
  if (
    insumosDesconhecido ||
    (custoTotal <= 0 &&
      presentes.every((l) => l.origem !== "confirmado" && l.origem !== "estimado"))
  ) {
    status = "desconhecido";
  } else if (temParcial || temDesconhecido || duplicidades.length > 0) {
    status = "parcial";
  } else if (temEstimado) {
    status = "estimado";
  } else if (todosConfirmados) {
    status = "confirmado";
  } else {
    status = "desconhecido";
  }

  if (status === "desconhecido" && pendencias.length === 0) {
    pendencias.push("sem custo conhecido suficiente para precificar");
  }
  if (status === "parcial") {
    pendencias.push("custo parcial: margem e preço definitivos bloqueados");
  }

  const margemDisponivel = status === "confirmado" || status === "estimado";
  const taxaPercentualValor = precoConsiderado * (taxaPct / 100);
  const taxaValor = taxaPercentualValor + taxaFixa;
  const receitaLiquida = precoConsiderado - taxaValor;
  const margemContribuicaoReais = margemDisponivel ? receitaLiquida - custoVariavel : null;
  const margemAposRateioReais = margemDisponivel ? receitaLiquida - custoTotal : null;
  const margemContribuicaoPct =
    margemContribuicaoReais != null && precoConsiderado > 0
      ? margemContribuicaoReais / precoConsiderado
      : null;
  const margemAposRateioPct =
    margemAposRateioReais != null && precoConsiderado > 0
      ? margemAposRateioReais / precoConsiderado
      : null;
  const markupPct =
    margemDisponivel && custoTotal > 0
      ? ((precoConsiderado - custoTotal) / custoTotal) * 100
      : null;
  const markupMultiplicador =
    margemDisponivel && custoTotal > 0 ? precoConsiderado / custoTotal : null;
  const precoMinimo =
    margemDisponivel && custoTotal > 0 && taxaPct < 100
      ? precoMinimoComTaxas(custoTotal, { percentualPct: taxaPct, fixaPorVenda: taxaFixa })
      : null;
  const precoSugerido = margemDisponivel
    ? precoSugeridoComTaxas(custoTotal, margemDesejadaPct, {
        percentualPct: taxaPct,
        fixaPorVenda: taxaFixa,
      })
    : null;
  const baseTaxas =
    taxaFixa > 0
      ? "percentual sobre o preço de venda + valor fixo por venda"
      : "percentual sobre o preço de venda";
  const margemDefinitiva = status === "confirmado";
  const podeAplicarPreco = margemDefinitiva && precoSugerido != null && duplicidades.length === 0;

  const bloqueios: string[] = [];
  if (status === "parcial") bloqueios.push("custos parciais ou desconhecidos");
  if (status === "desconhecido") bloqueios.push("sem custo conhecido");
  if (!margemDefinitiva && status !== "parcial" && status !== "desconhecido") {
    bloqueios.push("custo estimado: confirme custo e rendimento antes de aplicar preço");
  }
  if (duplicidades.length > 0) bloqueios.push("duplicidade de apropriação detectada");

  return {
    modalidade,
    status,
    linhas,
    pendencias,
    duplicidades,
    custoTotal,
    custoDireto,
    custoIndireto,
    custoFixo,
    custoVariavel,
    perdasJaIncluidas: aplicarPerdasUmaVez(perdasJaIncluidas),
    custoPorUnidade: custoTotal,
    custo50: custoTotal * 50,
    custo100: custoTotal * 100,
    precoAtual,
    precoConsiderado,
    taxaValor,
    taxaPercentualValor,
    taxaFixa,
    baseTaxas,
    margemContribuicaoReais,
    margemContribuicaoPct,
    margemAposRateioReais,
    margemAposRateioPct,
    margemDefinitiva,
    markupPct,
    markupMultiplicador,
    precoMinimo,
    precoSugerido,
    podeAplicarPreco,
    bloqueios,
    simulado,
  };
}

/**
 * Compõe o custo de um produto por modalidade e calcula indicadores.
 * `opcoes` é apenas simulação: não grava preço nem custo.
 */
export function montarComposicao(
  entrada: EntradaComposicao,
  opcoes: OpcoesSimulacao = {},
): ResultadoPrecificacao {
  const pendencias: string[] = [];
  const duplicidades: string[] = [];

  if (entrada.modalidade === "combo") {
    pendencias.push("modalidade combo deve usar calcularComboComposicao");
  }

  const insumos = origemInsumos(entrada);
  pendencias.push(...insumos.pendencias);
  duplicidades.push(...insumos.duplicidades);

  const linhas: LinhaCusto[] = [];
  const insumoLinha =
    opcoes.custoInsumos != null
      ? linha("insumos", insumos.linha.rotulo, "insumo", "variavel", opcoes.custoInsumos, {
          confirmado: entrada.fichaConfirmada ?? entrada.receitas?.confirmado,
          contaNoCustoVariavel: true,
          detalhe: "valor simulado",
        })
      : insumos.linha;
  linhas.push(insumoLinha);

  linhas.push(
    valorOperacional("embalagem", "Embalagem", "embalagem", "variavel", entrada.embalagem, {
      contaNoCustoVariavel: true,
      detalheAusente: "embalagem sem custo informado",
    }),
  );

  const congelado = entrada.modalidade === "congelado";
  const assado = entrada.modalidade === "assado";
  const frito =
    entrada.modalidade === "frito" ||
    entrada.modalidade === "porcao_50" ||
    entrada.modalidade === "porcao_100";

  linhas.push(
    valorOperacional("mao_obra", "Mão de obra", "mao_obra", "variavel", entrada.maoDeObra, {
      contaNoCustoVariavel: true,
      detalheAusente: "mão de obra não informada",
    }),
  );

  linhas.push(
    valorOperacional("oleo", "Óleo de fritura", "oleo", "variavel", entrada.oleo, {
      aplicavel: frito,
      contaNoCustoVariavel: true,
      detalheAusente: "óleo de fritura não informado",
    }),
  );

  linhas.push(
    valorOperacional(
      "energia",
      "Gás/energia (fritura/forno)",
      "energia",
      "variavel",
      entrada.energiaGas,
      {
        aplicavel: !congelado,
        contaNoCustoVariavel: true,
        detalheAusente: assado ? "custo de forno não configurado" : "gás/energia não informado",
      },
    ),
  );

  linhas.push(
    valorOperacional("outros", "Outros custos operacionais", "outros", "fixo", entrada.outros, {
      opcionalSemValor: true,
    }),
  );

  linhas.push(
    valorOperacional("rateio", "Rateio de custos fixos", "rateio", "fixo", entrada.rateioFixo, {
      detalheAusente: "rateio fixo não informado (fixos/volume)",
    }),
  );

  const precoConsiderado =
    opcoes.preco != null ? Number(opcoes.preco) : Number(entrada.precoAtual) || 0;
  const taxaPct = percentual(entrada.taxaCanalPct);
  const taxaFixa = Math.max(0, numero(entrada.taxaCanalFixa));
  const taxaValor = precoConsiderado * (taxaPct / 100) + taxaFixa;
  linhas.push(
    linha("taxa", "Taxa comercial", "taxa", "variavel", taxaValor, {
      confirmado: true,
      contaNoCustoTotal: false,
      contaNoCustoVariavel: false,
      detalhe:
        taxaFixa > 0
          ? "percentual sobre o preço + fixa por venda; não compõe o custo"
          : "percentual sobre o preço; não compõe o custo",
    }),
  );

  const margemDesejadaPct =
    opcoes.margemDesejadaPct != null
      ? Number(opcoes.margemDesejadaPct)
      : Number(entrada.margemDesejadaPct ?? 0);

  return fecharResultado({
    modalidade: entrada.modalidade,
    linhas,
    pendencias,
    duplicidades,
    perdasJaIncluidas: insumos.perdas,
    precoAtual: Number(entrada.precoAtual) || 0,
    precoConsiderado,
    taxaPct,
    taxaFixa,
    margemDesejadaPct,
    simulado:
      opcoes.custoInsumos != null || opcoes.preco != null || opcoes.margemDesejadaPct != null,
  });
}

export type ComponenteCombo = {
  id: string;
  nome?: string;
  custoUnitario: number | null;
  status?: StatusCusto;
  quantidade?: number;
  /**
   * Identidade da utilização dentro do combo. Sem ele, `id` é a chave
   * (comportamento anterior). Com ele, o mesmo componente pode aparecer em
   * utilizações legítimas distintas (ex.: porção dupla em linhas separadas).
   */
  usoId?: string | null;
};

export type EntradaCombo = {
  componentes: ReadonlyArray<ComponenteCombo>;
  embalagemCombo?: ValorOperacional | null;
  precoCombo: number;
  taxaCanalPct?: number;
  taxaCanalFixa?: number | null;
  margemDesejadaPct?: number;
  outros?: ValorOperacional | null;
};

/**
 * Combo: soma os componentes efetivos + embalagem do combo. Não existe custo
 * físico independente; componentes repetidos são sinalizados e contados uma vez.
 */
export function calcularComboComposicao(entrada: EntradaCombo): ResultadoPrecificacao {
  const pendencias: string[] = [];
  const duplicidades: string[] = [];
  const linhas: LinhaCusto[] = [];
  const vistos = new Set<string>();

  for (const componente of entrada.componentes) {
    const chaveUso = componente.usoId ?? componente.id;
    if (vistos.has(chaveUso)) {
      duplicidades.push(
        `componente ${componente.id} repetido na mesma utilização do combo (ignorado)`,
      );
      continue;
    }
    vistos.add(chaveUso);
    const quantidade = numero(componente.quantidade, 1) > 0 ? numero(componente.quantidade, 1) : 1;
    const custo =
      componente.custoUnitario == null
        ? null
        : Math.max(numero(componente.custoUnitario), 0) * quantidade;
    const status = componente.status ?? (custo != null && custo > 0 ? "estimado" : "desconhecido");
    const l = linha(
      `componente:${componente.id}`,
      componente.nome ?? componente.id,
      "componente",
      "variavel",
      custo,
      {
        confirmado: status === "confirmado",
        contaNoCustoVariavel: true,
        parcial: status === "parcial",
      },
    );
    linhas.push(l);
    if (l.origem === "desconhecido") {
      pendencias.push(`${componente.nome ?? componente.id}: custo do componente não informado`);
    }
  }

  linhas.push(
    valorOperacional(
      "embalagem_combo",
      "Embalagem do combo",
      "embalagem",
      "variavel",
      entrada.embalagemCombo,
      {
        contaNoCustoVariavel: true,
        detalheAusente: "embalagem do combo sem custo informado",
      },
    ),
  );
  linhas.push(
    valorOperacional("outros", "Outros custos do combo", "outros", "fixo", entrada.outros, {
      opcionalSemValor: true,
    }),
  );

  if (entrada.componentes.length === 0) {
    pendencias.push("combo sem componentes");
  }

  const precoConsiderado = Number(entrada.precoCombo) || 0;
  const taxaPct = percentual(entrada.taxaCanalPct);
  const taxaFixa = Math.max(0, numero(entrada.taxaCanalFixa));
  linhas.push(
    linha(
      "taxa",
      "Taxa comercial",
      "taxa",
      "variavel",
      precoConsiderado * (taxaPct / 100) + taxaFixa,
      {
        confirmado: true,
        contaNoCustoTotal: false,
        contaNoCustoVariavel: false,
        detalhe:
          taxaFixa > 0
            ? "percentual sobre o preço + fixa por venda; não compõe o custo"
            : "percentual sobre o preço; não compõe o custo",
      },
    ),
  );

  return fecharResultado({
    modalidade: "combo",
    linhas,
    pendencias,
    duplicidades,
    perdasJaIncluidas: 0,
    precoAtual: precoConsiderado,
    precoConsiderado,
    taxaPct,
    taxaFixa,
    margemDesejadaPct: Number(entrada.margemDesejadaPct ?? 0),
    simulado: false,
  });
}

/** Custo por unidade, 50 e 100 a partir de um valor unitário conhecido. */
export function custosPorQuantidade(custoUnitario: number | null): {
  unidade: number | null;
  cinquenta: number | null;
  cem: number | null;
} {
  if (custoUnitario == null || !Number.isFinite(Number(custoUnitario))) {
    return { unidade: null, cinquenta: null, cem: null };
  }
  const unitario = Number(custoUnitario);
  return { unidade: unitario, cinquenta: unitario * 50, cem: unitario * 100 };
}

// ---------------------------------------------------------------------------
// Taxas comerciais: percentual sobre o preço + valor fixo por venda
// ---------------------------------------------------------------------------

export type TaxasComerciais = {
  /** Percentual retido sobre o preço de venda (0-100). */
  percentualPct?: number | null;
  /** Valor fixo por venda, em R$ (ex.: taxa de maquininha por transação). */
  fixaPorVenda?: number | null;
};

function normalizarTaxas(taxas: TaxasComerciais = {}): { pct: number; fixa: number } {
  return {
    pct: percentual(taxas.percentualPct),
    fixa: Math.max(0, numero(taxas.fixaPorVenda)),
  };
}

/**
 * Preço mínimo (margem 0) com taxa percentual e fixa.
 * Base: percentual sobre o preço de venda; fixa por venda.
 *   P = (custo + fixa) ÷ (1 − percentual)
 */
export function precoMinimoComTaxas(
  custoTotal: number,
  taxas: TaxasComerciais = {},
): number | null {
  const { pct, fixa } = normalizarTaxas(taxas);
  if (pct >= 100) return null;
  const custo = Math.max(0, numero(custoTotal));
  return Math.round(((custo + fixa) / (1 - pct / 100)) * 100) / 100;
}

/**
 * Preço sugerido (margem pretendida) com taxa percentual e fixa.
 * Base: percentual e margem sobre o preço de venda; fixa por venda.
 *   P = (custo + fixa) ÷ (1 − percentual − margem)
 */
export function precoSugeridoComTaxas(
  custoTotal: number,
  margemPct: number,
  taxas: TaxasComerciais = {},
): number | null {
  const { pct, fixa } = normalizarTaxas(taxas);
  const divisor = 1 - pct / 100 - percentual(margemPct) / 100;
  if (divisor <= 0) return null;
  const custo = Math.max(0, numero(custoTotal));
  return Math.round(((custo + fixa) / divisor) * 100) / 100;
}
