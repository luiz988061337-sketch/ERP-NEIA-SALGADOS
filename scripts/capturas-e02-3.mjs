#!/usr/bin/env node
/** Capturas E02.3 nas rotas reais do servidor LOCAL 8172. Nenhuma escrita remota. */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const saida = join(raiz, "docs/projeto-diretor/consolidacao-visual-funcional-v01/capturas");
mkdirSync(saida, { recursive: true });
const base = "http://127.0.0.1:8172";
const perfil = "C:\\Users\\User\\AppData\\Local\\Temp\\opencode\\neia-chrome-profile";
const chrome = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find(existsSync);
if (!chrome) throw new Error("Chrome/Edge não encontrado.");
if (!existsSync(perfil)) throw new Error("Perfil local da conferência anterior não encontrado.");

const navegador = await puppeteer.launch({
  executablePath: chrome,
  headless: true,
  userDataDir: perfil,
  args: ["--disable-gpu", "--no-first-run", "--no-sandbox", "--hide-scrollbars"],
});
const pagina = await navegador.newPage();
await pagina.setViewport({ width: 1600, height: 1100, deviceScaleFactor: 1 });
const espera = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const erros = [];
const verificacoes = [];
pagina.on("pageerror", (erro) => erros.push(String(erro)));

async function abrir(caminho, texto) {
  await pagina.goto(base + caminho, { waitUntil: "domcontentloaded", timeout: 30000 });
  await espera(600);
  if (new URL(pagina.url()).pathname === "/auth") {
    throw new Error("Sessão local expirada. Faça login manual do proprietário antes das capturas; nenhuma credencial foi inserida.");
  }
  try {
    await pagina.waitForFunction((alvo) => document.body.innerText.includes(alvo), { timeout: 30000 }, texto);
  } catch (erro) {
    const estado = await pagina.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 1200));
    console.error("Estado da rota:", pagina.url(), estado);
    throw erro;
  }
  await espera(400);
}
async function clicarTexto(texto, seletor = "button") {
  const achado = await pagina.$$eval(seletor, (els, alvo) => {
    const item = els.find((el) => el.textContent?.replace(/\s+/g, " ").trim().includes(alvo));
    if (!item) return false;
    item.click();
    return true;
  }, texto);
  if (!achado) throw new Error(`Controle não encontrado: ${texto}`);
  await espera(250);
}
async function captura(nome) {
  await pagina.screenshot({ path: join(saida, `e02-3-final-${nome}.png`), fullPage: false });
  verificacoes.push(nome);
}
async function definir(seletor, valor) {
  await pagina.click(seletor, { clickCount: 3 });
  await pagina.keyboard.down("Control");
  await pagina.keyboard.press("KeyA");
  await pagina.keyboard.up("Control");
  await pagina.keyboard.type(String(valor));
  await espera(100);
}
async function texto() {
  return pagina.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
}

