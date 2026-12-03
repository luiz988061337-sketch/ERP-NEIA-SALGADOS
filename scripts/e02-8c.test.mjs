#!/usr/bin/env node
/**
 * E02.8.C — fabricação múltipla dos sabores: RPC transacional, lotes
 * separados, confirmação única e anti-duplicidade. Executa somente em
 * memória local: sem rede, banco ou escrita remota.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);

const migracao = readFileSync("drizzle/migrations/0148_e02_8_fabricacao_multipla.sql", "utf8");
const admin = readFileSync("src/components/admin/estoque/salgados-admin.tsx", "utf8");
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

conferir("01 · RPC de fabricação múltipla é transacional, com permissão e idempotência", () => {
  assert.match(migracao, /CREATE OR REPLACE FUNCTION public\.registrar_fabricacao_multipla/);
  assert.match(migracao, /BEGIN;[\s\S]*COMMIT;/);
  assert.match(migracao, /SECURITY DEFINER/);
  assert.match(migracao, /SET search_path = public/);
  assert.match(migracao, /comercial_operacoes/);
  assert.match(migracao, /sabor_duplicado/);
});

conferir("02 · lançamento não exige múltiplos de 50", () => {
  assert.doesNotMatch(migracao, /% 50 <> 0/);
});

conferir("03 · UI de fabricação múltipla confirma o conjunto em uma ação", () => {
  assert.match(admin, /janela === "fabricacao"/);
  assert.match(admin, /Fabricação múltipla/);
  assert.match(admin, /registrar_fabricacao_multipla/);
  assert.match(admin, /confirmarFabricacao/);
});

conferir("04 · requisito E02.8 permanece registrado como pendente de implementação", () => {
  assert.match(requisito, /Status: \*\*requisito aprovado e registrado — não implementado\*\*/);
});

console.log(`\nE02_8C_OK (${ok} verificações)`);
