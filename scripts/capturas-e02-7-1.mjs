#!/usr/bin/env node
/**
 * E02.7.1/E02.7.2 — capturas reais das 17 abas no servidor LOCAL 8172.
 * Usa somente o perfil local já autenticado pelo proprietário; nenhuma
 * credencial é inserida, nenhuma escrita remota é executada e o modo
 * demonstração não é utilizado.
 *
 * Cada captura exige que a aba clicada esteja realmente ativa
 * (`aria-current="page"`), evitando confundir:
 *  - Embalagens do menu lateral com a aba Embalagens do Cadastro;
 *  - Inventário/Histórico do cabeçalho com as abas do Estoque.
 */
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const saida = join(raiz, "docs/projeto-diretor/consolidacao-visual-funcional-v01/capturas-e02-7-1");
mkdirSync(saida, { recursive: true });
// Regenera o conjunto completo: evita capturas antigas com nomes divergentes.
for (const item of readdirSync(saida)) {
  if (/^e02-7-1-.*\.png$/i.test(item)) rmSync(join(saida, item));
}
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

/** Nome de arquivo estável, sem acentos nem espaços. */
function arquivo(nome) {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

async function aguardarLogin() {
  if (new URL(pagina.url()).pathname !== "/auth") return;
  if (!loginManual) {
    throw new Error(
      "Sessão local expirada. Rode com NEIA_LOGIN_MANUAL=1 e faça o login do proprietário na janela aberta.",
    );
  }
  console.log("Aguardando login manual do proprietário na janela aberta…");
  await pagina.waitForFunction(() => !location.pathname.startsWith("/auth"), { timeout: 300000 });
  await espera(900);
}

async function abrir(caminho, texto) {
  await pagina.goto(base + caminho, { waitUntil: "domcontentloaded", timeout: 45000 });
  await espera(900);
  await aguardarLogin();
  await pagina.waitForFunction((alvo) => document.body.innerText.includes(alvo), { timeout: 45000 }, texto);
  await espera(500);
}

/** Clica somente em botões de aba do sistema E02, nunca em ações do cabeçalho. */
async function ativarAba(nome, rotuloNav) {
  const seletor = `nav.e02-7-abas[aria-label="${rotuloNav}"] button`;
  const achado = await pagina.$$eval(seletor, (botoes, alvo) => {
    const item = botoes.find((botao) => (botao.textContent ?? "").trim() === alvo);
    if (!item) return false;
    item.click();
    return true;
  }, nome);
  if (!achado) throw new Error(`Aba não encontrada em "${rotuloNav}": ${nome}`);
  await pagina.waitForFunction(
    (alvo, seletorAtivo) => {
      const ativa = document.querySelector(seletorAtivo);
      return (ativa?.textContent ?? "").trim() === alvo;
    },
    { timeout: 20000 },
    nome,
    `nav.e02-7-abas[aria-label="${rotuloNav}"] button[aria-current="page"]`,
  );
  await espera(650);
}

async function captura(prefixo, nome, rotuloNav, tituloEsperado) {
  if (tituloEsperado) {
    await pagina.waitForFunction(
      (titulo) => document.body.innerText.includes(titulo),
      { timeout: 20000 },
      tituloEsperado,
    );
  }
  const ativa = await pagina.$eval(
    `nav.e02-7-abas[aria-label="${rotuloNav}"] button[aria-current="page"]`,
    (botao) => (botao.textContent ?? "").trim(),
  );
  const esperado = nome.split(" · ").pop() ?? nome;
  if (ativa !== esperado) {
    throw new Error(`Aba ativa divergente: esperado "${esperado}", capturado "${ativa}".`);
  }
  const caminho = join(saida, `e02-7-1-${prefixo}-${arquivo(nome)}.png`);
  await pagina.screenshot({ path: caminho, fullPage: false });
  console.log("capturada:", caminho.replace(raiz + "\\", ""), "| aba:", ativa);
}

try {
  const cadastro = "Seções do catálogo";
  const estoque = "Visões do estoque";

  // Cadastro de Produtos e Combos — 7 abas.
  await abrir("/admin#produtos", "Cadastro de Produtos e Combos");
  await captura("01", "Produtos", cadastro, "Cadastro de Produtos e Combos");
  for (const aba of ["Montar Combo", "Combos Prontos", "Promoções", "Sabores e Categorias", "Modalidades"]) {
    await ativarAba(aba, cadastro);
    await captura("02", "Cadastro · " + aba, cadastro);
  }
  await abrir("/admin#embalagens", "Cadastro único de embalagens");
  await ativarAba("Cadastro", "Seções de embalagens");
  await captura("03", "Embalagens · Cadastro", "Seções de embalagens", "Cadastro único de embalagens");

  // Estoque de Salgados — 9 abas (Movimentações e Histórico unificados).
  await abrir("/admin#estoque-salgados", "Estoque de Salgados");
  await pagina.waitForFunction(() => document.body.innerText.includes("Saldos por categoria e sabor"), {
    timeout: 45000,
  });
  await espera(500);
  await captura("04", "Visão geral", estoque, "Saldos por categoria e sabor");
  for (const aba of [
    "Por período",
    "Lotes",
    "Reservas",
    "Movimentações e Histórico",
    "Perdas",
    "Inventário",
    "Reposição",
    "Vínculos",
  ]) {
    await ativarAba(aba, estoque);
    await captura("05", "Estoque · " + aba, estoque);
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
