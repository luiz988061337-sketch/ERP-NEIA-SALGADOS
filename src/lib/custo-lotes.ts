/**
 * E02.12.4 (4/4) — custo de aquisição, lotes, fabricação e custo histórico.
 *
 * Camada PURA de cálculo e preparação. Não grava nada, não cria tabela e não
 * substitui o banco: interpreta os contratos existentes (0075/0083: `insumos`,
 * `insumo_lotes`, `fichas_tecnicas`, `insumo_movimentacoes`; 0023/0042: `lotes`,
 * `reservas_estoque`) e devolve o custo que a persistência deverá guardar.
 *
 * Princípios:
 * - custo ausente NUNCA vira zero confirmado;
 * - valor da aquisição, desconto e despesas formam o custo do lote;
 * - conversão de unidade só vale quando comprovada (fator explícito ou métrica);
 * - custo histórico do lote é imutável: preço novo só atualiza reposição;
 * - FEFO ignora lote vencido e não consome além do disponível;
 * - receita-base pode ser apropriada por vários produtos (proporcional);
 * - uso repetido de identidade com `usoId` distinto é legítimo, não duplicidade;
 * - a mesma baixa não é aplicada duas vezes;
 * - ingrediente consumido na fabricação do congelado não é baixado na fritura;
 * - rendimento não confirmado rebaixa o status, nunca inventa quantidade.
 *
 * Sem banco/React: testável em scripts/estoque-cmv-e02-12-4.test.mjs.
 */

import { converterUnidade } from "./insumos";
import type { StatusCusto } from "./custos-precificacao";

export type OrigemCusto = "aquisicao" | "reposicao" | "estimado" | "historico";

export type EstagioConsumo = "fabricacao" | "fritura";

function numero(valor: unknown, padrao = 0): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : padrao;
}

// ---------------------------------------------------------------------------
// 1. Aquisição de insumo (compra → lote → custo unitário na unidade de consumo)
// ---------------------------------------------------------------------------

export type EntradaAquisicao = {
  aquisicaoId?: string | null;
  insumoId: string;
  quantidadeCompra: number;
  unidadeCompra: string;
  unidadeBase: string;
  /** Fator comprovado: 1 unidadeCompra = N unidadeBase. Sem ele, tenta conversão métrica. */
  fatorConversao?: number | null;
  valorTotal?: number | null;
  desconto?: number | null;
  despesas?: number | null;
  fornecedorId?: string | null;
  loteCodigo?: string | null;
  validade?: string | null;
  data?: string | null;
  /** `true` somente quando o custo foi comprovado (nota/documento). */
  confirmado?: boolean;
};

export type CustoAquisicao = {
  aquisicaoId: string | null;
  insumoId: string;
  quantidadeBase: number | null;
  unidadeCompra: string;
  unidadeBase: string;
  fatorConversao: number | null;
  valorBruto: number | null;
  descontos: number;
  despesas: number;
  valorLiquido: number | null;
  custoUnitarioBase: number | null;
  status: StatusCusto;
  origem: "aquisicao";
  fornecedorId: string | null;
  loteCodigo: string | null;
  validade: string | null;
  data: string | null;
  pendencias: string[];
};

/**
 * Custo de uma aquisição. Desconto e despesas entram no custo do lote; a
 * ausência de valor deixa o custo desconhecido (nunca zero).
 */
