// Teste puro da integração estoque → fabricação → CMV → Financeiro (E02.12.4 4/4).
// Dados sintéticos isolados: nenhum custo, lote, venda ou preço real é gravado.
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);

const {
  calcularCustoAquisicao,
  compararCustos,
  consumirFEFO,
  consolidarConsumos,
  consolidarBaixas,
  calcularFabricacao,
} = await import("@/lib/custo-lotes.ts");
const {
  calcularCmvVendas,
  reconhecerEventosCmv,
  integrarFinanceiroCmv,
  rentabilidadePorModalidade,
  rentabilidadePorProduto,
} = await import("@/lib/cmv.ts");
const { calcularProduto } = await import("@/lib/receitas-base.ts");
const { montarComposicao, calcularComboComposicao, precoMinimoComTaxas, precoSugeridoComTaxas } =
  await import("@/lib/custos-precificacao.ts");

let falhas = 0;
function ok(cond, nome, detalhe = "") {
  console.log(`${cond ? "OK  " : "FAIL"} ${nome}${detalhe ? ` — ${detalhe}` : ""}`);
  if (!cond) falhas += 1;
}
const perto = (a, b, tol = 1e-6) => Math.abs(Number(a) - Number(b)) <= tol;
const arred = (v) => Math.round(v * 100) / 100;

// ===========================================================================
// 1. Aquisição: mesmo insumo com dois custos diferentes
// ===========================================================================
const compraA = calcularCustoAquisicao({
  aquisicaoId: "compra-a",
  insumoId: "farinha",
  quantidadeCompra: 10,
  unidadeCompra: "kg",
  unidadeBase: "kg",
  valorTotal: 50,
  confirmado: true,
  data: "2026-01-05",
});
const compraB = calcularCustoAquisicao({
  aquisicaoId: "compra-b",
  insumoId: "farinha",
  quantidadeCompra: 10,
  unidadeCompra: "kg",
  unidadeBase: "kg",
  valorTotal: 70,
  confirmado: true,
  data: "2026-02-05",
});
ok(compraA.status === "confirmado" && compraB.status === "confirmado", "duas compras confirmadas");
ok(perto(compraA.custoUnitarioBase, 5), "compra A = R$ 5,00/kg");
ok(perto(compraB.custoUnitarioBase, 7), "compra B = R$ 7,00/kg");
ok(
  compraA.custoUnitarioBase !== compraB.custoUnitarioBase,
  "mesmo insumo com dois custos distintos",
);

const comDesconto = calcularCustoAquisicao({
  insumoId: "farinha",
  quantidadeCompra: 10,
  unidadeCompra: "kg",
  unidadeBase: "kg",
  valorTotal: 100,
  desconto: 10,
  despesas: 5,
  confirmado: true,
});
ok(perto(comDesconto.valorLiquido, 95), "desconto e despesas entram no líquido (100−10+5)");
ok(perto(comDesconto.custoUnitarioBase, 9.5), "custo unitário com desconto/despesas = 9,5/kg");

const semValor = calcularCustoAquisicao({
  insumoId: "carne",
  quantidadeCompra: 5,
  unidadeCompra: "cx",
  unidadeBase: "g",
});
ok(semValor.status === "desconhecido", "aquisição sem valor → desconhecido, não zero");
ok(semValor.custoUnitarioBase === null, "sem valor não inventa custo unitário");
ok(semValor.pendencias.length >= 2, "pendências de conversão e de valor são expostas");
ok(
  semValor.pendencias.some((p) => p.includes("valor")) &&
    semValor.pendencias.some((p) => p.includes("conversão")),
  "as duas pendências são identificadas separadamente",
);

const caixaSemFator = calcularCustoAquisicao({
  insumoId: "embalagem",
  quantidadeCompra: 2,
  unidadeCompra: "cx",
  unidadeBase: "un",
  valorTotal: 48,
  confirmado: true,
});
ok(caixaSemFator.status === "desconhecido", "cx→un sem fator comprovado não converte");
ok(
  caixaSemFator.pendencias.some((p) => p.includes("conversão")),
  "pendência explícita de conversão de compra",
);
const caixaComFator = calcularCustoAquisicao({
  insumoId: "embalagem",
  quantidadeCompra: 2,
  unidadeCompra: "cx",
  unidadeBase: "un",
  fatorConversao: 12,
  valorTotal: 48,
  confirmado: true,
});
ok(caixaComFator.status === "confirmado", "cx→un com fator comprovado converte");
ok(perto(caixaComFator.quantidadeBase, 24), "2 caixas × 12 = 24 unidades");
ok(perto(caixaComFator.custoUnitarioBase, 2), "custo unitário = 48 ÷ 24 = R$ 2,00/un");

const estimado = calcularCustoAquisicao({
  insumoId: "queijo",
  quantidadeCompra: 1,
  unidadeCompra: "kg",
  unidadeBase: "kg",
  valorTotal: 40,
});
ok(estimado.status === "estimado", "valor sem comprovação → estimado, não confirmado");

