#!/usr/bin/env node
/**
 * E02.1 — verificações direcionadas do cadastro de combos e da conversão
 * comercial → física na Produção. Sem banco, sem rede e sem mutação remota.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);
const {
  CATEGORIAS_COMBO_CADASTRO,
  COMBOS_TESTE,
  criarComboTeste,
  validarComboCadastro,
} = await import("@/lib/combo-cadastro.ts");
const { expandirComposicaoProducao } = await import(
  "@/lib/producao-composicao.ts"
);

const admin = readFileSync("src/routes/admin.tsx", "utf8");
const cadastro = readFileSync(
  "src/components/admin/cadastro-combos-admin.tsx",
  "utf8",
);
const visual = readFileSync(
  "src/components/admin/estoque/salgados-visual-v01.tsx",
  "utf8",
);
const categorias = readFileSync(
  "src/components/admin/estoque/salgados-categorias.tsx",
  "utf8",
);
const salgadosAdmin = readFileSync(
  "src/components/admin/estoque/salgados-admin.tsx",
  "utf8",
);
const producao = readFileSync("src/routes/producao.tsx", "utf8");
const { saboresEstoque } = await import("@/lib/catalogo-sabores-estoque.ts");

let ok = 0;
const conferir = (nome, fn) => {
  fn();
  ok += 1;
  console.log(`OK   ${nome}`);
};

conferir("26 sabores oficiais e categorias canônicas", () => {
  assert.equal(saboresEstoque.length, 26);
  const chaves = saboresEstoque.map((sabor) => sabor[0]);
  assert.ok(chaves.includes("coxinha-frango"));
  assert.ok(chaves.includes("enroladinho-presunto-queijo"));
  assert.ok(CATEGORIAS_COMBO_CADASTRO.includes("Variados"));
  assert.match(cadastro, /catalogo-sabores-estoque/);
});

conferir("cadastro específico existe e é exclusivo da aba Combos", () => {
  assert.match(cadastro, /Combos Prontos de composição fixa/);
  assert.match(cadastro, /Cadastrar combo/);
  assert.match(cadastro, /Personalizado por 50, sem quantidades fixas/);
  assert.match(admin, /abaCatalogo === "Combos Prontos"/);
  assert.match(admin, /<CadastroCombosAdmin/);
  assert.match(admin, /setNovo\(false\)/);
  assert.match(admin, /setEditando\(null\)/);
  assert.match(admin, /setMovDe\(null\)/);
  assert.match(admin, /\(novo \|\| editando\) && abaCatalogo === "Produtos"/);
  assert.match(admin, /<ProdutosAdmin/);
  assert.ok(admin.indexOf('abaCatalogo === "Combos Prontos"') > admin.indexOf("<ProdutosAdmin"));
});

conferir("cadastro e edição tornam o formulário visível e preservam a gravação comercial", () => {
  assert.match(cadastro, /onClick=\{abrirNovo\}/);
  assert.match(cadastro, /onClick=\{\(\) => abrirEdicao\(combo\)\}/);
  assert.match(cadastro, /formularioRef\.current\?\.scrollIntoView/);
  assert.match(cadastro, /data-testid="formulario-combo-pronto"/);
  assert.match(cadastro, /onClick=\{\(\) => setFormAberto\(false\)\}/);
  assert.match(admin, /await gravarComboComercial\(combo\)/);
});

conferir("combos de teste fecham em 50 sabores com 5 sabores oficiais", () => {
  assert.equal(COMBOS_TESTE.length, 2);
  const esperado = [
    {
      nome: "TESTE 50 FRITOS",
      categoria: "Fritos",
      descricao: "Combo de teste com 50 mini salgados fritos.",
      preco: 42.5,
      quantidades: {
        "coxinha-frango": 10,
        "bolinha-queijo": 10,
        "risoles-presunto-queijo": 10,
        croquete: 10,
        kibe: 10,
      },
    },
    {
      nome: "TESTE 50 VARIADOS",
      categoria: "Variados",
      descricao: "Combo de teste com 50 mini salgados de categorias diferentes.",
      preco: 50,
      quantidades: {
        "coxinha-frango": 10,
        "bolinha-queijo": 10,
        "pastel-carne": 10,
        "esfirra-carne": 10,
        "enroladinho-presunto-queijo": 10,
      },
    },
  ];
  COMBOS_TESTE.forEach((combo, indice) => {
    assert.deepEqual(combo, esperado[indice]);
    const quantidades = Object.values(combo.quantidades);
    assert.equal(quantidades.length, 5);
    assert.equal(quantidades.reduce((soma, quantidade) => soma + quantidade, 0), 50);
    const rascunho = criarComboTeste(indice, `teste-${indice}`);
    assert.equal(rascunho.disponivel, false);
    assert.equal(rascunho.composicao, "fixa");
  });
});

conferir("totalizador rejeita soma divergente de múltiplo de 50", () => {
  const sabores = [
    {
      chave: "coxinha-frango",
      nome: "Coxinha de frango",
      categoria: "fritos",
      produto_id: "abc",
    },
  ];
  const invalido = validarComboCadastro(
    {
      id: "x",
      nome: "CombInválido",
      categoria: "Fritos",
      descricao: "",
      preco: 10,
      disponivel: false,
      composicao: "fixa",
      quantidades: { "coxinha-frango": 40 },
    },
    sabores,
  );
  assert.equal(invalido.total, 40);
  assert.equal(invalido.ok, false);
  assert.match(invalido.erros.join(" "), /múltiplo de 50/);
  assert.equal(invalido.podeAtivar, false);
});

conferir("sem vínculo confirmado a ativação permanece bloqueada", () => {
  const semVinculo = validarComboCadastro(
    {
      id: "x",
      nome: "ComboSemVinculo",
      categoria: "Fritos",
      descricao: "",
      preco: 10,
      disponivel: false,
      composicao: "fixa",
      quantidades: { "coxinha-frango": 50 },
    },
    [
      {
        chave: "coxinha-frango",
        nome: "Coxinha de frango",
        categoria: "fritos",
        produto_id: null,
      },
    ],
  );
  assert.equal(semVinculo.ok, true);
  assert.equal(semVinculo.podeAtivar, false);
  assert.match(semVinculo.avisos.join(" "), /vínculo operacional/);
  assert.match(cadastro, /disponivel: false/);
});

conferir("sabor fora do catálogo é recusado", () => {
  const fora = validarComboCadastro(
    {
      id: "x",
      nome: "ComboForaCatalogo",
      categoria: "Fritos",
      descricao: "",
      preco: 10,
      disponivel: false,
      composicao: "fixa",
      quantidades: { inventado: 50 },
    },
    [
      {
        chave: "coxinha-frango",
        nome: "Coxinha de frango",
        categoria: "fritos",
        produto_id: "abc",
      },
    ],
  );
  assert.equal(fora.ok, false);
  assert.match(fora.erros.join(" "), /fora do cadastro oficial/);
});

conferir("vínculos não são inferidos por nome ou rótulo comercial", () => {
  assert.match(visual, /Vínculos não são criados automaticamente/);
  assert.match(visual, /Localizar produto comercial/);
  assert.match(visual, /abrirCadastroVinculos/);
  assert.match(salgadosAdmin, /abrirCadastroVinculos=\{\(nome\) => onProdutos\(nome\)\}/);
  assert.match(categorias, /sabores no catálogo canônico/);
  assert.match(categorias, /vínculos confirmados/);
  assert.doesNotMatch(categorias, /26 sabores cadastrados/);
});

const slugs = new Map([
  ["cat-combos", "combos"],
  ["cat-fritos", "fritos"],
  ["cat-assados", "assados"],
]);
const componente = (produtoId, quantidade, nome, categoriaId) => ({
  produto_id: produtoId,
  quantidade,
  produtos: { nome, categoria_id: categoriaId },
});

conferir("produção lê composição gravada e falha fechado sem ela", () => {
  const expandido = expandirComposicaoProducao(
    [
      {
        id: "item-1",
        nome: "Kit Reunião 50 Mini",
        quantidade: 1,
        produtos: { nome: "Kit Reunião 50 Mini", categoria_id: "cat-combos" },
        pedido_item_componentes: [
          componente("p1", 50, "Coxinha de frango", "cat-fritos"),
        ],
      },
    ],
    slugs,
  );
  assert.equal(expandido.itensFisicos.length, 1);
  assert.equal(expandido.itensFisicos[0].quantidade, 50);
  assert.equal(expandido.quantidadeFisica, 50);
  assert.equal(expandido.itensSemComposicao.length, 0);

  const semComposicao = expandirComposicaoProducao(
    [
      {
        id: "1022",
        nome: "Kit Reunião 50 Mini",
        quantidade: 1,
        produtos: { nome: "Kit Reunião 50 Mini", categoria_id: "cat-combos" },
        pedido_item_componentes: [],
      },
    ],
    slugs,
  );
  assert.equal(semComposicao.itensFisicos.length, 0);
  assert.equal(semComposicao.quantidadeFisica, 0);
  assert.deepEqual(
    semComposicao.itensSemComposicao.map((item) => item.nome),
    ["Kit Reunião 50 Mini"],
  );
  assert.match(producao, /expandirComposicaoProducao/);
  assert.match(producao, /Total físico/);
  assert.match(producao, /sem composição válida/);
});

conferir("produção aceita composição em salgados ou em combos de 50", () => {
  const porSalgado = expandirComposicaoProducao(
    [
      {
        id: "a",
        nome: "Combo A",
        quantidade: 1,
        produtos: { nome: "Combo A", categoria_id: "cat-combos" },
        pedido_item_componentes: [
          componente("p1", 25, "Coxinha de frango", "cat-fritos"),
          componente("p2", 25, "Kibe", "cat-fritos"),
        ],
      },
      {
        id: "b",
        nome: "Combo B",
        quantidade: 2,
        produtos: { nome: "Combo B", categoria_id: "cat-combos" },
        pedido_item_componentes: [
          componente("p1", 100, "Coxinha de frango", "cat-fritos"),
        ],
      },
    ],
    slugs,
  );
  assert.equal(porSalgado.quantidadeFisica, 150);
  assert.equal(porSalgado.itensSemComposicao.length, 0);
});

conferir("itens avulsos continuam com sua própria quantidade física", () => {
  const avulso = expandirComposicaoProducao(
    [
      {
        id: "x",
        nome: "Coxinha de frango",
        quantidade: 12,
        produtos: { nome: "Coxinha de frango", categoria_id: "cat-fritos" },
        pedido_item_componentes: [],
      },
    ],
    slugs,
  );
  assert.equal(avulso.quantidadeFisica, 12);
  assert.equal(avulso.itensFisicos[0].categoriaSlug, "fritos");
});

conferir("composição inconsistente é bloqueada e não vira salgado físico", () => {
  const inconsistente = expandirComposicaoProducao(
    [
      {
        id: "y",
        nome: "Kit 50 Mini",
        quantidade: 1,
        produtos: { nome: "Kit 50 Mini", categoria_id: "cat-combos" },
        pedido_item_componentes: [
          componente("p1", 49, "Coxinha de frango", "cat-fritos"),
        ],
      },
    ],
    slugs,
  );
  assert.equal(inconsistente.quantidadeFisica, 0);
  assert.deepEqual(
    inconsistente.itensSemComposicao.map((item) => item.nome),
    ["Kit 50 Mini"],
  );
});

console.log(`COMBO_CADASTRO_E02_1_OK (${ok} verificações)`);
