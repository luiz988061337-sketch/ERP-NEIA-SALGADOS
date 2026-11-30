#!/usr/bin/env node
/**
 * Capturas LOCAIS das modalidades A–E e da vinculação manual (E02.2).
 *
 * Usa Vite/Puppeteer com os mesmos dublês em memória do teste
 * `pdv-modalidades-e02-2.test.mjs`. Não acessa banco, não publica, não grava
 * pedido, não altera flag remota e não toca em produção.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import puppeteer from "puppeteer-core";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const caminho = (relativo) => join(raiz, relativo);
const saida = caminho("docs/projeto-diretor/consolidacao-visual-funcional-v01/capturas");
mkdirSync(saida, { recursive: true });

const CHROME = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find(existsSync);
if (!CHROME) throw new Error("Chrome/Edge não encontrado para as capturas E02.2.");

const envDir = mkdtempSync(join(tmpdir(), "neia-e02-2-capturas-"));
writeFileSync(
  join(envDir, ".env.test"),
  [
    "VITE_SUPABASE_URL=https://pdv-e02-2-teste.supabase.co",
    "VITE_SUPABASE_PROJECT_ID=pdv-e02-2-teste",
    "VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_teste_e02_2",
    "SUPABASE_URL=https://pdv-e02-2-teste.supabase.co",
    "SUPABASE_PROJECT_ID=pdv-e02-2-teste",
    "NEIA_AMBIENTE=teste",
    "VITE_NEIA_AMBIENTE=teste",
    "VITE_DEMO_PREVIEW=0",
    "VITE_FF_PDV_CONTRATO_0144=off",
    "VERCEL=0",
    "VERCEL_ENV=development",
  ].join("\n") + "\n",
);
Object.assign(process.env, {
  VITE_SUPABASE_URL: "https://pdv-e02-2-teste.supabase.co",
  VITE_SUPABASE_PROJECT_ID: "pdv-e02-2-teste",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_teste_e02_2",
  VITE_DEMO_PREVIEW: "0",
  VITE_FF_PDV_CONTRATO_0144: "off",
  NEIA_AMBIENTE: "teste",
  VITE_NEIA_AMBIENTE: "teste",
  VERCEL: "0",
  VERCEL_ENV: "development",
});
for (const chave of [
  "VERCEL_GIT_COMMIT_REF",
  "SUPABASE_SERVICE_ROLE_KEY",
  "VITE_SUPABASE_SERVICE_ROLE_KEY",
]) {
  delete process.env[chave];
}

let servidor;
let navegador;
try {
  servidor = await createServer({
    configFile: false,
    root: raiz,
    envDir,
    mode: "test",
    logLevel: "error",
    appType: "spa",
    plugins: [react(), tailwindcss(), tsconfigPaths({ root: raiz })],
    resolve: {
      alias: [
        { find: /^@\/lib\/session$/, replacement: caminho("scripts/fixtures/pdv-sessao-fake.ts") },
        {
          find: /^@\/integrations\/supabase\/client$/,
          replacement: caminho("scripts/fixtures/pdv-supabase-fake.ts"),
        },
      ],
    },
    server: { host: "127.0.0.1", port: 0, strictPort: false },
  });
  await servidor.listen();
  const endereco = servidor.httpServer.address();
  const base = `http://127.0.0.1:${typeof endereco === "object" ? endereco.port : endereco}`;
  navegador = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--disable-gpu", "--no-first-run", "--hide-scrollbars", "--no-sandbox"],
  });
  const pagina = await navegador.newPage();
  const espera = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clicar = async (seletor) => {
    await pagina.$eval(seletor, (el) => el.click());
    await espera(120);
  };
  const clicarTexto = async (seletor, texto) => {
    await pagina.$$eval(
      seletor,
      (els, alvo) => {
        const el = Array.from(els).find((item) => item.textContent?.trim().includes(alvo));
        if (!el) throw new Error(`Botão não encontrado: ${alvo}`);
        el.click();
      },
      texto,
    );
    await espera(120);
  };
  const definir = async (testId, valor) => {
    const seletor = `[data-testid="seletor-${testId}"] input`;
    await pagina.click(seletor, { clickCount: 3 });
    await pagina.keyboard.down("Control");
    await pagina.keyboard.press("KeyA");
    await pagina.keyboard.up("Control");
    await pagina.keyboard.type(String(valor));
    await espera(150);
  };
  const captura = async (nome, fullPage = false) => {
    await pagina.evaluate(() => document.fonts.ready);
    await pagina.screenshot({ path: join(saida, nome), fullPage });
    console.log(`OK   ${nome}`);
  };

  await pagina.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  await pagina.goto(`${base}/src/isolated-e02-2/index.html`, { waitUntil: "domcontentloaded" });
  await pagina.waitForSelector("[data-testid='cat-fritos-50']", { timeout: 30000 });
  await espera(400);

  // A — Monte seu Combo 13/12/9/8/8.
  await clicar("[data-testid='cat-monte-combo']");
  await definir("monte-coxinha-frango", "13");
  await definir("monte-bolinha-queijo", "12");
  await definir("monte-risoles-presunto-queijo", "9");
  await definir("monte-croquete", "8");
  await definir("monte-kibe", "8");
  await captura("e02-2-modalidade-a-monte-combo.png");

  // B — venda por sabor, 150 unidades.
  await clicar("[aria-label='Limpar comanda']");
  await clicar("[data-testid='cat-fritos-50']");
  await definir("coxinha-frango", "150");
  await captura("e02-2-modalidade-b-sabor-50.png");

  // C — congelados, 17 unidades avulsas.
  await clicar("[aria-label='Limpar comanda']");
  await clicar("[data-testid='cat-congelados']");
  await definir("cong-44444444-4444-4444-8444-000000000008", "17");
  await captura("e02-2-modalidade-c-congelados.png");

  // D — combo pronto com composição confirmada, dois combos.
  await clicar("[aria-label='Limpar comanda']");
  await clicar("[data-testid='cat-combos-prontos']");
  await clicarTexto(
    "[data-testid='cartao-combo-combo-teste-fritos'] button",
    "Confirmar para venda",
  );
  await definir("combo-teste-fritos", "2");
  await captura("e02-2-modalidade-d-combo-pronto.png");

  // E — refrigerantes por unidade.
  await clicar("[aria-label='Limpar comanda']");
  await clicar("[data-testid='cat-refrigerantes']");
  await definir("beb-44444444-4444-4444-8444-000000000009", "3");
  await captura("e02-2-modalidade-e-refrigerantes.png");

  // Compactação em 390 px (modalidade A e E).
  await pagina.setViewport({
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await clicar("[data-testid='cat-monte-combo']");
  await captura("e02-2-modalidade-a-mobile.png");
  await clicar("[data-testid='cat-refrigerantes']");
  await captura("e02-2-modalidade-e-mobile.png");

  // Vinculação manual — componente real de estoque, sem inferência por nome.
  await pagina.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  await pagina.goto(`${base}/src/isolated-e02-2-vinculos/index.html`, {
    waitUntil: "domcontentloaded",
  });
  await pagina.waitForSelector("[aria-label^='Produto comercial para ']", { timeout: 30000 });
  await clicarTexto("button", "Bolinho de calabresa");
  await pagina.waitForSelector("[aria-label='Produto comercial para Bolinho de calabresa']", {
    timeout: 30000,
  });
  await pagina.select(
    "[aria-label='Produto comercial para Bolinho de calabresa']",
    "prod-bolinho-calabresa",
  );
  await espera(150);
  await captura("e02-2-vinculacao-manual.png", true);

  console.log("\nCapturas locais concluídas. Nenhuma publicação ou escrita remota foi feita.");
} finally {
  await navegador?.close();
  await servidor?.close();
  rmSync(envDir, { recursive: true, force: true });
}