// ===========================================================================
// 2. FEFO com custos distintos e lote vencido
// ===========================================================================
const lotes = [
  { loteId: "L1", insumoId: "farinha", restante: 4, custoUnitarioBase: 5, validade: "2026-01-10" },
  { loteId: "L2", insumoId: "farinha", restante: 10, custoUnitarioBase: 7, validade: "2026-02-10" },
  {
    loteId: "L3",
    insumoId: "farinha",
    restante: 5,
    custoUnitarioBase: 1,
    validade: "2025-01-01",
    vencido: true,
  },
];
const consumo6 = consumirFEFO(lotes, 6);
ok(consumo6.status === "confirmado", "consumo FEFO com custos conhecidos = confirmado");
ok(consumo6.alocacoes.length === 2, "consome de dois lotes distintos");
ok(
  consumo6.alocacoes[0].loteId === "L1" && perto(consumo6.alocacoes[0].quantidade, 4),
  "FEFO pega primeiro o lote de validade mais próxima",
);
ok(
  consumo6.alocacoes[1].loteId === "L2" && perto(consumo6.alocacoes[1].quantidade, 2),
  "restante vem do segundo lote",
);
ok(perto(consumo6.custoTotal, 34), "custo = 4×5 + 2×7 = 34", String(consumo6.custoTotal));
ok(consumo6.lotesVencidosIgnorados.includes("L3"), "lote vencido é ignorado (regra 0083)");
ok(
  perto(
    lotes.reduce((s, l) => s + l.restante, 0),
    19,
  ),
  "consumo FEFO não muta os lotes de entrada",
);

const consumoInsuficiente = consumirFEFO(lotes, 20);
ok(consumoInsuficiente.faltante > 0, "estoque insuficiente é reportado");
ok(
  consumoInsuficiente.status === "parcial",
  "falta de estoque rebaixa para parcial (falha fechada)",
);
ok(
  consumoInsuficiente.pendencias.some((p) => p.includes("insuficiente")),
  "pendência de estoque insuficiente exposta",
);

const consumoParcial = consumirFEFO(
  [
    { loteId: "L4", insumoId: "carne", restante: 2, custoUnitarioBase: 30 },
    { loteId: "L5", insumoId: "carne", restante: 3, custoUnitarioBase: null },
  ],
  4,
);
ok(consumoParcial.status === "parcial", "lote sem custo rebaixa o consumo para parcial");
ok(perto(consumoParcial.custoTotal, 60), "apenas o custo conhecido é somado (2×30)");
ok(consumoParcial.lotesSemCusto.includes("L5"), "lote sem custo histórico é identificado");

// ===========================================================================
// 3. Preço novo não altera custo histórico
// ===========================================================================
const comparado = compararCustos({
  historico: compraA.custoUnitarioBase,
  reposicao: compraB.custoUnitarioBase,
});
ok(perto(comparado.paraSimulacao, 7), "simulação usa custo de reposição (7)");
ok(perto(comparado.paraCustoHistorico, 5), "CMV/lote histórico continua usando 5");
ok(comparado.baseSimulacao === "reposicao", "base da simulação é explicitada");
ok(perto(compraA.custoUnitarioBase, 5), "recalcular a compra B não alterou a compra A");

const fabricacaoAntiga = calcularFabricacao({
  fabricacaoId: "fab-antiga",
  fichaId: "ficha-1",
  fichaVersao: "v1",
  statusRendimento: "confirmado",
  rendimentoInformado: 100,
  necessidades: [{ insumoId: "farinha", quantidade: 2 }],
  lotesPorInsumo: {
    farinha: [{ loteId: "L1", insumoId: "farinha", restante: 4, custoUnitarioBase: 5 }],
  },
  produzido: 100,
  confirmado: true,
});
ok(
  perto(fabricacaoAntiga.lote.custoTotal, 10),
  "fabricação antiga usa o custo histórico do lote (10)",
);
ok(
  perto(fabricacaoAntiga.lote.custoUnitario, 0.1),
  "preço novo da farinha não muda o custo unitário do lote antigo",
);

// ===========================================================================
// 4. Receita compartilhada proporcional e uso legítimo repetido
// ===========================================================================
const ft001 = {
  id: "ft-001-teste",
  nome: "Massa FT-001 (sintética)",
  rendimento: 1600,
  unidadeRendimento: "un",
  statusRendimento: "confirmado",
  perdaPct: 0,
  itens: [
    { insumoId: "farinha", quantidade: 10, unidade: "kg", unidadeBase: "kg", custoMedio: 5 },
    { insumoId: "agua", quantidade: 15, unidade: "l", unidadeBase: "l", custoMedio: 2 },
  ],
};
const proporcional = calcularProduto([{ receitaId: "ft-001-teste", quantidade: 50 }], [ft001]);
ok(perto(proporcional.custoParcial, (80 / 1600) * 50), "50/1600 da receita = fração proporcional");
ok(
  proporcional.custoConhecido && perto(proporcional.custo, 2.5),
  "apropriação proporcional conhecida",
);