export function calcularCustoAquisicao(entrada: EntradaAquisicao): CustoAquisicao {
  const pendencias: string[] = [];
  const quantidadeCompra = numero(entrada.quantidadeCompra);
  const quantidadeValida = Number.isFinite(quantidadeCompra) && quantidadeCompra > 0;
  if (!quantidadeValida) pendencias.push("quantidade comprada ausente ou inválida");

  let fator: number | null = null;
  const fatorInformado = Number(entrada.fatorConversao);
  if (Number.isFinite(fatorInformado) && fatorInformado > 0) {
    fator = fatorInformado;
  } else if (entrada.unidadeCompra === entrada.unidadeBase) {
    fator = 1;
  } else {
    const automatico = converterUnidade(1, entrada.unidadeCompra, entrada.unidadeBase);
    if (automatico != null && automatico > 0) fator = automatico;
  }
  if (fator == null) {
    pendencias.push(
      `conversão ${entrada.unidadeCompra} → ${entrada.unidadeBase} não comprovada (informe o fator)`,
    );
  }

  const quantidadeBase = quantidadeValida && fator != null ? quantidadeCompra * fator : null;

  const brutoInformado = entrada.valorTotal == null ? null : Number(entrada.valorTotal);
  const valorBruto =
    brutoInformado != null && Number.isFinite(brutoInformado) && brutoInformado >= 0
      ? brutoInformado
      : null;
  if (valorBruto == null) pendencias.push("valor da aquisição não informado");

  const descontos = Math.max(0, numero(entrada.desconto));
  const despesas = Math.max(0, numero(entrada.despesas));
  let valorLiquido: number | null = null;
  if (valorBruto != null) {
    valorLiquido = valorBruto - descontos + despesas;
    if (valorLiquido < 0) {
      pendencias.push("descontos excedem o valor da aquisição");
      valorLiquido = null;
    }
  }

  const custoUnitarioBase =
    valorLiquido != null && quantidadeBase != null && quantidadeBase > 0
      ? valorLiquido / quantidadeBase
      : null;

  let status: StatusCusto;
  if (custoUnitarioBase == null) {
    status = "desconhecido";
  } else if (entrada.confirmado !== true) {
    status = "estimado";
  } else if (custoUnitarioBase <= 0) {
    status = "parcial";
    pendencias.push("aquisição confirmada com custo unitário zero");
  } else {
    status = "confirmado";
  }

  return {
    aquisicaoId: entrada.aquisicaoId ?? null,
    insumoId: entrada.insumoId,
    quantidadeBase,
    unidadeCompra: entrada.unidadeCompra,
    unidadeBase: entrada.unidadeBase,
    fatorConversao: fator,
    valorBruto,
    descontos,
    despesas,
    valorLiquido,
    custoUnitarioBase,
    status,
    origem: "aquisicao",
    fornecedorId: entrada.fornecedorId ?? null,
    loteCodigo: entrada.loteCodigo ?? null,
    validade: entrada.validade ?? null,
    data: entrada.data ?? null,
    pendencias,
  };
}

// ---------------------------------------------------------------------------
// 2. Reposição × estimado × histórico (o histórico nunca é sobrescrito)
// ---------------------------------------------------------------------------

export type CustosComparados = {
  historico: number | null;
  reposicao: number | null;
  estimado: number | null;
  /** Custo usado em simulação: reposição → estimado → histórico. */
  paraSimulacao: number | null;
  baseSimulacao: OrigemCusto | null;
  /** Custo que a venda/fabricação deve apropriar (histórico do lote). */
  paraCustoHistorico: number | null;
  aviso: string;
};

/**
 * Compara as três referências de custo sem alterar nenhuma delas.
 * A reposição serve à simulação de precificação; o histórico serve ao CMV.
 */
export function compararCustos(p: {
  historico?: number | null;
  reposicao?: number | null;
  estimado?: number | null;
}): CustosComparados {
  const normalizar = (valor: number | null | undefined): number | null => {
    const n = Number(valor);
    return valor != null && Number.isFinite(n) && n > 0 ? n : null;
  };
  const historico = normalizar(p.historico);
  const reposicao = normalizar(p.reposicao);
  const estimado = normalizar(p.estimado);

  let paraSimulacao: number | null = null;
  let baseSimulacao: OrigemCusto | null = null;
  if (reposicao != null) {
    paraSimulacao = reposicao;
    baseSimulacao = "reposicao";
  } else if (estimado != null) {
    paraSimulacao = estimado;
    baseSimulacao = "estimado";
  } else if (historico != null) {
    paraSimulacao = historico;
    baseSimulacao = "historico";
  }

  const aviso =
    baseSimulacao === "reposicao"
      ? "simulação usa custo de reposição; lotes já fabricados mantêm o histórico"
      : baseSimulacao === "estimado"
        ? "reposição não informada: simulação usa custo estimado"
        : baseSimulacao === "historico"
          ? "reposição não informada: simulação usa o último custo histórico"
          : "sem custo conhecido: simulação bloqueada";

  return {
    historico,
    reposicao,
    estimado,
    paraSimulacao,
    baseSimulacao,
    paraCustoHistorico: historico,
    aviso,
  };
}

