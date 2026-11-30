/**
 * E01.1-PDV — ensaio de INTERFACE do catálogo, da rolagem e do rodapé.
 *
 * Abre o componente real `PDV` em um Vite isolado, com catálogo/sessão/shell
 * fictícios em memória. Verifica estilos computados, alturas, colunas, toque,
 * teclado e a acessibilidade do total e do botão "Registrar pedido". Não faz
 * redes, não registra pedidos e não altera regras 0144/0145.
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
if (!CHROME) throw new Error("Chrome/Edge não encontrado para o ensaio de layout do PDV.");

const envDir = mkdtempSync(join(tmpdir(), "neia-pdv-layout-"));
writeFileSync(
  join(envDir, ".env.test"),
  [
    "VITE_SUPABASE_URL=https://pdv-layout-test.supabase.co",
    "VITE_SUPABASE_PROJECT_ID=pdv-layout-test",
    "VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_teste_pdv_layout",
    "SUPABASE_URL=https://pdv-layout-test.supabase.co",
    "SUPABASE_PROJECT_ID=pdv-layout-test",
    "NEIA_AMBIENTE=teste",
    "VITE_NEIA_AMBIENTE=teste",
    "VITE_DEMO_PREVIEW=1",
    "VITE_FF_PDV_CONTRATO_0144=on",
    "VERCEL=0",
    "VERCEL_ENV=development",
  ].join("\n") + "\n",
);
Object.assign(process.env, {
  VITE_SUPABASE_URL: "https://pdv-layout-test.supabase.co",
  VITE_SUPABASE_PROJECT_ID: "pdv-layout-test",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_teste_pdv_layout",
  SUPABASE_URL: "https://pdv-layout-test.supabase.co",
  SUPABASE_PROJECT_ID: "pdv-layout-test",
  NEIA_AMBIENTE: "teste",
  VITE_NEIA_AMBIENTE: "teste",
  VITE_DEMO_PREVIEW: "1",
  VITE_FF_PDV_CONTRATO_0144: "on",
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
    // O plugin do Tailwind é necessário para gerar grid-cols-2/3/4 e os demais
    // utilitários reais; sem ele o ensaio mediria uma grade de uma coluna.
    plugins: [react(), tailwindcss(), tsconfigPaths({ root: raiz })],
    resolve: {
      alias: [
        { find: /^@\/lib\/session$/, replacement: caminho("scripts/fixtures/pdv-sessao-fake.ts") },
        {
          find: /^@\/integrations\/supabase\/client$/,
          replacement: caminho("scripts/fixtures/pdv-supabase-fake.ts"),
        },
        {
          find: /^@\/components\/admin\/admin-shell$/,
          replacement: caminho("scripts/fixtures/pdv-admin-shell-layout-fake.tsx"),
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
  await pagina.setViewport({ width: 1440, height: 1000 });
  await pagina.evaluateOnNewDocument(() => {
    window.__PDV_RPC_CHAMADAS__ = [];
    window.__PDV_CAIXA_ABERTA__ = true;
    window.__PDV_PEDIDO_ID__ = "pedido-pdv-layout";
    window.__PDV_ACEITE_FALHA__ = false;
  });
  pagina.on("pageerror", (erro) => errosPagina.push(String(erro)));

  const LISTA = ".pdv-catalogo-lista";
  const BUSCA = 'input[aria-label="Buscar produto"]';
  const MODO = 'div[role="group"][aria-label="Momento do pagamento"] button';

  async function abrir() {
    await pagina.goto(`${base}/src/isolated-pdv-layout/index.html`, { waitUntil: "domcontentloaded" });
    await pagina.waitForSelector(LISTA, { timeout: 20000 });
  }

  async function clicarTexto(seletor, texto) {
    for (const alvo of await pagina.$$(seletor)) {
      const atual = await alvo.evaluate((el) => el.textContent ?? "");
      if (String(atual).replace(/\s+/g, " ").includes(texto)) {
        await alvo.click();
        return;
      }
    }
    throw new Error(`Botão não encontrado: ${texto}`);
  }

  async function medir() {
    return pagina.evaluate((seletor) => {
      const lista = document.querySelector(seletor);
      const estilo = getComputedStyle(lista);
      const cartoes = [...lista.querySelectorAll(":scope > button")];
      return {
        autoRows: estilo.gridAutoRows,
        alignContent: estilo.alignContent,
        overflowY: estilo.overflowY,
        colunas: estilo.gridTemplateColumns.split(/\s+/).filter(Boolean).length,
        cartoes: cartoes.map((botao) => {
          const caixa = botao.getBoundingClientRect();
          const imagem = botao.querySelector("img");
          const foto = imagem?.getBoundingClientRect();
          return {
            altura: Math.round(caixa.height * 10) / 10,
            fotoAltura: foto ? Math.round(foto.height * 10) / 10 : 0,
            fotoTopo: foto ? Math.round((foto.top - caixa.top) * 10) / 10 : 0,
            fonteBotao: getComputedStyle(botao).fontSize,
          };
        }),
      };
    }, LISTA);
  }

  function conferirGrade(rotulo, medida, quantidadeEsperada) {
    assert.equal(medida.autoRows, "minmax(186px, auto)", `${rotulo}: grid-auto-rows`);
    assert.ok(
      ["start", "flex-start"].includes(medida.alignContent),
      `${rotulo}: align-content ${medida.alignContent}`,
    );
    assert.equal(medida.overflowY, "auto", `${rotulo}: overflow-y`);
    assert.equal(medida.colunas, 4, `${rotulo}: colunas em desktop`);
    assert.equal(medida.cartoes.length, quantidadeEsperada, `${rotulo}: quantidade de cartões`);
    const alturas = medida.cartoes.map((cartao) => cartao.altura);
    if (alturas.length) {
      assert.equal(Math.max(...alturas) - Math.min(...alturas), 0, `${rotulo}: alturas uniformes`);
      for (const cartao of medida.cartoes) {
        assert.equal(cartao.altura, 186, `${rotulo}: altura base do cartão`);
        assert.equal(cartao.fotoAltura, 96, `${rotulo}: altura da foto`);
        assert.ok(cartao.fotoTopo <= 3, `${rotulo}: foto alinhada ao topo (${cartao.fotoTopo}px)`);
        // 14px é o valor aprovado em l1-a-legibilidade.css:95; o ensaio garante
        // que a correção de layout não alterou a tipografia.
        assert.equal(cartao.fonteBotao, "14px", `${rotulo}: tipografia preservada`);
      }
    }
    console.log(`  ✔ ${rotulo}: ${medida.cartoes.length} cartão(ões), ${medida.colunas} colunas, altura 186px`);
  }

  let cenarios = 0;
  const concluir = (mensagem) => {
    cenarios += 1;
    console.log(`  ✔ ${mensagem}`);
  };

  // 1. Todas as categorias oficiais mantêm a mesma altura, independente da quantidade.
  await abrir();
  const categorias = [
    ["Todos", 8],
    ["Fritos", 2],
    ["Assados", 3],
    ["Pastéis", 1],
    ["Congelados", 1],
    ["Combos", 1],
  ];
  for (const [rotulo, quantidade] of categorias) {
    await clicarTexto("button", rotulo);
    conferirGrade(rotulo, await medir(), quantidade);
  }

  // 2. Pesquisa com um e dois produtos não altera o dimensionamento.
  await clicarTexto("button", "Todos");
  await pagina.type(BUSCA, "Pastel");
  conferirGrade("Pesquisa com 1 produto", await medir(), 1);
  await pagina.$eval(BUSCA, (el) => {
    el.value = "";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await pagina.type(BUSCA, "Esfiha");
  conferirGrade("Pesquisa com 1 produto (assado)", await medir(), 1);
  await pagina.$eval(BUSCA, (el) => {
    el.value = "";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await pagina.type(BUSCA, "de");
  const medidaPesquisa = await medir();
  assert.ok(medidaPesquisa.cartoes.length >= 2, "pesquisa ampla deve retornar ao menos 2 produtos");
  conferirGrade("Pesquisa com múltiplos produtos", medidaPesquisa, medidaPesquisa.cartoes.length);

  // 3. Mensagem de comanda vazia aparece uma única vez.
  await pagina.$eval(BUSCA, (el) => {
    el.value = "produto-inexistente";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const textoVazio = await pagina.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
  assert.equal(
    (textoVazio.match(/Toque em \+ para montar o pedido\./g) ?? []).length,
    1,
    "aviso de comanda vazia não pode ser duplicado",
  );
  concluir("aviso 'Toque em +' exibido uma única vez");

  // 4. Comanda cheia rola sozinha; total e botão permanecem dentro da viewport.
  await pagina.$eval(BUSCA, (el) => {
    el.value = "";
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const botoesAdicionar = await pagina.$$(`${LISTA} > button`);
  for (const botao of botoesAdicionar) await botao.click();
  await clicarTexto(MODO, "Receber agora");
  const rolagem = await pagina.evaluate(() => {
    const coluna = document.querySelector(".pdv-comanda-coluna");
    const visiveis = () => {
      const dentro = (seletor) => {
        const elemento = document.querySelector(seletor);
        if (!elemento) return false;
        const r = elemento.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= window.innerHeight + 1;
      };
      return {
        total: dentro(".pdv-total-fixo"),
        resumo: dentro(".pdv-resumo-financeiro"),
        botao: dentro(".pdv-acoes-fixas button"),
      };
    };
    const antes = { scrollHeight: coluna.scrollHeight, clientHeight: coluna.clientHeight };
    coluna.scrollTop = 0;
    const noTopo = visiveis();
    coluna.scrollTop = coluna.scrollHeight;
    const noFim = { ...visiveis(), alcancouFim: coluna.scrollTop + coluna.clientHeight >= coluna.scrollHeight - 2 };
    return { antes, noTopo, noFim };
  });
  assert.ok(
    rolagem.antes.scrollHeight > rolagem.antes.clientHeight,
    `comanda com 8 itens deve ter rolagem própria: ${JSON.stringify(rolagem.antes)}`,
  );
  for (const [ponto, estado] of [["topo", rolagem.noTopo], ["fim", rolagem.noFim]]) {
    assert.equal(estado.total, true, `total visível no ${ponto}`);
    assert.equal(estado.resumo, true, `resumo financeiro visível no ${ponto}`);
    assert.equal(estado.botao, true, `botão Registrar pedido visível no ${ponto}`);
  }
  assert.equal(rolagem.noFim.alcancouFim, true, "a coluna da comanda deve chegar ao fim");
  concluir("rolagem independente da comanda com total, saldo e botão sempre visíveis");

  // 5. Teclado: o botão final é alcançável por foco.
  await pagina.evaluate(() => document.querySelector(".pdv-acoes-fixas button")?.focus());
  const focado = await pagina.evaluate(() =>
    Boolean(document.activeElement?.closest(".pdv-acoes-fixas")),
  );
  assert.equal(focado, true, "botão Registrar pedido deve receber foco por teclado");
  concluir("botão final alcançável por teclado");

  // 6. Toque e responsividade: duas colunas, mesma altura e alvos de 44 px.
  await pagina.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await abrir();
  const medidaMovel = await medir();
  assert.equal(medidaMovel.colunas, 2, "duas colunas em tela estreita");
  assert.equal(medidaMovel.cartoes.length, 8, "catálogo completo no mobile");
  assert.ok(
    medidaMovel.cartoes.every((cartao) => cartao.altura === 186 && cartao.fotoAltura === 96),
    "cartões e fotos mantêm a altura no mobile",
  );
  const alvos = await pagina.evaluate(() => {
    const elementos = [
      ...document.querySelectorAll(
        ".pdv-catalogo-lista > button, .pdv-acoes-fixas button, .pdv-linha-pagamento input, .pdv-linha-pagamento select",
      ),
    ];
    return elementos.map((el) => ({
      alvo: `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`,
      altura: Math.round(el.getBoundingClientRect().height),
    }));
  });
  const baixos = alvos.filter((alvo) => alvo.altura < 44);
  assert.deepEqual(
    baixos,
    [],
    `alvos de toque abaixo de 44px: ${baixos.map((a) => `${a.alvo}=${a.altura}`).join(" | ")}`,
  );
  await pagina.tap(`${LISTA} > button`);
  const comandaAposToque = await pagina.evaluate(() =>
    document.querySelector(".pdv-catalogo-coluna, .pdv-comanda-coluna")
      ? document.body.innerText.includes("Confira os itens e o total antes de receber.")
      : false,
  );
  assert.equal(comandaAposToque, true, "toque no cartão deve adicionar item à comanda");
  concluir("toque, responsividade e alvos de 44 px preservados");

  assert.deepEqual(errosPagina, [], `erros de página: ${errosPagina.join(" | ")}`);
  console.log(`ENSAIOS_LAYOUT_PDV_OK (${cenarios} cenários, estilos computados e interação real)`);
} finally {
  if (navegador) await navegador.close();
  if (servidor) await servidor.close();
  rmSync(envDir, { recursive: true, force: true });
}
