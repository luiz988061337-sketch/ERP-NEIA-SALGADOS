#!/usr/bin/env node
/** E02.5 — regras direcionadas locais, sem rede, banco ou escrita remota. */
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

const {
  itemDeSabor,
  itemDeCombo,
  validarMonteCombo,
  rotuloQuantidadeComercial,
  consumoFisicoPorChave,
  mensagemEstoqueInsuficiente,
  regraQuantidadeModalidade,
} = await import("@/lib/pdv-modalidades.ts");
const { COMBOS_PRONTOS_PREPARADOS, PRODUTOS_SABORES_PREPARADOS, REFRIGERANTES_PREPARADOS } = await import("@/lib/catalogo-comercial-preparado.ts");
const { validarComboCadastro } = await import("@/lib/combo-cadastro.ts");
const { saboresEstoque } = await import("@/lib/catalogo-sabores-estoque.ts");
const { calcularEstoquePeriodo, intervaloPeriodoEstoque } = await import("@/lib/estoque-periodo.ts");
const { saldoCanonicoDaLinha } = await import("@/lib/estoque-canonico-sabores.ts");
const { salvarConfiguracaoProduto, carregarConfiguracoesProdutos, salvarConfiguracaoModalidades, carregarConfiguracaoModalidades } = await import("@/lib/configuracao-comercial.ts");
const { registrarVendaPdvAtomica, DEPENDENCIAS_PDV_0144_CORTE, DEPENDENCIAS_PDV_COMPONENTES_DESATIVADAS } = await import("@/lib/pdv-venda-atomica.ts");
const { expandirComposicaoProducao } = await import("@/lib/producao-composicao.ts");

let ok = 0;
async function conferir(nome, fn) {
  await fn();
  ok += 1;
  console.log(`OK   ${String(ok).padStart(2, "0")} · ${nome}`);
}
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const sabor = { id: "sabor:coxinha:p4250", produtoId: uuid(1), nome: "Coxinha de frango", imagem: "", categoriaSabor: "fritos", saborChave: "coxinha-frango" };

await conferir("01 · uma porção comercial representa 50 físicos", () => {
  const item = itemDeSabor({ ...sabor, quantidade: 50, precoPorUnidade: 42.5 / 50, modalidade: "sabor-50" });
  assert.equal(item.quantidade, 50);
  assert.equal(rotuloQuantidadeComercial(item), "1 × 50 un.");
  assert.equal(regraQuantidadeModalidade("sabor-50").passo, 1);
  assert.equal(regraQuantidadeModalidade("sabor-50").permitirDigitacao, false);
});

await conferir("02 · vinte porções totalizam 1.000 físicos e R$ 850", () => {
  const item = itemDeSabor({ ...sabor, quantidade: 20 * 50, precoPorUnidade: 42.5 / 50, modalidade: "sabor-50" });
  assert.equal(item.quantidade, 1000);
  assert.equal(item.preco * item.quantidade, 850);
  assert.equal(rotuloQuantidadeComercial(item), "20 × 50 un.");
});

await conferir("03 · identidade inclui preço para agrupar somente configurações iguais", () => {
  const pdv = readFileSync("src/routes/pdv.tsx", "utf8");
  assert.match(pdv, /id: `\$\{chave\}:p\$\{Math\.round\(sabor\.preco50 \* 100\)\}`/);
  assert.match(pdv, /const ex = prev\.find\(\(i\) => i\.id === item\.id\)/);
  assert.match(pdv, /const quantidade = ex\.quantidade \+ item\.quantidade/);
});

