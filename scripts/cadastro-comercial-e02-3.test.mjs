#!/usr/bin/env node
/** E02.3 — cadastro comercial, modalidades e ajustes visuais. Sem rede/banco. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { register } from "node:module";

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

const {
  carregarConfiguracaoModalidades,
  carregarConfiguracoesProdutos,
  salvarConfiguracaoModalidades,
  salvarConfiguracaoProduto,
} = await import("@/lib/configuracao-comercial.ts");
const { validarComboCadastro } = await import("@/lib/combo-cadastro.ts");
const { classificarProcesso } = await import("@/lib/motor-producao.ts");

const admin = readFileSync("src/routes/admin.tsx", "utf8");
const combos = readFileSync("src/components/admin/cadastro-combos-admin.tsx", "utf8");
const modalidades = readFileSync("src/components/admin/modalidades-comerciais-admin.tsx", "utf8");
const pdv = readFileSync("src/routes/pdv.tsx", "utf8");
const alertas = readFileSync("src/components/alertas-operacionais.tsx", "utf8");
const root = readFileSync("src/routes/__root.tsx", "utf8");

let ok = 0;
function conferir(nome, fn) {
  fn();
  ok += 1;
  console.log(`OK   ${String(ok).padStart(2, "0")} · ${nome}`);
}

conferir("exceções e preços padrão são locais, explícitos e independentes", () => {
  salvarConfiguracaoProduto({
    produtoId: "p1",
    monteCombo: true,
    vendaSabor50: true,
    vendaCongelada: true,
    precoSabor50: 42.5,
    precoCongelado: 1.1,
  });
  assert.equal(carregarConfiguracoesProdutos().p1.precoSabor50, 42.5);
  assert.equal(carregarConfiguracoesProdutos().p1.precoCongelado, 1.1);
  salvarConfiguracaoModalidades({
    monteCombo: { fritos: 42.5, "mini-pasteis": 45, assados: 50, empadas: 54, "mini-pizzas": 54 },
    vendaSabor50: {
      fritos: 43,
      "mini-pasteis": null,
      assados: null,
      empadas: null,
      "mini-pizzas": null,
    },
    congelados: {
      fritos: 1.2,
      "mini-pasteis": null,
      assados: null,
      empadas: null,
      "mini-pizzas": null,
    },
  });
  const salvo = carregarConfiguracaoModalidades();
  assert.equal(salvo.monteCombo.fritos, 42.5);
  assert.equal(salvo.vendaSabor50.fritos, 43);
  assert.equal(salvo.congelados.fritos, 1.2);
});

conferir("formulário único tem vínculo, participação e preços por modalidade", () => {
  assert.match(admin, /configuracao-comercial-produto/);
  assert.match(admin, /Participa do Monte seu Combo/);
  assert.match(admin, /Venda por sabor \(50\)/);
  assert.match(admin, /Venda congelada por unidade/);
  assert.match(admin, /salvarConfiguracaoProduto/);
  assert.match(admin, /Nenhum vínculo é criado automaticamente/);
});

conferir("estoque físico de salgados fica somente no Estoque de Salgados", () => {
  assert.match(admin, /ehSalgadoForm/);
  assert.match(admin, /O saldo deste salgado é controlado somente no Estoque de Salgados/);
  assert.match(admin, /if \(id && !ehSalgadoForm\)/);
  assert.match(admin, /Estoque próprio \(não salgados\)/);
});

conferir("edição sincroniza o painel lateral com o produto editado", () => {
  assert.match(admin, /const detalhe = editando \?\?/);
  assert.match(admin, /setProdutoSelecionado\(p\.id\); setEditando\(p\)/);
});

conferir("fixo e personalizado alteram o formulário e não exibem botões TESTE", () => {
  assert.doesNotMatch(combos, /Preencher TESTE/);
  assert.match(combos, /Componentes e quantidades físicas/);
  assert.match(combos, /Sabores permitidos para escolha no PDV/);
  assert.match(combos, /personalizado \?/);
  assert.match(combos, /Rascunho|Ativo|Indisponível/);
  const misto = validarComboCadastro(
    {
      id: "x",
      nome: "Personalizado",
      categoria: "Fritos",
      descricao: "",
      preco: 42.5,
      disponivel: false,
      composicao: "personalizada",
      quantidades: {},
      quantidadeTotal: 50,
      saboresPermitidos: ["a", "b"],
    },
    [
      { chave: "a", nome: "A", categoria: "fritos", produto_id: "p1" },
      { chave: "b", nome: "B", categoria: "assados", produto_id: "p2" },
    ],
  );
  assert.equal(misto.ok, false);
});

conferir("aba Modalidades tem cinco regras e três preços separados", () => {
  assert.match(admin, /abaCatalogo === "Modalidades" && <ModalidadesComerciaisAdmin/);
  for (const texto of [
    "Monte seu Combo",
    "Venda por sabor",
    "Congelados",
    "Combos prontos",
    "Refrigerantes",
  ]) {
    assert.ok(modalidades.includes(texto), texto);
  }
  assert.match(modalidades, /monteCombo/);
  assert.match(modalidades, /vendaSabor50/);
  assert.match(modalidades, /congelados/);
  assert.match(modalidades, /Referência não é gravação automática/);
});

conferir("cadastro real usa preços do banco, sem localStorage no Montar Combo", () => {
  assert.match(combos, /precosMonteCombo: PrecosPorCategoria/);
  assert.match(combos, /personalizado \? precosMonteCombo/);
  assert.doesNotMatch(combos, /carregarConfiguracaoModalidades\(\)/);
  assert.match(admin, /precosMonteCombo=\{referenciasModalidades\.monteCombo\}/);
  assert.match(admin, /modoDemo \? carregarConfiguracaoModalidades\(\) : catalogo\.configuracaoModalidades/);
  assert.match(modalidades, /await gravarPrecosCategoria\(configuracao\)/);
  assert.match(admin, /await gravarComboComercial\(combo\)/);
});

conferir("edição do Montar Combo preserva preço, sabores permitidos e múltiplos de 50", () => {
  assert.match(combos, /preco: existente\?\.preco \?\? configurado \?\? 0/);
  assert.match(combos, /saboresPermitidos: permitido/);
  assert.match(combos, /quantidadeTotal: existente\?\.quantidadeTotal/);
  assert.match(combos, /step=\{PASSO_COMBO\}/);
  assert.match(modalidades, /paraRascunho\(catalogo\.configuracaoModalidades\)/);
});

conferir("pagamento compacto marca parcial e saldo positivo em vermelho", () => {
  assert.doesNotMatch(pdv, /Pagamento confirmado no balcão/);
  assert.doesNotMatch(pdv, /Pedido pendente, sem evento/);
  assert.match(pdv, /Pagamento parcial · falta/);
  assert.match(pdv, /saldoRestanteCentavos > 0[\s\S]{0,80}text-\[#ff8790\]/);
  assert.match(pdv, /avaliarRecebimentoPdv\(/);
});

conferir("alerta sai do botão Registrar pedido sem perder sons/reconhecimento", () => {
  assert.match(root, /afastarRodape=\{molduraPdv\}/);
  assert.match(alertas, /afastarRodape \? "bottom-24" : "bottom-4"/);
  assert.match(alertas, /Reconhecer/);
  assert.match(alertas, /tocar\(/);
});

conferir("congelado vai para separação, nunca para fritura", () => {
  assert.equal(classificarProcesso({ nome: "Kibe congelado", categoriaSlug: "fritos" }), "ignorar");
  assert.equal(classificarProcesso({ nome: "Kibe preparado", categoriaSlug: "fritos" }), "fritura");
});

console.log(`\nCADASTRO_COMERCIAL_E02_3_OK (${ok} verificações)`);