// ---------------------------------------------------------------------------
// 3. Consumo FEFO com custo histórico do lote
// ---------------------------------------------------------------------------

export type LoteInsumo = {
  loteId: string;
  insumoId: string;
  /** Quantidade disponível na unidade base do insumo. */
  restante: number;
  custoUnitarioBase: number | null;
  validade?: string | null;
  criadoEm?: string | null;
  /** Lote vencido não é consumido (regra da 0083). */
  vencido?: boolean;
};

export type AlocacaoLote = {
  loteId: string;
  quantidade: number;
  custoUnitario: number | null;
  custo: number | null;
};

export type ConsumoFEFO = {
  insumoId: string;
  alocacoes: AlocacaoLote[];
  quantidade: number;
  custoTotal: number;
  custoParcial: number;
  status: StatusCusto;
  faltante: number;
  lotesSemCusto: string[];
  lotesVencidosIgnorados: string[];
  pendencias: string[];
};

function ordenarLotesFEFO(lotes: readonly LoteInsumo[]): LoteInsumo[] {
  return [...lotes]
    .filter((lote) => !lote.vencido && numero(lote.restante) > 0)
    .sort((a, b) => {
      const va = a.validade ?? null;
      const vb = b.validade ?? null;
      if (va !== vb) {
        if (va == null) return 1;
        if (vb == null) return -1;
        const diff = +new Date(va) - +new Date(vb);
        if (diff !== 0) return diff;
      }
      const ca = a.criadoEm ?? "";
      const cb = b.criadoEm ?? "";
      if (ca !== cb) return ca < cb ? -1 : 1;
      return a.loteId < b.loteId ? -1 : a.loteId > b.loteId ? 1 : 0;
    });
}

/**
 * Consome `quantidade` pelos lotes em FEFO (validade mais próxima primeiro),
 * apropriando o custo histórico de cada lote. Não muta a entrada.
 */
export function consumirFEFO(
  lotes: readonly LoteInsumo[],
  quantidade: number,
  insumoIdInformado?: string,
): ConsumoFEFO {
  const insumoId = insumoIdInformado ?? lotes[0]?.insumoId ?? "";
  const pedido = Math.max(0, numero(quantidade));
  const pendencias: string[] = [];
  const alocacoes: AlocacaoLote[] = [];
  const lotesSemCusto: string[] = [];
  const lotesVencidosIgnorados: string[] = [];
  let falta = pedido;

  if (pedido <= 0) pendencias.push("quantidade de consumo inválida");

  for (const lote of lotes) {
    if (lote.vencido && numero(lote.restante) > 0) lotesVencidosIgnorados.push(lote.loteId);
  }

  for (const lote of ordenarLotesFEFO(lotes)) {
    if (falta <= 0) break;
    const disponivel = Math.max(0, numero(lote.restante));
    const pega = Math.min(disponivel, falta);
    if (pega <= 0) continue;
    const custoUnitario =
      lote.custoUnitarioBase != null &&
      Number.isFinite(Number(lote.custoUnitarioBase)) &&
      Number(lote.custoUnitarioBase) > 0
        ? Number(lote.custoUnitarioBase)
        : null;
    if (custoUnitario == null) lotesSemCusto.push(lote.loteId);
    alocacoes.push({
      loteId: lote.loteId,
      quantidade: pega,
      custoUnitario,
      custo: custoUnitario == null ? null : custoUnitario * pega,
    });
    falta -= pega;
  }

  const faltante = Math.max(0, falta);
  if (faltante > 0) {
    pendencias.push(`estoque insuficiente: faltam ${Number(faltante.toFixed(4))} na unidade base`);
  }
  if (lotesSemCusto.length > 0) {
    pendencias.push(`${lotesSemCusto.length} lote(s) consumido(s) sem custo informado`);
  }

  const custoParcial = alocacoes.reduce((soma, item) => soma + (item.custo ?? 0), 0);
  const custoConhecido = alocacoes.every((item) => item.custo != null);

  let status: StatusCusto;
  if (alocacoes.length === 0 || (!custoConhecido && custoParcial === 0)) {
    status = "desconhecido";
  } else if (faltante === 0 && custoConhecido) {
    status = "confirmado";
  } else {
    status = "parcial";
  }

  return {
    insumoId,
    alocacoes,
    quantidade: pedido - faltante,
    custoTotal: custoParcial,
    custoParcial,
    status,
    faltante,
    lotesSemCusto,
    lotesVencidosIgnorados,
    pendencias,
  };
}