await conferir("04 · combos personalizados fecham 50 e 100 físicos", () => {
  const selecoes = [{ chave: "a", nome: "A", categoria: "Fritos", quantidade: 20, produtoId: uuid(1), disponivel: 1000 }, { chave: "b", nome: "B", categoria: "Fritos", quantidade: 30, produtoId: uuid(2), disponivel: 1000 }];
  assert.equal(validarMonteCombo(selecoes).totalFisico, 50);
  const cem = validarMonteCombo(selecoes.map((item) => ({ ...item, quantidade: item.quantidade * 2 })));
  assert.equal(cem.totalFisico, 100);
  assert.equal(rotuloQuantidadeComercial(itemDeCombo({ id: "m", produtoId: "", nome: "Combo", imagem: "", quantidade: 100, precoPorUnidade: 0.85, modalidade: "monte-combo", categoriaSabor: "fritos", saborChave: null, componentes: cem.componentes })), "2 × 50 un.");
});

await conferir("05 · edição atualiza o item existente no formulário central", () => {
  const pdv = readFileSync("src/routes/pdv.tsx", "utf8");
  assert.match(pdv, /setCat\("monte-combo"\)/);
  assert.match(pdv, /atual\.id === idEmEdicao/);
  assert.match(pdv, /Composição atualizada sem duplicar o item/);
  assert.doesNotMatch(pdv, /edicaoMonteQuantidades/);
});

await conferir("06 · combo personalizado não mistura categorias", () => {
  const validacao = validarMonteCombo([{ chave: "a", nome: "A", categoria: "Fritos", quantidade: 25, produtoId: uuid(1), disponivel: 100 }, { chave: "b", nome: "B", categoria: "Assados", quantidade: 25, produtoId: uuid(2), disponivel: 100 }]);
  assert.equal(validacao.ok, false);
  assert.match(validacao.erros.join(" "), /misturar categorias/);
});

await conferir("07 · congelados aceitam 1 e 17 unidades, mantendo digitação", () => {
  assert.equal(regraQuantidadeModalidade("congelado").permitirDigitacao, true);
  for (const quantidade of [1, 17]) {
    const item = itemDeSabor({ ...sabor, nome: "Coxinha congelada", quantidade, precoPorUnidade: 1.1, modalidade: "congelado" });
    assert.equal(item.quantidade, quantidade);
  }
});

await conferir("08 · consumo é compartilhado entre todas as modalidades", () => {
  const mapa = new Map([[uuid(1), "coxinha-frango"], [uuid(2), "kibe"]]);
  const consumo = consumoFisicoPorChave([
    { componentes: [], quantidade: 100, saborChave: "coxinha-frango" },
    { componentes: [{ produtoId: uuid(1), quantidade: 30 }, { produtoId: uuid(2), quantidade: 20 }], quantidade: 50 },
    { componentes: [], quantidade: 7, saborChave: "coxinha-frango" },
  ], mapa);
  assert.equal(consumo.get("coxinha-frango"), 137);
  assert.equal(consumo.get("kibe"), 20);
});

await conferir("09 · bloqueio informa atual, solicitado e restante", () => {
  assert.equal(mensagemEstoqueInsuficiente({ nome: "Coxinha", atual: 80, solicitado: 50, disponivel: 100 }), "Coxinha: atual 80, solicitado 50, restante 20 (físico disponível 100).");
  assert.match(mensagemEstoqueInsuficiente({ nome: "Coxinha", atual: 0, solicitado: 50, disponivel: null }), /não cadastrado/);
  const pdv = readFileSync("src/routes/pdv.tsx", "utf8");
  assert.match(pdv, /disabled=\{!!sabor\.bloqueio \|\| quantidadeInvalida\}/);
});

await conferir("10 · reservas futuras continuam protegidas na visão diária", () => {
  const calculo = calcularEstoquePeriodo({ fisico: 1000, disponivelReal: 500, periodo: "diario", dataBase: "2026-12-01", margem: 100, compromissos: [{ pedidoId: "hoje", data: "2026-12-01T12:00:00Z", pendente: 300 }, { pedidoId: "futuro", data: "2026-12-02T12:00:00Z", pendente: 200 }] });
  assert.equal(calculo.reservasPeriodo, 300);
  assert.equal(calculo.saldoPeriodo, 700);
  assert.equal(calculo.disponivelReal, 500);
});

