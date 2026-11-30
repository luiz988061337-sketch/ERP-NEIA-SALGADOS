// E01 — consolidação estrutural da identidade A01 e isolamento das prévias.
// Somente leitura: nenhuma rede, banco, build ou escrita remota.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");
const tema = ler("../src/erp-dark.css");
const base = ler("../src/styles.css");
const preview = ler("../src/styles-preview.css");
const visual = ler("../src/components/admin/visual-v01.css");
const a01 = ler("../src/components/admin/dashboard-a01.css");
const premium = ler("../src/components/financeiro-premium/premium.css");
const menu = ler("../src/components/admin/admin-shell.css");
const nav = ler("../src/components/admin/use-navegacao-administrativa.ts");

test("E01.01 — erp-dark.css é a fonte canônica A01, sem paleta legada", () => {
  for (const [nome, valor] of [
    ["fundo", "#0a1015"],
    ["painel", "#10171d"],
    ["painel-2", "#131b22"],
    ["linha", "#4e5861"],
    ["texto", "#f5f7fa"],
    ["suave", "#bac5cc"],
    ["ouro", "#ffd252"],
    ["sucesso", "#63eb9e"],
    ["erro", "#ff8790"],
  ]) {
    assert.match(tema, new RegExp(`--neia-${nome}:\\s*${valor}`));
  }
  for (const legado of ["#0b0a08", "#151412", "#1d1b17", "#d4a94a", "#f2ce6b", "#35c97c", "#5b93f5", "#f16a6a", "#a09a8e"]) {
    assert.doesNotMatch(tema, new RegExp(legado.replace("#", "#"), "i"), `cor legada ${legado} ainda ativa`);
  }
  assert.match(tema, /html\.erp-admin body \{[\s\S]*?background-color: var\(--neia-fundo\);[\s\S]*?background-image: none;/);
  assert.match(tema, /html\.erp-admin :focus-visible \{[\s\S]*?outline: 2px solid var\(--neia-ouro\)/);
});

test("E01.02 — styles.css não mantém uma terceira paleta administrativa", () => {
  const bloco = base.match(/^html\.erp-admin \{[\s\S]*?^\}/m)?.[0] ?? "";
  assert.ok(bloco, "fallback administrativo ausente");
  assert.match(bloco, /--erp-bg: #0a1015/);
  assert.match(bloco, /--erp-gold: #ffd252/);
  for (const legado of ["#F8F9FA", "#FFFFFF", "#C49A43", "#21835D", "#2563EB", "#DC2626", "#202B3A", "#64748B"]) {
    assert.doesNotMatch(bloco, new RegExp(legado, "i"), `fallback legado ${legado}`);
  }
  assert.match(base, /^:root \{/m, "identidade pública preservada");
});

test("E01.03 — prévias históricas não sobrescrevem o :root global", () => {
  assert.match(preview, /html:not\(\.erp-admin\) \{/);
  assert.doesNotMatch(preview, /^:root \{/m);
  assert.match(tema, /COMPAT A01 — prévias históricas isoladas/);
  assert.match(tema, /html\.erp-admin \.estoques-preview \.est-active-tab/);
  assert.match(tema, /html\.erp-admin \.comercial-preview :is\(/);
  assert.match(tema, /html\.erp-admin:has\(\.comercial-preview\) \.comercial-preview :is\(/);
  assert.match(tema, /\[role="tab"\]\[data-state="active"\]/);
  assert.match(tema, /\.c5-bars i\.revenue[\s\S]{0,160}\.c5-legend i\.revenue/);
  const resultados = ler("../src/components/comercial-preview/resultados.css");
  assert.match(resultados, /\.c5-bars i\.margin,\.comercial-preview \.c5-legend i\.margin \{ background:linear-gradient\(90deg,#237648,#67d994\)/);
});

test("E01.04 — tokens A01 duplicados viraram aliases com fallback", () => {
  for (const token of [
    "--visual-fundo: var(--neia-fundo, #0a1015)",
    "--visual-painel: var(--neia-painel, #10171d)",
    "--visual-ouro: var(--neia-ouro, #ffd252)",
  ]) assert.ok(visual.includes(token), token);
  for (const token of [
    "--a01-ouro: var(--neia-ouro, #ffd252)",
    "--a01-painel: var(--neia-painel, #10171d)",
    "--a01-linha: var(--neia-linha, #4e5861)",
  ]) assert.ok(a01.includes(token), token);
  for (const token of [
    "--fp-gold: var(--neia-ouro, #ffd252)",
    "--fp-fundo: var(--neia-fundo, #0a1015)",
    "--fp-painel: var(--neia-painel, #10171d)",
  ]) assert.ok(premium.includes(token), token);
});

test("E01.05 — menu canônico e navegação aprovada permanecem intactos", () => {
  assert.match(menu, /\[data-sidebar="sidebar"\] \[data-sidebar="menu-button"\] \{\s*font-size: 14px;/);
  assert.equal(menu.match(/font-size:/g)?.length, 1, "menu deve ter uma única fonte de tipografia");
  assert.match(nav, /centralAtendente: admin \|\| atendente/);
});
