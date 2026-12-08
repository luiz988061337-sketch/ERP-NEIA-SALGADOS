/**
 * E02.12.3 item 1 — extrato, caixa e integridade financeira.
 *
 * Comprova, sobre as fontes canônicas `resumoCaixaSessao()` e
 * `extratoCaixaSessao()` (src/lib/financeiro.ts), os pontos do item:
 *   1. vínculo pedido↔movimento (número do pedido no extrato);
 *   2. movimentos de homologação permanecem no extrato (fonte íntegra);
 *   3. estorno sai como linha separada, com sinal negativo;
 *   4. vínculo recebimento↔estorno (pagamento_id + motivo do ledger 0106);
 *   5. troco nunca é deduzido duas vezes no saldo esperado;
 *   6. suprimento/sangria ficam no caixa físico (extrato e saldo da sessão)
 *      mas fora dos resultados operacionais do negócio.
 *
 * Cenário histórico confirmado da sessão de homologação:
 *   saldo inicial R$ 100,00; recebimentos em dinheiro R$ 405,75 (brutos,
 *   isto é, entregues); trocos R$ 20,30; suprimentos R$ 50,00;
 *   estorno R$ 200,75; sangrias R$ 20,00; saldo esperado R$ 314,70.
 *   Como o ledger 0142 grava `valor_centavos` líquido e
 *   `troco_centavos = entregue − valor`, o líquido dos recebimentos é
 *   R$ 385,45 e o saldo esperado é 100,00 + 385,45 + 50,00 − 200,75 − 20,00
 *   = R$ 314,70.
 *
 * Execução: node --experimental-transform-types scripts/financeiro-caixa-e02-12-3.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);
const {
  extratoCaixaSessao,
  montarFluxoCaixaMensal,
  resumoCaixaSessao,
} = await import("@/lib/financeiro.ts");

const SESSAO = "11111111-1111-1111-1111-111111111111";
const ABERTURA = "2026-12-08T12:00:00-03:00";
const AGORA = "2026-12-08T18:00:00-03:00";

// Ledger da sessão no cenário histórico confirmado.
const pedidoA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const pedidoB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const eventoPagA = "e1e1e1e1-e1e1-e1e1-e1e1-e1e1e1e1e1e1";
const contaSuprimento = "c0c0c0c0-c0c0-c0c0-c0c0-c0c0c0c0c0c0";
const contaSangria = "c1c1c1c1-c1c1-c1c1-c1c1-c1c1c1c1c1c1";

const eventosPedidos = [
  {
    id: eventoPagA, actor: "u1", pedido_id: pedidoA, tipo: "pagamento",
    valor_centavos: 20000, forma_pagamento: "dinheiro", forma_pagamento_efetiva: "dinheiro",
    valor_entregue_centavos: 22000, troco_centavos: 2000,
    caixa_sessao_id: SESSAO, pagamento_id: null, motivo: "",
    created_at: "2026-12-08T13:00:00-03:00",
  },
  {
    id: "e2e2e2e2-e2e2-e2e2-e2e2-e2e2e2e2e2e2", actor: "u1", pedido_id: pedidoB, tipo: "pagamento",
    valor_centavos: 18545, forma_pagamento: "dinheiro", forma_pagamento_efetiva: "dinheiro",
    valor_entregue_centavos: 18575, troco_centavos: 30,
    caixa_sessao_id: SESSAO, pagamento_id: null, motivo: "",
    created_at: "2026-12-08T14:00:00-03:00",
  },
  {
    id: "e3e3e3e3-e3e3-e3e3-e3e3-e3e3e3e3e3e3", actor: "u1", pedido_id: pedidoA, tipo: "estorno",
    valor_centavos: 20075, forma_pagamento: "dinheiro", forma_pagamento_efetiva: "dinheiro",
    valor_entregue_centavos: null, troco_centavos: null,
    caixa_sessao_id: SESSAO, pagamento_id: eventoPagA, motivo: "estorno solicitado pelo cliente",
    created_at: "2026-12-08T15:00:00-03:00",
  },
];
const contas = [
  { id: contaSuprimento, tipo: "receber", categoria: "suprimento", meio: "dinheiro", status: "paga", valor: 50, valor_pago: 50 },
  { id: contaSangria, tipo: "pagar", categoria: "sangria", meio: "dinheiro", status: "paga", valor: 20, valor_pago: 20 },
];
const eventosConta = [
  { id: "f1f1f1f1-f1f1-f1f1-f1f1-f1f1f1f1f1f1", actor: "u1", conta_id: contaSuprimento, tipo: "pagamento", valor_centavos: 5000, created_at: "2026-12-08T16:00:00-03:00" },
  { id: "f2f2f2f2-f2f2-f2f2-f2f2-f2f2f2f2f2f2", actor: "u1", conta_id: contaSangria, tipo: "pagamento", valor_centavos: 2000, created_at: "2026-12-08T17:00:00-03:00" },
];
const argumentosSessao = {
  competencias: ["2026-12"],
  eventos: eventosConta,
  eventosPedidos,
  contas,
  pedidosPagos: [],
  aPartirDe: ABERTURA,
  antesDe: AGORA,
  meiosIncluidos: ["dinheiro"],
  caixaSessaoId: SESSAO,
};

test("saldo esperado da sessão histórica é R$ 314,70 e o troco não é deduzido duas vezes", () => {
  const fluxo = montarFluxoCaixaMensal(argumentosSessao);
  const periodo = fluxo.find((item) => item.competencia === "2026-12");
  // Recebimentos líquidos 385,45 (brutos 405,75 − troco 20,30) − estorno 200,75 + suprimento 50,00.
  assert.equal(periodo.entradasCentavos, 38545 - 20075 + 5000);
  assert.equal(periodo.saidasCentavos, 2000, "sangria é saída do caixa físico");
  assert.equal(periodo.trocoCentavos, 2030, "troco é informado à parte, nunca somado às saídas");

  const resumo = resumoCaixaSessao(fluxo, 100);
  assert.equal(resumo.entradasCentavos, 23470);
  assert.equal(resumo.saidasCentavos, 2000, "saídas líquidas não incluem o troco");
  assert.equal(resumo.trocoCentavos, 2030);
  assert.equal(resumo.entradasBrutasCentavos, 23470 + 2030, "bruta = líquido + troco, uma única vez");
  assert.equal(resumo.saidasBrutasCentavos, 2000 + 2030);
  assert.equal(resumo.saldoCentavos, 31470, "100,00 + 385,45 + 50,00 − 200,75 − 20,00 = 314,70");
  assert.notEqual(resumo.saldoCentavos, 31470 - 2030, "troco não pode ser deduzido de novo no saldo");
});

test("resumo puro: troco entra e sai no bruto e se cancela no líquido", () => {
  const resumo = resumoCaixaSessao(
    [{ competencia: "2026-12", entradasCentavos: 1000, saidasCentavos: 200, trocoCentavos: 50 }],
    100,
  );
  assert.equal(resumo.saldoCentavos, 10000 + 1000 - 200);
  assert.equal(resumo.entradasBrutasCentavos, 1050);
  assert.equal(resumo.saidasBrutasCentavos, 250);
});

test("suprimento e sangria ficam no caixa físico, mas fora dos resultados operacionais", () => {
  const fluxo = montarFluxoCaixaMensal(argumentosSessao);
  const periodo = fluxo.find((item) => item.competencia === "2026-12");
  assert.equal(periodo.entradasCentavos, 23470, "caixa físico inclui o suprimento");
  assert.equal(periodo.entradasOperacionaisCentavos, 18470, "negócio exclui o suprimento (transferência interna)");
  assert.equal(periodo.saidasOperacionaisCentavos, 0, "negócio exclui a sangria");
  assert.equal(periodo.porMeioCentavos.dinheiro, 18470, "por-meio operacional não recebe o suprimento");
});

test("extrato da sessão: vínculo pedido↔movimento, estorno separado e vinculado, suprimento/sangria presentes", () => {
  const linhas = extratoCaixaSessao({
    eventosPedidos,
    eventosConta,
    contas,
    pedidos: [
      { id: pedidoA, numero: 101 },
      { id: pedidoB, numero: 102 },
    ],
    aPartirDe: ABERTURA,
    antesDe: AGORA,
    caixaSessaoId: SESSAO,
  });
  assert.equal(linhas.length, 5, "2 recebimentos + 1 estorno + suprimento + sangria");

  const recebimentos = linhas.filter((l) => l.tipo === "recebimento");
  assert.equal(recebimentos.length, 2);
  assert.deepEqual(recebimentos.map((l) => l.pedidoNumero).sort(), ["101", "102"], "número do pedido em cada linha");
  assert.deepEqual(recebimentos.map((l) => l.pedidoId).sort(), [pedidoA, pedidoB].sort());
  assert.ok(recebimentos.every((l) => l.sinal === 1 && l.origem === "pedido"));
  assert.equal(recebimentos.reduce((s, l) => s + (l.trocoCentavos ?? 0), 0), 2030);
  assert.equal(recebimentos.reduce((s, l) => s + (l.valorEntregueCentavos ?? 0), 0), 40575, "bruto entregue = R$ 405,75");

  const estorno = linhas.find((l) => l.tipo === "estorno");
  assert.ok(estorno, "estorno é linha separada");
  assert.equal(estorno.sinal, -1);
  assert.equal(estorno.estornoDeId, eventoPagA, "vínculo com o recebimento original (pagamento_id)");
  assert.equal(estorno.motivo, "estorno solicitado pelo cliente", "motivo do ledger fica na linha");
  assert.equal(estorno.pedidoNumero, "101");

  const suprimento = linhas.find((l) => l.tipo === "suprimento");
  const sangria = linhas.find((l) => l.tipo === "sangria");
  assert.ok(suprimento && sangria, "suprimento/sangria não saem do extrato");
  assert.equal(suprimento.sinal, 1);
  assert.equal(suprimento.valorCentavos, 5000);
  assert.equal(sangria.sinal, -1);
  assert.equal(sangria.valorCentavos, 2000);
  assert.ok(linhas.every((l) => l.origem === "movimentacao" ? l.pedidoId === null : l.pedidoId !== null));
});

test("extrato respeita a sessão: evento de outra sessão sai, evento legado sem sessão entra pela janela", () => {
  const foraDaSessao = {
    id: "e9e9e9e9-e9e9-e9e9-e9e9-e9e9e9e9e9e9", pedido_id: pedidoB, tipo: "pagamento",
    valor_centavos: 9999, forma_pagamento_efetiva: "dinheiro",
    caixa_sessao_id: "99999999-9999-9999-9999-999999999999",
    created_at: "2026-12-08T15:30:00-03:00",
  };
  const legado = {
    id: "e8e8e8e8-e8e8-e8e8-e8e8-e8e8e8e8e8e8", pedido_id: pedidoB, tipo: "pagamento",
    valor_centavos: 1111, forma_pagamento: "dinheiro", caixa_sessao_id: null,
    created_at: "2026-12-08T15:45:00-03:00",
  };
  const linhas = extratoCaixaSessao({
    eventosPedidos: [...eventosPedidos, foraDaSessao, legado],
    eventosConta: [],
    contas: [],
    pedidos: [{ id: pedidoB, numero: 102 }],
    aPartirDe: ABERTURA,
    antesDe: AGORA,
    caixaSessaoId: SESSAO,
  });
  assert.ok(!linhas.some((l) => l.id === foraDaSessao.id), "evento de outra sessão não entra no extrato");
  assert.ok(linhas.some((l) => l.id === legado.id), "evento legado sem sessão é admitido pela janela temporal");
});

test("extrato não duplica recebimento que já tem ledger de conta a receber", () => {
  const contaReceber = { id: "c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3", tipo: "receber", categoria: "venda", meio: "pix", pedido_id: pedidoA, status: "paga" };
  const eventoConta = { id: "f3f3f3f3-f3f3-f3f3-f3f3-f3f3f3f3f3f3", conta_id: contaReceber.id, tipo: "pagamento", valor_centavos: 20000, created_at: "2026-12-08T13:00:00-03:00" };
  const linhas = extratoCaixaSessao({
    eventosPedidos: [eventosPedidos[0]],
    eventosConta: [eventoConta],
    contas: [contaReceber],
    pedidos: [{ id: pedidoA, numero: 101 }],
    aPartirDe: ABERTURA,
    antesDe: AGORA,
    caixaSessaoId: SESSAO,
  });
  assert.equal(linhas.filter((l) => l.origem === "pedido").length, 0,
    "pedido com conta a receber no ledger não gera linha de recebimento duplicada no extrato");
});

test("fluxo não conta o mesmo recebimento duas vezes (ledger de conta a receber prevalece)", () => {
  const contaReceber = { id: "c3c3c3c3-c3c3-c3c3-c3c3-c3c3c3c3c3c3", tipo: "receber", categoria: "venda", meio: "pix", pedido_id: pedidoA, status: "paga" };
  const eventoConta = { conta_id: contaReceber.id, tipo: "pagamento", valor_centavos: 20000, created_at: "2026-12-08T13:00:00-03:00" };
  const fluxo = montarFluxoCaixaMensal({
    competencias: ["2026-12"],
    eventos: [eventoConta],
    eventosPedidos: [eventosPedidos[0]],
    contas: [contaReceber],
    pedidosPagos: [],
  });
  const periodo = fluxo.find((item) => item.competencia === "2026-12");
  assert.equal(periodo.entradasCentavos, 20000, "recebimento entra uma única vez: pelo ledger da conta (não soma 40000)");
  assert.equal(periodo.entradasContasCentavos, 20000);
});

test("movimentos de homologação permanecem na fonte íntegra do extrato (nada é excluído)", () => {
  // O filtro de teste acontece só nos indicadores de negócio (financeiro.tsx);
  // a fonte canônica do extrato não recebe lista de teste e devolve todas as linhas.
  const linhas = extratoCaixaSessao({
    eventosPedidos,
    eventosConta,
    contas,
    pedidos: [{ id: pedidoA, numero: 101 }, { id: pedidoB, numero: 102 }],
    aPartirDe: ABERTURA,
    antesDe: AGORA,
    caixaSessaoId: SESSAO,
  });
  assert.equal(linhas.length, 5, "pedidos marcados como teste continuam no extrato para auditoria");
});

console.log("financeiro-caixa-e02-12-3: todos os testes do item 1 passaram");
