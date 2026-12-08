/**
 * Regras financeiras puras (Fase F): caixa, contas e conciliação.
 * Sem Supabase/React: testável em scripts/auditoria.test.mjs.
 * Convenções: valores em R$ (number); datas ISO (dia = slice 0,10).
 * Faturamento (soma de pedidos) NUNCA é confundido com recebido: só
 * pagamento_status 'pago' conta como recebido; 'pendente' é a receber.
 */

export type StatusConta = "pendente" | "paga" | "vencida" | "cancelada";

/** Esperado do caixa: inicial + entradas − saídas. */
export function saldoCaixaEsperado(inicial: number, entradas: number, saidas: number): number {
  return Number(inicial || 0) + Number(entradas || 0) - Number(saidas || 0);
}

export type ResumoCaixaSessao = {
  /** Entradas líquidas: recebimentos efetivos + suprimentos, sem o troco. */
  entradasCentavos: number;
  /** Saídas sem o troco: sangrias e pagamentos em dinheiro. */
  saidasCentavos: number;
  /** Troco efetivamente entregue, já incluído nas entradas brutas. */
  trocoCentavos: number;
  /** Dinheiro que entrou no caixa, incluindo o troco recebido do cliente. */
  entradasBrutasCentavos: number;
  /** Dinheiro que saiu do caixa, incluindo o troco devolvido. */
  saidasBrutasCentavos: number;
  /** Saldo esperado da sessão, em centavos. */
  saldoCentavos: number;
};

/**
 * Fonte financeira única da sessão: usa o fluxo completo já conciliado, que
 * inclui o ledger de pedidos (0142/0144), as movimentações de contas e as
 * baixas legadas sem duplicidade. Dashboard, Financeiro e fechamento devem
 * chamar esta função — nunca somas parciais de `entradasPedidosCentavos` ou
 * `entradasContasCentavos`, que omitem recebimentos de pedidos.
 */
export function resumoCaixaSessao(
  fluxo: ReadonlyArray<FluxoCaixaMensal>,
  saldoInicialReais: number,
): ResumoCaixaSessao {
  const entradasCentavos = fluxo.reduce((soma, item) => soma + item.entradasCentavos, 0);
  const saidasCentavos = fluxo.reduce((soma, item) => soma + item.saidasCentavos, 0);
  const trocoCentavos = fluxo.reduce((soma, item) => soma + item.trocoCentavos, 0);
  const inicialCentavos = Math.round(Number(saldoInicialReais || 0) * 100);
  // O troco é dinheiro que entrou do cliente e saiu para o cliente: soma-se a
  // ambas as visões brutas e cancela-se no líquido. Nunca é descontado duas vezes.
  return {
    entradasCentavos,
    saidasCentavos,
    trocoCentavos,
    entradasBrutasCentavos: entradasCentavos + trocoCentavos,
    saidasBrutasCentavos: saidasCentavos + trocoCentavos,
    saldoCentavos: inicialCentavos + entradasCentavos - saidasCentavos,
  };
}

export type LinhaExtratoCaixaSessao = {
  id: string;
  horario: string | null;
  origem: "pedido" | "movimentacao";
  tipo: "recebimento" | "estorno" | "suprimento" | "sangria";
  /** Pedido origem da linha (null em movimentações internas de caixa). */
  pedidoId: string | null;
  pedidoNumero: string | null;
  /** Recebimento original quando a linha é estorno (self-FK do ledger 0106). */
  estornoDeId: string | null;
  /** Motivo obrigatório do estorno, registrado no ledger. */
  motivo: string | null;
  responsavelId: string | null;
  valorEntregueCentavos: number | null;
  trocoCentavos: number | null;
  valorCentavos: number;
  sinal: 1 | -1;
};

/**
 * Extrato detalhado da sessão, derivado das mesmas fontes canônicas do fluxo.
 * Não inventa linha para pedido pendente e não repete recebimento que já tenha
 * ledger de conta: a precedência é idêntica à de `montarFluxoCaixaMensal`.
 */