// ---------------------------------------------------------------------------
// 4. Consumos legítimos × duplicidade indevida
// ---------------------------------------------------------------------------

export type ConsumoDeclarado = {
  /** Identidade da utilização (ex.: receita aplicada a um produto). */
  usoId?: string | null;
  referenciaId: string;
  tipo?: "insumo" | "receita";
  quantidade: number;
  estagio?: EstagioConsumo;
};

export type ConsolidacaoConsumos = {
  itens: ConsumoDeclarado[];
  duplicidades: string[];
  /** Mesma referência usada em utilizações distintas — mantida, não é erro. */
  repeticoesLegitimas: { referenciaId: string; usos: string[] }[];
  totalPorReferencia: Record<string, number>;
};

/**
 * Consolida consumos declarados. Só é duplicidade quando a MESMA utilização
 * (`usoId`) repete a mesma referência no mesmo estágio. Identidades repetidas
 * em utilizações diferentes são legítimas e preservam suas quantidades.
 */
export function consolidarConsumos(declarados: readonly ConsumoDeclarado[]): ConsolidacaoConsumos {
  const vistos = new Set<string>();
  const itens: ConsumoDeclarado[] = [];
  const duplicidades: string[] = [];
  const usosPorReferencia = new Map<string, Set<string>>();
  const totalPorReferencia: Record<string, number> = {};

  for (const consumo of declarados) {
    const tipo = consumo.tipo ?? "insumo";
    const estagio = consumo.estagio ?? "fabricacao";
    const uso = consumo.usoId ?? `unico:${tipo}:${consumo.referenciaId}:${estagio}`;
    const chave = `${tipo}:${consumo.referenciaId}:${estagio}:${uso}`;
    if (vistos.has(chave)) {
      duplicidades.push(`${consumo.referenciaId} repetido na mesma utilização (${uso})`);
      continue;
    }
    vistos.add(chave);
    const quantidade = Math.max(0, numero(consumo.quantidade));
    if (quantidade <= 0) continue;
    itens.push({ ...consumo, tipo, estagio, quantidade });
    const usos = usosPorReferencia.get(consumo.referenciaId) ?? new Set<string>();
    usos.add(uso);
    usosPorReferencia.set(consumo.referenciaId, usos);
    totalPorReferencia[consumo.referenciaId] =
      (totalPorReferencia[consumo.referenciaId] ?? 0) + quantidade;
  }

  const repeticoesLegitimas: { referenciaId: string; usos: string[] }[] = [];
  for (const [referenciaId, usos] of usosPorReferencia) {
    if (usos.size > 1) repeticoesLegitimas.push({ referenciaId, usos: [...usos].sort() });
  }

  return { itens, duplicidades, repeticoesLegitimas, totalPorReferencia };
}

// ---------------------------------------------------------------------------
// 5. Baixa única entre fabricação e fritura
// ---------------------------------------------------------------------------

export type EventoBaixa = {
  /** Chave de idempotência da baixa. */
  chave: string;
  /** Âmbito (lote fabricado/produto). */
  ambito: string;
  insumoId: string;
  estagio: EstagioConsumo;
  quantidade: number;
  custo?: number | null;
  loteId?: string | null;
};

export type ConsolidacaoBaixas = {
  eventos: EventoBaixa[];
  duplicados: string[];
  conflitosEstagio: string[];
  totalPorInsumo: Record<string, number>;
};

/**
 * Consolida baixas físicas: retransmissão com a mesma chave é duplicidade
 * (ignorada) e o mesmo insumo não pode ser baixado na fritura depois de já ter
 * sido consumido na fabricação do congelado no mesmo âmbito.
 */