try {
  await abrir("/admin#produtos", "Cadastro de Produtos e Combos");
  await clicarTexto("Cadastrar produto");
  await pagina.waitForSelector("[data-testid='configuracao-comercial-produto']");
  await captura("cadastro-produtos");
  await clicarTexto("Cancelar");

  await clicarTexto("Combos", ".visual-v01-abas button");
  await clicarTexto("Cadastrar combo");
  await pagina.waitForSelector("select[aria-label='Tipo de composição']");
  await captura("combo-fixo");
  await pagina.select("select[aria-label='Tipo de composição']", "personalizada");
  await espera(250);
  await captura("combo-personalizado");
  await clicarTexto("Fechar");

  await clicarTexto("Modalidades", ".visual-v01-abas button");
  await pagina.waitForSelector("[data-testid='configuracao-modalidades']");
  await captura("modalidades");

  await clicarTexto("Sabores e categorias", ".visual-v01-abas button");
  // Confirmação LOCAL idempotente; nenhum botão de salvar produto é usado.
  for (let indice = 0; indice < 5; indice += 1) {
    const confirmou = await pagina.$$eval("[data-testid='sugestoes-vinculo'] button", (els) => {
      const botao = els.find((el) => el.textContent?.includes("Confirmar sugestão"));
      if (!botao) return false;
      botao.click();
      return true;
    });
    if (!confirmou) break;
    await espera(200);
  }

  await abrir("/admin#estoque-salgados", "Estoque de Salgados");
  await clicarTexto("Vínculos");
  await captura("vinculos-estoque-salgados");

  // Fixture local da comanda: reutiliza os vínculos confirmados acima e não
  // altera produtos, preços, estoque ou pedidos do Supabase.
  await pagina.evaluate(() => {
    const ler = (chave, fallback) => {
      try { return JSON.parse(localStorage.getItem(chave) ?? "") ?? fallback; } catch { return fallback; }
    };
    const chaveModalidades = "neia.e02.3.modalidades.v1";
    const atual = ler(chaveModalidades, {});
    const referencias = { fritos: 42.5, "mini-pasteis": 45, assados: 50, empadas: 54, "mini-pizzas": 54 };
    localStorage.setItem(chaveModalidades, JSON.stringify({
      ...atual,
      monteCombo: { ...(atual.monteCombo ?? {}), ...referencias },
    }));
    const vinculos = ler("neia.e02.2.vinculos.v1", []);
    const quantidades = Object.fromEntries(["coxinha-frango", "bolinha-queijo", "risoles-presunto-queijo", "croquete", "kibe"].map((chave) => [chave, 10]));
    const combo = {
      id: "e02-3-conferencia-fritos",
      nome: "Combo local conferência 50 Fritos",
      categoria: "Fritos",
      descricao: "Somente conferência visual local; sem escrita remota.",
      preco: 42.5,
      disponivel: true,
      composicao: "fixa",
      quantidades,
    };
    const combos = ler("neia.e02.2.combos.v1", []).filter((item) => item.id !== combo.id);
    localStorage.setItem("neia.e02.2.combos.v1", JSON.stringify([...combos, combo]));
    if (vinculos.length < 5) throw new Error("Vínculos locais insuficientes para a comanda de conferência.");
  });

  await abrir("/pdv", "PDV — Atendimento e Caixa");
  await pagina.waitForSelector("[data-testid='cat-fritos-50']");
  await captura("pdv-categorias");

  await clicarTexto("Salgados Fritos", "[data-testid='cat-fritos-50']");
  await pagina.waitForSelector("[data-testid='cartao-sabor-coxinha-frango']");
  await captura("pdv-venda-por-sabor");

  await clicarTexto("Monte seu Combo", "[data-testid='cat-monte-combo']");
  for (const chave of ["coxinha-frango", "bolinha-queijo", "risoles-presunto-queijo", "croquete", "kibe"]) {
    await definir(`[data-testid='seletor-monte-${chave}'] input`, "10");
  }
  await captura("pdv-monte-combo");
  const prontoMonte = await pagina.$$eval("[aria-label='Monte seu Combo'] button", (els) => {
    const botao = els.find((el) => el.textContent?.includes("Adicionar combo"));
    if (!botao || botao.disabled) return false;
    botao.click();
    return true;
  });
  if (!prontoMonte) throw new Error("Monte seu Combo não pôde ser adicionado com os dados reais disponíveis; nenhuma escrita foi tentada.");

  await clicarTexto("Combos prontos", "[data-testid='cat-combos-prontos']");
  await pagina.waitForSelector("[data-testid='cartao-combo-e02-3-conferencia-fritos']");
  await clicarTexto("Adicionar combo completo", "[data-testid='cartao-combo-e02-3-conferencia-fritos'] button");
  await captura("comanda-combos");

  await definir("input[aria-label='Valor líquido do pagamento em reais']", "20");
  await captura("painel-pagamento-parcial");

  await clicarTexto("Congelados", "[data-testid='cat-congelados']");
  await pagina.waitForSelector("[data-testid='grade-congelados']");
  const quantidadeCongelados = (await pagina.$$("[data-testid^='cartao-congelado-']")).length;
  if (quantidadeCongelados !== 26) throw new Error(`Quantidade de congelados divergente: ${quantidadeCongelados}`);
  await captura("pdv-congelados");

  const conteudoFinal = await texto();
  if (!conteudoFinal.includes("separação, embalagem e conferência, sem fritura")) {
    throw new Error("Destino operacional dos congelados ausente.");
  }
  if (erros.length) throw new Error(erros.join(" | "));
  writeFileSync(join(saida, "e02-3-final-verificacao.json"), JSON.stringify({
    data: new Date().toISOString(),
    base,
    capturas: verificacoes,
    congelados: quantidadeCongelados,
    errosPagina: erros,
    escritaRemota: false,
    pedidoRegistrado: false,
  }, null, 2) + "\n");
  console.log(`E02.3: ${verificacoes.length} capturas reais concluídas; 26 congelados; nenhum erro de página.`);
} finally {
  await navegador.close();
}