export function extratoCaixaSessao(args: {
  eventosPedidos: ReadonlyArray<EventoPagamentoPedidoCaixa>;
  eventosConta: ReadonlyArray<EventoPagamentoCaixa>;
  contas: ReadonlyArray<ContaCaixaLegada & { descricao?: string | null; created_by?: string | null }>;
  pedidos: ReadonlyArray<{ id: string; numero?: number | string | null }>;
  aPartirDe?: string | null;
  antesDe?: string | null;
  caixaSessaoId?: string | null;
}): LinhaExtratoCaixaSessao[] {
  const dentroDaJanela = (createdAt: string | null | undefined) => {
    if (!createdAt) return false;
    const instante = Date.parse(createdAt);
    if (!Number.isFinite(instante)) return false;
    if (args.aPartirDe && instante < Date.parse(args.aPartirDe)) return false;
    if (args.antesDe && instante >= Date.parse(args.antesDe)) return false;
    return true;
  };
  const contas = new Map(args.contas.map((conta) => [conta.id, conta]));
  const numeros = new Map(args.pedidos.map((pedido) => [pedido.id, pedido.numero]));
  const contasComLedger = new Set(
    args.eventosConta.filter((evento) => dentroDaJanela(evento.created_at)).map((evento) => evento.conta_id),
  );
  const pedidosComContaLedger = new Set(args.contas
    .filter((conta) => conta.tipo === "receber" && conta.pedido_id && contasComLedger.has(conta.id))
    .map((conta) => conta.pedido_id as string));
  const linhas: LinhaExtratoCaixaSessao[] = [];

  for (const evento of args.eventosConta) {
    if (!dentroDaJanela(evento.created_at)) continue;
    const conta = contas.get(evento.conta_id);
    if (!conta || !["sangria", "suprimento"].includes(String(conta.categoria ?? ""))) continue;
    if (String(conta.meio ?? "outro") !== "dinheiro") continue;
    const valor = Number(evento.valor_centavos);
    if (!Number.isSafeInteger(valor) || valor <= 0 || evento.tipo !== "pagamento") continue;
    const categoria = String(conta.categoria);
    linhas.push({
      id: String(evento.id ?? evento.conta_id),
      horario: evento.created_at,
      origem: "movimentacao",
      tipo: categoria === "sangria" ? "sangria" : "suprimento",
      pedidoId: null,
      pedidoNumero: null,
      estornoDeId: null,
      motivo: null,
      responsavelId: evento.actor ?? conta.created_by ?? null,
      valorEntregueCentavos: null,
      trocoCentavos: null,
      valorCentavos: valor,
      sinal: categoria === "sangria" ? -1 : 1,
    });
  }

  for (const evento of args.eventosPedidos) {
    if (!dentroDaJanela(evento.created_at)) continue;
    if (pedidosComContaLedger.has(evento.pedido_id)) continue;
    if (args.caixaSessaoId && evento.caixa_sessao_id &&
        evento.caixa_sessao_id !== args.caixaSessaoId) continue;
    const meio = String(evento.forma_pagamento_efetiva ?? evento.forma_pagamento ?? "outro");
    if (meio !== "dinheiro") continue;
    const valor = Number(evento.valor_centavos);
    if (!Number.isSafeInteger(valor) || valor <= 0) continue;
    const sinal = evento.tipo === "pagamento" ? 1 : -1;
    linhas.push({
      id: String(evento.id ?? `${evento.pedido_id}:${evento.created_at}`),
      horario: evento.created_at,
      origem: "pedido",
      tipo: evento.tipo === "estorno" ? "estorno" : "recebimento",
      pedidoId: evento.pedido_id,
      pedidoNumero: numeros.get(evento.pedido_id) == null ? null : String(numeros.get(evento.pedido_id)),
      // Estorno fica separado e vinculado ao recebimento original (0106 exige
      // pagamento_id + motivo); o motivo fica visível para auditoria.
      estornoDeId: evento.tipo === "estorno" ? (evento.pagamento_id ?? null) : null,
      motivo: evento.motivo ?? null,
      responsavelId: evento.actor ?? null,
      valorEntregueCentavos: evento.valor_entregue_centavos == null
        ? null : Number(evento.valor_entregue_centavos),
      trocoCentavos: evento.troco_centavos == null ? null : Number(evento.troco_centavos),
      valorCentavos: valor,
      sinal,
    });
  }

  return linhas.sort((a, b) =>
    Date.parse(a.horario ?? "") - Date.parse(b.horario ?? "") || a.id.localeCompare(b.id));
}

/** Diferença da conferência: informado − esperado (0 = exato). */
export function diferencaCaixa(informado: number, esperado: number): number {
  return Number(informado || 0) - Number(esperado || 0);
}

/**
 * Status efetivo da conta: paga/cancelada prevalecem; pendente com
 * vencimento passado vira vencida. Sem vencimento = pendente.
 */
export function statusConta(
  conta: { status: string; vencimento?: string | null },
  hojeISO: string,
): StatusConta {
  if (conta.status === "paga" || conta.status === "cancelada") return conta.status;
  const hoje = String(hojeISO ?? "").slice(0, 10);
  const venc = String(conta.vencimento ?? "").slice(0, 10);
  if (venc && hoje && venc < hoje) return "vencida";
  return "pendente";
}

export type ResumoConciliacao = {
  recebido: number;
  pendente: number;
  cancelado: number;
  porMeio: Record<string, number>;
  qtdRecebido: number;
  qtdPendente: number;
};

/**
 * Conciliação por pagamento_status (nunca por existência do pedido):
 * recebido = pago (não cancelado); pendente = pendente (não cancelado);
 * cancelado soma à parte e não entra em recebido/pendente.
 */
export function resumoConciliacao(
  pedidos: {
    total?: number | null;
    pagamento_status?: string | null;
    status?: string | null;
    forma_pagamento?: string | null;
  }[],
): ResumoConciliacao {
  const r: ResumoConciliacao = {
    recebido: 0,
    pendente: 0,
    cancelado: 0,
    porMeio: {},
    qtdRecebido: 0,
    qtdPendente: 0,
  };
  for (const p of pedidos ?? []) {
    const v = Number(p.total ?? 0) || 0;
    if (p.status === "cancelado") {
      r.cancelado += v;
      continue;
    }
    if (p.pagamento_status === "pago") {
      r.recebido += v;
      r.qtdRecebido += 1;
      const meio = String(p.forma_pagamento ?? "outro");
      r.porMeio[meio] = (r.porMeio[meio] ?? 0) + v;
    } else {
      r.pendente += v;
      r.qtdPendente += 1;
    }
  }
  return r;
}