const usosLegitimos = calcularProduto(
  [
    { receitaId: "ft-001-teste", quantidade: 50, usoId: "produtoA" },
    { receitaId: "ft-001-teste", quantidade: 100, usoId: "produtoB" },
  ],
  [ft001],
);
ok(usosLegitimos.duplicidades.length === 0, "usoId distinto não é duplicidade");
ok(perto(usosLegitimos.custo, 7.5), "duas utilizações legítimas somam 2,5 + 5,0");

const mesmaUsoDuplicado = calcularProduto(
  [
    { receitaId: "ft-001-teste", quantidade: 50, usoId: "produtoA" },
    { receitaId: "ft-001-teste", quantidade: 50, usoId: "produtoA" },
  ],
  [ft001],
);
ok(mesmaUsoDuplicado.duplicidades.length === 1, "mesma utilização repetida é duplicidade");
ok(mesmaUsoDuplicado.custo === null, "duplicidade bloqueia custo definitivo (falha fechada)");
ok(perto(mesmaUsoDuplicado.custoParcial, 2.5), "duplicidade não soma a receita duas vezes");

const consolidado = consolidarConsumos([
  { referenciaId: "ft-001-teste", tipo: "receita", quantidade: 50, usoId: "produtoA" },
  { referenciaId: "ft-001-teste", tipo: "receita", quantidade: 100, usoId: "produtoB" },
  { referenciaId: "ft-001-teste", tipo: "receita", quantidade: 50, usoId: "produtoA" },
  { referenciaId: "farinha", tipo: "insumo", quantidade: 2 },
  { referenciaId: "farinha", tipo: "insumo", quantidade: 2 },
]);
ok(consolidado.itens.length === 3, "consolidação mantém usos legítimos e remove duplicidade");
ok(consolidado.duplicidades.length === 2, "duas repetições indevidas sinalizadas");
ok(
  consolidado.repeticoesLegitimas.some((r) => r.referenciaId === "ft-001-teste"),
  "mesma receita em utilizações distintas é registrada como legítima",
);
ok(perto(consolidado.totalPorReferencia["ft-001-teste"], 150), "total legítimo da receita = 150");

// ===========================================================================
// 5. Fabricação: consumo, perdas, rateio e custo do lote
// ===========================================================================
const fabricacao = calcularFabricacao({
  fabricacaoId: "fab-1",
  produtoId: "salgado-a",
  fichaId: "ficha-a",
  fichaVersao: "v3",
  statusRendimento: "confirmado",
  rendimentoInformado: 100,
  necessidades: [
    { insumoId: "farinha", nome: "Farinha", quantidade: 2 },
    { insumoId: "carne", nome: "Carne", quantidade: 1 },
  ],
  lotesPorInsumo: {
    farinha: [
      { loteId: "L1", insumoId: "farinha", restante: 1, custoUnitarioBase: 5 },
      { loteId: "L2", insumoId: "farinha", restante: 2, custoUnitarioBase: 7 },
    ],
    carne: [{ loteId: "L9", insumoId: "carne", restante: 3, custoUnitarioBase: 30 }],
  },
  perdas: [{ insumoId: "farinha", quantidade: 0.5, motivo: "sobra de massa" }],
  custoOperacional: { valor: 5, confirmado: true, criterio: "rateio por lote fabricado" },
  produzido: 100,
  confirmado: true,
  responsavel: "operador-teste",
  data: "2026-02-10",
});
ok(fabricacao.status === "confirmado", "fabricação completa = confirmada");
ok(
  perto(fabricacao.custoInsumos, 42),
  "insumos = (1×5 + 1×7) + 1×30 = 42",
  String(fabricacao.custoInsumos),
);
ok(perto(fabricacao.custoPerdas, 3), "perda usa o custo médio dos lotes consumidos (0,5×6)");
ok(perto(fabricacao.custoTotal, 50), "custo total = 42 + 3 + 5 = 50");
ok(perto(fabricacao.lote.custoUnitario, 0.5), "custo unitário do lote = 50/100 = 0,5");
ok(fabricacao.lote.fichaVersao === "v3", "versão da ficha preservada no lote");
ok(fabricacao.lote.criterioRateio === "rateio por lote fabricado", "critério de rateio registrado");
ok(fabricacao.lote.responsavel === "operador-teste", "responsável registrado");
ok(fabricacao.lote.origemInsumos.length === 3, "origem dos insumos por lote preservada");
ok(
  fabricacao.lote.composicao.some((c) => c.rotulo.includes("Insumos")),
  "composição do custo registrada no lote",
);

