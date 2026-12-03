#!/usr/bin/env node
/** Capturas autenticadas E02.9; somente leitura e edição local de formulário. */
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const saida = join(raiz, "docs/projeto-diretor/consolidacao-visual-funcional-v01/capturas-e02-9");
mkdirSync(saida, { recursive: true });
const chrome = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find(existsSync);
const perfil = "C:\\Users\\User\\AppData\\Local\\Temp\\opencode\\neia-chrome-profile";
if (!chrome || !existsSync(perfil)) throw new Error("Navegador ou perfil local ausente.");
const navegador = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  userDataDir: perfil,
  args: ["--disable-gpu", "--no-first-run", "--no-sandbox", "--hide-scrollbars"],
});
const pagina = await navegador.newPage();
await pagina.setViewport({ width: 1680, height: 1150, deviceScaleFactor: 1 });
const espera = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const erros = [];
pagina.on("pageerror", (erro) => erros.push(String(erro)));
const clicarTexto = async (seletor, texto) => {
  const clicado = await pagina.$$eval(
    seletor,
    (itens, alvo) => {
      const item = itens.find((elemento) => (elemento.textContent ?? "").includes(alvo));
      if (!item) return false;
      item.click();
      return true;
    },
    texto,
  );
  assert.ok(clicado, `Controle não encontrado: ${seletor} / ${texto}`);
};

try {
  await pagina.goto("http://127.0.0.1:8172/admin#estoque-salgados", {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await espera(1200);
  assert.notEqual(new URL(pagina.url()).pathname, "/auth", "Sessão local expirada.");
  await pagina.waitForFunction(() => document.body.innerText.includes("Estoque de Salgados"), { timeout: 45000 });
  await clicarTexto("button", "Fabricação múltipla");
  await pagina.waitForSelector('[role="dialog"] .est-fabricacao-form', { timeout: 15000 });
  const esperado = [["Fritos", 9], ["Mini Pastéis", 4], ["Assados", 8], ["Empadas", 2], ["Mini Pizzas", 3]];
  for (const [categoria, quantidade] of esperado) {
    await clicarTexto(".est-fabricacao-categorias button", categoria);
    assert.equal(await pagina.$$eval(".est-fabricacao-sabor", (itens) => itens.length), quantidade, categoria);
  }
  await clicarTexto(".est-fabricacao-categorias button", "Fritos");
  await pagina.type('input[name="qtd_coxinha-frango"]', "1800");
  await pagina.keyboard.press("Enter");
  assert.equal(await pagina.evaluate(() => document.activeElement?.getAttribute("name")), "qtd_bolinha-queijo");
  await pagina.type('input[name="qtd_bolinha-queijo"]', "800");
  await pagina.type('input[name="qtd_bolinho-calabresa"]', "500");
  await clicarTexto(".est-fabricacao-categorias button", "Mini Pastéis");
  await pagina.type('input[name="qtd_pastel-carne"]', "300");
  await clicarTexto(".est-fabricacao-categorias button", "Fritos");
  const texto = await pagina.$eval('[role="dialog"]', (dialog) => dialog.textContent);
  assert.ok(texto.includes("3.400"));
  assert.ok(texto.includes("4 de 26"));
  assert.equal(await pagina.$eval('input[name="qtd_coxinha-frango"]', (input) => input.value), "1800");
  assert.equal(await pagina.$$eval(".est-fabricacao-resumo li", (itens) => itens.length), 4);
  assert.ok(await pagina.$eval('button.neia-a01-dourado', (botao) => botao.disabled));
  const ultimoVisivel = await pagina.$eval(".est-fabricacao-conteudo", (conteudo) => {
    const itens = [...conteudo.querySelectorAll(".est-fabricacao-sabor")];
    const limite = conteudo.getBoundingClientRect().bottom;
    return itens.filter((item) => item.getBoundingClientRect().bottom <= limite + 1).length;
  });
  assert.equal(ultimoVisivel, 9, "Os nove fritos devem aparecer simultaneamente.");
  await pagina.screenshot({ path: join(saida, "fabricacao-compacta.png"), fullPage: false });
  await pagina.$eval(".est-fabricacao-conteudo", (conteudo) => { conteudo.scrollTop = conteudo.scrollHeight; });
  await espera(250);
  assert.ok((await pagina.$eval(".est-fabricacao-resumo", (resumo) => resumo.textContent)).includes("FAB-"));
  await pagina.screenshot({ path: join(saida, "fabricacao-resumo.png"), fullPage: false });
  await clicarTexto('[role="dialog"] button', "Fechar");

  await clicarTexto('nav[aria-label="Visões do estoque"] button', "Movimentações e Histórico");
  await pagina.waitForFunction(() => !document.body.innerText.includes("Carregando todos os registros do período") && document.body.innerText.includes("Legado sem lote"), { timeout: 90000 });
  assert.equal(await pagina.$$eval(".e02-7-tabela thead th", (itens) => itens.length), 6);
  assert.equal(await pagina.$eval(".e02-7-tabela", (tabela) => tabela.style.minWidth), "");
  for (const secundaria of ["Responsável", "Pedido relacionado", "Motivo e observações"])
    assert.ok((await pagina.$eval(".e02-7-detalhe", (detalhe) => detalhe.textContent)).includes(secundaria), secundaria);
  await pagina.screenshot({ path: join(saida, "movimentacoes-compacto.png"), fullPage: false });
  assert.deepEqual(erros, []);
  console.log("CAPTURAS_E02_9_OK (fabricação 3.400/4 sabores, 9 linhas visíveis, histórico 6 colunas)");
} finally {
  await navegador.close();
}