/** Soma contas por tipo, ignorando canceladas. */
export function totalContas(
  contas: { tipo?: string | null; valor?: number | null; valor_pago?: number | null; status?: string | null }[],
  tipo: "pagar" | "receber",
): number {
  return (contas ?? [])
    .filter((c) => c.tipo === tipo && c.status !== "cancelada")
    .reduce((s, c) => {
      const valor = Math.max(0, Number(c.valor ?? 0) || 0);
      const pago = Math.max(0, Number(c.valor_pago ?? 0) || 0);
      return s + Math.max(0, valor - Math.min(valor, pago));
    }, 0);
}

export type EventoPagamentoCaixa = {
  id?: string | null;
  actor?: string | null;
  conta_id: string;
  tipo: "pagamento" | "estorno";
  valor_centavos: number;
  created_at: string;
};

export type ContaCaixaLegada = {
  id: string;
  tipo?: string | null;
  categoria?: string | null;
  meio?: string | null;
  pedido_id?: string | null;
  status?: string | null;
  valor?: number | null;
  valor_pago?: number | null;
  pagamento_abertura_centavos?: number | null;
  pago_em?: string | null;
};

export type PedidoRecebidoCaixa = {
  id: string;
  total?: number | null;
  forma_pagamento?: string | null;
  pagamento_status?: string | null;
  status?: string | null;
  pagamento_em?: string | null;
};

export type EventoPagamentoPedidoCaixa = {
  id?: string | null;
  actor?: string | null;
  pedido_id: string;
  tipo: "pagamento" | "estorno";
  valor_centavos: number;
  /** Preferência registrada na criação do pedido (legado). */
  forma_pagamento?: string | null;
  /** Forma realmente usada, gravada pela 0142. Tem precedência sobre a original. */
  forma_pagamento_efetiva?: string | null;
  valor_entregue_centavos?: number | null;
  troco_centavos?: number | null;
  /** Sessão que recebeu o dinheiro (0144). Nulo em eventos legados. */
  caixa_sessao_id?: string | null;
  /** Recebimento original quando o evento é estorno (self-FK do ledger 0106). */
  pagamento_id?: string | null;
  /** Motivo do estorno (obrigatório pela constraint do ledger). */
  motivo?: string | null;
  created_at: string;
};

/**
 * Movimentos da RPC de caixa físico são transferências entre disponibilidades
 * próprias: não são receita nem despesa do fluxo financeiro consolidado.
 */
export function ehTransferenciaInternaCaixa(categoria: string | null | undefined): boolean {
  return categoria === "sangria" || categoria === "suprimento";
}

export type FluxoCaixaMensal = {
  competencia: string;
  entradasCentavos: number;
  saidasCentavos: number;
  entradasPedidosCentavos: number;
  entradasContasCentavos: number;
  saidasContasCentavos: number;
  /** Entradas de operação, excluindo suprimentos internos de caixa. */
  entradasOperacionaisCentavos: number;
  /** Pagamentos externos, excluindo sangrias internas do caixa físico. */
  saidasOperacionaisCentavos: number;
  /** Troco efetivamente devolvido; não é receita nem saída extra no líquido. */
  trocoCentavos: number;
  porMeioCentavos: Record<string, number>;
  eventosSemData: number;
  eventosContaMeioDesconhecido: number;
  pagamentos: number;
  estornos: number;
};

/** Determina competência pelo instante real, no fuso comercial da loja. */
export function competenciaSaoPaulo(instante: string | null | undefined): string | null {
  if (!instante) return null;
  const data = new Date(instante);
  if (!Number.isFinite(data.getTime())) return null;
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(data);
  const ano = partes.find((parte) => parte.type === "year")?.value;
  const mes = partes.find((parte) => parte.type === "month")?.value;
  return ano && mes ? `${ano}-${mes}` : null;
}

/**
 * Competência (AAAA-MM) de uma conta para a DRE: vencimento manda; sem ele,
 * usa a data do pagamento e, por último, a criação. Datas "YYYY-MM-DD" são
 * lidas como calendário local (não deslocam de mês no fuso da loja).
 */
export function competenciaConta(conta: {
  vencimento?: string | null;
  pago_em?: string | null;
  created_at?: string | null;
}): string | null {
  const vencimento = String(conta.vencimento ?? "").trim();
  if (/^\d{4}-\d{2}/.test(vencimento)) return vencimento.slice(0, 7);
  return competenciaSaoPaulo(conta.pago_em) ?? competenciaSaoPaulo(conta.created_at);
}

/**
 * Fluxo de caixa por competência: ledger de pagamentos/estornos tem precedência
 * sobre o agregado da conta. Para pedidos legados usa pagamento_em (nunca
 * created_at). Saldos sem timestamp confiável são contados como não atribuíveis.
 */
