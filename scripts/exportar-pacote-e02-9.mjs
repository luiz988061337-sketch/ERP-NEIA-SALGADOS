#!/usr/bin/env node
import assert from "node:assert/strict";
import { register } from "node:module";

register(new URL("./alias-loader.mjs", import.meta.url));

const {
  COMBOS_COM_REFRIGERANTES_RASCUNHOS,
  COMBOS_PRONTOS_PREPARADOS,
  PRECOS_CATEGORIA_APROVADOS,
  PRODUTOS_SABORES_PREPARADOS,
  REFRIGERANTES_PREPARADOS,
  VINCULOS_COMERCIAIS_APROVADOS,
} = await import("../src/lib/catalogo-comercial-preparado.ts");
const { EMBALAGENS_APROVADAS, TIPOS_EMBALAGEM } = await import("../src/lib/cadastro-embalagens.ts");
const { validarComboCadastro } = await import("../src/lib/combo-cadastro.ts");
const { saldoCanonicoDaLinha } = await import("../src/lib/estoque-canonico-sabores.ts");

const sabores = PRODUTOS_SABORES_PREPARADOS.map(({ saborChave, categoria, nome }) => ({
  chave: saborChave,
  categoria,
  nome,
  produto_id: null,
}));
const precos = Object.entries(PRECOS_CATEGORIA_APROVADOS).flatMap(([categoria, modalidades]) =>
  Object.entries(modalidades).map(([modalidade, centavos]) => ({
    categoria_sabor: categoria,
    modalidade,
    preco_centavos: centavos,
  })),
);
const combos = [...COMBOS_PRONTOS_PREPARADOS, ...COMBOS_COM_REFRIGERANTES_RASCUNHOS];
assert.equal(new Set(sabores.map(({ chave }) => chave)).size, 26);
assert.equal(Object.keys(VINCULOS_COMERCIAIS_APROVADOS).length, 5);
assert.equal(precos.length, 15);
assert.equal(new Set(REFRIGERANTES_PREPARADOS.map(({ chaveLocal }) => chaveLocal)).size, 3);
assert.equal(COMBOS_PRONTOS_PREPARADOS.length, 25);
assert.equal(COMBOS_COM_REFRIGERANTES_RASCUNHOS.length, 7);
assert.equal(new Set(combos.map(({ id }) => id)).size, combos.length);
for (const combo of combos) {
  const estado = validarComboCadastro(combo, sabores);
  assert.equal(estado.ok, true, combo.nome);
  assert.equal(combo.disponivel, false, combo.nome);
  if (!combo.refrigerantes) assert.equal(estado.total, 50, combo.nome);
  else {
    assert.equal(combo.disponivelPdv, false, combo.nome);
    assert.equal(combo.disponivelCardapio, false, combo.nome);
    assert.equal(validarComboCadastro(combo, sabores.map((sabor) => ({ ...sabor, produto_id: sabor.chave }))).podeAtivar, false);
  }
}
assert.equal(saldoCanonicoDaLinha({
  id: "legado",
  lotes: [],
  movimentos: [{ id: "entrada", lote_id: null }],
  reservas_estoque: [],
}).disponivel, null);
assert.equal(saldoCanonicoDaLinha({
  id: "vencido",
  lotes: [{ restante: 100, status: "ativo", validade: "2026-12-02" }],
  movimentos: [],
  reservas_estoque: [],
}, "2026-12-03").disponivel, 0);

const embalagens = Object.entries(EMBALAGENS_APROVADAS).map(([tipo, regra]) => ({
  tipo,
  nome: TIPOS_EMBALAGEM[tipo],
  ...regra,
}));
const dados = {
  etapa: "E02.9 + E02.9.1",
  sabores,
  vinculosAssistidos: Object.entries(VINCULOS_COMERCIAIS_APROVADOS).map(([sabor, produto]) => ({
    sabor,
    produto,
    produto_id: null,
  })),
  precos,
  refrigerantes: REFRIGERANTES_PREPARADOS.map(({ chaveLocal, nome, preco }) => ({
    chave: chaveLocal,
    nome,
    preco_centavos: Math.round(preco * 100),
    produto_id: null,
  })),
  combos,
  embalagens,
};

if (process.argv.includes("--json")) console.log(JSON.stringify(dados, null, 2));
else console.log("E02_9_OK (26 sabores, 5 vínculos assistidos, 15 preços, 3 bebidas, 25 combos, 7 kits inativos e 4 embalagens)");
