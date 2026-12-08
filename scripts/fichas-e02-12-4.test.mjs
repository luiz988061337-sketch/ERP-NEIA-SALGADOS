// Teste puro das regras de ficha técnica (E02.12.4) — sem banco e sem React.
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);
const { resumirFicha, calcularItemFicha, rotuloSituacaoFicha } = await import("@/lib/fichas.ts");
const { custoInformado, normalizarNome } = await import("@/lib/insumos.ts");

let falhas = 0;
function ok(cond, nome, detalhe = "") {
  console.log(`${cond ? "OK  " : "FAIL"} ${nome}${detalhe ? ` — ${detalhe}` : ""}`);
  if (!cond) falhas += 1;
}
const perto = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

// custo 0/null nunca é custo conhecido
ok(custoInformado(0) === false, "custo 0 não é custo informado");
ok(custoInformado(null) === false, "custo null não é custo informado");
ok(custoInformado("") === false, "custo vazio não é custo informado");
ok(custoInformado(12.5) === true, "custo positivo é custo informado");

// normalização de nome para deduplicação, sem criar nenhum registro
ok(normalizarNome("  Farinha   de Trigo ") === "farinha de trigo", "normaliza espaços/caixa");
ok(normalizarNome("FARINHA") === normalizarNome("farinha"), "mesmo nome em caixas diferentes");

// Ficha sem ficha cadastrada
const semFicha = resumirFicha(null);
ok(semFicha.situacao === "sem_ficha", "sem ficha → situação sem_ficha");
ok(semFicha.custoConhecido === false, "sem ficha não tem custo conhecido");
ok(semFicha.custoInsumos === 0, "sem ficha não inventa custo");

// Ficha criada mas sem ingredientes
const vazia = resumirFicha({ rendimento: 100, ficha_itens: [] });
ok(vazia.situacao === "sem_ingredientes", "ficha sem itens → sem_ingredientes");
ok(vazia.custoConhecido === false, "ficha sem itens não tem custo conhecido");

// Rendimento 1 é padrão, nunca confirmado
const rendimentoPadrao = resumirFicha({
  rendimento: 1,
  ficha_itens: [
    { quantidade: 25, unidade: "g", insumos: { custo_medio: 0.01, unidade_base: "g" } },
  ],
});
ok(rendimentoPadrao.rendimentoPadrao === true, "rendimento 1 marcado como padrão");
ok(
  rendimentoPadrao.pendencias.some((p) => /rendimento/i.test(p)),
  "rendimento 1 entra nas pendências",
);

// Item com custo conhecido: 100 g × 0,01 + 10% perda = 1,10
const itemOk = calcularItemFicha(
  { quantidade: 100, unidade: "g", insumos: { custo_medio: 0.01, unidade_base: "g" } },
  { perda_pct: 10, por_cento: false },
);
ok(
  perto(itemOk.quantidadeComPerda, 110),
  "quantidade com perda 100g +10% = 110",
  String(itemOk.quantidadeComPerda),
);
ok(perto(itemOk.custo, 1.1), "custo do item = 1,10", String(itemOk.custo));

// Item sem custo: valor fica null, nunca 0
const itemSemCusto = calcularItemFicha(
  { quantidade: 100, unidade: "g", insumos: { custo_medio: 0, unidade_base: "g" } },
  { perda_pct: 0 },
);
ok(itemSemCusto.custo === null, "insumo com custo 0 → custo null");
ok(itemSemCusto.semCusto === true, "insumo com custo 0 marcado semCusto");

// Unidade incompatível é sinalizada, não somada silenciosamente
const incompativel = calcularItemFicha(
  { quantidade: 1, unidade: "kg", insumos: { custo_medio: 5, unidade_base: "l" } },
  { perda_pct: 0 },
);
ok(incompativel.unidadeIncompativel === true, "kg × l marcado incompatível");
ok(incompativel.custo === null, "unidade incompatível não gera custo");

// Ficha parcial: soma só o que tem custo e declara pendência
const parcial = resumirFicha({
  rendimento: 50,
  ficha_itens: [
    { quantidade: 100, unidade: "g", insumos: { custo_medio: 0.01, unidade_base: "g" } },
    { quantidade: 50, unidade: "g", insumos: { custo_medio: 0, unidade_base: "g" } },
  ],
});
ok(parcial.situacao === "custo_incompleto", "ficha parcial → custo_incompleto");
ok(parcial.custoConhecido === false, "ficha parcial não é custo conhecido");
ok(
  perto(parcial.custoInsumos, 1),
  "ficha parcial soma apenas custo conhecido = 1",
  String(parcial.custoInsumos),
);
ok(parcial.itensSemCusto === 1, "ficha parcial conta 1 insumo sem custo");

// Ficha completa: custo conhecido e rendimento real
const completa = resumirFicha({
  rendimento: 100,
  perda_pct: 0,
  ficha_itens: [{ quantidade: 10, unidade: "kg", insumos: { custo_medio: 5, unidade_base: "kg" } }],
});
ok(completa.situacao === "completa", "ficha completa → completa");
ok(completa.custoConhecido === true, "ficha completa tem custo conhecido");
ok(perto(completa.custoInsumos, 50), "custo completo 10kg × 5 = 50", String(completa.custoInsumos));
ok(rotuloSituacaoFicha("completa") === "ficha completa", "rótulo completa");

// Ficha por cento divide a quantidade por 100
const porCento = resumirFicha({
  rendimento: 1,
  por_cento: true,
  ficha_itens: [
    { quantidade: 100, unidade: "g", insumos: { custo_medio: 0.01, unidade_base: "g" } },
  ],
});
ok(perto(porCento.itens[0].quantidadeBase, 1), "ficha por cento: 100g → 1g por unidade");

if (falhas > 0) {
  console.error(`\nfichas E02.12.4: ${falhas} falha(s).`);
  process.exit(1);
}
console.log("\nfichas E02.12.4: todas as regras passando.");