export function montarFluxoCaixaMensal(args: {
  competencias: string[];
  eventos: EventoPagamentoCaixa[];
  eventosPedidos?: EventoPagamentoPedidoCaixa[];
  contas: ContaCaixaLegada[];
  pedidosPagos: PedidoRecebidoCaixa[];
  pedidosPagosSemData?: number;
  aPartirDe?: string | null;
  antesDe?: string | null;
  meiosIncluidos?: string[];
  /** Quando informado, restringe eventos com sessão conhecida a esta sessão. */
  caixaSessaoId?: string | null;
}): FluxoCaixaMensal[] {
  const fluxo = new Map<string, FluxoCaixaMensal>(args.competencias.map((competencia) => [competencia, {
    competencia, entradasCentavos: 0, saidasCentavos: 0,
    entradasPedidosCentavos: 0, entradasContasCentavos: 0, saidasContasCentavos: 0,
    entradasOperacionaisCentavos: 0, saidasOperacionaisCentavos: 0, trocoCentavos: 0,
    porMeioCentavos: {},
    eventosSemData: args.pedidosPagosSemData ?? 0, eventosContaMeioDesconhecido: 0,
    pagamentos: 0, estornos: 0,
  }]));
  const contas = new Map(args.contas.map((conta) => [conta.id, conta]));
  const contasComLedger = new Set(args.eventos.map((evento) => evento.conta_id));
  const pedidosComLedger = new Set((args.eventosPedidos ?? []).map((evento) => evento.pedido_id));
  const pedidosComContaReceber = new Set(args.contas
    .filter((conta) => conta.tipo === "receber" && conta.pedido_id &&
      (contasComLedger.has(conta.id) || conta.status === "paga" || Number(conta.valor_pago ?? 0) > 0))
    .map((conta) => conta.pedido_id as string));
  const pedidosComContaLedger = new Set(args.contas
    .filter((conta) => conta.tipo === "receber" && conta.pedido_id && contasComLedger.has(conta.id))
    .map((conta) => conta.pedido_id as string));

  for (const evento of args.eventos) {
    const conta = contas.get(evento.conta_id);
    const valor = evento.valor_centavos;
    const competencia = competenciaSaoPaulo(evento.created_at);
    if (!conta || !Number.isSafeInteger(valor) || valor <= 0) continue;
    if (args.aPartirDe && Date.parse(evento.created_at) < Date.parse(args.aPartirDe)) continue;
    if (args.antesDe && Date.parse(evento.created_at) >= Date.parse(args.antesDe)) continue;
    if (!competencia) {
      for (const periodo of fluxo.values()) periodo.eventosSemData += 1;
      continue;
    }
    const periodo = fluxo.get(competencia);
    if (!periodo) continue;
    // O ledger geral não registra o meio efetivo. Os movimentos criados pela
    // RPC específica são exceção: sangria/suprimento ficam sempre em dinheiro.
    if (args.meiosIncluidos?.length) {
      const movimentoInternoEmDinheiro =
        ehTransferenciaInternaCaixa(conta.categoria) &&
        (conta.meio ?? "outro") === "dinheiro";
      if (movimentoInternoEmDinheiro) {
        // Meio conhecido: não entra em relatórios filtrados sem dinheiro.
        if (!args.meiosIncluidos.includes("dinheiro")) continue;
      } else {
        periodo.eventosContaMeioDesconhecido += 1;
        continue;
      }
    }
    const sinal = evento.tipo === "pagamento" ? 1 : evento.tipo === "estorno" ? -1 : 0;
    if (!sinal) continue;
    const cents = sinal * valor;
    if (conta.tipo === "receber") {
      periodo.entradasCentavos += cents;
      periodo.entradasContasCentavos += cents;
      // Suprimento é entrada física, mas transferência interna, não receita.
      if (!ehTransferenciaInternaCaixa(conta.categoria)) {
        periodo.entradasOperacionaisCentavos += cents;
        periodo.porMeioCentavos["outro"] = (periodo.porMeioCentavos["outro"] ?? 0) + cents;
        if (evento.tipo === "pagamento") periodo.pagamentos += 1;
        else periodo.estornos += 1;
      }
    }
    else if (conta.tipo === "pagar") {
      periodo.saidasCentavos += cents;
      periodo.saidasContasCentavos += cents;
      // Sangria é saída do caixa físico, não despesa consolidada. A despesa
      // paga com esse dinheiro deve ser lançada como conta externa separada.
      if (!ehTransferenciaInternaCaixa(conta.categoria)) {
        periodo.saidasOperacionaisCentavos += cents;
      }
    }
    else continue;
  }

  for (const conta of args.contas) {
    const temSaldoHistorico = Number(conta.pagamento_abertura_centavos ?? 0) > 0;
    if (contasComLedger.has(conta.id)) {
      if (temSaldoHistorico) {
        for (const periodo of fluxo.values()) periodo.eventosSemData += 1;
      }
      continue;
    }
    if (args.meiosIncluidos?.length && !args.meiosIncluidos.includes(conta.meio ?? "outro")) continue;
    const valorPago = conta.valor_pago == null ? 0 : Number(conta.valor_pago);
    const centavosInformados = Number.isFinite(valorPago) && valorPago > 0
      ? Math.round(valorPago * 100)
      : conta.status === "paga" ? Math.round(Number(conta.valor ?? 0) * 100) : 0;
    // Um agregado legado não informa a data de cada pagamento parcial. Mesmo
    // com pago_em, não atribuir todo o acumulado ao último evento conhecido.
    if (temSaldoHistorico || conta.status === "paga" ||
        (Number.isSafeInteger(centavosInformados) && centavosInformados > 0)) {
      for (const periodo of fluxo.values()) periodo.eventosSemData += 1;
    }
  }

  for (const evento of args.eventosPedidos ?? []) {
    // Conta a receber vinculada é a fonte financeira dessa venda. Se ambos
    // os caminhos existem, contar o ledger da conta evita duplicidade.
    if (pedidosComContaLedger.has(evento.pedido_id)) continue;
    // Eventos da 0144 carregam a sessão. Eventos legados, sem sessão, continuam
    // sendo admitidos apenas pela janela temporal da sessão em aberto.
    if (args.caixaSessaoId && evento.caixa_sessao_id &&
        evento.caixa_sessao_id !== args.caixaSessaoId) continue;
    const valor = evento.valor_centavos;
    const competencia = competenciaSaoPaulo(evento.created_at);
    if (!Number.isSafeInteger(valor) || valor <= 0) continue;
    // A 0142 grava a forma efetiva. Eventos antigos, sem essa coluna, continuam
    // usando a preferência original como fallback — sem inventar dados.
    const meio = String(evento.forma_pagamento_efetiva ?? evento.forma_pagamento ?? "outro");
    if (args.meiosIncluidos?.length && !args.meiosIncluidos.includes(meio)) continue;
    if (args.aPartirDe && Date.parse(evento.created_at) < Date.parse(args.aPartirDe)) continue;
    if (args.antesDe && Date.parse(evento.created_at) >= Date.parse(args.antesDe)) continue;
    if (!competencia) {
      for (const periodo of fluxo.values()) periodo.eventosSemData += 1;
      continue;
    }
    const periodo = fluxo.get(competencia);
    if (!periodo) continue;
    const sinal = evento.tipo === "pagamento" ? 1 : -1;
    periodo.entradasCentavos += sinal * valor;
    periodo.entradasOperacionaisCentavos += sinal * valor;
    // O líquido do ledger já é o recebimento da loja. O troco é informado
    // separadamente e não é receita: entra e sai do caixa sem virar saldo.
    if (evento.tipo === "pagamento" && meio === "dinheiro") {
      periodo.trocoCentavos += Math.max(0, Number(evento.troco_centavos ?? 0) || 0);
    }
    periodo.porMeioCentavos[meio] = (periodo.porMeioCentavos[meio] ?? 0) + sinal * valor;
    if (evento.tipo === "pagamento") periodo.pagamentos += 1;
    else periodo.estornos += 1;
  }

  for (const pedido of args.pedidosPagos) {
    if (pedido.pagamento_status !== "pago" || pedido.status === "cancelado" ||
        pedidosComContaReceber.has(pedido.id) || pedidosComLedger.has(pedido.id)) continue;
    if (args.meiosIncluidos?.length && !args.meiosIncluidos.includes(pedido.forma_pagamento ?? "outro")) continue;
    const centavos = Math.round(Number(pedido.total ?? 0) * 100);
    const competencia = competenciaSaoPaulo(pedido.pagamento_em);
    if (args.aPartirDe && Date.parse(pedido.pagamento_em ?? "") < Date.parse(args.aPartirDe)) continue;
    if (args.antesDe && Date.parse(pedido.pagamento_em ?? "") >= Date.parse(args.antesDe)) continue;
    const periodo = competencia ? fluxo.get(competencia) : undefined;
    if (!Number.isSafeInteger(centavos) || centavos <= 0) continue;
    if (periodo) {
      periodo.entradasCentavos += centavos;
      periodo.entradasOperacionaisCentavos += centavos;
      periodo.entradasPedidosCentavos += centavos;
      const meio = String(pedido.forma_pagamento ?? "outro");
      periodo.porMeioCentavos[meio] = (periodo.porMeioCentavos[meio] ?? 0) + centavos;
      periodo.pagamentos += 1;
    } else if (!competencia) {
      for (const item of fluxo.values()) item.eventosSemData += 1;
    }
  }
  return args.competencias.map((competencia) => fluxo.get(competencia) as FluxoCaixaMensal);
}