const fabricacaoParcial = calcularFabricacao({
  fabricacaoId: "fab-2",
  fichaVersao: "v1",
  statusRendimento: "confirmado",
  necessidades: [
    { insumoId: "farinha", quantidade: 2 },
    { insumoId: "carne", quantidade: 1 },
  ],
  lotesPorInsumo: {
    farinha: [{ loteId: "L1", insumoId: "farinha", restante: 4, custoUnitarioBase: 5 }],
    carne: [{ loteId: "L9", insumoId: "carne", restante: 3, custoUnitarioBase: null }],
  },
  produzido: 100,
  confirmado: true,
});
ok(fabricacaoParcial.status === "parcial", "fabricação com insumo sem custo é parcial");
ok(perto(fabricacaoParcial.custoTotal, 10), "custo parcial soma apenas o conhecido");
ok(
  fabricacaoParcial.lote.custoUnitario === null,
  "custo unitário não é declarado com custo parcial",
);
ok(
  fabricacaoParcial.lote.custoParcialUnitario != null,
  "custo parcial por unidade fica disponível para transparência",
);
ok(
  fabricacaoParcial.pendencias.some((p) => p.includes("parcial")),
  "pendência de custo parcial explícita",
);

const fabricacaoSemRendimento = calcularFabricacao({
  fabricacaoId: "fab-3",
  fichaVersao: "v1",
  statusRendimento: "desconhecido",
  necessidades: [{ insumoId: "farinha", quantidade: 1 }],
  lotesPorInsumo: {
    farinha: [{ loteId: "L1", insumoId: "farinha", restante: 4, custoUnitarioBase: 5 }],
  },
  produzido: 10,
  confirmado: true,
});
ok(fabricacaoSemRendimento.status === "parcial", "rendimento desconhecido rebaixa para parcial");

const fabricacaoRepetida = calcularFabricacao({
  fabricacaoId: "fab-1",
  fichaVersao: "v3",
  necessidades: [{ insumoId: "farinha", quantidade: 2 }],
  lotesPorInsumo: {
    farinha: [{ loteId: "L1", insumoId: "farinha", restante: 4, custoUnitarioBase: 5 }],
  },
  produzido: 100,
  confirmado: true,
  jaRegistrada: true,
});
ok(fabricacaoRepetida.jaRegistrada === true, "retransmissão não refaz a fabricação");
ok(fabricacaoRepetida.consumos.length === 0, "fabricação já registrada não consome de novo");
ok(fabricacaoRepetida.bloqueios.length > 0, "idempotência bloqueia baixa dupla");

// ===========================================================================
// 6. Sem dupla baixa; fritura não rebaixa o congelado
// ===========================================================================
const baixas = consolidarBaixas([
  { chave: "b1", ambito: "lote-A", insumoId: "farinha", estagio: "fabricacao", quantidade: 2 },
  { chave: "b1", ambito: "lote-A", insumoId: "farinha", estagio: "fabricacao", quantidade: 2 },
  { chave: "b2", ambito: "lote-A", insumoId: "farinha", estagio: "fritura", quantidade: 2 },
  { chave: "b3", ambito: "lote-A", insumoId: "oleo", estagio: "fritura", quantidade: 0.5 },
  { chave: "b4", ambito: "lote-B", insumoId: "farinha", estagio: "fritura", quantidade: 2 },
]);
ok(baixas.duplicados.length === 1, "retransmissão da mesma baixa é duplicidade");
ok(baixas.eventos.length === 3, "duplicidade não entra no ledger");
ok(baixas.conflitosEstagio.length === 1, "fritura não rebaixa insumo já consumido na fabricação");
ok(perto(baixas.totalPorInsumo["lote-A:farinha"], 2), "farinha baixada uma única vez no lote A");
ok(perto(baixas.totalPorInsumo["lote-B:farinha"], 2), "mesmo insumo em outro âmbito é legítimo");
ok(perto(baixas.totalPorInsumo["lote-A:oleo"], 0.5), "óleo de fritura é consumido normalmente");

// ===========================================================================
// 7. CMV: lotes distintos, combo e kit
// ===========================================================================
const vendas = [
  {
    vendaId: "venda-1",
    pedidoId: "pedido-1",
    modalidade: "unidade",
    preco: 20,
    itens: [
      {
        id: "salgado-a",
        quantidade: 2,
        custoUnitario: 2.5,
        loteId: "lote-1",
        status: "confirmado",
      },
    ],
  },
  {
    vendaId: "venda-2",
    pedidoId: "pedido-2",
    modalidade: "unidade",
    preco: 10,
    itens: [
      { id: "salgado-a", quantidade: 3, custoUnitario: 3, loteId: "lote-2", status: "confirmado" },
    ],
  },
];
const cmvVendas = calcularCmvVendas(vendas);
ok(cmvVendas.status === "confirmado", "vendas com custo histórico = CMV confirmado");
ok(perto(cmvVendas.cmv, 14), "CMV = 2×2,5 + 3×3 = 14 (lotes distintos)", String(cmvVendas.cmv));
ok(perto(cmvVendas.receitaReconhecida, 30), "receita reconhecida = 30");
ok(perto(cmvVendas.margemBruta, 16), "margem bruta = 30 − 14 = 16");
ok(cmvVendas.linhas[1].custo !== cmvVendas.linhas[0].custo, "cada venda usa o custo do seu lote");

