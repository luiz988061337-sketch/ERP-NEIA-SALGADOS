#!/usr/bin/env node
/** Captura local E02.8.C.1, sem submeter formulários nem executar escritas. */
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const saida = join(raiz, "docs/projeto-diretor/consolidacao-visual-funcional-v01/capturas-e02-8c1");
mkdirSync(saida, { recursive: true });
const chrome = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find(existsSync);
const perfil = "C:\\Users\\User\\AppData\\Local\\Temp\\opencode\\neia-chrome-profile";
if (!chrome || !existsSync(perfil))
  throw new Error("Navegador ou perfil local de conferência ausente.");
const navegador = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  userDataDir: perfil,
  args: ["--disable-gpu", "--no-first-run", "--no-sandbox", "--hide-scrollbars"],
});
const pagina = await navegador.newPage();
await pagina.setViewport({ width: 1680, height: 1150, deviceScaleFactor: 1 });
const erros = [];
pagina.on("pageerror", (erro) => erros.push(String(erro)));
const espera = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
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
  await espera(1500);
  assert.notEqual(
    new URL(pagina.url()).pathname,
    "/auth",
    "Sessão local expirada; login manual necessário.",
  );
  await pagina.waitForFunction(() => document.body.innerText.includes("Estoque de Salgados"), {
    timeout: 45000,
  });
  await clicarTexto("button", "Fabricação múltipla");
  await pagina.waitForSelector('[role="dialog"] .est-fabricacao-categorias', { timeout: 15000 });

  const esperado = [
    ["Fritos", 9],
    ["Mini Pastéis", 4],
    ["Assados", 8],
    ["Empadas", 2],
    ["Mini Pizzas", 3],
  ];
  for (const [categoria, quantidade] of esperado) {
    await clicarTexto(".est-fabricacao-categorias button", categoria);
    await espera(100);
    assert.equal(
      await pagina.$$eval(".est-fabricacao-sabor", (itens) => itens.length),
      quantidade,
      categoria,
    );
  }
  await clicarTexto(".est-fabricacao-categorias button", "Fritos");
  await pagina.type('input[name="qtd_coxinha-frango"]', "12");
  await clicarTexto(".est-fabricacao-categorias button", "Mini Pastéis");
  await pagina.type('input[name="qtd_pastel-carne"]', "8");
  await clicarTexto(".est-fabricacao-categorias button", "Fritos");
  assert.equal(
    await pagina.$eval('input[name="qtd_coxinha-frango"]', (input) => input.value),
    "12",
  );
  assert.ok(
    (await pagina.$eval('[role="dialog"]', (dialog) => dialog.textContent)).includes("20 un."),
  );
  assert.ok(await pagina.$eval('input[name="fab_fabricacao"]', (input) => !!input.value));
  assert.ok(
    (await pagina.$eval('input[name="fab_codigo"]', (input) => input.value)).startsWith("FAB-"),
  );
  assert.equal(await pagina.$$eval(".est-fabricacao-resumo li", (itens) => itens.length), 2);
  assert.ok(await pagina.$eval("button.neia-a01-dourado", (botao) => botao.disabled));
  await pagina.screenshot({ path: join(saida, "fabricacao-multipla.png"), fullPage: false });
  await pagina.$eval('[role="dialog"]', (dialog) => {
    const rolavel = dialog.querySelector('[data-slot="dialog-content"]') ?? dialog;
    rolavel.scrollTop = rolavel.scrollHeight;
  });
  await espera(300);
  await pagina.screenshot({ path: join(saida, "fabricacao-resumo.png"), fullPage: false });
  await clicarTexto('[role="dialog"] button', "Fechar");

  await clicarTexto('nav[aria-label="Visões do estoque"] button', "Movimentações e Histórico");
  await pagina.waitForFunction(
    () =>
      document.body.innerText.includes("Entradas de estoque") &&
      document.body.innerText.includes("Ajustes de inventário"),
    { timeout: 45000 },
  );
  assert.equal(
    await pagina.$$eval('nav[aria-label="Visões do estoque"] button', (itens) => itens.length),
    9,
  );
  for (const texto of [
    "Número ou ID do pedido",
    "Categoria",
    "Nome do responsável",
    "Personalizado",
  ])
    assert.ok((await pagina.$eval("body", (body) => body.innerText)).includes(texto), texto);
  await pagina.waitForFunction(
    () => !document.body.innerText.includes("Carregando todos os registros do período"),
    { timeout: 90000 },
  );
  assert.ok(
    !(await pagina.$eval("body", (body) => body.innerText)).includes(
      "Não foi possível consultar o histórico",
    ),
    "Consulta do histórico recusada.",
  );
  await espera(500);
  await pagina.screenshot({ path: join(saida, "movimentacoes-e-historico.png"), fullPage: false });
  assert.deepEqual(erros, []);
  console.log("CAPTURAS_E02_8C1_OK (26 sabores, 5 categorias, quantidades preservadas, 9 abas)");
} finally {
  await navegador.close();
}
