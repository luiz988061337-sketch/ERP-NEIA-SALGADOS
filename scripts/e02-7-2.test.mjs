#!/usr/bin/env node
/**
 * E02.7.2 — correções pontuais das 17 abas: embalagens, promoções e vínculos.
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

const {
  TIPOS_EMBALAGEM,
  cadastroPadrao,
  carregarCadastroEmbalagens,
  removerCadastroEmbalagem,
  salvarCadastroEmbalagem,
  sugerirCaixas,
} = await import("@/lib/cadastro-embalagens.ts");
const { precoFinal, isPromoAtiva } = await import("@/lib/catalog.ts");
const { SUGESTOES_CONFIRMADAS } = await import("@/lib/vinculos-operacionais.ts");

const insumosAdmin = readFileSync(
  "src/components/admin/estoque/insumos-admin.tsx",
  "utf8",
);
const promoAdmin = readFileSync(
  "src/components/admin/promocoes-comerciais-admin.tsx",
  "utf8",
);
const vinculos = readFileSync(
  "src/components/admin/estoque/salgados-visual-v01.tsx",
  "utf8",
);
const admin = readFileSync("src/routes/admin.tsx", "utf8");

let ok = 0;
function conferir(nome, fn) {
  fn();
  ok += 1;
  console.log(`OK   ${String(ok).padStart(2, "0")} · ${nome}`);
}

conferir("01 · embalagem padrão não inventa capacidade, custo nem cadastro", () => {
  const padrao = cadastroPadrao("insumo-x");
  assert.equal(padrao.insumoId, "insumo-x");
  assert.equal(padrao.capacidade, null);
  assert.deepEqual(padrao.categorias, []);
  assert.equal(padrao.pedidoEmCaixa50, true);
  assert.equal(padrao.aceitaCongelados, false);
  assert.equal(padrao.observacao, "");
  assert.equal("custo" in padrao, false);
});

conferir("02 · cadastro de embalagem persiste e pode ser removido localmente", () => {
  const salvo = salvarCadastroEmbalagem({
    insumoId: "insumo-1",
    tipo: "caixa_50",
    capacidade: 50,
    categorias: ["fritos"],
    pedidoEmCaixa50: true,
    aceitaCongelados: false,
    observacao: "teste",
  });
  assert.equal(salvo["insumo-1"].capacidade, 50);
  assert.equal(carregarCadastroEmbalagens()["insumo-1"].aceitaCongelados, false);
  removerCadastroEmbalagem("insumo-1");
  assert.equal(carregarCadastroEmbalagens()["insumo-1"], undefined);
});

conferir("03 · tipos de embalagem cobrem caixas de 50 e de 100", () => {
  assert.equal(TIPOS_EMBALAGEM.caixa_50, "Caixa pequena (50 unidades)");
  assert.equal(TIPOS_EMBALAGEM.caixa_100, "Caixa grande (100 unidades)");
  assert.equal(TIPOS_EMBALAGEM.saco, "Saco (cadastro anterior)");
  assert.equal(TIPOS_EMBALAGEM.saquinho_pequeno, "Saquinho pequeno");
  assert.equal(TIPOS_EMBALAGEM.saquinho_grande, "Saquinho grande");
});

conferir("04 · promoção zerada, negativa ou sem desconto não é ativa", () => {
  const base = { promo_ativo: true, promo_inicio: null, promo_fim: null };
  assert.equal(isPromoAtiva({ ...base, preco_promocional: 0 }), false);
  assert.equal(isPromoAtiva({ ...base, preco_promocional: -5 }), false);
  assert.equal(isPromoAtiva({ ...base, preco_promocional: "abc" }), false);
  assert.equal(isPromoAtiva({ ...base, preco_promocional: 10 }), true);
  assert.equal(
    isPromoAtiva({
      preco_promocional: 10,
      promo_ativo: true,
      promo_inicio: "2026-12-10",
      promo_fim: "2026-12-20",
    }, new Date("2026-12-01")),
    false,
  );
});

conferir("sugestão de embalagens respeita a separação solicitada", () => {
  assert.deepEqual(sugerirCaixas(150, ""), { grandes: 1, pequenas: 1 });
  assert.deepEqual(sugerirCaixas(150, "Tudo separado em 50"), { grandes: 0, pequenas: 3 });
  assert.deepEqual(sugerirCaixas(0, ""), { grandes: 0, pequenas: 0 });
});

conferir("05 · preço final ignora promoção inválida e mantém o preço cheio", () => {
  assert.equal(precoFinal({ preco: 50, preco_promocional: 40 }), 40);
  assert.equal(precoFinal({ preco: 50, preco_promocional: 50 }), 50);
  assert.equal(precoFinal({ preco: 50, preco_promocional: 60 }), 50);
  assert.equal(precoFinal({ preco: 50, preco_promocional: 0 }), 50);
  assert.equal(precoFinal({ preco: 50, preco_promocional: -1 }), 50);
  assert.equal(precoFinal({ preco: 50, preco_promocional: null }), 50);
});

conferir("06 · tela de promoções sinaliza preço promocional inválido", () => {
  assert.match(promoAdmin, /Preço promocional inválido/);
  assert.match(promoAdmin, /preço promocional positivo e menor que o preço comercial válido/i);
  assert.match(promoAdmin, /situacao === "invalida"/);
});

conferir("07 · vínculos distinguem persistência efetiva de confirmação local", () => {
  assert.match(vinculos, /Persistido no banco/);
  assert.match(vinculos, /Confirmado localmente/);
  assert.match(vinculos, /Vínculos não são criados automaticamente/);
  assert.match(vinculos, /Situação dos vínculos/);
  assert.match(vinculos, /Categoria dos vínculos/);
});

conferir("08 · embalagens separam Cadastro de Estoque de Embalagens", () => {
  assert.match(insumosAdmin, /titulo="Estoque de Embalagens"/);
  assert.match(insumosAdmin, /Cadastro de embalagens/);
  assert.match(insumosAdmin, /Seções de embalagens/);
  assert.match(insumosAdmin, /Pedido em caixas de 50/);
  assert.match(insumosAdmin, /Aceita congelados/);
});

conferir("09 · produtos exibem preço por modalidade e não R$ 0,85 como salgado", () => {
  assert.match(admin, /Monte 50:/);
  assert.match(admin, /Sabor 50:/);
  assert.match(admin, /Monte seu Combo \(50 un\.\)/);
  assert.match(admin, /Venda por sabor \(50 un\.\)/);
});

conferir("10 · sugestões conferidas cobrem as cinco correspondências, sem aplicação automática", () => {
  const mapa = Object.fromEntries(SUGESTOES_CONFIRMADAS.map((item) => [item.nome, item.chave]));
  assert.equal(mapa["bolinho de calabresa"], "bolinho-calabresa");
  assert.equal(mapa["bolinho de milho com queijo"], "bolinho-milho-queijo");
  assert.equal(mapa["bolinho de queijo"], "bolinha-queijo");
  assert.equal(mapa["coxinha"], "coxinha-frango");
  assert.equal(mapa["risolis"], "risoles-presunto-queijo");
  assert.match(vinculos, /Só vale depois da sua confirmação explícita/);
});

console.log(`\nE02_7_2_OK (${ok} verificações)`);
