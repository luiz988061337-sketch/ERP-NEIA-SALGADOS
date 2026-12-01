#!/usr/bin/env node
/**
 * E02.7.1 — capturas reais das 17 abas no servidor LOCAL 8172.
 * Usa somente o perfil local já autenticado pelo proprietário; nenhuma
 * credencial é inserida e nenhuma escrita remota é executada.
 */
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const saida = join(raiz, "docs/projeto-diretor/consolidacao-visual-funcional-v01/capturas-e02-7-1");
mkdirSync(saida, { recursive: true });
const base = "http://127.0.0.1:8172";
const perfil = "C:\\Users\\User\\AppData\\Local\\Temp\\opencode\\neia-chrome-profile";
const chrome = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find(existsSync);
if (!chrome) throw new Error("Chrome/Edge não encontrado.");
if (!existsSync(perfil)) throw new Error("Perfil local da conferência anterior não encontrado.");

const loginManual = process.env.NEIA_LOGIN_MANUAL === "1";
const navegador = await puppeteer.launch({
  executablePath: chrome,
  headless: !loginManual,
  userDataDir: perfil,
  args: ["--disable-gpu", "--no-first-run", "--no-sandbox", "--hide-scrollbars"],
});
const pagina = await navegador.newPage();
await pagina.setViewport({ width: 1680, height: 1150, deviceScaleFactor: 1 });
const espera = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const erros = [];
pagina.on("pageerror", (erro) => erros.push(String(erro)));

async function abrir(caminho, texto) {
  await pagina.goto(base + caminho, { waitUntil: "domcontentloaded", timeout: 45000 });
  await espera(900);
  if (new URL(pagina.url()).pathname === "/auth") {
    if (!loginManual) {
      throw new Error(
        "Sessão local expirada. Rode com NEIA_LOGIN_MANUAL=1 e faça o login do proprietário na janela aberta.",
      );
    }
    console.log("Aguardando login manual do proprietário na janela aberta…");
    await pagina.waitForFunction(() => !location.pathname.startsWith("/auth"), { timeout: 300000 });
    await pagina.goto(base + caminho, { waitUntil: "domcontentloaded", timeout: 45000 });
    await espera(900);
  }
  await pagina.waitForFunction((alvo) => document.body.innerText.includes(alvo), { timeout: 45000 }, texto);
  await espera(500);
}

async function clicarTexto(texto, seletor = "button") {
  const achado = await pagina.$$eval(seletor, (els, alvo) => {
    const item = els.find((el) => el.textContent?.replace(/\s+/g, " ").trim().includes(alvo));
    if (!item) return false;
    item.click();
    return true;
  }, texto);
  if (!achado) throw new Error(`Controle não encontrado: ${texto}`);
  await espera(650);
}

async function captura(nome) {
  await pagina.screenshot({ path: join(saida, `e02-7-1-${nome}.png`), fullPage: false });
  console.log("capturada:", nome);
}

try {
  await abrir("/admin", "Cadastro de Produtos e Combos");
  await captura("01-cadastro-produtos");
  for (const aba of ["Montar Combo", "Combos Prontos", "Promoções", "Sabores e Categorias", "Modalidades"]) {
    await clicarTexto(aba);
    await captura("02-cadastro-" + aba.toLowerCase().replaceAll(" ", "-"));
  }
  await clicarTexto("Embalagens");
  await espera(900);
  await captura("03-cadastro-embalagens");

  await abrir("/admin", "Cadastro de Produtos e Combos");
  await clicarTexto("Estoque de Salgados");
  await pagina.waitForFunction(() => document.body.innerText.includes("Saldos por categoria e sabor"), { timeout: 45000 });
  await espera(600);
  await captura("04-estoque-visao-geral");
  const abasEstoque = ["Por período", "Lotes", "Reservas", "Movimentações", "Perdas", "Inventário", "Histórico", "Reposição", "Vínculos"];
  for (const aba of abasEstoque) {
    await clicarTexto(aba);
    await espera(700);
    await captura("05-estoque-" + aba.toLowerCase().replaceAll(" ", "-"));
  }
} catch (erro) {
  console.error("FALHA:", erro.message);
  console.error("Rota:", pagina.url());
  console.error(await pagina.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 900)));
  process.exitCode = 1;
} finally {
  if (erros.length) console.error("Erros de página:", erros.slice(0, 5));
  await navegador.close();
}