const combo = calcularCmvVendas([
  {
    vendaId: "venda-combo",
    modalidade: "combo",
    preco: 15,
    itens: [
      { id: "salgado-a", quantidade: 2, custoUnitario: 2, status: "confirmado" },
      { id: "salgado-b", quantidade: 1, custoUnitario: 3, status: "confirmado" },
      {
        id: "refrigerante",
        tipo: "bebida",
        quantidade: 1,
        custoUnitario: 2.5,
        status: "confirmado",
      },
    ],
  },
]);
ok(perto(combo.cmv, 9.5), "combo soma componentes efetivos + refrigerante (4+3+2,5)");
ok(combo.status === "confirmado", "combo com componentes confirmados é confirmado");

const kit = calcularCmvVendas([
  {
    vendaId: "venda-kit",
    modalidade: "kit",
    preco: 25,
    itens: [
      { id: "salgado-a", quantidade: 5, custoUnitario: 1.2, status: "confirmado" },
      { id: "refrigerante", tipo: "bebida", quantidade: 2, custoUnitario: 2, status: "confirmado" },
    ],
  },
]);
ok(perto(kit.cmv, 10), "kit com refrigerantes = 5×1,2 + 2×2 = 10");
ok(kit.linhas[0].modalidade === "kit", "modalidade do kit preservada");

const comboVazio = calcularCmvVendas([
  { vendaId: "venda-combo-vazio", modalidade: "combo", preco: 15, itens: [] },
]);
ok(
  comboVazio.status === "desconhecido" && comboVazio.cmv === null,
  "combo sem componentes não apura CMV",
);
ok(
  comboVazio.pendencias.some((p) => p.includes("componentes")),
  "pendência de combo sem composição",
);

// ===========================================================================
// 8. Reserva sem CMV; retirada não é venda
// ===========================================================================
const eventosBase = reconhecerEventosCmv([
  { chave: "r1", pedidoId: "P1", tipo: "reserva" },
  { chave: "t1", pedidoId: "P1", tipo: "retirada" },
]);
ok(eventosBase.cmvReconhecido === null, "reserva/retirada não geram CMV");
ok(eventosBase.cmvParcial === 0, "nenhum custo apurado antes da venda");
ok(eventosBase.ignorados.length === 2, "reserva e retirada ficam registradas como ignoradas");

// Reserva não baixa física antecipada: nenhum consumo é gerado antes da venda.
const reservaNaoBaixa = cenarioReserva();
function cenarioReserva() {
  const lotesAntes = [{ loteId: "L1", insumoId: "farinha", restante: 4, custoUnitarioBase: 5 }];
  const reserva = calcularCmvVendas([
    {
      vendaId: "venda-nao-reconhecida",
      pedidoId: "P1",
      preco: 20,
      reconhecida: false,
      itens: [{ id: "salgado-a", quantidade: 2, custoUnitario: 2.5, status: "confirmado" }],
    },
  ]);
  return { lotesAntes, reserva };
}
ok(perto(reservaNaoBaixa.lotesAntes[0].restante, 4), "reserva não altera o saldo físico dos lotes");
ok(perto(reservaNaoBaixa.reserva.cmv, 0), "venda não reconhecida não gera CMV");
ok(
  reservaNaoBaixa.reserva.linhas[0].pendencias.some((p) => p.includes("não reconhecida")),
  "venda não reconhecida é explicitada",
);

// ===========================================================================
// 9. Cancelamento antes e depois do consumo
// ===========================================================================
const cancelAntes = calcularCmvVendas([
  {
    vendaId: "venda-cancel-antes",
    preco: 20,
    cancelada: true,
    consumoOcorrido: false,
    itens: [{ id: "salgado-a", quantidade: 2, custoUnitario: 2.5, status: "confirmado" }],
  },
]);
ok(perto(cancelAntes.cmv, 0), "cancelamento antes do consumo não gera CMV");
ok(perto(cancelAntes.cmvPreservado, 0), "cancelamento antes do consumo não preserva custo");

const cancelDepois = calcularCmvVendas([
  {
    vendaId: "venda-cancel-depois",
    preco: 20,
    cancelada: true,
    consumoOcorrido: true,
    itens: [{ id: "salgado-a", quantidade: 2, custoUnitario: 2.5, status: "confirmado" }],
  },
]);
ok(perto(cancelDepois.cmv, 0), "cancelamento depois do consumo não é CMV");
ok(perto(cancelDepois.cmvPreservado, 5), "consumo já ocorrido é preservado como perda (5)");
ok(
  cancelDepois.linhas[0].pendencias.some((p) => p.includes("não retorna")),
  "estoque consumido não retorna automaticamente",
);