/** Categoria de conta normalizada (sem acento e sem caixa) — mesma regra da DRE. */
export function normalizarCategoriaConta(categoria: string | null | undefined): string {
  return String(categoria ?? "").trim().toLowerCase()
    .normalize("NFD").replace(/\p{M}/gu, "");
}

/**
 * Valor efetivamente pago de uma conta: nunca maior que o original, nunca
 * negativo. Linhas antigas pagas sem `valor_pago` detalhado seguem compatíveis.
 */
export function valorPagoConta(conta: {
  valor?: number | null;
  valor_pago?: number | null;
  status?: string | null;
}): number {
  const original = Math.max(0, Number(conta.valor ?? 0) || 0);
  const informado = Number(conta.valor_pago);
  if (Number.isFinite(informado) && informado > 0) return Math.min(original, informado);
  if (conta.status === "paga" || conta.valor_pago == null) return original;
  return 0;
}

export type GrupoCusto = "fixo" | "variavel" | "sem_classificacao";

/**
 * Classificação explícita usada pelos painéis de custos e pelo ponto de
 * equilíbrio. Só usa as categorias declaradas no cadastro: nada é inferido
 * por descrição e "sem classificação" permanece visível (nunca vira zero).
 */
export function classificarCusto(categoria: string | null | undefined): GrupoCusto {
  const c = normalizarCategoriaConta(categoria);
  if (["fixo", "fixos", "custo fixo", "custos fixos"].includes(c)) return "fixo";
  if (["variavel", "variaveis", "custo variavel", "custos variaveis", "insumos"].includes(c)) {
    return "variavel";
  }
  return "sem_classificacao";
}

