#!/usr/bin/env node
/**
 * E02.8.B — correções dos 8 itens da seção 8 do requisito (disponibilidade
 * canônica, vínculo persistido, promoções, totais parciais, período, preço por
 * 50 e alinhamento). Executa somente em memória local: sem rede, banco ou
 * escrita remota.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);

const admin = readFileSync("src/routes/admin.tsx", "utf8");
const visual = readFileSync("src/components/admin/estoque/salgados-visual-v01.tsx", "utf8");
const categorias = readFileSync("src/components/admin/estoque/salgados-categorias.tsx", "utf8");
const salgadosAdmin = readFileSync("src/components/admin/estoque/salgados-admin.tsx", "utf8");

let ok = 0;
function conferir(nome, fn) {
  fn();
  ok += 1;
  console.log(`OK   ${String(ok).padStart(2, "0")} · ${nome}`);
}

conferir("01 · disponibilidade exige vínculo persistido, não só confirmação local", () => {
  assert.match(admin, /const vinculadoPersistido = \(produto: \{ id\?: string \}\)/);
  assert.match(admin, /situacaoSabores\(sabor\.chave\) === "persistido"/);
  assert.doesNotMatch(
    admin,
    /\? sabores\.some\(\(sabor\) => sabor\.produto_id === produto\.id\)\n\s*: true;/,
  );
});

conferir("02 · estoque conhecido do salgado entra na regra; desconhecido não bloqueia", () => {
  assert.match(admin, /queryKey: \["admin-estoque-salgados"\]/);
  assert.match(salgadosAdmin, /export async function consultarSalgados/);
  assert.match(
    salgadosAdmin,
    /E02\.8\.B — exportada para a regra canônica de disponibilidade/,
  );
  assert.match(
    admin,
    /const disponivel = lerSituacaoSalgado\(linha, diaLoja\.format\(new Date\(\)\)\)\.disponivel;/,
  );
  assert.match(admin, /if \(disponivel !== null && disponivel <= 0\) return false;/);
});

conferir("03 · tabela, detalhe e filtros usam a mesma regra canônica de venda", () => {
  assert.match(admin, /const venda = disponivelVendaEfetivo\(p\);/);
  assert.match(admin, /const motivo = motivoVenda\(p\);/);
  assert.match(admin, /disponivelVendaEfetivo\(p\) : !disponivelVendaEfetivo\(p\)/);
  assert.match(admin, /tom=\{detalhe\.disponivel \? \(disponivelVendaEfetivo\(detalhe\) \? "verde" : "ouro"\) : "vermelho"\}/);
  assert.match(admin, /"Ativo, sem vínculo persistido"/);
  assert.doesNotMatch(admin, /const efetivo = disponivelEfetivo\(p\);/);
});

conferir("04 · promoções recebem a disponibilidade canônica, não o status bruto", () => {
  assert.match(admin, /disponivel: disponivelVendaEfetivo\(produto\),/);
  assert.doesNotMatch(admin, /disponivel: produto\.disponivel \?\? null,/);
});

conferir("05 · vínculo somente local é exibido como tal na tabela e no detalhe", () => {
  assert.match(admin, /"Vínculo local, não persistido"/);
  assert.match(admin, /<SeloE02 tom="ouro" icone=\{TriangleAlert\}>Vínculo local<\/SeloE02>/);
  assert.match(admin, /"Vínculo confirmado localmente, sem persistir"/);
});

conferir("06 · totais da Visão geral anunciam quantos sabores ficaram sem cadastro", () => {
  assert.match(categorias, /const parcialTexto = \(base: string, semCadastros: number\)/);
  assert.match(categorias, /semCadastros \? `\$\{base\} · \$\{semCadastros\} sem cadastro` : base/);
  assert.match(categorias, /parcialTexto\("Somatório das unidades em lotes", k\.semFisico\)/);
  assert.match(categorias, /parcialTexto\("Físico menos reservas", k\.semDisponivel\)/);
});

conferir("07 · período e detalhes usam a situação canônica, nunca o bruto com zero", () => {
  assert.match(visual, /function saldoCanonico\(/);
  assert.match(visual, /if \(sabor\.situacao\) return sabor\.situacao\[campo\];/);
  assert.match(visual, /fisico: saldoCanonico\(sabor, "fisico"\),\n\s*disponivelReal: saldoCanonico\(sabor, "disponivel"\),/);
  assert.match(visual, /\["Físico do sabor", saldoCanonico\(sabor, "fisico"\) \?\? "—"\]/);
  assert.doesNotMatch(visual, /fisico: sabor\.produto\?\.fisico \?\? null,/);
  assert.doesNotMatch(visual, /\["Físico do sabor", sabor\.produto\?\.fisico \?\? "—"\]/);
});

conferir("08 · preço por 50 só aparece com modalidade comercial configurada", () => {
  assert.match(admin, /\{config \? "50 un\. não configurado" : "Modalidade não configurada"\}/);
  assert.match(admin, /!configDetalhe\n\s*\? "Modalidade não configurada"/);
  assert.doesNotMatch(admin, /`50 un\. \$\{brl\(preco\)\}`/);
});

conferir("09 · alinhamento quantitativo: cabeçalho e células na mesma coluna", () => {
  assert.match(admin, /className=\{h === "Preço" \? "num" : undefined\}/);
  assert.match(admin, /<td className="num">/);
  assert.match(visual, /const colunaQuantitativa = \(coluna: string \| undefined\)/);
  assert.match(visual, /<td key=\{i\} className=\{colunaQuantitativa\(colunas\[i\]\) \? "num" : undefined\}>/);
});

console.log(`\nE02_8B_OK (${ok} verificações)`);
