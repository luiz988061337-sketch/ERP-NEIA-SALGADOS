#!/usr/bin/env node
/**
 * E02.2 — 15 verificações direcionadas das modalidades A–E do PDV.
 *
 * Executa (1) regras puras, (2) conferência estática das integrações e
 * (3) ensaio de interface em Vite/Puppeteer com catálogo, sessão e Supabase
 * fictícios. Não acessa banco, não registra pedido, não publica e não altera
 * flag autorizada de homologação. O bundle local é mountado com
 * `VITE_FF_PDV_CONTRATO_0144=off`, preservando o caminho financeiro atual.
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { register } from "node:module";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import puppeteer from "puppeteer-core";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, "..");
const caminho = (relativo) => join(raiz, relativo);
globalThis.__vite_env_stub__ = {};
register(pathToFileURL(caminho("scripts/alias-loader.mjs")).href);

const {
  CATEGORIAS_PDV,
  PRECOS_REFERENCIA_50,
  PRECOS_REFERENCIA_BEBIDAS,
  itemDeCombo,
  itemDeSabor,
  itemParaCriacaoAtomica,
  regrasParaCardapioDigital,
  regraQuantidadeModalidade,
  validarMonteCombo,
  validarQuantidadeModalidade,
  consumoFisicoPorChave,
  itensBloqueadosParaContratoAtual,
} = await import("@/lib/pdv-modalidades.ts");
const { SUGESTOES_CONFIRMADAS, componentesDoCombo, mapaChaveParaProduto, mapaProdutoParaChave } =
  await import("@/lib/vinculos-operacionais.ts");
const { saboresEstoque, normalizarNomeSabor } = await import("@/lib/catalogo-sabores-estoque.ts");
const { COMBOS_TESTE, criarComboTeste } = await import("@/lib/combo-cadastro.ts");
const { expandirComposicaoProducao } = await import("@/lib/producao-composicao.ts");
const { PASSO_COMBO } = await import("@/lib/totals.ts");

const fonte = (relativo) => readFileSync(caminho(relativo), "utf8");
const pdv = fonte("src/routes/pdv.tsx");
const admin = fonte("src/routes/admin.tsx");
const seletor = fonte("src/components/pdv/seletor-quantidade.tsx");
const visual = fonte("src/components/admin/estoque/salgados-visual-v01.tsx");
const salgadosAdmin = fonte("src/components/admin/estoque/salgados-admin.tsx");
const relatorio = fonte(
  "docs/projeto-diretor/consolidacao-visual-funcional-v01/relatorio-checkpoint.md",
);

let ok = 0;
const conferir = async (nome, fn) => {
  await fn();
  ok += 1;
  console.log(`OK   ${nome}`);
};

const vinculosFixture = [
  ["coxinha-frango", "prod-coxinha"],
  ["bolinha-queijo", "prod-bolinha"],
  ["risoles-presunto-queijo", "prod-risoles"],
  ["croquete", "prod-croquete"],
  ["kibe", "prod-kibe"],
  ["pastel-carne", "prod-pastel"],
  ["esfirra-carne", "prod-esfirra"],
  ["enroladinho-presunto-queijo", "prod-enroladinho"],
].map(([chave, produtoId]) => ({
  chave,
  produtoId,
  nomeProduto: chave,
  confirmadoEm: "2026-11-30T00:00:00.000Z",
  origem: "sugestao-confirmada",
}));

const selecoes = (quantidades, categoria = "Fritos") =>
  Object.entries(quantidades).map(([chave, quantidade]) => ({
    chave,
    nome: chave,
    categoria,
    quantidade,
    produtoId: mapaChaveParaProduto(vinculosFixture).get(chave) ?? null,
    disponivel: 400,
  }));

// ---------------------------------------------------------------------------
// Regras puras e conferência estática
// ---------------------------------------------------------------------------

await conferir("01 · 26 sabores oficiais e cinco produtos preservados", () => {
  assert.equal(saboresEstoque.length, 26);
  assert.equal(Object.keys(PRECOS_REFERENCIA_50).length, 5);
  assert.equal(CATEGORIAS_PDV.length, 11);
  assert.match(relatorio, /5 produtos/);
  assert.match(relatorio, /26 sabores/);
});

await conferir("02 · cinco vínculos nominais conferidos, sem inferência", () => {
  const esperado = [
    ["bolinho de calabresa", "bolinho-calabresa", "Bolinho de calabresa"],
    ["bolinho de milho com queijo", "bolinho-milho-queijo", "Bolinho milho/queijo"],
    ["bolinho de queijo", "bolinha-queijo", "Bolinha de queijo"],
    ["coxinha", "coxinha-frango", "Coxinha de frango"],
    ["risolis", "risoles-presunto-queijo", "Risoles presunto/queijo"],
  ];
  assert.deepEqual(
    SUGESTOES_CONFIRMADAS.map((s) => [s.nome, s.chave, s.rotulo]),
    esperado,
  );
  assert.equal(normalizarNomeSabor("bolinho de queijo"), normalizarNomeSabor("Bolinho de queijo"));
  assert.match(admin, /Nenhuma é aplicada automaticamente/);
  assert.match(admin, /Confirmar sugestão/);
  assert.match(admin, /saborChave,[\s\S]*?origem: "sugestao-confirmada"/);
  assert.match(visual, /Nenhum nome é vinculado automaticamente/);
  assert.match(salgadosAdmin, /idsConfirmados\.set\(vinculo\.chave, vinculo\.produtoId\)/);
});

await conferir("03 · Monte seu Combo 13 + 12 + 9 + 8 + 8 = 50", () => {
  const composicao = selecoes({
    "coxinha-frango": 13,
    "bolinha-queijo": 12,
    "risoles-presunto-queijo": 9,
    croquete: 8,
    kibe: 8,
  });
  const validacao = validarMonteCombo(composicao);
  assert.equal(validacao.totalFisico, 50);
  assert.equal(validacao.combos, 1);
  assert.equal(validacao.faltantes, 0);
  assert.equal(validacao.ok, true);
  assert.deepEqual(validacao.erros, []);
});

await conferir("04 · 49 unidades bloqueadas, sem arredondamento silencioso", () => {
  assert.equal(validarQuantidadeModalidade("sabor-50", "49").ok, false);
  assert.match(validarQuantidadeModalidade("sabor-50", "49").erro, /mínima é 50|múltiplos de 50/);
  assert.equal(validarQuantidadeModalidade("monte-combo", "49").ok, false);
  assert.equal(validarQuantidadeModalidade("congelado", "1.7").ok, false);
  assert.equal(validarQuantidadeModalidade("bebida", "dois").ok, false);
  assert.doesNotMatch(seletor, /Math\.round|parseInt|Number\.parseFloat/);
  assert.match(seletor, /replace\(\/\[\^\\d\]\/g, ""\)/);
});

await conferir("05 · categorias diferentes não entram no mesmo combo", () => {
  const mista = [
    ...selecoes({ "coxinha-frango": 50 }),
    ...selecoes({ "pastel-carne": 50 }, "Mini Pastéis"),
  ];
  const validacao = validarMonteCombo(mista);
  assert.equal(validacao.ok, false);
  assert.match(validacao.erros.join(" "), /misturar categorias/);
  assert.match(pdv, /setMonteCategoria\(categoria\.id\); setSelecoesMonte\(\{\}\)/);
});

await conferir("06 · 50, 150 e múltiplos sem teto artificial", () => {
  for (const valor of ["50", "100", "150", "1000"]) {
    const resultado = validarQuantidadeModalidade("sabor-50", valor, 2000);
    assert.equal(resultado.ok, true, valor);
    assert.equal(resultado.valor, Number(valor));
  }
  assert.doesNotMatch(pdv, /max={50}|limiteDeCombos|tetoDeCombos/);
  assert.equal(regraQuantidadeModalidade("sabor-50").passo, PASSO_COMBO);
});

await conferir("07 · múltiplos combos de categorias diferentes na comanda", () => {
  const primeiro = itemDeCombo({
    id: "monte:fritos:a",
    produtoId: "",
    nome: "Monte seu Combo — Fritos",
    imagem: "",
    quantidade: 50,
    precoPorUnidade: 0.85,
    modalidade: "monte-combo",
    categoriaSabor: "fritos",
    saborChave: null,
    componentes: [{ produtoId: "prod-coxinha", quantidade: 50 }],
  });
  const segundo = itemDeCombo({
    id: "monte:mini-pasteis:b",
    produtoId: "",
    nome: "Monte seu Combo — Mini Pastéis",
    imagem: "",
    quantidade: 50,
    precoPorUnidade: 0.9,
    modalidade: "monte-combo",
    categoriaSabor: "mini-pasteis",
    saborChave: null,
    componentes: [{ produtoId: "prod-pastel", quantidade: 50 }],
  });
  assert.notEqual(primeiro.id, segundo.id);
  assert.equal(primeiro.categoriaSabor, "fritos");
  assert.equal(segundo.categoriaSabor, "mini-pasteis");
  assert.equal(primeiro.quantidade, 50);
  assert.equal(segundo.quantidade, 50);
});

await conferir("08 · venda por sabor aceita digitação direta e vários sabores", () => {
  const a = itemDeSabor({
    id: "sabor:coxinha-frango",
    produtoId: "prod-coxinha",
    nome: "Coxinha de frango",
    imagem: "",
    quantidade: 150,
    precoPorUnidade: 0.85,
    modalidade: "sabor-50",
    categoriaSabor: "fritos",
    saborChave: "coxinha-frango",
  });
  const b = itemDeSabor({ ...a, id: "sabor:kibe", saborChave: "kibe", quantidade: 50 });
  assert.equal(a.quantidade, 150);
  assert.equal(b.quantidade, 50);
  assert.notEqual(a.id, b.id);
  assert.match(pdv, /id: `sabor:\$\{sabor\.chave\}`/);
});

await conferir("09 · congelados: unidade avulsa, preço próprio e 17 unidades", () => {
  const regra = regraQuantidadeModalidade("congelado");
  assert.equal(regra.minimo, 1);
  assert.equal(regra.passo, 1);
  assert.equal(regra.digitacaoLivre, true);
  assert.equal(validarQuantidadeModalidade("congelado", "0017").valor, 17);
  assert.deepEqual(Object.keys(PRECOS_REFERENCIA_BEBIDAS), [
    "coca-cola-2l",
    "fanta-laranja-2l",
    "vedete-taubaina-2l",
  ]);
  assert.match(pdv, /precoConfigurado[\s\S]{0,180}precoFinal\(p\)/);
  assert.match(pdv, /modalidade: "congelado"/);
});

await conferir("10 · combos prontos preservam composição e o contrato 0095", () => {
  const combo = criarComboTeste(0, "combo-teste-fritos");
  const componentes = componentesDoCombo(combo, vinculosFixture);
  assert.equal(componentes.length, 5);
  assert.equal(
    componentes.reduce((soma, c) => soma + c.quantidade, 0),
    50,
  );
  const item = itemDeCombo({
    id: "combo:combo-teste-fritos",
    produtoId: "",
    nome: combo.nome,
    imagem: "",
    quantidade: 100,
    precoPorUnidade: Number(combo.preco) / 50,
    modalidade: "combo-pronto",
    categoriaSabor: null,
    saborChave: null,
    componentes,
  });
  const payload = itemParaCriacaoAtomica(item);
  assert.equal(payload.quantidade, 100);
  assert.equal(payload.produtoId, undefined);
  assert.deepEqual(payload.componentes, componentes);
  assert.match(pdv, /quantidade: validacao\.valor \* totalFisico/);
  assert.match(pdv, /precoPorUnidade: Number\(combo\.preco\) \/ totalFisico/);
});

await conferir("11 · refrigerantes por unidade, sem estoque de salgados", () => {
  const regra = regraQuantidadeModalidade("bebida");
  assert.equal(regra.minimo, 1);
  assert.equal(regra.passo, 1);
  assert.equal(validarQuantidadeModalidade("bebida", "3").valor, 3);
  assert.match(pdv, /modalidade: "bebida",[\s\S]{0,120}saborChave: ""/);
  assert.match(pdv, /Math\.max\(0, Math\.floor\(Number\(p\.estoque \?\? 0\) \|\| 0\)\)/);
});

await conferir("12 · seletor universal digitável em todas as modalidades", () => {
  const usos = (pdv.match(/<SeletorQuantidade/g) ?? []).length;
  assert.ok(usos >= 6, `seletores encontrados: ${usos}`);
  assert.match(seletor, /type="text"/);
  assert.match(seletor, /inputMode="numeric"/);
  assert.match(seletor, /aria-label=\{`Aumentar \$\{rotulo\}`\}/);
  assert.match(seletor, /aria-label=\{`Diminuir \$\{rotulo\}`\}/);
  assert.match(seletor, /disabled=\{base <= minimo\}/);
  assert.match(pdv, /onChange=\{\(texto\) => mudarQtd\(i\.id, texto\)\}/);
});

await conferir("13 · estoque único por sabor e indisponibilidade bloqueada", () => {
  const itens = [
    {
      quantidade: 100,
      saborChave: null,
      componentes: [{ produtoId: "prod-coxinha", quantidade: 50 }],
    },
    {
      quantidade: 50,
      saborChave: "coxinha-frango",
      componentes: [],
    },
  ];
  const consumo = consumoFisicoPorChave(itens, mapaProdutoParaChave(vinculosFixture));
  assert.equal(consumo.get("coxinha-frango"), 100);
  assert.equal(validarQuantidadeModalidade("sabor-50", "500", 400).ok, false);
  assert.match(pdv, /consumoFisicoPorChave\(itens, chavePorProduto\)/);
  assert.match(pdv, /quantidade > disponivel/);
});

await conferir("14 · edição preserva física e produção não inventa composição", () => {
  const itens = [
    {
      id: "item-combo",
      nome: "TESTE 50 FRITOS",
      quantidade: 100,
      produtos: { nome: "TESTE 50 FRITOS", categoria_id: "cat-combos" },
      pedido_item_componentes: Array.from({ length: 5 }, () => ({
        produto_id: "prod-coxinha",
        quantidade: 20,
        produtos: { nome: "Coxinha de frango" },
      })),
    },
    {
      id: "1022",
      nome: "Kit Reunião 50 Mini",
      quantidade: 1,
      pedido_item_componentes: [],
    },
  ];
  const producao = expandirComposicaoProducao(itens, new Map([["cat-combos", "combos"]]));
  assert.equal(producao.quantidadeFisica, 100);
  assert.equal(producao.itensSemComposicao.length, 1);
  assert.match(producao.itensSemComposicao[0].nome, /Kit Reunião 50 Mini/);
  assert.match(pdv, /mudarQtd\(i\.id, texto\)/);
  assert.match(pdv, /reescalarComponentes\(i, quantidade\)/);
  assert.match(relatorio, /#1022/);
});

await conferir("15 · finanças, flags e contratos 0144/0145 preservados", () => {
  assert.equal(
    itensBloqueadosParaContratoAtual([{ componentes: [{ produtoId: "x", quantidade: 1 }] }]),
    true,
  );
  assert.match(pdv, /BUILD_PDV_CONTRATO_0144 && itensBloqueadosParaContratoAtual\(itens\)/);
  assert.match(pdv, /registrarVendaPdvAtomica\(/);
  assert.match(pdv, /avaliarRecebimentoPdv\(/);
  assert.match(pdv, /pagamentosEfetivos/);
  assert.match(pdv, /trocoRecebimentoPdv\(/);
  assert.match(pdv, /caixa_sessoes/);
  assert.match(pdv, /Pagtos: \$\{partes\}/);
  assert.match(relatorio, /0144/);
  assert.match(relatorio, /0145/);
  const regras = regrasParaCardapioDigital();
  assert.equal(regras.passo, 50);
  assert.equal(regras.modalidades.length, 11);
});

// ---------------------------------------------------------------------------
// Ensaio de interface — catálogo e Supabase fictícios, flag 0144 desligada
// ---------------------------------------------------------------------------

const CHROME = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find(existsSync);
if (!CHROME) throw new Error("Chrome/Edge não encontrado para o ensaio E02.2.");

const envDir = mkdtempSync(join(tmpdir(), "neia-e02-2-"));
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
  SUPABASE_URL: "https://pdv-e02-2-teste.supabase.co",
  SUPABASE_PROJECT_ID: "pdv-e02-2-teste",
  NEIA_AMBIENTE: "teste",
  VITE_NEIA_AMBIENTE: "teste",
  VITE_DEMO_PREVIEW: "0",
  VITE_FF_PDV_CONTRATO_0144: "off",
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
const espera = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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
    args: ["--disable-gpu", "--no-first-run", "--no-sandbox"],
  });
  const pagina = await navegador.newPage();
  pagina.on("pageerror", (erro) => errosPagina.push(String(erro)));
  await pagina.setViewport({ width: 1600, height: 1000, deviceScaleFactor: 1 });
  await pagina.goto(`${base}/src/isolated-e02-2/index.html`, { waitUntil: "domcontentloaded" });
  await pagina.waitForSelector("[data-testid='cat-fritos-50']", { timeout: 30000 });
  await espera(300);

  const clicar = async (seletor) => {
    await pagina.$eval(seletor, (el) => el.click());
    await espera(90);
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
    await espera(90);
  };
  const definir = async (testId, valor) => {
    const seletor = `[data-testid="seletor-${testId}"] input`;
    await pagina.click(seletor, { clickCount: 3 });
    await pagina.keyboard.down("Control");
    await pagina.keyboard.press("KeyA");
    await pagina.keyboard.up("Control");
    await pagina.keyboard.type(String(valor));
    await espera(120);
  };
  const textoComanda = async () =>
    pagina.$eval("[data-testid='comanda-lista']", (el) => el.innerText.replace(/\s+/g, " "));
  const alertas = async () =>
    pagina.$$eval("[role='alert']", (els) => els.map((el) => el.textContent?.trim() ?? ""));
  const limpar = () => clicar("[aria-label='Limpar comanda']");
  const raizTexto = async () => pagina.evaluate(() => document.body.innerText.replace(/\s+/g, " "));

  // Modalidade B — 49, 150 e disponibilidade.
  await clicar("[data-testid='cat-fritos-50']");
  await definir("coxinha-frango", "49");
  await clicarTexto("[data-testid='cartao-sabor-coxinha-frango'] button", "Adicionar");
  assert.match((await alertas()).join(" "), /mínima é 50|múltiplos de 50/);
  assert.equal(await textoComanda(), "");
  await definir("coxinha-frango", "150");
  await clicarTexto("[data-testid='cartao-sabor-coxinha-frango'] button", "Adicionar");
  assert.match(await textoComanda(), /Coxinha de frango — 150 un\./);
  await definir("coxinha-frango", "500");
  await clicarTexto("[data-testid='cartao-sabor-coxinha-frango'] button", "Adicionar");
  assert.match((await alertas()).join(" "), /Somente 400 unidade\(s\) disponíveis/);
  console.log("OK   16 · interface: 49 bloqueado, 150 aceito e saldo insuficiente bloqueado");

  // Vários sabores na mesma comanda, sem cadastro duplicado por quantidade.
  await definir("bolinha-queijo", "50");
  await clicarTexto("[data-testid='cartao-sabor-bolinha-queijo'] button", "Adicionar");
  const comandaSabores = await textoComanda();
  assert.match(comandaSabores, /Coxinha de frango — 150 un\./);
  assert.match(comandaSabores, /Bolinha de queijo — 50 un\./);
  console.log("OK   17 · interface: vários sabores na mesma comanda");

  // Modalidade A — 13, 12, 9, 8 e 8, troca de categoria e segundo combo.
  await limpar();
  await clicar("[data-testid='cat-monte-combo']");
  await definir("monte-coxinha-frango", "13");
  await definir("monte-bolinha-queijo", "12");
  await definir("monte-risoles-presunto-queijo", "9");
  await definir("monte-croquete", "8");
  await definir("monte-kibe", "8");
  const painelMonte = await raizTexto();
  assert.match(painelMonte, /Total: 50 salgados · 1 combo\(s\) de 50/);
  await clicarTexto("[aria-label='Monte seu Combo'] button", "Adicionar combo");
  assert.match(await textoComanda(), /Monte seu Combo — Fritos — 1 combo\(s\) de 50/);
  await clicarTexto("[aria-label='Monte seu Combo'] button", "Mini Pastéis");
  const aposTroca = await raizTexto();
  assert.match(aposTroca, /Faltam 50 unidade\(s\)/);
  await definir("monte-pastel-carne", "50");
  await clicarTexto("[aria-label='Monte seu Combo'] button", "Adicionar combo");
  const comandaCombos = await textoComanda();
  assert.match(comandaCombos, /Monte seu Combo — Mini Pastéis — 1 combo\(s\) de 50/);
  console.log("OK   18 · interface: composição 13/12/9/8/8 e combos de categorias distintas");

  // Modalidade C — 1 e 17 unidades com preço próprio.
  await limpar();
  await clicar("[data-testid='cat-congelados']");
  const idCongelado = "44444444-4444-4444-8444-000000000008";
  await definir(`cong-${idCongelado}`, "1");
  await clicarTexto(`[data-testid='cartao-congelado-${idCongelado}'] button`, "Adicionar");
  assert.match(await textoComanda(), /Mini Salgado Congelado — 1 un\./);
  await limpar();
  await definir(`cong-${idCongelado}`, "0017");
  await clicarTexto(`[data-testid='cartao-congelado-${idCongelado}'] button`, "Adicionar");
  assert.match(await textoComanda(), /Mini Salgado Congelado — 17 un\./);
  console.log("OK   19 · interface: congelados de 1 e 17 unidades");

  // Modalidade D — combo pronto com composição confirmada e edição da comanda.
  await limpar();
  await clicar("[data-testid='cat-combos-prontos']");
  await clicarTexto(
    "[data-testid='cartao-combo-combo-teste-fritos'] button",
    "Confirmar para venda",
  );
  await definir("combo-teste-fritos", "2");
  await clicarTexto(
    "[data-testid='cartao-combo-combo-teste-fritos'] button",
    "Adicionar combo completo",
  );
  assert.match(await textoComanda(), /TESTE 50 FRITOS — 2 combo\(s\) de 50/);
  await definir("comanda-combo:combo-teste-fritos", "150");
  assert.match(await textoComanda(), /TESTE 50 FRITOS — 3 combo\(s\) de 50/);
  console.log("OK   20 · interface: combo pronto e edição preservando física");

  // Modalidade E — refrigerantes por unidade.
  await limpar();
  await clicar("[data-testid='cat-refrigerantes']");
  const idBebida = "44444444-4444-4444-8444-000000000009";
  await definir(`beb-${idBebida}`, "3");
  await clicarTexto(`[data-testid='cartao-bebida-${idBebida}'] button`, "Adicionar");
  assert.match(await textoComanda(), /Coca-Cola 2L — 3 un\./);
  console.log("OK   21 · interface: refrigerantes por unidade");

  assert.deepEqual(errosPagina, [], `erros de página: ${errosPagina.join(" | ")}`);
  console.log(`\nE02.2 — ${ok + 6} verificações concluídas (15 regras + 6 de interface).`);
} finally {
  await navegador?.close();
  await servidor?.close();
  rmSync(envDir, { recursive: true, force: true });
}
