#!/usr/bin/env node
/** Exporta a conferência local E02.5; não faz rede nem gravação remota. */
import { mkdirSync, writeFileSync } from "node:fs";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);
const { COMBOS_PRONTOS_PREPARADOS, PRODUTOS_SABORES_PREPARADOS, REFRIGERANTES_PREPARADOS } = await import("@/lib/catalogo-comercial-preparado.ts");
const { saboresEstoque } = await import("@/lib/catalogo-sabores-estoque.ts");
const { validarComboCadastro } = await import("@/lib/combo-cadastro.ts");

const destino = path.resolve("docs/projeto-diretor/consolidacao-visual-funcional-v01");
mkdirSync(destino, { recursive: true });
const nomes = new Map(saboresEstoque.map(([chave, , nome]) => [chave, nome]));
const sabores = saboresEstoque.map(([chave, categoria, nome]) => ({ chave, categoria, nome, produto_id: `preparado:${chave}` }));
for (const combo of COMBOS_PRONTOS_PREPARADOS) {
  const validacao = validarComboCadastro(combo, sabores);
  if (!validacao.ok || validacao.total !== 50 || combo.disponivel) throw new Error(`Combo inválido: ${combo.nome}`);
}
const dados = {
  escopo: "E02.5 — somente registros locais de conferência; sem escrita remota",
  produtosSabores: PRODUTOS_SABORES_PREPARADOS,
  refrigerantes: REFRIGERANTES_PREPARADOS,
  combos: COMBOS_PRONTOS_PREPARADOS.map((combo) => ({
    ...combo,
    componentes: Object.entries(combo.quantidades).filter(([, quantidade]) => quantidade > 0).map(([saborChave, quantidade]) => ({ saborChave, nome: nomes.get(saborChave), quantidade })),
  })),
};
writeFileSync(path.join(destino, "cadastro-preparado-e02-5.json"), JSON.stringify(dados, null, 2) + "\n");
const linhas = [
  "# E02.5 — Relação local para aprovação do proprietário",
  "",
  "Nenhum registro foi gravado remotamente. Os 25 combos estão como rascunho (`disponivel=false`).",
  "",
  `Produtos oficiais preparados: ${PRODUTOS_SABORES_PREPARADOS.length}. Refrigerantes preparados: ${REFRIGERANTES_PREPARADOS.length}. Combos fixos: ${COMBOS_PRONTOS_PREPARADOS.length}.`,
  "",
  "## Combos prontos",
  "",
  "| Categoria | Nome | Composição (50 físicos) | Preço |",
  "| --- | --- | --- | ---: |",
  ...COMBOS_PRONTOS_PREPARADOS.map((combo) => `| ${combo.categoria} | ${combo.nome} | ${Object.entries(combo.quantidades).filter(([, quantidade]) => quantidade > 0).map(([chave, quantidade]) => `${nomes.get(chave)}: ${quantidade}`).join(" + ")} | R$ ${combo.preco.toFixed(2).replace(".", ",")} |`),
  "",
  "## Refrigerantes (referência, sem estoque preparado)",
  "",
  ...REFRIGERANTES_PREPARADOS.map((produto) => `- ${produto.nome}: R$ ${produto.preco.toFixed(2).replace(".", ",")}; estoque não informado.`),
  "",
];
writeFileSync(path.join(destino, "cadastro-preparado-e02-5.md"), linhas.join("\n"));
console.log(`E02.5: ${PRODUTOS_SABORES_PREPARADOS.length} sabores, ${REFRIGERANTES_PREPARADOS.length} refrigerantes e ${COMBOS_PRONTOS_PREPARADOS.length} combos exportados localmente.`);
