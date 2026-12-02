#!/usr/bin/env node
/**
 * E02.7.3 — correções críticas de consistência (vínculos, disponibilidade,
 * estoque por período e promoções) após a conferência visual das E02.7.2.
 * Executa somente em memória local: sem rede, banco ou escrita remota.
 */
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
  get length() {
    return memoria.size;
  },
};

const { situacaoVinculo } = await import("@/lib/vinculos-operacionais.ts");
const { calcularEstoquePeriodo } = await import("@/lib/estoque-periodo.ts");
const admin = readFileSync("src/routes/admin.tsx", "utf8");
const salgadosAdmin = readFileSync("src/components/admin/estoque/salgados-admin.tsx", "utf8");
const visual = readFileSync("src/components/admin/estoque/salgados-visual-v01.tsx", "utf8");
const promoAdmin = readFileSync("src/components/admin/promocoes-comerciais-admin.tsx", "utf8");
let ok = 0;
function conferir(nome, fn) {
  fn();
  ok += 1;
  console.log(`OK   ${String(ok).padStart(2, "0")} · ${nome}`);
}

conferir("01 · vínculo: classifica persistido, local e pendente na fonte única", () => {
  assert.equal(situacaoVinculo({ produtoIdPersistido: "produto-1", produtoIdLocal: null }), "persistido");
  assert.equal(situacaoVinculo({ produtoIdPersistido: null, produtoIdLocal: "produto-1" }), "local");
  assert.equal(situacaoVinculo({ produtoIdPersistido: null, produtoIdLocal: null }), "pendente");
});

conferir("02 · vínculo: estoque só conta persistido com produto efetivo no vínculo", () => {
  assert.match(salgadosAdmin, /const vinculosPersistidos = new Map<string, string>\(\)/);
  assert.match(salgadosAdmin, /if \(sabor\.chave && produtoId\) vinculosPersistidos\.set/);
  assert.match(salgadosAdmin, /persistidos=\{\[\.\.\.vinculosPersistidos\.keys\(\)\]?\}/);
});

conferir("03 · admin: disponibilidade para venda composta por preço, vínculo e estoque", () => {
  assert.match(admin, /const disponivelVendaEfetivo =/);
  assert.match(admin, /if \(precoComercial\(produto\) === null\) return false;/);
  assert.match(admin, /disponivelVendaEfetivo\(p\) : !disponivelVendaEfetivo\(p\)/);
});

conferir("04 · admin: KPIs de disponíveis e indisponíveis refletem a classificação composta", () => {
  assert.match(admin, /label: "Disponíveis", valor: ativos/);
  assert.match(admin, /label: "Indisponíveis", valor: produtos\.length - ativos/);
  assert.match(admin, /detalhe: "Ativo, com preço comercial e vínculo válidos"/);
});

conferir("05 · estoque: totais por período somem apenas valores conhecidos, sem zero confirmado", () => {
  assert.match(visual, /valores\.filter\(\(valor\): valor is number => valor !== null\)/);
  assert.match(visual, /const total = conhecidos\.length > 0 \? conhecidos\.reduce\(\(soma, valor\) => soma \+ valor, 0\) : null/);
});

conferir("06 · estoque: saldo de período desconhecido não vira zero nem disponível", () => {
  const calculo = calcularEstoquePeriodo({
    fisico: null,
    disponivelReal: null,
    compromissos: [],
    periodo: "diario",
    dataBase: "2026-12-02",
  });
  assert.equal(calculo.cadastrado, false);
  assert.equal(calculo.saldoPeriodo, null);
  assert.equal(calculo.disponivelReal, null);
});

conferir("07 · promoções: validam contra preço comercial efetivo e exigem vínculo com venda", () => {
  assert.match(promoAdmin, /precoComercial\?: number \| null/);
  assert.match(promoAdmin, /const cheio = Number\(produto\.precoComercial\);/);
  assert.doesNotMatch(promoAdmin, /Number\(produto\.preco\)/);
  assert.match(promoAdmin, /!Number\.isFinite\(precoCheio\) \|\|\s*precoCheio <= 0/);
});

conferir("08 · promoções: preço comercial sem condição válida não ativa promoção", () => {
  assert.match(promoAdmin, /!Number\.isFinite\(promo\) \|\| promo <= 0 \|\| !\(cheio > 0\)/);
});

conferir("09 · catálogo: painel Conferência compactado, com aviso e testid preservados", () => {
  const painel = admin.slice(admin.indexOf("Conferência do catálogo") - 400, admin.indexOf("Conferência do catálogo") + 1500);
  assert.match(painel, /className="e02-7-painel-compacto"/);
  assert.match(painel, /acoes=\{/);
  assert.match(painel, /Cada situação é contada separadamente; não são a mesma pendência\./);
  assert.doesNotMatch(painel, /descricao=/);
  assert.match(painel, /data-testid="produtos-pendencias"/);
  assert.equal(painel.split("MiniIndicadorE02").length - 1, 5);
  const css = readFileSync("src/components/admin/e02-7-layout.css", "utf8");
  assert.match(css, /\.e02-7-painel-compacto \.e02-7-painel-cabecalho \{/);
  assert.match(css, /\.e02-7-painel-compacto \.e02-7-mini \{/);
});

conferir("10 · preços: promoções usam o preço cheio comercial da modalidade, sem R$ 0,85", () => {
  assert.match(admin, /precoComercial: precoCheioComercial\(produto\)/);
  assert.match(admin, /precoCheioComercial = \(produto: Parameters<typeof precoComercial>\[0\]\)/);
  assert.match(admin, /precoUnidade: ehSalgadoCategoria\(produto\) \? "50 un\." : null/);
  assert.doesNotMatch(admin, /preco: Number\(produto\.preco \?\? 0\)/);
  assert.doesNotMatch(promoAdmin, /brl\(produto\.preco\)/);
  assert.doesNotMatch(promoAdmin, /brl\(editando\.preco\)/);
  assert.doesNotMatch(promoAdmin, /brl\(produto\.preco_promocional\)/);
  assert.match(promoAdmin, /function precoCheioExibicao/);
  assert.match(promoAdmin, /function precoPromocionalTexto/);
});

console.log(`\nE02_7_3_OK (${ok} verificações)`);
