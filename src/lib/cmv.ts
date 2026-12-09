/**
 * E02.12.4 (4/4) — CMV, eventos de reconhecimento e integração financeira.
 *
 * Camada PURA de cálculo. Não grava, não cria tabela e NÃO cria um segundo
 * controle financeiro: a autoridade continua no ledger/`contas` já existentes.
 * O único ponto de entrada no Financeiro Premium é `opcoes.cmvConsumo` de
 * `montarDRE` (financeiro.ts), que já distingue CMV apurado de compras em
 * regime de caixa.
 *
 * Princípios:
 * - reserva não gera CMV nem baixa física antecipada;
 * - retirada física não é venda;
 * - CMV só existe para venda reconhecida, pelo custo histórico do lote;
 * - combo/kit não tem custo próprio: soma componentes efetivos;
 * - cancelamento não devolve automaticamente o que já foi consumido;
 * - devolução não reaproveitável preserva o custo como perda, não como CMV;
 * - um pedido não gera CMV duas vezes;
 * - correção/estorno exige autorização explícita e fica auditável;
 * - custo desconhecido nunca vira zero;
 * - registros de teste ficam fora dos indicadores reais;
 * - sem custo completo não se declara lucro definitivo.
 *
 * Sem banco/React: testável em scripts/estoque-cmv-e02-12-4.test.mjs.
 */

import type { StatusCusto } from "./custos-precificacao";
import { montarDRE, type LinhaDRE } from "./financeiro";

export type ModalidadeVenda = "unidade" | "porcao_50" | "porcao_100" | "combo" | "kit";

export type ItemCmv = {
  /** Identidade do componente efetivamente vendido. */
  id: string;
  nome?: string | null;
  tipo?: "salgado" | "bebida" | "embalagem" | "outro";
  quantidade: number;
  /** Custo histórico do lote/consumo que atendeu a venda. */
  custoUnitario: number | null;
  loteId?: string | null;
  status?: StatusCusto;
  /** Receita atribuída ao item (quando o pedido já a informa). */
  receita?: number | null;
};

export type VendaCmv = {
  vendaId: string;
  pedidoId?: string | null;
  modalidade?: ModalidadeVenda;
  itens: readonly ItemCmv[];
  preco?: number | null;
  cancelada?: boolean;
  devolvida?: boolean;
  /** Consumo físico já ocorreu antes do cancelamento. */
  consumoOcorrido?: boolean;
  /** Devolução que volta ao estoque (padrão: false — perecível). */
  reaproveitavel?: boolean;
  /** Venda reconhecida por competência (padrão: true). */
  reconhecida?: boolean;
};

export type LinhaCmv = {
  vendaId: string;
  pedidoId: string | null;
  modalidade: ModalidadeVenda;
  custo: number;
  custoParcial: number;
  status: StatusCusto;
  reconhecido: boolean;
  cancelada: boolean;
  devolvida: boolean;
  /** Custo já consumido que não volta ao estoque (perda, não CMV). */
  custoPreservado: number;
  itensSemCusto: string[];
  pendencias: string[];
};

export type ResultadoCmv = {
  status: StatusCusto;
  /** CMV total; `null` quando algum item vendido não tem custo conhecido. */
  cmv: number | null;
  cmvParcial: number;
  /** Consumo de cancelamentos/devoluções não reaproveitadas. */
  cmvPreservado: number;
  receitaReconhecida: number;
  margemBruta: number | null;
  linhas: LinhaCmv[];
  excluidasTeste: string[];
  duplicadas: string[];
  pendencias: string[];
};

function numero(valor: unknown, padrao = 0): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : padrao;
}