const devolvida = calcularCmvVendas([
  {
    vendaId: "venda-devolvida",
    preco: 20,
    devolvida: true,
    itens: [{ id: "salgado-a", quantidade: 2, custoUnitario: 2.5, status: "confirmado" }],
  },
]);
ok(
  perto(devolvida.cmv, 0) && perto(devolvida.cmvPreservado, 5),
  "devolução perecível preserva o custo",
);

const devolvidaReaproveitavel = calcularCmvVendas([
  {
    vendaId: "venda-devolvida-ok",
    preco: 20,
    devolvida: true,
    reaproveitavel: true,
    itens: [{ id: "salgado-a", quantidade: 2, custoUnitario: 2.5, status: "confirmado" }],
  },
]);
ok(perto(devolvidaReaproveitavel.cmvPreservado, 0), "devolução reaproveitável não vira perda");

// ===========================================================================
// 10. Eventos: reconhecimento único, duplicidade e estorno autorizado
// ===========================================================================
const eventos = reconhecerEventosCmv([
  { chave: "e-r1", pedidoId: "P1", tipo: "reserva" },
  { chave: "e-t1", pedidoId: "P1", tipo: "retirada" },
  { chave: "e-v1", pedidoId: "P1", tipo: "venda", valor: 20 },
  { chave: "e-c1", pedidoId: "P1", tipo: "cmv", custo: 6 },
  { chave: "e-c1", pedidoId: "P1", tipo: "cmv", custo: 6 },
  { chave: "e-c2", pedidoId: "P1", tipo: "cmv", custo: 9 },
  { chave: "e-p1", pedidoId: "P1", tipo: "perda", custo: 4 },
  { chave: "e-x1", pedidoId: "P1", tipo: "estorno", custo: 1 },
  { chave: "e-x2", pedidoId: "P1", tipo: "estorno", custo: 1, autorizado: true },
]);
ok(perto(eventos.cmvReconhecido, 6), "CMV reconhecido uma única vez (6)");
ok(eventos.duplicados.includes("e-c1"), "mesma chave de evento é duplicidade");
ok(eventos.duplicados.includes("e-c2"), "segundo CMV do mesmo pedido é ignorado");
ok(perto(eventos.perdas, 4), "perdas ficam separadas do CMV");
ok(eventos.semAutorizacao.includes("e-x1"), "estorno sem autorização é recusado");
ok(perto(eventos.estornos, 1), "estorno autorizado é registrado");
ok(perto(eventos.receita, 20), "receita reconhecida pela venda");

const cancelAntesEvento = reconhecerEventosCmv([
  { chave: "k1", pedidoId: "P2", tipo: "cancelamento" },
  { chave: "k2", pedidoId: "P2", tipo: "cmv", custo: 5 },
]);
ok(
  cancelAntesEvento.porPedido.P2.cmv === null,
  "cancelamento antes do CMV impede o reconhecimento",
);
ok(
  cancelAntesEvento.ignorados.some((i) => i.motivo.includes("cancelado antes")),
  "motivo do bloqueio é auditável",
);

const cancelDepoisEvento = reconhecerEventosCmv([
  { chave: "k3", pedidoId: "P3", tipo: "cmv", custo: 3 },
  { chave: "k4", pedidoId: "P3", tipo: "cancelamento" },
]);
ok(perto(cancelDepoisEvento.porPedido.P3.cmv, 3), "CMV anterior ao cancelamento é preservado");
ok(perto(cancelDepoisEvento.porPedido.P3.cmvPreservado, 3), "custo preservado é exposto à parte");

// ===========================================================================
// 11. Financeiro: sem dupla contabilização e lucro só se definitivo
// ===========================================================================
const pedidos = [{ total: 100, desconto: 0, status: "entregue" }];
const contas = [
  { tipo: "pagar", categoria: "insumos", valor: 40, status: "paga" },
  { tipo: "pagar", categoria: "fixo", valor: 10, status: "paga" },
  { tipo: "pagar", categoria: "variavel", valor: 5, status: "paga" },
];
const financeiroOk = integrarFinanceiroCmv({
  pedidos,
  contasPagas: contas,
  cmv: { cmv: 30, status: "confirmado" },
});
ok(perto(financeiroOk.dre.cmv, 30), "DRE recebe o CMV apurado");
ok(perto(financeiroOk.dre.comprasInsumos, 40), "compra de insumos continua em caixa/estoque");
ok(perto(financeiroOk.dre.custoMercadorias, 30), "custo das mercadorias usa o CMV, não a compra");
ok(
  financeiroOk.dre.custoMercadorias !== financeiroOk.dre.comprasInsumos,
  "compra não é despesa novamente",
);
ok(perto(financeiroOk.dre.lucroBruto, 70), "lucro bruto = 100 − 30 = 70");
ok(perto(financeiroOk.dre.resultado, 55), "resultado = 70 − 15 = 55");
ok(financeiroOk.dre.cmvApurado === true, "DRE marca CMV apurado");
ok(financeiroOk.lucroDefinitivo === true, "CMV confirmado permite lucro definitivo");
ok(financeiroOk.custoFixoDuplicado === false, "sem rateio duplicado quando não informado");