export function consolidarBaixas(eventos: readonly EventoBaixa[]): ConsolidacaoBaixas {
  const vistos = new Set<string>();
  const consumidosNaFabricacao = new Map<string, Set<string>>();
  const aceitos: EventoBaixa[] = [];
  const duplicados: string[] = [];
  const conflitosEstagio: string[] = [];
  const totalPorInsumo: Record<string, number> = {};

  for (const evento of eventos) {
    if (vistos.has(evento.chave)) {
      duplicados.push(evento.chave);
      continue;
    }
    const chaveInsumo = `${evento.ambito}:${evento.insumoId}`;
    if (
      evento.estagio === "fritura" &&
      consumidosNaFabricacao.get(evento.ambito)?.has(evento.insumoId)
    ) {
      conflitosEstagio.push(
        `${evento.insumoId} já consumido na fabricação de ${evento.ambito}; fritura ignorada`,
      );
      continue;
    }
    vistos.add(evento.chave);
    const quantidade = Math.max(0, numero(evento.quantidade));
    if (quantidade <= 0) continue;
    aceitos.push(evento);
    if (evento.estagio === "fabricacao") {
      const set = consumidosNaFabricacao.get(evento.ambito) ?? new Set<string>();
      set.add(evento.insumoId);
      consumidosNaFabricacao.set(evento.ambito, set);
    }
    totalPorInsumo[chaveInsumo] = (totalPorInsumo[chaveInsumo] ?? 0) + quantidade;
  }

  return { eventos: aceitos, duplicados, conflitosEstagio, totalPorInsumo };
}

// ---------------------------------------------------------------------------
// 6. Fabricação: necessidade → FEFO → perdas → custo do lote fabricado
// ---------------------------------------------------------------------------

export type NecessidadeFabricacao = {
  insumoId: string;
  nome?: string | null;
  /** Quantidade necessária na unidade base. */
  quantidade: number;
  unidade?: string | null;
  origem?: "ficha" | "receita";
  receitaId?: string | null;
  /** Fração da receita-base usada (ex.: 50/1600). Informação de auditoria. */
  proporcao?: number | null;
  usoId?: string | null;
};

export type PerdaFabricacao = {
  insumoId?: string | null;
  nome?: string | null;
  quantidade: number;
  /** Ausente: usa o custo médio dos lotes consumidos na própria fabricação. */
  custoUnitario?: number | null;
  motivo?: string | null;
  estagio?: EstagioConsumo;
};

export type CustoLoteFabricado = {
  fabricacaoId: string;
  produtoId: string | null;
  fichaId: string | null;
  fichaVersao: string | null;
  produzido: number;
  custoTotal: number;
  custoUnitario: number | null;
  custoParcialUnitario: number | null;
  status: StatusCusto;
  criterioRateio: string | null;
  responsavel: string | null;
  data: string | null;
  composicao: { rotulo: string; valor: number; origem: StatusCusto | "nao_aplicavel" }[];
  origemInsumos: {
    insumoId: string;
    loteId: string;
    quantidade: number;
    custoUnitario: number | null;
  }[];
};

export type ResultadoFabricacao = {
  fabricacaoId: string;
  status: StatusCusto;
  jaRegistrada: boolean;
  consumos: ConsumoFEFO[];
  custoInsumos: number;
  custoInsumosParcial: number;
  custoPerdas: number;
  custoOperacional: number | null;
  custoTotal: number;
  custoTotalParcial: number;
  rendimentoInformado: number | null;
  lotesVencidosIgnorados: string[];
  pendencias: string[];
  bloqueios: string[];
  lote: CustoLoteFabricado;
};

export type EntradaFabricacao = {
  fabricacaoId: string;
  produtoId?: string | null;
  fichaId?: string | null;
  fichaVersao?: string | null;
  rendimentoInformado?: number | null;
  statusRendimento?: StatusCusto;
  necessidades: readonly NecessidadeFabricacao[];
  lotesPorInsumo: Readonly<Record<string, readonly LoteInsumo[]>>;
  perdas?: readonly PerdaFabricacao[];
  /** Rateio/indireto da fabricação; ausente = não aplicável. */
  custoOperacional?: {
    valor: number | null;
    confirmado?: boolean;
    criterio?: string | null;
  } | null;
  produzido: number;
  confirmado?: boolean;
  responsavel?: string | null;
  data?: string | null;
  /** Idempotência: fabricação já registrada não consome de novo. */
  jaRegistrada?: boolean;
};