export type ResumoCustosCompetencia = {
  /** Compras de insumos pagas (0075): estoque/caixa, não consumo. */
  insumos: number;
  /** Contas pagas classificadas como custo fixo. */
  fixos: number;
  /** Contas pagas classificadas como custo variável (sem os insumos). */
  variaveis: number;
  /** Contas pagas sem categoria de custo explícita — valor conhecido, comportamento não. */
  semClassificacao: number;
  /** Total das despesas não-insumo (equivale a `LinhaDRE.despesas`). */
  totalDespesas: number;
};

/**
 * Separa as contas pagas de uma competência em insumos, fixos, variáveis e sem
 * classificação. Suprimento/sangria e canceladas ficam fora. É a fonte única
 * usada pela DRE e pelo ponto de equilíbrio, sem duplicar custo.
 */
export function resumoCustosCompetencia(contasPagas: {
  tipo?: string | null;
  categoria?: string | null;
  valor?: number | null;
  valor_pago?: number | null;
  status?: string | null;
}[]): ResumoCustosCompetencia {
  let insumos = 0;
  let fixos = 0;
  let variaveis = 0;
  let semClassificacao = 0;
  for (const conta of contasPagas ?? []) {
    const categoria = normalizarCategoriaConta(conta.categoria);
    if (conta.tipo !== "pagar" || conta.status === "cancelada" ||
        ehTransferenciaInternaCaixa(categoria)) continue;
    const pago = valorPagoConta(conta);
    if (categoria === "insumos") {
      insumos += pago;
      continue;
    }
    const grupo = classificarCusto(categoria);
    if (grupo === "fixo") fixos += pago;
    else if (grupo === "variavel") variaveis += pago;
    else semClassificacao += pago;
  }
  return {
    insumos,
    fixos,
    variaveis,
    semClassificacao,
    totalDespesas: fixos + variaveis + semClassificacao,
  };
}

/**
 * Monta a DRE a partir dos dados brutos (Etapa P, item 7 — centralizado).
 * pedidos.total já é líquido de desconto, então a bruta recompõe
 * (total + desconto) dos não cancelados; cancelados entram só na linha
 * própria. Chamar com os mesmos critérios em todas as telas.
 *
 * Compras de insumos pagas (0075 gera a conta 'insumos' no recebimento da
 * compra) são ESTOQUE/regime de caixa, não consumo. Elas vão para
 * `comprasInsumos` e não são rotuladas como CMV. O CMV por competência só é
 * apurado quando `opcoes.cmvConsumo` traz o consumo real (fichas técnicas);
 * caso contrário fica `null` — nunca zero inventado.
 */
export function montarDRE(
  pedidos: {
    total?: number | null;
    desconto?: number | null;
    status?: string | null;
  }[],
  contasPagas: {
    tipo?: string | null;
    categoria?: string | null;
    valor?: number | null;
    valor_pago?: number | null;
    status?: string | null;
  }[],
  opcoes: { cmvConsumo?: number | null } = {},
): LinhaDRE {
  let bruta = 0;
  let cancelamentos = 0;
  let descontos = 0;
  for (const p of pedidos ?? []) {
    const t = Number(p.total ?? 0) || 0;
    if (p.status === "cancelado") {
      bruta += t;
      cancelamentos += t;
    } else {
      bruta += t + (Number(p.desconto ?? 0) || 0);
      descontos += Number(p.desconto ?? 0) || 0;
    }
  }
  let comprasInsumos = 0;
  let despesas = 0;
  const custos = resumoCustosCompetencia(contasPagas);
  comprasInsumos = custos.insumos;
  despesas = custos.totalDespesas;
  const cmvConsumo = opcoes.cmvConsumo;
  return dreMensal({
    bruta,
    cancelamentos,
    descontos,
    cmv: cmvConsumo == null ? null : Math.max(0, Number(cmvConsumo) || 0),
    comprasInsumos,
    despesas,
  });
}

