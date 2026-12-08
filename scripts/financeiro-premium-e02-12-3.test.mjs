/**
 * E02.12.3 item 3 — Financeiro Premium: integridade dos indicadores, DRE e fluxo.
 *
 * Cobre, sem banco e sem rede:
 *   1. competência das contas (vencimento → pagamento → criação), sem deslocar
 *      o mês por fuso em datas "YYYY-MM-DD";
 *   2. compras de insumos pagas NÃO são CMV: vão para `comprasInsumos` e o CMV
 *      por competência fica `null` até existir consumo real por ficha técnica;
 *   3. quando há CMV de consumo, ele é usado e as compras não são abatidas de novo;
 *   4. suprimento/sangria e contas a receber não entram como receita/despesa;
 *   5. pagamento parcial/estorno usam somente o valor efetivamente pago;
 *   6. fluxo de caixa conta a compra de insumos uma única vez como saída externa;
 *   7. o contrato numérico antigo de `dreMensal` continua válido;
 *   8. a rota usa a mesma competência para receita e custos, mostra a limitação
 *      do CMV e não zera dados indisponíveis.
 *
 * Execução: node --experimental-transform-types scripts/financeiro-premium-e02-12-3.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { readFileSync } from "node:fs";

register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);

const {
  competenciaConta,
  dreMensal,
  montarDRE,
  montarFluxoCaixaMensal,
  pontoEquilibrio,
} = await import("@/lib/financeiro.ts");

const rota = readFileSync(path.resolve("src/routes/financeiro.tsx"), "utf8");

test("competência da conta: vencimento manda e datas de calendário não deslocam mês", () => {
  assert.equal(competenciaConta({ vencimento: "2026-03-01" }), "2026-03");
  assert.equal(competenciaConta({ vencimento: "2026-12-31" }), "2026-12");
  // 01/03 02:30Z = 28/02 23:30 em São Paulo → competência de fevereiro.
  assert.equal(competenciaConta({ pago_em: "2026-03-01T02:30:00.000Z" }), "2026-02");
  assert.equal(competenciaConta({ created_at: "2026-03-01T03:30:00.000Z" }), "2026-03");
  assert.equal(competenciaConta({ vencimento: null, pago_em: null, created_at: null }), null);
});

test("compra de insumos paga fica separada do CMV, sem inventar custo", () => {
  const d = montarDRE(
    [{ total: 100, desconto: 10, status: "entregue" }],
    [
      { tipo: "pagar", categoria: "insumos", valor: 40, valor_pago: 40, status: "paga" },
      { tipo: "pagar", categoria: "despesas", valor: 25, valor_pago: 25, status: "paga" },
    ],
  );
  assert.equal(d.bruta, 110);
  assert.equal(d.liquida, 100);
  assert.equal(d.cmv, null, "CMV não apurado não pode virar zero");
  assert.equal(d.cmvApurado, false);
  assert.equal(d.comprasInsumos, 40);
  assert.equal(d.custoMercadorias, 40, "margem usa a compra paga como proxy explícito");
  assert.equal(d.lucroBruto, 60);
  assert.equal(d.despesas, 25);
  assert.equal(d.resultado, 35);
});

test("categoria manual 'Insumos' recebe o mesmo tratamento da conta gerada pela 0075", () => {
  const d = montarDRE([], [
    { tipo: "pagar", categoria: " Insumos ", valor: 15, valor_pago: 15, status: "paga" },
  ]);
  assert.equal(d.comprasInsumos, 15);
  assert.equal(d.despesas, 0);
  assert.equal(d.cmv, null);
});

test("CMV de consumo, quando informado, substitui o proxy e não duplica a compra", () => {
  const d = montarDRE(
    [{ total: 100, status: "recebido" }],
    [{ tipo: "pagar", categoria: "insumos", valor: 40, valor_pago: 40, status: "paga" }],
    { cmvConsumo: 30 },
  );
  assert.equal(d.cmv, 30);
  assert.equal(d.cmvApurado, true);
  assert.equal(d.custoMercadorias, 30);
  assert.equal(d.comprasInsumos, 40);
  assert.equal(d.lucroBruto, 70);
  assert.equal(d.resultado, 70, "a compra de estoque não é abatida de novo");
});

test("CMV de consumo zero é um dado real, não ausência de dado", () => {
  const d = montarDRE([{ total: 10, status: "pago" }], [], { cmvConsumo: 0 });
  assert.equal(d.cmv, 0);
  assert.equal(d.cmvApurado, true);
});

test("suprimento, sangria, contas a receber e canceladas não viram despesa/receita da DRE", () => {
  const d = montarDRE([], [
    { tipo: "pagar", categoria: "sangria", valor: 50, valor_pago: 50, status: "paga" },
    { tipo: "pagar", categoria: "suprimento", valor: 30, valor_pago: 30, status: "paga" },
    { tipo: "receber", categoria: "vendas", valor: 200, valor_pago: 200, status: "paga" },
    { tipo: "pagar", categoria: "despesas", valor: 30, valor_pago: 30, status: "cancelada" },
    { tipo: "pagar", categoria: "aluguel", valor: 80, valor_pago: 80, status: "paga" },
  ]);
  assert.equal(d.comprasInsumos, 0);
  assert.equal(d.despesas, 80);
  assert.equal(d.liquida, 0);
  assert.equal(d.resultado, -80);
});

test("pagamento parcial e estorno usam o valor efetivamente pago", () => {
  const parcial = montarDRE([], [
    { tipo: "pagar", categoria: "despesas", valor: 100, valor_pago: 60, status: "pendente" },
  ]);
  assert.equal(parcial.despesas, 60);

  // O estorno da 0106 reduz valor_pago; a conta não é contada pelo valor cheio.
  const estornada = montarDRE([], [
    { tipo: "pagar", categoria: "despesas", valor: 100, valor_pago: 40, status: "pendente" },
  ]);
  assert.equal(estornada.despesas, 40);
});

test("compra de insumos entra uma única vez no fluxo de caixa (saída externa)", () => {
  const fluxo = montarFluxoCaixaMensal({
    competencias: ["2026-03"],
    contas: [
      { id: "compra", tipo: "pagar", categoria: "insumos", meio: "pix" },
      { id: "sangria", tipo: "pagar", categoria: "sangria", meio: "dinheiro" },
    ],
    eventos: [
      { conta_id: "compra", tipo: "pagamento", valor_centavos: 4_000, created_at: "2026-03-10T12:00:00-03:00" },
      { conta_id: "sangria", tipo: "pagamento", valor_centavos: 1_000, created_at: "2026-03-10T12:01:00-03:00" },
    ],
    pedidosPagos: [],
  })[0];
  assert.equal(fluxo.saidasCentavos, 5_000, "caixa físico registra compra e sangria");
  assert.equal(fluxo.saidasOperacionaisCentavos, 4_000, "só a compra externa compõe o fluxo geral");
});

test("contrato numérico antigo de dreMensal permanece válido", () => {
  const d = dreMensal({ bruta: 20000, cancelamentos: 1000, descontos: 400, cmv: 7000, despesas: 6500 });
  assert.equal(d.liquida, 18600);
  assert.equal(d.lucroBruto, 11600);
  assert.equal(d.resultado, 5100);
  assert.equal(d.cmvApurado, true);
  assert.equal(d.margemPct, 25.5);
});

test("ponto de equilíbrio não inventa base quando a margem é nula ou negativa", () => {
  assert.equal(pontoEquilibrio(6000, 0.4), 15000);
  assert.equal(pontoEquilibrio(6000, 0), null);
  assert.equal(pontoEquilibrio(6000, -0.1), null);
});

test("rota: receita e custos na mesma competência e sem colunas ausentes", () => {
  assert.match(rota, /competenciaConta\(c\) === mes/,
    "contas da DRE filtradas pela competência do mês selecionado");
  assert.match(rota, /select\("id, numero, total, subtotal, taxa_entrega, desconto/,
    "split Produtos × Entrega precisa das colunas subtotal/taxa_entrega");
  assert.match(rota, /const valorDre =/,
    "linhas da DRE só aparecem com receita e custos disponíveis");
});

test("rota: compras de insumos não são rotuladas como CMV e a limitação é explícita", () => {
  assert.doesNotMatch(rota, /CMV = insumos pagos/);
  assert.doesNotMatch(rota, /valorPedidos\(dre\.cmv\)/);
  assert.match(rota, /Compras de insumos pagas \(caixa\)/);
  assert.match(rota, /proxy de CMV/);
  assert.match(rota, /CMV por competência \(fichas técnicas\)/);
  assert.match(rota, /não apurado/);
  assert.match(rota, /nenhum CMV é estimado/);
});

test("rota: painéis de custos e compromissos ignoram registros de teste", () => {
  assert.match(rota, /for \(const conta of contasComStatusNegocio\)/);
  assert.match(rota, /const pendentes = contasComStatusNegocio\.filter/);
});

test("rota: compras de insumos são classificadas como custo variável", () => {
  assert.match(rota, /"custos variaveis", "insumos"\]\.includes\(categoria\)/);
});

test("rota: os seis indicadores diferenciam caixa de competência", () => {
  assert.match(rota, /Caixa · eventos efetivos/);
  assert.match(rota, /Competência · pedidos do mês/);
  assert.match(rota, /Pagas · sem insumos/);
  assert.match(rota, /Saldo em aberto \(total\)/);
});
