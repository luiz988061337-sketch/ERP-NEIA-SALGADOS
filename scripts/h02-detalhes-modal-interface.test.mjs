/**
 * H02 — ensaio de INTERFACE do modal “Detalhes do pedido”.
 *
 * Abre o componente real DetalhesPedidoH02 dentro do DialogContent oficial em
 * um Vite isolado, com ledger/sessão fictícios. Mede largura útil, abas,
 * botões e overflow horizontal em desktop amplo e reduzido. Não faz redes,
 * não registra pedidos e não altera regras financeiras.
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import puppeteer from "puppeteer-core";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, "..");
const caminho = (relativo) => join(raiz, relativo);

const CHROME = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find(existsSync);
if (!CHROME) throw new Error("Chrome/Edge não encontrado para o ensaio do modal H02.");

const envDir = mkdtempSync(join(tmpdir(), "neia-h02-modal-"));
writeFileSync(
  join(envDir, ".env.test"),
  [
    "VITE_SUPABASE_URL=https://h02-modal-test.supabase.co",
    "VITE_SUPABASE_PROJECT_ID=h02-modal-test",
    "VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_teste_h02_modal",
    "SUPABASE_URL=https://h02-modal-test.supabase.co",
    "SUPABASE_PROJECT_ID=h02-modal-test",
    "NEIA_AMBIENTE=teste",
    "VITE_NEIA_AMBIENTE=teste",
    "VITE_DEMO_PREVIEW=1",
    "VERCEL=0",
    "VERCEL_ENV=development",
  ].join("\n") + "\n",
);
Object.assign(process.env, {
  VITE_SUPABASE_URL: "https://h02-modal-test.supabase.co",
  VITE_SUPABASE_PROJECT_ID: "h02-modal-test",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_teste_h02_modal",
  SUPABASE_URL: "https://h02-modal-test.supabase.co",
  SUPABASE_PROJECT_ID: "h02-modal-test",
  NEIA_AMBIENTE: "teste",
  VITE_NEIA_AMBIENTE: "teste",
  VITE_DEMO_PREVIEW: "1",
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
const errosPagina = [];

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
        {
          find: /^@\/components\/recebimentos-pedido$/,
          replacement: caminho("scripts/fixtures/h02-recebimentos-fake.tsx"),
        },
        {
          find: /^@\/integrations\/supabase\/client$/,
          replacement: caminho("scripts/fixtures/h02-supabase-fake.ts"),
        },
        {
          find: /^@\/lib\/supabase-loose$/,
          replacement: caminho("scripts/fixtures/h02-supabase-loose-fake.ts"),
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
    args: ["--disable-gpu", "--no-first-run", "--no-sandbox"],
  });
  const pagina = await navegador.newPage();
  pagina.on("pageerror", (erro) => errosPagina.push(String(erro)));

  const ABAS = ["Cliente", "Produtos", "Pagamento", "Operação", "Histórico"];
  const BOTOES = ["Editar pedido", "Cancelar pedido", "Imprimir comanda"];
  const DIALOGO = '[role="dialog"]';

  async function abrir(width, height) {
    await pagina.setViewport({ width, height });
    await pagina.goto(`${base}/src/isolated-h02-detalhes/index.html`, {
      waitUntil: "domcontentloaded",
    });
    await pagina.waitForSelector(`${DIALOGO} [role="tablist"]`);
    await pagina.waitForFunction(() => Boolean(document.querySelector('[role="tabpanel"] .h02-dados')));
  }

  async function clicarAba(nome) {
    const abas = await pagina.$$('[role="tab"]');
    let clicou = false;
    for (const alvo of abas) {
      const rotulo = await alvo.evaluate((el) => el.textContent?.trim());
      if (rotulo === nome) {
        await alvo.click();
        clicou = true;
        break;
      }
    }
    assert.equal(clicou, true, `aba não encontrada: ${nome}`);
    await pagina.waitForFunction(
      (rotulo) => {
        const ativo = [...document.querySelectorAll('[role="tab"]')].find(
          (el) => el.textContent?.trim() === rotulo && el.getAttribute("data-state") === "active",
        );
        const painel = [...document.querySelectorAll('[role="tabpanel"]')].find(
          (el) => !el.hasAttribute("hidden") && getComputedStyle(el).display !== "none",
        );
        return Boolean(ativo && painel && painel.getBoundingClientRect().width > 0);
      },
      {},
      nome,
    );
  }

  async function medir() {
    return pagina.evaluate((seletor) => {
      const dialogo = document.querySelector(seletor);
      const painel = document.querySelector('[role="tabpanel"]:not([hidden])');
      const caixa = dialogo.getBoundingClientRect();
      const estiloDialogo = getComputedStyle(dialogo);
      const estiloPainel = getComputedStyle(painel);
      const filhos = [...painel.querySelectorAll("*")].filter(
        (el) => el.getBoundingClientRect().width > 0,
      );
      const excedentes = filhos
        .filter((el) => el.getBoundingClientRect().right > painel.getBoundingClientRect().right + 1)
        .slice(0, 4)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)}`);
      const tabela = painel.querySelector("table");
      const cards = painel.querySelector(".h02-dados");
      return {
        viewport: { width: window.innerWidth, height: window.innerHeight },
        dialogo: {
          left: Math.round(caixa.left),
          right: Math.round(caixa.right),
          top: Math.round(caixa.top),
          bottom: Math.round(caixa.bottom),
          largura: Math.round(caixa.width),
          clientWidth: dialogo.clientWidth,
          scrollWidth: dialogo.scrollWidth,
          overflowX: estiloDialogo.overflowX,
          overflowY: estiloDialogo.overflowY,
        },
        painel: {
          clientWidth: painel.clientWidth,
          scrollWidth: painel.scrollWidth,
          overflowX: estiloPainel.overflowX,
        },
        tabela: tabela
          ? { clientWidth: tabela.clientWidth, scrollWidth: tabela.scrollWidth }
          : null,
        cards: cards ? getComputedStyle(cards).gridTemplateColumns.split(/\s+/).filter(Boolean).length : 0,
        excedentes,
      };
    }, DIALOGO);
  }

  const viewports = [
    { width: 1920, height: 1080, rotulo: "1920x1080" },
    { width: 1366, height: 768, rotulo: "1366x768" },
  ];
  let conferencias = 0;

  for (const viewport of viewports) {
    await abrir(viewport.width, viewport.height);

    const abas = await pagina.$$eval('[role="tab"]', (nos) =>
      nos.map((no) => no.textContent.trim()),
    );
    assert.deepEqual(abas, ABAS, `${viewport.rotulo}: abas preservadas`);
    const texto = await pagina.$eval(DIALOGO, (el) => el.innerText);
    for (const botao of BOTOES) {
      assert.ok(texto.includes(botao), `${viewport.rotulo}: botão ausente ${botao}`);
    }

    for (const aba of ABAS) {
      await clicarAba(aba);
      const m = await medir();
      assert.ok(
        m.dialogo.left >= -1 && m.dialogo.right <= m.viewport.width + 1,
        `${viewport.rotulo}/${aba}: modal fora da viewport ${JSON.stringify(m.dialogo)}`,
      );
      assert.ok(
        m.dialogo.top >= -1 && m.dialogo.bottom <= m.viewport.height + 1,
        `${viewport.rotulo}/${aba}: modal excede a altura da viewport ${JSON.stringify(m.dialogo)}`,
      );
      assert.equal(
        m.dialogo.scrollWidth <= m.dialogo.clientWidth + 1,
        true,
        `${viewport.rotulo}/${aba}: modal com rolagem horizontal ${JSON.stringify(m.dialogo)}`,
      );
      assert.equal(
        m.painel.scrollWidth <= m.painel.clientWidth + 1,
        true,
        `${viewport.rotulo}/${aba}: painel com rolagem horizontal ${JSON.stringify(m.painel)}`,
      );
      assert.ok(
        ["auto", "scroll"].includes(m.dialogo.overflowY),
        `${viewport.rotulo}/${aba}: modal sem rolagem vertical disponível (${m.dialogo.overflowY})`,
      );
      assert.ok(
        !["auto", "scroll"].includes(m.painel.overflowX),
        `${viewport.rotulo}/${aba}: painel ainda cria rolagem lateral (${m.painel.overflowX})`,
      );
      assert.deepEqual(
        m.excedentes,
        [],
        `${viewport.rotulo}/${aba}: elementos além da borda do painel ${m.excedentes.join(" | ")}`,
      );
      if (aba === "Pagamento") {
        assert.ok(m.dialogo.largura >= 1100, `${viewport.rotulo}: modal estreito (${m.dialogo.largura}px)`);
        assert.ok(m.cards >= 2, `${viewport.rotulo}: cards financeiros em uma única coluna`);
        assert.ok(m.tabela, `${viewport.rotulo}: tabela do ledger ausente`);
        assert.equal(
          m.tabela.scrollWidth <= m.tabela.clientWidth + 1,
          true,
          `${viewport.rotulo}: tabela do ledger exige rolagem horizontal ${JSON.stringify(m.tabela)}`,
        );
        const colunas = await pagina.$$eval('[role="tabpanel"]:not([hidden]) table thead th', (nos) => nos.length);
        assert.equal(colunas, 9, `${viewport.rotulo}: colunas do ledger preservadas (${colunas})`);
      }
      console.log(`  ✔ ${viewport.rotulo} / ${aba} — modal ${m.dialogo.largura}px, sem scroll horizontal`);
    }
    conferencias += 1;
  }

  assert.deepEqual(errosPagina, [], `erros de página: ${errosPagina.join(" | ")}`);
  console.log(`ENSAIOS_MODAL_H02_OK (${conferencias} resoluções, 5 abas cada)`);
} finally {
  if (navegador) await navegador.close();
  if (servidor) await servidor.close();
  rmSync(envDir, { recursive: true, force: true });
}