export type LinhaDRE = {
  bruta: number;
  cancelamentos: number;
  descontos: number;
  liquida: number;
  /** CMV por competência (consumo/fichas). null quando não apurado. */
  cmv: number | null;
  /** true somente quando o CMV veio de consumo real. */
  cmvApurado: boolean;
  /** Compras pagas de insumos/estoque no período (regime de caixa). */
  comprasInsumos: number;
  /**
   * Custo abatido na margem: o CMV apurado ou, na falta dele, as compras de
   * insumos como proxy explicitamente rotulado. Nunca estima consumo.
   */
  custoMercadorias: number;
  lucroBruto: number;
  despesas: number;
  resultado: number;
  margemPct: number;
};

/**
 * DRE mensal com dados reais (Etapa M):
 * bruta = pedidos não cancelados; cancelamentos à parte; descontos;
 * líquida = bruta − cancelados − descontos; despesas = demais contas pagas;
 * resultado = líquida − custoMercadorias − despesas.
 * `cmv` numérico mantém o contrato anterior; quando ausente, o custo usado é
 * `comprasInsumos` (proxy explícito) e `cmvApurado` fica false.
 * Ex. prompt: 20000 − 1400 (aqui: cancel+desc) − 7000 − 6500 → 5100 (25,5%).
 */
export function dreMensal(p: {
  bruta: number;
  cancelamentos: number;
  descontos: number;
  cmv?: number | null;
  comprasInsumos?: number;
  despesas: number;
}): LinhaDRE {
  const bruta = Number(p.bruta) || 0;
  const cancelamentos = Number(p.cancelamentos) || 0;
  const descontos = Number(p.descontos) || 0;
  const comprasInsumos = Math.max(0, Number(p.comprasInsumos) || 0);
  const cmv = p.cmv == null ? null : Math.max(0, Number(p.cmv) || 0);
  const despesas = Number(p.despesas) || 0;
  const custoMercadorias = cmv ?? comprasInsumos;
  const liquida = bruta - cancelamentos - descontos;
  const lucroBruto = liquida - custoMercadorias;
  const resultado = lucroBruto - despesas;
  return {
    bruta,
    cancelamentos,
    descontos,
    liquida,
    cmv,
    cmvApurado: cmv != null,
    comprasInsumos,
    custoMercadorias,
    lucroBruto,
    despesas,
    resultado,
    margemPct: bruta > 0 ? (resultado / bruta) * 100 : 0,
  };
}

/**
 * Ponto de equilíbrio = custos fixos ÷ margem de contribuição (0-1).
 * Ex.: fixos 6000, MC 40% → R$ 15.000/mês. Null sem margem.
 */
export function pontoEquilibrio(custosFixos: number, margemContribuicao: number): number | null {
  const mc = Number(margemContribuicao) || 0;
  if (mc <= 0) return null;
  return (Number(custosFixos) || 0) / mc;
}

export type MotivoPontoEquilibrio =
  | "ok"
  | "sem_receita"
  | "margem_zero"
  | "margem_negativa"
  | "indisponivel";

export type ResumoPontoEquilibrio = {
  disponivel: boolean;
  custosFixos: number;
  custosVariaveis: number;
  margemContribuicao: number;
  /** Margem de contribuição em decimal (0-1); negativa quando o custo variável supera a receita. */
  margemPct: number;
  faturamentoRealizado: number;
  /** Faturamento necessário para cobrir os custos fixos; null quando o cálculo é inválido. */
  faturamentoNecessario: number | null;
  /** Quanto falta de faturamento para atingir o equilíbrio (nunca negativo). */
  faltaParaEquilibrio: number | null;
  /** Percentual do ponto de equilíbrio já atingido (1 = 100%). */
  percentualAtingido: number | null;
  acimaDoEquilibrio: boolean | null;
  motivo: MotivoPontoEquilibrio;
};

/**
 * Resumo completo do ponto de equilíbrio, com as mesmas regras da tela.
 * A fórmula é fixos ÷ margem decimal. Margem zero/negativa, ausência de
 * receita e dados indisponíveis não produzem número: ficam nulos com o motivo,
 * em vez de zero/Infinity inventados.
 */
export function calcularPontoEquilibrio(args: {
  custosFixos: number;
  custosVariaveis: number;
  faturamento: number;
  disponivel?: boolean;
}): ResumoPontoEquilibrio {
  const disponivel = args.disponivel !== false;
  const custosFixos = Math.max(0, Number(args.custosFixos) || 0);
  const custosVariaveis = Math.max(0, Number(args.custosVariaveis) || 0);
  const faturamentoRealizado = Math.max(0, Number(args.faturamento) || 0);
  const margemContribuicao = faturamentoRealizado - custosVariaveis;
  const margemPct = faturamentoRealizado > 0 ? margemContribuicao / faturamentoRealizado : 0;

  let motivo: MotivoPontoEquilibrio = "ok";
  if (!disponivel) motivo = "indisponivel";
  else if (faturamentoRealizado <= 0) motivo = "sem_receita";
  else if (margemPct < 0) motivo = "margem_negativa";
  else if (margemPct === 0) motivo = "margem_zero";

  const faturamentoNecessario = motivo === "ok" ? custosFixos / margemPct : null;
  const faltaParaEquilibrio = faturamentoNecessario == null
    ? null
    : Math.max(0, faturamentoNecessario - faturamentoRealizado);
  const percentualAtingido = faturamentoNecessario == null
    ? null
    : faturamentoNecessario === 0
      ? 1
      : faturamentoRealizado / faturamentoNecessario;
  const acimaDoEquilibrio = faturamentoNecessario == null
    ? null
    : faturamentoRealizado >= faturamentoNecessario;

  return {
    disponivel,
    custosFixos,
    custosVariaveis,
    margemContribuicao,
    margemPct,
    faturamentoRealizado,
    faturamentoNecessario,
    faltaParaEquilibrio,
    percentualAtingido,
    acimaDoEquilibrio,
    motivo,
  };
}

