#!/usr/bin/env node
/** E02.7 — regras direcionadas locais: integração comercial/operacional, sem rede, banco ou escrita remota. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);

const memoria = new Map();
globalThis.localStorage = {
  getItem: (chave) => memoria.get(chave) ?? null,
  setItem: (chave, valor) => memoria.set(chave, String(valor)),
  removeItem: (chave) => memoria.delete(chave),
  clear: () => memoria.clear(),
  key: (indice) => [...memoria.keys()][indice] ?? null,
  get length() { return memoria.size; },
};

const { COMBOS_PRONTOS_PREPARADOS, PRODUTOS_SABORES_PREPARADOS, REFRIGERANTES_PREPARADOS } = await import("@/lib/catalogo-comercial-preparado.ts");
const { COMBO_CATEGORIAS, COMBO_CATEGORIAS_FALLBACK } = await import("@/lib/combo.ts");
const { saboresEstoque, categoriaSaborPorSlug } = await import("@/lib/catalogo-sabores-estoque.ts");
const { salvarConfiguracaoProduto, carregarConfiguracoesProdutos, salvarConfiguracaoModalidades, carregarConfiguracaoModalidades } = await import("@/lib/configuracao-comercial.ts");
const { validarComboCadastro } = await import("@/lib/combo-cadastro.ts");
const { calcularEstoquePeriodo } = await import("@/lib/estoque-periodo.ts");
const { precoFinal, isPromoAtiva } = await import("@/lib/catalog.ts");

let ok = 0;
async function conferir(nome, fn) {
  await fn();
  ok += 1;
  console.log(`OK   ${String(ok).padStart(2, "0")} · ${nome}`);
}
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const sabor = { id: "sabor:coxinha:p4250", produtoId: uuid(1), nome: "Coxinha de frango", imagem: "", categoriaSabor: "fritos", saborChave: "coxinha-frango" };

await conferir("01 · cardápio: preço por unidade oficial (porção de 50 ÷ 50) sem fallback legado", () => {
  assert.equal(COMBO_CATEGORIAS_FALLBACK.length, 5);
  const fritos = COMBO_CATEGORIAS_FALLBACK.find((c) => c.slug === "mini-fritos");
  assert.equal(fritos.precoUnit, 42.5 / 50);
  assert.equal(fritos.precoUnit, 0.85);
  assert.ok(!/quibe assado/i.test(fritos.descricao));
  assert.ok(!/pastel de frango/i.test(fritos.descricao));
  const combo = COMBO_CATEGORIAS.find((c) => c.slug === "mini-fritos");
  assert.equal(combo.precoUnit, fritos.precoUnit);
});

await conferir("02 · cardápio: montagem divide o preço por porção e não multiplica por 50", () => {
  const combo = readFileSync("src/routes/combo.tsx", "utf8");
  assert.match(combo, /porPorcao \/ PASSO_COMBO/);
  assert.match(combo, /const valor = cat \? total \* precoUnit : 0/);
  assert.doesNotMatch(combo, /const valor = cat \? total \* precoUnit \* /);
});

await conferir("03 · cardápio: vitrine resolve categoria oficial sem depender só de vínculo local", () => {
  const home = readFileSync("src/routes/index.tsx", "utf8");
  const cat = readFileSync("src/lib/catalogo-sabores-estoque.ts", "utf8");
  assert.match(cat, /export function categoriaSaborPorSlug/);
  assert.match(home, /const categoriaSabor = categoria \?\? categoriaSaborPorSlug\(slugCategoria\)/);
});

await conferir("04 · cardápio: combos prontos mantêm preço por combo de 50 e unidade correta", () => {
  const publico = readFileSync("src/components/combos-prontos-cardapio.tsx", "utf8");
  assert.match(publico, /\{brl\(combo\.preco\)\}/);
  assert.match(publico, /preco: combo\.preco \/ 50/);
  assert.match(publico, /combo-pronto:\$\{combo\.id\}:p/);
  assert.match(publico, /Adicionar 1 combo/);
  assert.match(publico, /,\s*50,\s*\);/);
});

await conferir("05 · checkout: venda avulsa de salgado preparado é bloqueada (falha segura)", () => {
  const checkout = readFileSync("src/routes/checkout.tsx", "utf8");
  assert.match(checkout, /!i\.produtoId && !\(i\.componentes\?\.length\)/);
  assert.match(checkout, /salgados preparados exigem combo montado com composição ou combo pronto/);
});

await conferir("06 · montagem: só sabores habilitados pela categoria e pelo estoque", () => {
  const combo = readFileSync("src/routes/combo.tsx", "utf8");
  assert.match(combo, /p\.categoria_id === catId/);
  assert.match(combo, /semEstoqueControlado \|\| comEstoque/);
});

await conferir("07 · PDV e cardápio compartilham o mesmo contrato de preço por unidade", () => {
  const pdv = readFileSync("src/routes/pdv.tsx", "utf8");
  assert.match(pdv, /precoPorUnidade: sabor\.preco50 \/ PASSO_COMBO/);
  assert.match(pdv, /precoPorUnidade: preco \/ PASSO_COMBO/);
});

await conferir("08 · promoções: situação deriva da regra canônica isPromoAtiva", () => {
  const admin = readFileSync("src/components/admin/promocoes-comerciais-admin.tsx", "utf8");
  assert.match(admin, /isPromoAtiva\(produto\)/);
  assert.doesNotMatch(admin, /produto\.promo_ativo === false\s*\?\s*"Promoção inativa"\s*:\s*produto\.disponivel === false\s*\?\s*"Produto indisponível"\s*:\s*"Configurada"/);
});

await conferir("09 · admin: cadastro comercial usa fonte local compartilhada com PDV e cardápio", () => {
  const admin = readFileSync("src/routes/admin.tsx", "utf8");
  assert.match(admin, /useCatalogoComercialLocal|carregarConfiguracoesProdutos/);
  assert.match(admin, /disponivelPdv/);
  assert.match(admin, /disponivelCardapio/);
});

await conferir("10 · estoque: 4 indicadores e diferenciação não cadastrado × zerado", () => {
  const categorias = readFileSync("src/components/admin/estoque/salgados-categorias.tsx", "utf8");
  const css = readFileSync("src/components/admin/estoque/salgados-admin.css", "utf8");
  assert.match(css, /grid-template-columns: repeat\(auto-fit, minmax\(min\(100%, 215px\), 1fr\)/);
  assert.match(categorias, /situacoesSalgados\.semEstoque\.texto/);
  assert.match(categorias, /formatarQuantidade\(situacao\.fisico\)/);
});

await conferir("11 · estoque: totalizadores por período e filtro quem precisa fabricar", () => {
  const visual = readFileSync("src/components/admin/estoque/salgados-visual-v01.tsx", "utf8");
  assert.match(visual, /Só quem precisa fabricar/);
  assert.match(visual, /visual-v01-cards/);
  assert.match(visual, /Saldo do período/);
});

await conferir("12 · estoque: saldo do período não é disponibilidade real", () => {
  const calculo = calcularEstoquePeriodo({ fisico: 1000, disponivelReal: 500, periodo: "diario", dataBase: "2026-12-01", margem: 100, compromissos: [{ pedidoId: "hoje", data: "2026-12-01T12:00:00Z", pendente: 300 }] });
  assert.equal(calculo.saldoPeriodo, 700);
  assert.equal(calculo.disponivelReal, 500);
  const texto = readFileSync("src/components/admin/estoque/salgados-visual-v01.tsx", "utf8");
  assert.match(texto, /Saldo do período = físico atual/);
});

await conferir("13 · persistência: 0146 preparada com dependência 0129 e sem liberação de componentes", () => {
  const sql = readFileSync("drizzle/migrations/0146_e02_5_catalogo_comercial.sql", "utf8");
  assert.match(sql, /dependencia_ausente: aplique e reconcile 0129/);
  assert.match(sql, /disponivel boolean NOT NULL DEFAULT false/);
  assert.match(sql, /comercial_produto_config/);
});

await conferir("14 · catálogo: 26 sabores, 25 combos, 3 refrigerantes e preços por 50 oficiais", () => {
  assert.equal(PRODUTOS_SABORES_PREPARADOS.length, 26);
  assert.equal(REFRIGERANTES_PREPARADOS.length, 3);
  assert.equal(COMBOS_PRONTOS_PREPARADOS.length, 25);
  const sabores = saboresEstoque.map(([chave, categoria, nome]) => ({ chave, categoria, nome, produto_id: `preparado:${chave}` }));
  for (const combo of COMBOS_PRONTOS_PREPARADOS) {
    const validacao = validarComboCadastro(combo, sabores);
    assert.equal(validacao.ok, true, combo.nome);
    assert.equal(validacao.total, 50, combo.nome);
  }
  assert.deepEqual(
    Object.fromEntries(COMBOS_PRONTOS_PREPARADOS.map((c) => [c.categoria, c.preco])),
    { Fritos: 42.5, "Mini Pastéis": 45, Assados: 50, "Mini Empadas": 54, "Mini Pizzas": 54 },
  );
});

await conferir("15 · regra comercial: promoção usa autoridade canônica e estoque não usa saldo comercial legado", () => {
  const promo = isPromoAtiva({ preco_promocional: 10, promo_ativo: true, promo_inicio: null, promo_fim: null });
  assert.equal(promo, true);
  assert.equal(isPromoAtiva({ preco_promocional: null, promo_ativo: true, promo_inicio: null, promo_fim: null }), false);
  const configuracao = carregarConfiguracoesProdutos();
  const modalidades = carregarConfiguracaoModalidades();
  assert.ok(configuracao);
  assert.ok(modalidades);
  void salvarConfiguracaoProduto;
  void salvarConfiguracaoModalidades;
});

console.log(`\nE02_7_OK (${ok} verificações)`);