function custoMedioConsumido(consumos: readonly ConsumoFEFO[], insumoId: string): number | null {
  let quantidade = 0;
  let custo = 0;
  for (const consumo of consumos) {
    if (consumo.insumoId !== insumoId) continue;
    for (const alocacao of consumo.alocacoes) {
      if (alocacao.custo == null) continue;
      quantidade += alocacao.quantidade;
      custo += alocacao.custo;
    }
  }
  return quantidade > 0 ? custo / quantidade : null;
}

/**
 * Calcula a fabricação confirmada: necessidade de insumos, consumo FEFO com
 * custo histórico, perdas reais e custo do lote fabricado. Não grava nada.
 */
export function calcularFabricacao(entrada: EntradaFabricacao): ResultadoFabricacao {
  const pendencias: string[] = [];
  const bloqueios: string[] = [];
  const fabricacaoId = entrada.fabricacaoId;

  const vazio: CustoLoteFabricado = {
    fabricacaoId,
    produtoId: entrada.produtoId ?? null,
    fichaId: entrada.fichaId ?? null,
    fichaVersao: entrada.fichaVersao ?? null,
    produzido: Math.max(0, numero(entrada.produzido)),
    custoTotal: 0,
    custoUnitario: null,
    custoParcialUnitario: null,
    status: "desconhecido",
    criterioRateio: entrada.custoOperacional?.criterio ?? null,
    responsavel: entrada.responsavel ?? null,
    data: entrada.data ?? null,
    composicao: [],
    origemInsumos: [],
  };

  if (entrada.jaRegistrada) {
    return {
      fabricacaoId,
      status: "desconhecido",
      jaRegistrada: true,
      consumos: [],
      custoInsumos: 0,
      custoInsumosParcial: 0,
      custoPerdas: 0,
      custoOperacional: null,
      custoTotal: 0,
      custoTotalParcial: 0,
      rendimentoInformado: entrada.rendimentoInformado ?? null,
      lotesVencidosIgnorados: [],
      pendencias: ["fabricação já registrada: nenhuma baixa foi refeita"],
      bloqueios: ["fabricação já registrada (idempotência)"],
      lote: vazio,
    };
  }

  if (!entrada.fichaVersao) pendencias.push("versão da ficha técnica não identificada");
  if (!entrada.necessidades.length) pendencias.push("fabricação sem necessidade de insumos");
  if (entrada.statusRendimento === "desconhecido") {
    pendencias.push("rendimento da ficha desconhecido nesta fabricação");
  } else if (entrada.statusRendimento === "estimado") {
    pendencias.push("rendimento estimado (não confirmado)");
  }

  const consumos: ConsumoFEFO[] = [];
  const origemInsumos: CustoLoteFabricado["origemInsumos"] = [];
  const lotesVencidosIgnorados: string[] = [];
  let custoInsumos = 0;
  let custoInsumosParcial = 0;
  let insumosCompletos = entrada.necessidades.length > 0;
  let algumCustoDesconhecido = false;
  let algumCustoParcial = false;

  for (const necessidade of entrada.necessidades) {
    const lotes = entrada.lotesPorInsumo[necessidade.insumoId] ?? [];
    const consumo = consumirFEFO(lotes, necessidade.quantidade, necessidade.insumoId);
    consumos.push(consumo);
    lotesVencidosIgnorados.push(...consumo.lotesVencidosIgnorados);
    for (const pendencia of consumo.pendencias) {
      pendencias.push(`${necessidade.nome ?? necessidade.insumoId}: ${pendencia}`);
    }
    custoInsumos += consumo.custoTotal;
    custoInsumosParcial += consumo.custoParcial;
    if (consumo.faltante > 0 || consumo.status === "desconhecido") insumosCompletos = false;
    if (consumo.status === "desconhecido") algumCustoDesconhecido = true;
    if (consumo.status === "parcial") algumCustoParcial = true;
    for (const alocacao of consumo.alocacoes) {
      origemInsumos.push({
        insumoId: necessidade.insumoId,
        loteId: alocacao.loteId,
        quantidade: alocacao.quantidade,
        custoUnitario: alocacao.custoUnitario,
      });
    }
  }

  let custoPerdas = 0;
  const perdas = entrada.perdas ?? [];
  for (const perda of perdas) {
    const quantidade = Math.max(0, numero(perda.quantidade));
    if (quantidade <= 0) continue;
    let custoUnitario = perda.custoUnitario ?? null;
    if (custoUnitario == null && perda.insumoId) {
      custoUnitario = custoMedioConsumido(consumos, perda.insumoId);
    }
    if (custoUnitario == null) {
      algumCustoDesconhecido = true;
      pendencias.push(
        `${perda.nome ?? perda.insumoId ?? "perda"}: perda sem custo unitário conhecido`,
      );
      continue;
    }
    custoPerdas += custoUnitario * quantidade;
  }

  let custoOperacional: number | null = null;
  let operacionalAplicavel = false;
  const operacional = entrada.custoOperacional;
  if (operacional != null) {
    operacionalAplicavel = true;
    const valor = operacional.valor == null ? null : Number(operacional.valor);
    if (valor == null || !Number.isFinite(valor) || valor < 0) {
      pendencias.push("custo operacional/rateio da fabricação não informado");
      algumCustoParcial = true;
    } else {
      custoOperacional = valor;
    }
  }

  const custoTotal = custoInsumos + custoPerdas + (custoOperacional ?? 0);
  const custoTotalParcial = custoInsumosParcial + custoPerdas + (custoOperacional ?? 0);
  const produzido = Math.max(0, numero(entrada.produzido));
  if (produzido <= 0) {
    bloqueios.push("quantidade produzida inválida: custo unitário do lote indisponível");
    pendencias.push("quantidade efetivamente produzida ausente");
  }

  const rendimento = entrada.rendimentoInformado ?? null;
  if (rendimento != null && rendimento > 0 && produzido > rendimento) {
    pendencias.push("quantidade produzida maior que o rendimento informado da ficha");
  }

  let status: StatusCusto;
  if (produzido <= 0 || (custoTotal <= 0 && custoTotalParcial <= 0)) {
    status = "desconhecido";
  } else if (
    !insumosCompletos ||
    algumCustoDesconhecido ||
    algumCustoParcial ||
    entrada.statusRendimento === "desconhecido"
  ) {
    status = "parcial";
  } else if (entrada.confirmado !== true || entrada.statusRendimento === "estimado") {
    status = "estimado";
  } else {
    status = "confirmado";
  }

  const custoUnitario =
    (status === "confirmado" || status === "estimado") && produzido > 0
      ? custoTotal / produzido
      : null;
  const custoParcialUnitario = produzido > 0 ? custoTotalParcial / produzido : null;

  if (status === "parcial" && produzido > 0) {
    pendencias.push("custo parcial: margem e CMV do lote não são definitivos");
  }

  const composicao: CustoLoteFabricado["composicao"] = [
    {
      rotulo: "Insumos consumidos (custo histórico dos lotes)",
      valor: custoInsumos,
      origem: algumCustoDesconhecido ? "parcial" : "confirmado",
    },
    {
      rotulo: "Perdas reais da fabricação",
      valor: custoPerdas,
      origem: perdas.length === 0 ? "nao_aplicavel" : "confirmado",
    },
    {
      rotulo: "Custo operacional/rateio da fabricação",
      valor: custoOperacional ?? 0,
      origem: !operacionalAplicavel
        ? "nao_aplicavel"
        : custoOperacional == null
          ? "desconhecido"
          : "confirmado",
    },
  ];

  return {
    fabricacaoId,
    status,
    jaRegistrada: false,
    consumos,
    custoInsumos,
    custoInsumosParcial,
    custoPerdas,
    custoOperacional,
    custoTotal,
    custoTotalParcial,
    rendimentoInformado: rendimento,
    lotesVencidosIgnorados,
    pendencias,
    bloqueios,
    lote: {
      fabricacaoId,
      produtoId: entrada.produtoId ?? null,
      fichaId: entrada.fichaId ?? null,
      fichaVersao: entrada.fichaVersao ?? null,
      produzido,
      custoTotal,
      custoUnitario,
      custoParcialUnitario,
      status,
      criterioRateio: entrada.custoOperacional?.criterio ?? null,
      responsavel: entrada.responsavel ?? null,
      data: entrada.data ?? null,
      composicao,
      origemInsumos,
    },
  };
}