export type SimulacaoFinanceira = {
  valida: boolean;
  erros: Record<"faturamento" | "custosFixos" | "custosVariaveis" | "metaLucro", string | null>;
  faturamento: number | null;
  custosFixos: number | null;
  custosVariaveis: number | null;
  metaLucro: number | null;
  margemContribuicao: number | null;
  margemPct: number | null;
  lucroProjetado: number | null;
  pontoEquilibrio: number | null;
  faturamentoParaMeta: number | null;
  motivo: MotivoPontoEquilibrio;
};

function lerEntradaSimulacao(
  valor: string | number | null | undefined,
  opcional = false,
): { valor: number | null; erro: string | null } {
  if (valor == null || (typeof valor === "string" && valor.trim() === "")) {
    return opcional
      ? { valor: 0, erro: null }
      : { valor: null, erro: "Informe um valor." };
  }
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return { valor: null, erro: "Valor numérico inválido." };
  if (numero < 0) return { valor: null, erro: "Não pode ser negativo." };
  return { valor: numero, erro: null };
}

/**
 * Simulador financeiro (cálculo puro, sem banco): recebe apenas valores
 * digitados manualmente e devolve margem, lucro, ponto de equilíbrio e o
 * faturamento necessário para a meta de lucro. Nunca grava nem altera dados.
 */
export function simularCenario(entradas: {
  faturamento: string | number | null | undefined;
  custosFixos: string | number | null | undefined;
  custosVariaveis: string | number | null | undefined;
  metaLucro?: string | number | null;
}): SimulacaoFinanceira {
  const faturamento = lerEntradaSimulacao(entradas.faturamento);
  const custosFixos = lerEntradaSimulacao(entradas.custosFixos);
  const custosVariaveis = lerEntradaSimulacao(entradas.custosVariaveis);
  // Meta é opcional: vazio significa "empatar" (meta 0).
  const metaLucro = lerEntradaSimulacao(entradas.metaLucro, true);
  const erros = {
    faturamento: faturamento.erro,
    custosFixos: custosFixos.erro,
    custosVariaveis: custosVariaveis.erro,
    metaLucro: metaLucro.erro,
  };
  const valida = !erros.faturamento && !erros.custosFixos &&
    !erros.custosVariaveis && !erros.metaLucro;

  if (!valida) {
    return {
      valida: false,
      erros,
      faturamento: faturamento.valor,
      custosFixos: custosFixos.valor,
      custosVariaveis: custosVariaveis.valor,
      metaLucro: metaLucro.valor,
      margemContribuicao: null,
      margemPct: null,
      lucroProjetado: null,
      pontoEquilibrio: null,
      faturamentoParaMeta: null,
      motivo: "indisponivel",
    };
  }

  const resumo = calcularPontoEquilibrio({
    custosFixos: custosFixos.valor ?? 0,
    custosVariaveis: custosVariaveis.valor ?? 0,
    faturamento: faturamento.valor ?? 0,
  });
  return {
    valida: true,
    erros,
    faturamento: faturamento.valor,
    custosFixos: custosFixos.valor,
    custosVariaveis: custosVariaveis.valor,
    metaLucro: metaLucro.valor,
    margemContribuicao: resumo.margemContribuicao,
    margemPct: resumo.margemPct,
    lucroProjetado: resumo.margemContribuicao - resumo.custosFixos,
    pontoEquilibrio: resumo.faturamentoNecessario,
    faturamentoParaMeta: resumo.margemPct > 0
      ? (resumo.custosFixos + (metaLucro.valor ?? 0)) / resumo.margemPct
      : null,
    motivo: resumo.motivo,
  };
}

/**
 * 0103 — Split Produtos × Entrega dos pedidos não cancelados.
 * A taxa de entrega já entra no total do pedido; esta função apenas
 * separa as partes para exibição (Produtos + Entrega = Total).
 */
export function splitProdutosEntrega(pedidos: {
  subtotal?: number | null;
  taxa_entrega?: number | null;
  total?: number | null;
  status?: string | null;
}[]): { produtos: number; entrega: number; total: number } {
  let produtos = 0;
  let entrega = 0;
  let total = 0;
  for (const p of pedidos ?? []) {
    if (p.status === "cancelado") continue;
    produtos += Number(p.subtotal ?? 0) || 0;
    entrega += Number(p.taxa_entrega ?? 0) || 0;
    total += Number(p.total ?? 0) || 0;
  }
  return {
    produtos: Math.round(produtos * 100) / 100,
    entrega: Math.round(entrega * 100) / 100,
    total: Math.round(total * 100) / 100,
  };
}
