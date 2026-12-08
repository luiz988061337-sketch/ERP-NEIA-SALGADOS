/**
 * E02.12.3 item 4 — ponto de equilíbrio, simulador e autoridade dos custos.
 *
 * Cobre, sem banco e sem rede:
 *   1. fórmula do ponto de equilíbrio (fixos ÷ margem decimal) e o contrato
 *      numérico anterior;
 *   2. margem positiva, zero e negativa; receita ausente; custos fixos
 *      legitimamente zerados; dados indisponíveis;
 *   3. faturamento realizado, valor restante, percentual atingido e situação;
 *   4. custos fixos/variáveis classificados, sem transformar desconhecido em
 *      zero nem contar a compra de insumos duas vezes;
 *   5. simulador: meta de lucro, faturamento necessário para a meta, validação
 *      de entradas e ausência de escrita em banco;
 *   6. a rota usa as mesmas fontes da DRE, exclui registros de teste e mostra
 *      a limitação do CMV sem inventar custo.
 *
 * Execução: node --experimental-transform-types scripts/financeiro-ponto-equilibrio-e02-12-3.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { readFileSync } from "node:fs";

register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);

const {
  calcularPontoEquilibrio,
  classificarCusto,
  montarDRE,
  normalizarCategoriaConta,
  pontoEquilibrio,
  resumoCustosCompetencia,
  simularCenario,
} = await import("@/lib/financeiro.ts");

const rota = readFileSync(path.resolve("src/routes/financeiro.tsx"), "utf8");
const simulador = readFileSync(
  path.resolve("src/components/financeiro-premium/simulador.tsx"),
  "utf8",
);

const perto = (a, b) => Math.abs(a - b) < 1e-6;

test("fórmula do ponto de equilíbrio e contrato anterior", () => {
  assert.equal(pontoEquilibrio(6000, 0.4), 15000);
  assert.equal(pontoEquilibrio(0, 0.4), 0);
  assert.equal(pontoEquilibrio(6000, 0), null);
  assert.equal(pontoEquilibrio(6000, -0.2), null);

  const acima = calcularPontoEquilibrio({
    custosFixos: 6000,
    custosVariaveis: 3000,
    faturamento: 10000,
  });
  assert.equal(acima.margemContribuicao, 7000);
  assert.equal(acima.margemPct, 0.7);
  assert.ok(perto(acima.faturamentoNecessario, 8571.428571));
  assert.equal(acima.faltaParaEquilibrio, 0);
  assert.ok(perto(acima.percentualAtingido, 1.1666666667));
  assert.equal(acima.acimaDoEquilibrio, true);
  assert.equal(acima.motivo, "ok");
});

test("abaixo do ponto de equilíbrio informa o valor restante e o percentual atingido", () => {
  const abaixo = calcularPontoEquilibrio({
    custosFixos: 6000,
    custosVariaveis: 1500,
    faturamento: 5000,
  });
  assert.equal(abaixo.margemContribuicao, 3500);
  assert.ok(perto(abaixo.faturamentoNecessario, 8571.428571));
  assert.ok(perto(abaixo.faltaParaEquilibrio, 3571.428571));
  assert.ok(perto(abaixo.percentualAtingido, 0.5833333333));
  assert.equal(abaixo.acimaDoEquilibrio, false);
});

test("margem zero, margem negativa e receita ausente não produzem número inválido", () => {
  const zero = calcularPontoEquilibrio({ custosFixos: 6000, custosVariaveis: 1000, faturamento: 1000 });
  assert.equal(zero.motivo, "margem_zero");
  assert.equal(zero.margemPct, 0);
  assert.equal(zero.faturamentoNecessario, null);
  assert.equal(zero.faltaParaEquilibrio, null);
  assert.equal(zero.percentualAtingido, null);
  assert.equal(zero.acimaDoEquilibrio, null);

  const negativa = calcularPontoEquilibrio({ custosFixos: 6000, custosVariaveis: 1500, faturamento: 1000 });
  assert.equal(negativa.motivo, "margem_negativa");
  assert.equal(negativa.margemContribuicao, -500);
  assert.equal(negativa.faturamentoNecessario, null);

  const semReceita = calcularPontoEquilibrio({ custosFixos: 6000, custosVariaveis: 100, faturamento: 0 });
  assert.equal(semReceita.motivo, "sem_receita");
  assert.equal(semReceita.faturamentoNecessario, null);
});

test("custos fixos zerados legitimamente geram equilíbrio zero, não indisponível", () => {
  const zero = calcularPontoEquilibrio({
    custosFixos: 0,
    custosVariaveis: 400,
    faturamento: 1000,
  });
  assert.equal(zero.motivo, "ok");
  assert.equal(zero.faturamentoNecessario, 0);
  assert.equal(zero.faltaParaEquilibrio, 0);
  assert.equal(zero.percentualAtingido, 1);
  assert.equal(zero.acimaDoEquilibrio, true);
});

test("dados indisponíveis não viram zero", () => {
  const indisponivel = calcularPontoEquilibrio({
    custosFixos: 6000,
    custosVariaveis: 3000,
    faturamento: 10000,
    disponivel: false,
  });
  assert.equal(indisponivel.motivo, "indisponivel");
  assert.equal(indisponivel.faturamentoNecessario, null);
  assert.equal(indisponivel.faltaParaEquilibrio, null);
  assert.equal(indisponivel.percentualAtingido, null);
});

test("classificação explícita separa fixos, variáveis, insumos e sem classificação", () => {
  assert.equal(classificarCusto("Custo Fixo"), "fixo");
  assert.equal(classificarCusto("CUSTOS VARIÁVEIS"), "variavel");
  assert.equal(classificarCusto("insumos"), "variavel");
  assert.equal(classificarCusto("aluguel"), "sem_classificacao");
  assert.equal(normalizarCategoriaConta("  Insumos  "), "insumos");

  const contas = [
    { tipo: "pagar", categoria: "custo fixo", valor: 1000, valor_pago: 1000, status: "paga" },
    { tipo: "pagar", categoria: "Custos Variáveis", valor: 300, valor_pago: 250, status: "pendente" },
    { tipo: "pagar", categoria: "insumos", valor: 200, valor_pago: 200, status: "paga" },
    { tipo: "pagar", categoria: "qualquer coisa", valor: 50, valor_pago: 50, status: "paga" },
    { tipo: "pagar", categoria: "Sangria", valor: 999, valor_pago: 999, status: "paga" },
    { tipo: "pagar", categoria: "suprimento", valor: 999, valor_pago: 999, status: "paga" },
    { tipo: "pagar", categoria: "custo fixo", valor: 100, valor_pago: 100, status: "cancelada" },
    { tipo: "receber", categoria: "vendas", valor: 500, valor_pago: 500, status: "paga" },
  ];
  const resumo = resumoCustosCompetencia(contas);
  assert.equal(resumo.fixos, 1000);
  assert.equal(resumo.variaveis, 250, "pagamento parcial usa o valor efetivamente pago");
  assert.equal(resumo.insumos, 200);
  assert.equal(resumo.semClassificacao, 50, "categoria desconhecida permanece visível");
  assert.equal(resumo.totalDespesas, 1300);

  const dre = montarDRE([], contas);
  assert.equal(dre.despesas, resumo.totalDespesas);
  assert.equal(dre.comprasInsumos, resumo.insumos);
  assert.equal(dre.cmv, null);
});

test("a compra de insumos entra uma única vez como custo variável", () => {
  const contas = [
    { tipo: "pagar", categoria: "insumos", valor: 200, valor_pago: 200, status: "paga" },
    { tipo: "pagar", categoria: "custo variavel", valor: 100, valor_pago: 100, status: "paga" },
    { tipo: "pagar", categoria: "custo fixo", valor: 50, valor_pago: 50, status: "paga" },
  ];
  const dre = montarDRE([{ total: 1000, status: "entregue" }], contas);
  const resumo = resumoCustosCompetencia(contas);
  const custoVariavel = dre.custoMercadorias + resumo.variaveis;
  assert.equal(dre.custoMercadorias, 200, "proxy de caixa, não CMV real");
  assert.equal(resumo.variaveis, 100);
  assert.equal(custoVariavel, 300, "insumos + contas variáveis, sem duplicar a compra");

  const pe = calcularPontoEquilibrio({
    custosFixos: resumo.fixos + resumo.semClassificacao,
    custosVariaveis: custoVariavel,
    faturamento: dre.liquida,
  });
  assert.equal(pe.margemContribuicao, 700);
  assert.ok(perto(pe.faturamentoNecessario, 50 / 0.7));
});

test("CMV apurado por consumo substitui o proxy e não abate a compra de novo", () => {
  const contas = [
    { tipo: "pagar", categoria: "insumos", valor: 200, valor_pago: 200, status: "paga" },
    { tipo: "pagar", categoria: "custo variavel", valor: 100, valor_pago: 100, status: "paga" },
  ];
  const dre = montarDRE([{ total: 1000, status: "entregue" }], contas, { cmvConsumo: 120 });
  const resumo = resumoCustosCompetencia(contas);
  assert.equal(dre.cmv, 120);
  assert.equal(dre.cmvApurado, true);
  assert.equal(dre.comprasInsumos, 200);
  assert.equal(dre.custoMercadorias + resumo.variaveis, 220);
});

test("simulador calcula margem, lucro, equilíbrio e faturamento para a meta", () => {
  const sim = simularCenario({
    faturamento: 10000,
    custosFixos: 3000,
    custosVariaveis: 4000,
    metaLucro: 1000,
  });
  assert.equal(sim.valida, true);
  assert.equal(sim.margemContribuicao, 6000);
  assert.equal(sim.margemPct, 0.6);
  assert.equal(sim.lucroProjetado, 3000);
  assert.equal(sim.pontoEquilibrio, 5000);
  assert.ok(perto(sim.faturamentoParaMeta, 4000 / 0.6));
  assert.equal(sim.motivo, "ok");
});

test("meta vazia equivale a empatar e não é erro", () => {
  const sim = simularCenario({
    faturamento: "10000",
    custosFixos: "3000",
    custosVariaveis: "4000",
    metaLucro: "",
  });
  assert.equal(sim.valida, true);
  assert.equal(sim.metaLucro, 0);
  assert.equal(sim.faturamentoParaMeta, sim.pontoEquilibrio);
});

test("validação rejeita campos ausentes, negativos e não numéricos", () => {
  const vazio = simularCenario({ faturamento: "", custosFixos: "", custosVariaveis: "" });
  assert.equal(vazio.valida, false);
  assert.equal(vazio.erros.faturamento, "Informe um valor.");
  assert.equal(vazio.pontoEquilibrio, null);

  const negativo = simularCenario({
    faturamento: 1000,
    custosFixos: -1,
    custosVariaveis: 100,
    metaLucro: -50,
  });
  assert.equal(negativo.valida, false);
  assert.equal(negativo.erros.custosFixos, "Não pode ser negativo.");
  assert.equal(negativo.erros.metaLucro, "Não pode ser negativo.");

  const invalido = simularCenario({
    faturamento: "abc",
    custosFixos: 10,
    custosVariaveis: 5,
  });
  assert.equal(invalido.valida, false);
  assert.equal(invalido.erros.faturamento, "Valor numérico inválido.");
  assert.ok(!/NaN|Infinity/.test(JSON.stringify(invalido)));
});

test("simulador com margem zero/negativa não inventa equilíbrio nem meta", () => {
  const zero = simularCenario({
    faturamento: 1000,
    custosFixos: 100,
    custosVariaveis: 1000,
    metaLucro: 500,
  });
  assert.equal(zero.valida, true);
  assert.equal(zero.motivo, "margem_zero");
  assert.equal(zero.pontoEquilibrio, null);
  assert.equal(zero.faturamentoParaMeta, null);

  const negativa = simularCenario({
    faturamento: 1000,
    custosFixos: 100,
    custosVariaveis: 1500,
    metaLucro: 500,
  });
  assert.equal(negativa.motivo, "margem_negativa");
  assert.equal(negativa.pontoEquilibrio, null);
  assert.equal(negativa.faturamentoParaMeta, null);
});

test("simulador é puro: não importa nem escreve no banco", () => {
  assert.doesNotMatch(simulador, /supabase/i);
  assert.doesNotMatch(simulador, /\.insert\(|\.update\(|\.delete\(|\.upsert\(/);
  assert.match(simulador, /simularCenario/);
});

test("rota: ponto de equilíbrio usa as fontes da DRE e exclui registros de teste", () => {
  assert.match(rota, /resumoCustosCompetencia\(contasPagasCompetencia\)/);
  assert.match(rota, /calcularPontoEquilibrio\(\{/);
  assert.match(rota, /contasComStatusNegocio\.filter\(\(c: any\) => competenciaConta\(c\) === mes\)/);
  assert.match(rota, /const contasPagasCompetencia = useMemo\(/);
  assert.match(rota, /const custoVariavel = dre\.custoMercadorias \+ custosCompetencia\.variaveis/);
  assert.match(rota, /const custoFixo = custosCompetencia\.fixos \+ custosCompetencia\.semClassificacao/);
});

test("rota: detalha fixos, variáveis, margem, equilíbrio, realizado, falta e situação", () => {
  assert.match(rota, /Custos fixos classificados/);
  assert.match(rota, /Custos variáveis classificados \(contas\)/);
  assert.match(rota, /Despesas sem classificação \(tratadas como fixas\)/);
  assert.match(rota, /Custo fixo usado no cálculo/);
  assert.match(rota, /Custo variável usado no cálculo/);
  assert.match(rota, /Margem de contribuição/);
  assert.match(rota, /Faturamento necessário \(equilíbrio\)/);
  assert.match(rota, /Faturamento realizado \(receita líquida\)/);
  assert.match(rota, /Falta para o equilíbrio/);
  assert.match(rota, /Percentual do equilíbrio atingido/);
  assert.match(rota, /Acima do ponto de equilíbrio/);
  assert.match(rota, /Abaixo do ponto de equilíbrio/);
});

test("rota: estimativa é rotulada e o CMV real segue explicitamente não apurado", () => {
  assert.match(rota, /Estimativa gerencial/);
  assert.match(rota, /O CMV real ainda não é apurado/);
  assert.match(rota, /CMV por competência \(fichas técnicas\)/);
  assert.match(rota, /— não apurado/);
  assert.match(rota, /proxy de custo variável/);
  assert.match(rota, /Estimado · fixos ÷ margem/);
});

test("simulador: entradas manuais e estimativa são diferenciadas na interface", () => {
  assert.match(simulador, /Faturamento projetado \(R\$\)/);
  assert.match(simulador, /Meta de lucro \(R\$\) — opcional/);
  assert.match(simulador, /Faturamento para a meta/);
  assert.match(simulador, /Entradas manuais e resultado estimado/);
  assert.match(simulador, /Não altera preços, estoque,/);
  assert.match(simulador, /Nenhum valor é inventado/);
});