function custoUnitarioValido(valor: number | null | undefined): number | null {
  const n = Number(valor);
  return valor != null && Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * CMV das vendas efetivas. Cada venda é contada uma vez; combo/kit soma os
 * componentes. Cancelamento/devolução zera o CMV da venda mas preserva o custo
 * já consumido, que deve ser tratado como perda — nunca devolvido ao estoque
 * automaticamente nem contado de novo como CMV.
 */
export function calcularCmvVendas(
  vendas: readonly VendaCmv[],
  opcoes: { idsTeste?: ReadonlySet<string> } = {},
): ResultadoCmv {
  const idsTeste = opcoes.idsTeste ?? new Set<string>();
  const linhas: LinhaCmv[] = [];
  const pendencias: string[] = [];
  const excluidasTeste: string[] = [];
  const duplicadas: string[] = [];
  const vistos = new Set<string>();

  for (const venda of vendas) {
    const identificadores = [venda.vendaId, venda.pedidoId ?? null];
    if (identificadores.some((id) => id != null && idsTeste.has(id))) {
      excluidasTeste.push(venda.vendaId);
      continue;
    }
    if (vistos.has(venda.vendaId)) {
      duplicadas.push(venda.vendaId);
      continue;
    }
    vistos.add(venda.vendaId);

    const modalidade: ModalidadeVenda = venda.modalidade ?? "unidade";
    const itensSemCusto: string[] = [];
    const linhasPendencia: string[] = [];
    let custoConhecido = 0;
    let custoParcial = 0;
    let custoPreservado = 0;

    if (venda.itens.length === 0) {
      linhasPendencia.push("venda sem itens: CMV não apurável");
    }
    if ((modalidade === "combo" || modalidade === "kit") && venda.itens.length === 0) {
      linhasPendencia.push("combo/kit sem componentes efetivos");
    }

    for (const item of venda.itens) {
      const quantidade = Math.max(0, numero(item.quantidade));
      if (quantidade <= 0) {
        linhasPendencia.push(`${item.nome ?? item.id}: quantidade inválida`);
        continue;
      }
      const unitario = custoUnitarioValido(item.custoUnitario);
      if (unitario == null) {
        itensSemCusto.push(item.nome ?? item.id);
        linhasPendencia.push(`${item.nome ?? item.id}: custo histórico do lote desconhecido`);
        continue;
      }
      const custoItem = unitario * quantidade;
      custoParcial += custoItem;
      if (item.status !== "parcial" && item.status !== "desconhecido") {
        custoConhecido += custoItem;
      } else {
        itensSemCusto.push(item.nome ?? item.id);
      }
    }

    const cancelada = venda.cancelada === true;
    const devolvida = venda.devolvida === true;
    const reconhecida = venda.reconhecida !== false;
    let custo = 0;
    let status: StatusCusto;

    if (cancelada) {
      custo = 0;
      if (venda.consumoOcorrido) {
        custoPreservado = custoParcial;
        linhasPendencia.push(
          "cancelamento após consumo: custo preservado como perda (estoque não retorna automaticamente)",
        );
      }
      status = itensSemCusto.length > 0 ? "parcial" : "confirmado";
    } else if (devolvida) {
      custo = 0;
      if (!venda.reaproveitavel) {
        custoPreservado = custoParcial;
        linhasPendencia.push(
          "devolução não reaproveitável: custo preservado como perda, não como CMV",
        );
      }
      status = itensSemCusto.length > 0 ? "parcial" : "confirmado";
    } else if (!reconhecida) {
      custo = 0;
      status = "confirmado";
      linhasPendencia.push("venda ainda não reconhecida: reserva/retirada não gera CMV");
    } else if (itensSemCusto.length > 0 || venda.itens.length === 0) {
      custo = custoConhecido;
      status = custoParcial > 0 ? "parcial" : "desconhecido";
    } else {
      custo = custoConhecido;
      status = venda.itens.every((item) => item.status === "confirmado")
        ? "confirmado"
        : "estimado";
    }

    if (status === "parcial") {
      pendencias.push(`${venda.vendaId}: CMV parcial — custo histórico incompleto`);
    }
    if (status === "desconhecido") {
      pendencias.push(`${venda.vendaId}: CMV desconhecido — sem custo de lote`);
    }

    linhas.push({
      vendaId: venda.vendaId,
      pedidoId: venda.pedidoId ?? null,
      modalidade,
      custo,
      custoParcial,
      status,
      reconhecido: reconhecida && !cancelada && !devolvida,
      cancelada,
      devolvida,
      custoPreservado,
      itensSemCusto,
      pendencias: linhasPendencia,
    });

    for (const pendencia of linhasPendencia) {
      if (!pendencias.includes(pendencia)) pendencias.push(pendencia);
    }
  }

  const cmvParcial = linhas.reduce((soma, linha) => soma + linha.custo, 0);
  const cmvPreservado = linhas.reduce((soma, linha) => soma + linha.custoPreservado, 0);
  const receitaReconhecida = vendas
    .filter((venda) => !excluidasTeste.includes(venda.vendaId))
    .filter((venda) => !duplicadas.includes(venda.vendaId))
    .filter((venda) => venda.reconhecida !== false && !venda.cancelada && !venda.devolvida)
    .reduce((soma, venda) => soma + Math.max(0, numero(venda.preco)), 0);

  const reconhecidas = linhas.filter((linha) => linha.reconhecido);
  const semCusto = reconhecidas.some(
    (linha) => linha.status === "parcial" || linha.status === "desconhecido",
  );
  const todasDesconhecidas =
    reconhecidas.length > 0 && reconhecidas.every((linha) => linha.status === "desconhecido");
  const todasConfirmadas =
    reconhecidas.length > 0 && reconhecidas.every((linha) => linha.status === "confirmado");
  const algumEstimado = reconhecidas.some((linha) => linha.status === "estimado");

  const status: StatusCusto = todasDesconhecidas
    ? "desconhecido"
    : semCusto
      ? "parcial"
      : todasConfirmadas
        ? "confirmado"
        : algumEstimado
          ? "estimado"
          : "desconhecido";

  const cmv = semCusto ? null : cmvParcial;
  return {
    status,
    cmv,
    cmvParcial,
    cmvPreservado,
    receitaReconhecida,
    margemBruta: cmv == null ? null : receitaReconhecida - cmv,
    linhas,
    excluidasTeste,
    duplicadas,
    pendencias,
  };
}

// ---------------------------------------------------------------------------
// Eventos de reconhecimento
// ---------------------------------------------------------------------------

export type TipoEventoCmv =
  | "reserva"
  | "retirada"
  | "consumo_producao"
  | "venda"
  | "cmv"
  | "cancelamento"
  | "devolucao"
  | "perda"
  | "estorno";

export type EventoCmv = {
  /** Chave de idempotência do evento. */
  chave: string;
  pedidoId: string;
  tipo: TipoEventoCmv;
  valor?: number | null;
  custo?: number | null;
  /** Correção/estorno só vale com autorização explícita. */
  autorizado?: boolean;
  criadoEm?: string | null;
};

export type ResultadoEventosCmv = {
  status: StatusCusto;
  cmvReconhecido: number | null;
  cmvParcial: number;
  perdas: number;
  estornos: number;
  receita: number;
  reconhecidos: string[];
  ignorados: { chave: string; motivo: string }[];
  duplicados: string[];
  semAutorizacao: string[];
  pendencias: string[];
  porPedido: Record<string, { cmv: number | null; status: StatusCusto; cmvPreservado: number }>;
};

/**
 * Ledger lógico de eventos. Não grava nada: define, de forma auditável, qual
 * evento reconhece o CMV e quais não podem gerar custo.
 */
export function reconhecerEventosCmv(eventos: readonly EventoCmv[]): ResultadoEventosCmv {
  const vistos = new Set<string>();
  const reconhecidos: string[] = [];
  const ignorados: { chave: string; motivo: string }[] = [];
  const duplicados: string[] = [];
  const semAutorizacao: string[] = [];
  const pendencias: string[] = [];

  const porPedido = new Map<
    string,
    { cmv: number | null; parcial: number; status: StatusCusto; cancelado: boolean; erros: number }
  >();
  let perdas = 0;
  let estornos = 0;
  let receita = 0;

  const estado = (pedidoId: string) => {
    const atual = porPedido.get(pedidoId);
    if (atual) return atual;
    const novo = {
      cmv: null as number | null,
      parcial: 0,
      status: "desconhecido" as StatusCusto,
      cancelado: false,
      erros: 0,
    };
    porPedido.set(pedidoId, novo);
    return novo;
  };

  for (const evento of eventos) {
    if (vistos.has(evento.chave)) {
      duplicados.push(evento.chave);
      continue;
    }
    vistos.add(evento.chave);
    const atual = estado(evento.pedidoId);

    switch (evento.tipo) {
      case "reserva":
      case "retirada":
        ignorados.push({
          chave: evento.chave,
          motivo:
            evento.tipo === "reserva"
              ? "reserva não gera CMV nem baixa física antecipada"
              : "retirada física não é venda",
        });
        break;
      case "consumo_producao":
        ignorados.push({
          chave: evento.chave,
          motivo: "consumo de produção não é venda; entra no custo do lote",
        });
        break;
      case "venda":
        receita += Math.max(0, numero(evento.valor));
        reconhecidos.push(evento.chave);
        break;
      case "cmv": {
        const custo = evento.custo == null ? null : Number(evento.custo);
        if (custo == null || !Number.isFinite(custo) || custo < 0) {
          atual.erros += 1;
          pendencias.push(`${evento.pedidoId}: evento de CMV sem custo conhecido`);
          reconhecidos.push(evento.chave);
          break;
        }
        if (atual.cmv != null) {
          duplicados.push(evento.chave);
          pendencias.push(`${evento.pedidoId}: CMV já reconhecido — evento ignorado`);
          break;
        }
        if (atual.cancelado) {
          ignorados.push({
            chave: evento.chave,
            motivo: "pedido cancelado antes do reconhecimento do CMV",
          });
          break;
        }
        atual.cmv = custo;
        atual.parcial = custo;
        atual.status = "confirmado";
        reconhecidos.push(evento.chave);
        break;
      }
      case "cancelamento":
        atual.cancelado = true;
        if (atual.cmv != null) {
          pendencias.push(
            `${evento.pedidoId}: cancelamento após consumo preserva o CMV como perda`,
          );
        }
        reconhecidos.push(evento.chave);
        break;
      case "devolucao":
        if (atual.cmv != null) {
          pendencias.push(
            `${evento.pedidoId}: devolução não devolve automaticamente estoque consumido`,
          );
        }
        reconhecidos.push(evento.chave);
        break;
      case "perda":
        perdas += Math.max(0, numero(evento.custo ?? evento.valor));
        reconhecidos.push(evento.chave);
        break;
      case "estorno":
        if (evento.autorizado !== true) {
          semAutorizacao.push(evento.chave);
          pendencias.push(`${evento.pedidoId}: estorno/correção sem autorização registrada`);
          break;
        }
        estornos += Math.max(0, numero(evento.custo ?? evento.valor));
        reconhecidos.push(evento.chave);
        break;
    }
  }

  const linhas = [...porPedido.entries()];
  const cmvParcial = linhas.reduce((soma, [, item]) => soma + (item.cmv ?? 0), 0);
  const temErro = linhas.some(([, item]) => item.erros > 0);
  const temCmv = linhas.some(([, item]) => item.cmv != null);
  const status: StatusCusto = temErro ? "parcial" : temCmv ? "confirmado" : "desconhecido";

  const porPedidoFinal: ResultadoEventosCmv["porPedido"] = {};
  for (const [pedidoId, item] of linhas) {
    porPedidoFinal[pedidoId] = {
      cmv: item.erros > 0 ? null : item.cmv,
      status: item.erros > 0 ? "parcial" : item.cmv != null ? "confirmado" : "desconhecido",
      cmvPreservado: item.cancelado ? (item.cmv ?? 0) : 0,
    };
  }

  return {
    status,
    cmvReconhecido: temErro || !temCmv ? null : cmvParcial,
    cmvParcial,
    perdas,
    estornos,
    receita,
    reconhecidos,
    ignorados,
    duplicados,
    semAutorizacao,
    pendencias,
    porPedido: porPedidoFinal,
  };
}

// ---------------------------------------------------------------------------
// Integração com o Financeiro Premium (sem segundo controle)
// ---------------------------------------------------------------------------

export type EntradaIntegracaoFinanceira = {
  pedidos: readonly {
    total?: number | null;
    desconto?: number | null;
    status?: string | null;
  }[];
  contasPagas: readonly {
    tipo?: string | null;
    categoria?: string | null;
    valor?: number | null;
    valor_pago?: number | null;
    status?: string | null;
  }[];
  cmv: {
    cmv: number | null;
    status: StatusCusto;
    cmvPreservado?: number;
    pendencias?: readonly string[];
  };
  /** Custos fixos rateados nos produtos (análise) informados à parte. */
  custosFixosRateados?: number;
  /** Custos fixos do resultado global (contas pagas). */
  custosFixosGlobais?: number;
  perdas?: number;
};

export type ResultadoIntegracaoFinanceira = {
  dre: LinhaDRE;
  /** Só é definitivo com CMV confirmado. */
  lucroDefinitivo: boolean;
  /** Rateio no produto + fixos globais não podem ser somados no resultado. */
  custoFixoDuplicado: boolean;
  avisos: string[];
  bloqueios: string[];
};

/**
 * Alimenta a DRE existente com o CMV apurado, sem criar controle paralelo.
 * Compras de insumos continuam sendo estoque/caixa; quando o CMV é reconhecido
 * ele substitui as compras como custo das mercadorias (a DRE já faz isso).
 */
export function integrarFinanceiroCmv(
  entrada: EntradaIntegracaoFinanceira,
): ResultadoIntegracaoFinanceira {
  const avisos: string[] = [];
  const bloqueios: string[] = [];

  const cmvConsumo = entrada.cmv.cmv;
  const dre = montarDRE([...entrada.pedidos], [...entrada.contasPagas], { cmvConsumo });

  if (cmvConsumo == null) {
    bloqueios.push("CMV não apurado: resultado usa compras de insumos como proxy explícito");
    avisos.push(
      "custos incompletos: lucro não é definitivo enquanto o custo histórico dos lotes não fechar",
    );
  } else {
    avisos.push(
      "compras de insumos permanecem em estoque/caixa e não são despesa novamente quando o CMV é reconhecido",
    );
  }

  const custosFixosRateados = Math.max(0, numero(entrada.custosFixosRateados));
  const custosFixosGlobais = Math.max(0, numero(entrada.custosFixosGlobais));
  const custoFixoDuplicado = custosFixosRateados > 0 && custosFixosGlobais > 0;
  if (custoFixoDuplicado) {
    avisos.push(
      "rateio fixo é analítico por produto; o resultado global já usa as contas fixas pagas — não somar os dois",
    );
  }

  const preservado = Math.max(0, numero(entrada.cmv.cmvPreservado));
  if (preservado > 0) {
    avisos.push(
      "custo preservado de cancelamento/devolução deve ser tratado como perda, não como CMV",
    );
  }

  const perdas = Math.max(0, numero(entrada.perdas));
  if (perdas > 0) {
    avisos.push("perdas informadas não são somadas automaticamente ao CMV");
  }

  if (entrada.cmv.status === "parcial" || entrada.cmv.status === "desconhecido") {
    bloqueios.push("CMV parcial/desconhecido: margem e lucro não são definitivos");
  }
  for (const pendencia of entrada.cmv.pendencias ?? []) {
    if (!bloqueios.includes(pendencia)) bloqueios.push(pendencia);
  }

  return {
    dre,
    lucroDefinitivo: entrada.cmv.status === "confirmado" && dre.cmvApurado,
    custoFixoDuplicado,
    avisos,
    bloqueios,
  };
}

// ---------------------------------------------------------------------------
// Rentabilidade (por modalidade e por produto, sem rateio inventado)
// ---------------------------------------------------------------------------

export type ResultadoRentabilidade = {
  status: StatusCusto;
  custo: number | null;
  custoParcial: number;
  receita: number | null;
  margem: number | null;
  margemPct: number | null;
  vendas: number;
};

function agregar(
  linhas: readonly LinhaCmv[],
  receitas: readonly (number | null)[],
): ResultadoRentabilidade {
  const temReceita = receitas.every((valor) => valor != null);
  const receita = temReceita ? receitas.reduce((soma, valor) => soma + (valor ?? 0), 0) : null;
  const custoParcial = linhas.reduce((soma, linha) => soma + linha.custo, 0);
  const completo = linhas.every((linha) => linha.status === "confirmado");
  const status: StatusCusto = linhas.some(
    (linha) => linha.status === "parcial" || linha.status === "desconhecido",
  )
    ? "parcial"
    : completo
      ? "confirmado"
      : "estimado";
  const custo = status === "confirmado" || status === "estimado" ? custoParcial : null;
  const margem = custo == null || receita == null ? null : receita - custo;
  return {
    status,
    custo,
    custoParcial,
    receita,
    margem,
    margemPct: margem != null && receita != null && receita > 0 ? (margem / receita) * 100 : null,
    vendas: linhas.length,
  };
}

/** Rentabilidade por modalidade comercial, a partir do CMV já apurado. */
export function rentabilidadePorModalidade(
  vendas: readonly VendaCmv[],
  opcoes: { idsTeste?: ReadonlySet<string> } = {},
): Record<string, ResultadoRentabilidade> {
  const resultado = calcularCmvVendas(vendas, opcoes);
  const porModalidade = new Map<string, { linhas: LinhaCmv[]; receitas: (number | null)[] }>();
  for (const linha of resultado.linhas) {
    const chave = linha.modalidade;
    const atual = porModalidade.get(chave) ?? { linhas: [], receitas: [] };
    const venda = vendas.find((item) => item.vendaId === linha.vendaId);
    atual.linhas.push(linha);
    atual.receitas.push(venda && venda.preco != null ? Math.max(0, numero(venda.preco)) : null);
    porModalidade.set(chave, atual);
  }
  const saida: Record<string, ResultadoRentabilidade> = {};
  for (const [chave, grupo] of porModalidade) {
    saida[chave] = agregar(grupo.linhas, grupo.receitas);
  }
  return saida;
}

/**
 * Rentabilidade por item/produto. Só calcula margem quando o próprio item traz
 * a receita; nunca rateia a receita do combo entre componentes por estimativa.
 */
export function rentabilidadePorProduto(
  vendas: readonly VendaCmv[],
  opcoes: { idsTeste?: ReadonlySet<string> } = {},
): Record<string, ResultadoRentabilidade> {
  const idsTeste = opcoes.idsTeste ?? new Set<string>();
  const grupos = new Map<
    string,
    { custo: number; receita: number | null; completo: boolean; vendas: number }
  >();

  for (const venda of vendas) {
    if (venda.cancelada || venda.devolvida || venda.reconhecida === false) continue;
    const identificadores = [venda.vendaId, venda.pedidoId ?? null];
    if (identificadores.some((id) => id != null && idsTeste.has(id))) continue;
    for (const item of venda.itens) {
      const unitario = custoUnitarioValido(item.custoUnitario);
      const quantidade = Math.max(0, numero(item.quantidade));
      if (unitario == null || quantidade <= 0) continue;
      const atual = grupos.get(item.id) ?? {
        custo: 0,
        receita: 0 as number | null,
        completo: true,
        vendas: 0,
      };
      atual.custo += unitario * quantidade;
      atual.vendas += 1;
      if (item.receita == null) atual.receita = null;
      else if (atual.receita != null) atual.receita += Math.max(0, numero(item.receita));
      if (item.status === "parcial" || item.status === "desconhecido") atual.completo = false;
      grupos.set(item.id, atual);
    }
  }

  const saida: Record<string, ResultadoRentabilidade> = {};
  for (const [id, grupo] of grupos) {
    const status: StatusCusto = grupo.completo ? "confirmado" : "parcial";
    const custo = status === "confirmado" ? grupo.custo : null;
    const receita = grupo.receita;
    const margem = custo == null || receita == null ? null : receita - custo;
    saida[id] = {
      status,
      custo,
      custoParcial: grupo.custo,
      receita,
      margem,
      margemPct: margem != null && receita != null && receita > 0 ? (margem / receita) * 100 : null,
      vendas: grupo.vendas,
    };
  }
  return saida;
}