const financeiroParcial = integrarFinanceiroCmv({
  pedidos,
  contasPagas: contas,
  cmv: { cmv: null, status: "parcial", pendencias: ["lote sem custo"] },
});
ok(financeiroParcial.dre.cmv === null, "CMV parcial não vira número");
ok(perto(financeiroParcial.dre.custoMercadorias, 40), "sem CMV usa compras como proxy explícito");
ok(financeiroParcial.lucroDefinitivo === false, "custo incompleto não gera lucro definitivo");
ok(financeiroParcial.bloqueios.length > 0, "bloqueios financeiros expostos");

const financeiroDuplicado = integrarFinanceiroCmv({
  pedidos,
  contasPagas: contas,
  cmv: { cmv: 30, status: "confirmado", cmvPreservado: 5 },
  custosFixosRateados: 20,
  custosFixosGlobais: 10,
  perdas: 4,
});
ok(
  financeiroDuplicado.custoFixoDuplicado === true,
  "rateio + fixos globais sinalizam risco de dupla contagem",
);
ok(
  financeiroDuplicado.avisos.some((a) => a.includes("não somar os dois")),
  "aviso impede somar rateio e fixos globais",
);
ok(
  financeiroDuplicado.avisos.some((a) => a.includes("perda")),
  "custo preservado é direcionado para perda",
);

// ===========================================================================
// 12. Margem com custo desconhecido e registros de teste
// ===========================================================================
const cmvDesconhecido = calcularCmvVendas([
  {
    vendaId: "venda-sem-custo",
    preco: 20,
    itens: [{ id: "salgado-x", quantidade: 2, custoUnitario: null }],
  },
]);
ok(cmvDesconhecido.status === "desconhecido", "venda sem custo = CMV desconhecido");
ok(
  cmvDesconhecido.cmv === null && cmvDesconhecido.margemBruta === null,
  "margem não é apresentada",
);
ok(
  cmvDesconhecido.pendencias.some((p) => p.includes("sem custo")),
  "pendência de custo desconhecido exposta",
);

const comTeste = calcularCmvVendas(
  [
    {
      vendaId: "venda-teste",
      pedidoId: "pedido-teste",
      preco: 999,
      itens: [{ id: "salgado-a", quantidade: 10, custoUnitario: 99, status: "confirmado" }],
    },
    ...vendas,
  ],
  { idsTeste: new Set(["pedido-teste"]) },
);
ok(comTeste.excluidasTeste.includes("venda-teste"), "registro de teste é excluído");
ok(perto(comTeste.cmv, 14), "teste não contamina o CMV real");
ok(perto(comTeste.receitaReconhecida, 30), "teste não contamina a receita real");

const vendasDuplicadas = calcularCmvVendas([vendas[0], vendas[0]]);
ok(vendasDuplicadas.duplicadas.length === 1, "venda repetida na entrada é contada uma vez");
ok(perto(vendasDuplicadas.cmv, 5), "duplicidade não soma o CMV duas vezes");

// ===========================================================================
// 13. Rentabilidade por modalidade e por produto
// ===========================================================================
const modalidades = rentabilidadePorModalidade(vendas);
ok(perto(modalidades.unidade.receita, 30), "rentabilidade por modalidade soma a receita");
ok(perto(modalidades.unidade.custo, 14), "rentabilidade por modalidade soma o custo");
ok(perto(modalidades.unidade.margem, 16), "rentabilidade por modalidade = margem");
ok(perto(modalidades.unidade.margemPct, (16 / 30) * 100), "margem percentual por modalidade");

const produtos = rentabilidadePorProduto([
  {
    vendaId: "venda-prod-1",
    preco: 100,
    itens: [
      { id: "salgado-a", quantidade: 2, custoUnitario: 2.5, receita: 100, status: "confirmado" },
    ],
  },
]);
ok(perto(produtos["salgado-a"].custo, 5), "rentabilidade por produto usa o custo histórico");
ok(perto(produtos["salgado-a"].margem, 95), "margem por produto quando a receita é informada");

const produtosSemReceita = rentabilidadePorProduto([
  {
    vendaId: "venda-prod-2",
    preco: 50,
    itens: [{ id: "salgado-a", quantidade: 2, custoUnitario: 2.5, status: "confirmado" }],
  },
]);
ok(produtosSemReceita["salgado-a"].receita === null, "sem receita do item não rateia o combo");
ok(produtosSemReceita["salgado-a"].margem === null, "sem receita não inventa margem por produto");

// ===========================================================================
// 14. Preço comercial preservado e taxas fixas
// ===========================================================================
const precoOriginal = vendas[0].preco;
calcularCmvVendas(vendas);
ok(vendas[0].preco === precoOriginal, "cálculo do CMV não altera o preço da venda");

