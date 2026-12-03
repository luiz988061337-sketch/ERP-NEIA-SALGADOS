#!/usr/bin/env node
/**
 * E02.8.D — integração PDV, cardápio e produção com a fabricação múltipla
 * (RPC da minuta 0148 + fachada canônica E02.8.C/D). Executa somente em
 * memória local: sem rede, banco ou escrita remota.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);

const fachada = readFileSync("src/lib/fabricacao-salgados.ts", "utf8");
const admin = readFileSync("src/components/admin/estoque/salgados-admin.tsx", "utf8");
const pdv = readFileSync("src/routes/pdv.tsx", "utf8");
const cardapio = readFileSync("src/components/combos-prontos-cardapio.tsx", "utf8");
const producao = readFileSync("src/routes/producao.tsx", "utf8");
const requisito = readFileSync(
  "docs/projeto-diretor/consolidacao-visual-funcional-v01/requisito-e02-8-fabricacao-multipla.md",
  "utf8",
);

let ok = 0;
function conferir(nome, fn) {
  fn();
  ok += 1;
  console.log(`OK   ${String(ok).padStart(2, "0")} · ${nome}`);
}

conferir("01 · fachada canônica repassa o contrato completo da RPC de fabricação", () => {
  assert.match(fachada, /registrar_fabricacao_multipla/);
  assert.match(fachada, /p_lancamento/);
  assert.match(fachada, /p_fabricacao/);
  assert.match(fachada, /p_validade/);
  assert.match(fachada, /p_codigo_base/);
  assert.match(fachada, /p_chave_idempotencia/);
  assert.match(fachada, /p_fingerprint/);
  assert.match(fachada, /p_observacao/);
});

conferir("02 · fachada expõe registrarFabricacaoMultipla como fonte única de entrada do cliente", () => {
  assert.match(fachada, /export async function registrarFabricacaoMultipla/);
});

conferir("03 · Admin confirma a fabricação pela fachada única (sem cliente local duplicado)", () => {
  assert.match(admin, /registrarFabricacaoMultipla\(/);
  assert.doesNotMatch(admin, /clienteRpcE02/);
});

conferir("04 · PDV bloqueia venda sem estoque canônico suficiente", () => {
  assert.match(pdv, /consultarSaldosCanonicosProdutos/);
  assert.match(pdv, /restante < PASSO_COMBO/);
});

conferir("05 · Cardápio consome o mesmo catálogo comercial local e os saldos canônicos", () => {
  assert.match(cardapio, /useCatalogoComercialLocal/);
  assert.match(cardapio, /consultarSaldosCanonicosProdutos/);
});

conferir("06 · Produção registra via RPC canônica de remessas", () => {
  assert.match(producao, /preparar_remessas_producao/);
});

conferir("07 · Requisito E02.8 permanece registrado como pendente de implementação", () => {
  assert.match(requisito, /Status: \*\*requisito aprovado e registrado — não implementado\*\*/);
});

console.log(`\nE02_8D_OK (${ok} verificações)`);