await conferir("11 · visões diária, semanal, mensal e data específica", () => {
  assert.equal(intervaloPeriodoEstoque("diario", "2026-12-01").fim, "2026-12-02T00:00:00.000Z");
  assert.equal(intervaloPeriodoEstoque("semanal", "2026-12-01").fim, "2026-12-08T00:00:00.000Z");
  assert.equal(intervaloPeriodoEstoque("mensal", "2026-12-01").fim, "2027-01-01T00:00:00.000Z");
  assert.equal(intervaloPeriodoEstoque("data", "2026-12-15").fim, "2026-12-16T00:00:00.000Z");
  assert.match(readFileSync("src/components/admin/estoque/salgados-visual-v01.tsx", "utf8"), /Não é previsão garantida/);
});

await conferir("12 · físico, reserva e disponível não usam saldo comercial legado", () => {
  const saldo = saldoCanonicoDaLinha({ id: uuid(1), lotes: [{ restante: 100, status: "ativo" }], movimentos: [], reservas_estoque: [{ quantidade: 30, status: "ativa", reserva_consumos: [{ quantidade: 10 }] }] });
  assert.deepEqual(saldo, { fisico: 100, reservado: 20, disponivel: 80, comercialDisponivel: true });
  assert.equal(saldoCanonicoDaLinha({ id: uuid(1), disponivel: false, lotes: [{ restante: 100, status: "ativo" }], movimentos: [], reservas_estoque: [] }).comercialDisponivel, false);
  assert.equal(saldoCanonicoDaLinha({ id: uuid(1), lotes: [], movimentos: [], reservas_estoque: [] }).disponivel, null);
  assert.equal(saldoCanonicoDaLinha({ id: uuid(1), lotes: [{ restante: 0, status: "ativo" }], movimentos: [], reservas_estoque: [] }).disponivel, 0);
  assert.doesNotMatch(readFileSync("src/routes/pdv.tsx", "utf8"), /saldos\.set\(vinculo\.chave, Math\.max\(0, Math\.floor\(Number\(produto\.estoque/);
});

await conferir("13 · configurações persistem após recarregar a fonte local", () => {
  salvarConfiguracaoProduto({ produtoId: uuid(1), monteCombo: true, vendaSabor50: true, vendaCongelada: true, disponivelPdv: true, disponivelCardapio: false, precoSabor50: 42.5, precoCongelado: 1.1 });
  salvarConfiguracaoModalidades({ monteCombo: { fritos: 42.5, "mini-pasteis": 45, assados: 50, empadas: 54, "mini-pizzas": 54 }, vendaSabor50: { fritos: 43, "mini-pasteis": null, assados: null, empadas: null, "mini-pizzas": null }, congelados: { fritos: 1.2, "mini-pasteis": null, assados: null, empadas: null, "mini-pizzas": null } });
  assert.equal(carregarConfiguracoesProdutos()[uuid(1)].disponivelCardapio, false);
  assert.equal(carregarConfiguracaoModalidades().monteCombo.fritos, 42.5);
  assert.equal(carregarConfiguracaoModalidades().vendaSabor50.fritos, 43);
});

await conferir("14 · produção recebe a composição física exata", () => {
  const expandido = expandirComposicaoProducao([{ id: "combo", nome: "Combo", quantidade: 100, pedido_item_componentes: [{ produto_id: uuid(1), quantidade: 60 }, { produto_id: uuid(2), quantidade: 40 }] }]);
  assert.equal(expandido.quantidadeFisica, 100);
});

await conferir("15 · transporte de componentes é compartilhado e desligado por padrão", async () => {
  let chamadas = 0;
  const cliente = { rpc: async () => { chamadas += 1; return { data: { status: "criado", pedido_id: uuid(99), numero: 1, total_centavos: 85000, pagamentos: [] }, error: null }; } };
  const entrada = { pedidoId: uuid(99), dados: {}, itens: [{ nome: "Combo", quantidade: 1000, componentes: [{ produtoId: uuid(1), quantidade: 1000 }], modalidade: "monte-combo" }], pagamentos: [], modoRecebimento: "retirada" };
  const bloqueado = await registrarVendaPdvAtomica(cliente, entrada, { flagAtiva: true, dependencias: DEPENDENCIAS_PDV_0144_CORTE });
  assert.equal(bloqueado.ok, false);
  assert.equal(chamadas, 0);
  const preparado = await registrarVendaPdvAtomica(cliente, entrada, { flagAtiva: true, dependencias: DEPENDENCIAS_PDV_0144_CORTE, dependenciasComponentes: { catalogo_canonico: true, criacao_com_componentes: true, preco_canonico: true, reserva_e_cobertura_por_sabor: true } });
  assert.equal(preparado.ok, true);
  assert.equal(chamadas, 1);
  assert.equal(DEPENDENCIAS_PDV_COMPONENTES_DESATIVADAS.catalogo_canonico, false);
});

await conferir("16 · catálogo preparado tem 26 sabores, 3 bebidas e 25 combos de 50", () => {
  assert.equal(PRODUTOS_SABORES_PREPARADOS.length, 26);
  assert.equal(REFRIGERANTES_PREPARADOS.length, 3);
  assert.equal(COMBOS_PRONTOS_PREPARADOS.length, 25);
  const sabores = saboresEstoque.map(([chave, categoria, nome]) => ({ chave, categoria, nome, produto_id: `preparado:${chave}` }));
  for (const combo of COMBOS_PRONTOS_PREPARADOS) {
    assert.equal(validarComboCadastro(combo, sabores).ok, true, combo.nome);
    assert.equal(validarComboCadastro(combo, sabores).total, 50, combo.nome);
    assert.equal(combo.disponivel, false, combo.nome);
  }
  assert.equal(new Set(COMBOS_PRONTOS_PREPARADOS.map((combo) => combo.categoria)).size, 5);
});

await conferir("17 · Admin, PDV e cardápio usam o catálogo canônico do banco, sem dados internos", () => {
  const home = readFileSync("src/routes/index.tsx", "utf8");
  const combo = readFileSync("src/routes/combo.tsx", "utf8");
  const publico = readFileSync("src/components/combos-prontos-cardapio.tsx", "utf8");
  // E02.12.1: a fonte canônica é a RPC consultar_catalogo_comercial_venda via
  // useCatalogoComercialBanco; o hook local ficou restrito às prévias demo.
  assert.match(home, /useCatalogoComercialBanco\("checkout"\)/);
  assert.match(combo, /useCatalogoComercialBanco\("checkout"\)/);
  assert.match(home, /projetarProdutosComerciais\(produtosVisuais, catalogo\)/);
  assert.match(combo, /projetarProdutosComerciais\(produtosVisuais, catalogo\)/);
  assert.doesNotMatch(home, /useCatalogoComercialLocal/);
  assert.doesNotMatch(combo, /useCatalogoComercialLocal/);
  assert.match(publico, /useCatalogoComercialBanco\("checkout"\)/);
  assert.match(publico, /disponivelCardapio/);
  assert.doesNotMatch(publico, /custo|margem|ncm|estoque_minimo/);
  const banco = readFileSync("src/lib/catalogo-comercial-banco.ts", "utf8");
  assert.match(banco, /rpc\("consultar_catalogo_comercial_venda"/);
});

await conferir("18 · migration é posterior, dependente da 0129 e não libera componentes", () => {
  const sql = readFileSync("drizzle/migrations/0146_e02_5_catalogo_comercial.sql", "utf8");
  assert.match(sql, /dependencia_ausente: aplique e reconcile 0129/);
  assert.match(sql, /disponivel boolean NOT NULL DEFAULT false/);
  assert.doesNotMatch(sql, /registrar_venda_pdv_atomica|criar_pedido_com_reserva/);
  assert.match(sql, /REVOKE ALL ON public\.comercial_operacoes FROM PUBLIC, anon, authenticated, service_role/);
});

console.log(`\nE02_5_OK (${ok} verificações)`);
