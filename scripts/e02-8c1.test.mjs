#!/usr/bin/env node
/** E02.8.C.1 — testes locais, sem rede e sem escrita remota. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);

const {
  codigoLoteFabricacao,
  gerarBaseLoteFabricacao,
  lerContratoFabricacao,
  validarDadosFabricacao,
} = await import("../src/lib/fabricacao-salgados.ts");
const { saboresEstoque, categoriasSaboresEstoque } =
  await import("../src/lib/catalogo-sabores-estoque.ts");
const { agruparMovimentacoesSalgados, calcularIndicadoresMovimentacoes } =
  await import("../src/lib/movimentacoes-salgados.ts");
const { visoesEstoque } =
  await import("../src/components/admin/estoque/salgados-visual-v01.tsx").catch(() => ({
    visoesEstoque: null,
  }));
const visual = readFileSync("src/components/admin/estoque/salgados-visual-v01.tsx", "utf8");
const admin = readFileSync("src/components/admin/estoque/salgados-admin.tsx", "utf8");
const historico = readFileSync("src/components/admin/estoque/salgados-historico.tsx", "utf8");
const migracao = readFileSync("drizzle/migrations/0148_e02_8_fabricacao_multipla.sql", "utf8");

let ok = 0;
function conferir(nome, fn) {
  fn();
  ok += 1;
  console.log(`OK   ${String(ok).padStart(2, "0")} · ${nome}`);
}

conferir("01 · catálogo oficial tem 26 sabores distribuídos em cinco categorias", () => {
  assert.equal(saboresEstoque.length, 26);
  assert.equal(categoriasSaboresEstoque.length, 5);
  assert.equal(new Set(saboresEstoque.map(([chave]) => chave)).size, 26);
  for (const categoria of categoriasSaboresEstoque)
    assert.ok(saboresEstoque.some(([, id]) => id === categoria.id));
});

conferir(
  "02 · interface usa o catálogo oficial e não filtra exibição por produto/vínculo local",
  () => {
    assert.match(admin, /saboresFabricacao\s*=\s*saboresEstoque\.map/);
    const janela = admin.slice(
      admin.indexOf('janela === "fabricacao"'),
      admin.indexOf('janela === "detalhes"'),
    );
    assert.doesNotMatch(janela, /\.filter\(\(s\)\s*=>\s*!!s\.produto\)/);
    assert.match(
      janela,
      /saboresFabricacao\s*\.filter\(\(sabor\) => sabor\.categoria === fabCategoria\)/,
    );
  },
);

conferir("03 · contrato real v2 é exigido antes da gravação", () => {
  assert.match(admin, /consultarContratoFabricacaoMultipla/);
  assert.match(admin, /disabled=\{salvando \|\| !!erroFabricacao\}/);
  assert.match(migracao, /consultar_contrato_fabricacao_multipla/);
  assert.equal(lerContratoFabricacao({ status: "ok", versao: 1 }), null);
  assert.equal(
    lerContratoFabricacao({
      status: "ok",
      versao: 2,
      recursos: {
        validade_individual: true,
        codigo_automatico: true,
        lotes_individualizados: true,
      },
      sabores: [{ chave: "kibe", produto_id: "produto-1" }],
    })?.sabores[0]?.chave,
    "kibe",
  );
});

conferir("04 · códigos automáticos são únicos por abertura e rastreáveis por sabor", () => {
  const a = gerarBaseLoteFabricacao("2026-12-03", "11111111-1111-1111-1111-111111111111");
  const b = gerarBaseLoteFabricacao("2026-12-03", "22222222-2222-2222-2222-222222222222");
  assert.notEqual(a, b);
  assert.equal(codigoLoteFabricacao(a, "kibe"), `${a}-kibe`);
  assert.ok(codigoLoteFabricacao(a, "coxinha-frango").length <= 80);
});

conferir("05 · validação aceita exceções individuais e recusa dados inválidos", () => {
  const entrada = {
    lancamento: [
      { sabor: "kibe", quantidade: 12, validade: "2026-12-15" },
      { sabor: "coxinha-frango", quantidade: 7 },
    ],
    fabricacao: "2026-12-03",
    validade: "2026-12-10",
    codigoBase: "FAB-TESTE",
    hoje: "2026-12-03",
  };
  assert.equal(validarDadosFabricacao(entrada), null);
  assert.match(
    validarDadosFabricacao({ ...entrada, lancamento: [{ sabor: "kibe", quantidade: 1.5 }] }),
    /inteiros/,
  );
  assert.match(
    validarDadosFabricacao({
      ...entrada,
      lancamento: [{ sabor: "kibe", quantidade: 2, validade: "2026-12-01" }],
    }),
    /validade individual/,
  );
  assert.match(migracao, /v_validade_item/);
  assert.match(migracao, /'validade', v_validade_item/);
});

conferir("06 · idempotência mantém payload e serializa confirmações concorrentes", () => {
  assert.match(admin, /const chaveIdempotencia = identificarEnvio\(fingerprint\)/);
  assert.match(migracao, /pg_advisory_xact_lock/);
  assert.match(migracao, /comercial_operacoes/);
});

conferir("07 · nove abas definitivas removem duplicidade de navegação", () => {
  const esperado = [
    "Visão geral",
    "Por período",
    "Lotes",
    "Reservas",
    "Movimentações e Histórico",
    "Perdas",
    "Inventário",
    "Reposição",
    "Vínculos",
  ];
  if (visoesEstoque) assert.deepEqual([...visoesEstoque], esperado);
  else for (const aba of esperado) assert.ok(visual.includes(`"${aba}"`));
  assert.doesNotMatch(admin, /<History size=\{17\} \/> Histórico/);
});

conferir("08 · histórico unificado contém filtros, indicadores do período e detalhes", () => {
  for (const texto of [
    "Todas as operações",
    "Reservas e liberações",
    "Categoria",
    "Número ou ID do pedido",
    "Entradas físicas por lote",
    "Históricas sem lote",
    "Saídas de estoque",
    "Perdas registradas",
    "Ajustes de inventário",
    "Saldo anterior → posterior",
    "Pedido relacionado",
  ])
    assert.ok(historico.includes(texto), texto);
  assert.match(historico, /calcularIndicadoresMovimentacoes\(movimentos\)/);
  assert.match(historico, /deslocamento \+= 1000/);
});

conferir("09 · indicadores separam físico de reservas e usam todos os registros", () => {
  const movimentos = [
    { tipo: "entrada_manual", quantidade: 100, lote_id: null },
    { tipo: "entrada_manual", quantidade: 1000, lote_id: null },
    { tipo: "entrada_producao", quantidade: 20, lote_id: "lote-ativo" },
    { tipo: "venda", quantidade: -30 },
    { tipo: "perda", quantidade: -5 },
    { tipo: "vencimento", quantidade: -3 },
    { tipo: "ajuste", quantidade: -7 },
    { tipo: "reserva", quantidade: -900 },
    { tipo: "liberacao", quantidade: 900 },
  ];
  assert.deepEqual(calcularIndicadoresMovimentacoes(movimentos), {
    entradas: 20,
    entradasLegadas: 1100,
    saidas: 30,
    perdas: 8,
    ajustes: 7,
  });
});

conferir("10 · fabricação múltipla agrupa por lançamento sem apagar itens individuais", () => {
  const movimento = (id, referencia) => ({
    id,
    produto_id: "produto",
    usuario_id: "usuario",
    tipo: "entrada_manual",
    quantidade: 10,
    saldo_anterior: 0,
    saldo_posterior: 10,
    observacao: "Fabricação múltipla",
    created_at: "2026-12-03T12:00:00Z",
    referencia_id: referencia,
    referencia_tipo: "lote_manual",
    lotes: { codigo: `LOTE-${id}`, validade: null, produzido_em: null },
  });
  const grupos = agruparMovimentacoesSalgados([
    movimento("1", "fab-1"),
    movimento("2", "fab-1"),
    movimento("3", "fab-2"),
  ]);
  assert.equal(grupos.length, 2);
  assert.equal(grupos[0].fabricacao, true);
  assert.equal(grupos[0].movimentos.length, 2);
  assert.match(historico, /aria-expanded=\{aberto\}/);
});

console.log(`\nE02_8C1_OK (${ok} verificações)`);