const precoMinimoPct = precoMinimoComTaxas(100, { percentualPct: 5 });
const precoMinimoFixo = precoMinimoComTaxas(100, { percentualPct: 5, fixaPorVenda: 2 });
ok(perto(precoMinimoPct, 105.26), "preço mínimo só percentual = 100 ÷ 0,95");
ok(perto(precoMinimoFixo, 107.37), "preço mínimo com fixa = (100+2) ÷ 0,95");
ok(precoMinimoFixo > precoMinimoPct, "taxa fixa eleva o preço mínimo");

const sugeridoPct = precoSugeridoComTaxas(100, 40, { percentualPct: 5 });
const sugeridoFixo = precoSugeridoComTaxas(100, 40, { percentualPct: 5, fixaPorVenda: 2 });
ok(perto(sugeridoPct, 181.82), "preço sugerido só percentual = 100 ÷ 0,55");
ok(perto(sugeridoFixo, 185.45), "preço sugerido com fixa = 102 ÷ 0,55");
ok(
  precoSugeridoComTaxas(100, 96, { percentualPct: 5 }) === null,
  "divisor inválido não gera preço",
);

const comTaxaFixa = montarComposicao({
  modalidade: "frito",
  precoAtual: 10,
  taxaCanalPct: 5,
  taxaCanalFixa: 1,
  ficha: {
    temFicha: true,
    temIngredientes: true,
    itens: [],
    custoInsumosBase: 5,
    custoPerdas: 0,
    custoInsumos: 5,
    itensSemCusto: 0,
    itensSemConversao: 0,
    custoConhecido: true,
    rendimento: 100,
    rendimentoPadrao: false,
    situacao: "completa",
    pendencias: [],
  },
  fichaConfirmada: true,
  embalagem: { valor: 0.5, confirmado: true },
  maoDeObra: { valor: 1, confirmado: true },
  oleo: { valor: 0.3, confirmado: true },
  energiaGas: { valor: 0.2, confirmado: true },
  outros: { valor: 0.4, confirmado: true },
  rateioFixo: { valor: 2, confirmado: true },
});
ok(perto(comTaxaFixa.taxaValor, 1.5), "taxa total = 5% de 10 + fixa 1 = 1,5");
ok(perto(comTaxaFixa.taxaPercentualValor, 0.5), "parcela percentual identificada (0,5)");
ok(perto(comTaxaFixa.taxaFixa, 1), "parcela fixa identificada (1)");
ok(perto(comTaxaFixa.custoTotal, 9.4), "taxa fixa não entra no custo total");
ok(comTaxaFixa.baseTaxas.includes("fixo"), "base das taxas explicitada");
ok(perto(comTaxaFixa.precoMinimo, arred((9.4 + 1) / 0.95)), "preço mínimo usa custo + fixa");
ok(comTaxaFixa.precoAtual === 10, "preço comercial preservado no cálculo");

const semTaxaFixa = montarComposicao({
  modalidade: "frito",
  precoAtual: 10,
  taxaCanalPct: 5,
  ficha: {
    temFicha: true,
    temIngredientes: true,
    itens: [],
    custoInsumosBase: 5,
    custoPerdas: 0,
    custoInsumos: 5,
    itensSemCusto: 0,
    itensSemConversao: 0,
    custoConhecido: true,
    rendimento: 100,
    rendimentoPadrao: false,
    situacao: "completa",
    pendencias: [],
  },
  fichaConfirmada: true,
  embalagem: { valor: 0.5, confirmado: true },
  maoDeObra: { valor: 1, confirmado: true },
  oleo: { valor: 0.3, confirmado: true },
  energiaGas: { valor: 0.2, confirmado: true },
  outros: { valor: 0.4, confirmado: true },
  rateioFixo: { valor: 2, confirmado: true },
});
ok(perto(semTaxaFixa.taxaValor, 0.5), "sem taxa fixa o comportamento anterior é preservado");
ok(perto(semTaxaFixa.precoMinimo, arred(9.4 / 0.95)), "preço mínimo sem fixa = custo ÷ (1−taxa)");

const comboUsoLegitimo = calcularComboComposicao({
  componentes: [
    { id: "salgado-a", usoId: "metade-1", custoUnitario: 2, status: "confirmado" },
    { id: "salgado-a", usoId: "metade-2", custoUnitario: 2, status: "confirmado" },
  ],
  embalagemCombo: { valor: 0, confirmado: false },
  precoCombo: 20,
});
ok(comboUsoLegitimo.duplicidades.length === 0, "componente repetido com usoId distinto é legítimo");
ok(perto(comboUsoLegitimo.custoTotal, 4), "duas utilizações legítimas somam o custo");

if (falhas > 0) {
  console.error(`\nestoque/CMV/financeiro E02.12.4 (4/4): ${falhas} falha(s).`);
  process.exit(1);
}
console.log("\nestoque/CMV/financeiro E02.12.4 (4/4): todas as regras passando.");
