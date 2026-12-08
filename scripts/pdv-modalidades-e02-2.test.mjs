#!/usr/bin/env node
/**
 * E02.3 — regras puras e ensaio das modalidades A–E após a conferência manual.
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
  reescalarComponentes,
} = await import("@/lib/pdv-modalidades.ts");
const { SUGESTOES_CONFIRMADAS, componentesDoCombo, mapaChaveParaProduto, mapaProdutoParaChave } =
  await import("@/lib/vinculos-operacionais.ts");
const { saboresEstoque, normalizarNomeSabor } = await import("@/lib/catalogo-sabores-estoque.ts");
const { COMBOS_TESTE, criarComboTeste, validarComboCadastro } = await import("@/lib/combo-cadastro.ts");
const { expandirComposicaoProducao } = await import("@/lib/producao-composicao.ts");
const { classificarProcesso } = await import("@/lib/motor-producao.ts");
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
  assert.match(salgadosAdmin, /const idsConfirmados = vinculosPersistidos/);
  // E02.12.1: os vínculos canônicos chegam no PDV pelo catálogo comercial via
  // RPC (consultar_catalogo_comercial_venda); a consulta legada foi removida.
  assert.match(pdv, /useCatalogoComercialBanco\("pdv"/);
  assert.match(pdv, /catalogo\.vinculos/);
  assert.doesNotMatch(pdv, /consultarVinculosCanonicos/);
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

await conferir("04 · quantidades inválidas bloqueadas, sem arredondamento silencioso", () => {
  assert.equal(validarQuantidadeModalidade("sabor-50", "0").ok, false);
  assert.match(validarQuantidadeModalidade("sabor-50", "0").erro, /mínima é 1/);
  assert.equal(validarQuantidadeModalidade("sabor-50", "49").ok, true);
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
  assert.match(pdv, /solicitarTrocaMonteCategoria\(categoria\.id\)/);
  assert.match(pdv, /Preservar e trocar/);
  assert.match(pdv, /Descartar e trocar/);
});

await conferir("06 · 1, 2, 3 e 20 porções sem teto artificial", () => {
  for (const valor of ["1", "2", "3", "20"]) {
    const resultado = validarQuantidadeModalidade("sabor-50", valor, 2000);
    assert.equal(resultado.ok, true, valor);
    assert.equal(resultado.valor, Number(valor));
  }
  assert.doesNotMatch(pdv, /max={50}|limiteDeCombos|tetoDeCombos/);
  assert.equal(regraQuantidadeModalidade("sabor-50").passo, 1);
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

await conferir("08 · venda por sabor usa −/+ de 50, sem digitação, e vários sabores", () => {
  assert.equal(regraQuantidadeModalidade("sabor-50").permitirDigitacao, false);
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
  assert.match(pdv, /const chave = `sabor:\$\{sabor\.chave\}`/);
  assert.match(pdv, /id: `\$\{chave\}:p\$\{Math\.round\(sabor\.preco50 \* 100\)\}`/);
});

await conferir("09 · congelados: 26 sabores, unidade, preço próprio e digitação", () => {
  const regra = regraQuantidadeModalidade("congelado");
  assert.equal(regra.minimo, 1);
  assert.equal(regra.passo, 1);
  assert.equal(regra.digitacaoLivre, true);
  assert.equal(regra.permitirDigitacao, true);
  assert.equal(validarQuantidadeModalidade("congelado", "0017").valor, 17);
  assert.deepEqual(Object.keys(PRECOS_REFERENCIA_BEBIDAS), [
    "coca-cola-2l",
    "fanta-laranja-2l",
    "vedete-taubaina-2l",
  ]);
  assert.match(pdv, /saboresEstoque[\s\S]{0,500}congeladoCategoria/);
  assert.match(pdv, /precoCongelado/);
  assert.match(pdv, /separação, embalagem e conferência, sem fritura/);
  assert.doesNotMatch(pdv, /precosCongelados/);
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
  // Contrato 0095 (canônico): combo pronto segue como kit — kit_chave, nº de
  // kits e preço do kit; sem produto_id e sem componentes no payload de criação.
  assert.equal(payload.kitChave, "combo-teste-fritos");
  assert.equal(payload.quantidade, 2);
  assert.equal(payload.preco, Number(combo.preco));
  assert.equal(payload.produtoId, undefined);
  assert.equal(payload.componentes, undefined);
  assert.match(pdv, /quantidade: validacao\.valor \* totalFisico/);
  assert.match(pdv, /precoPorUnidade: Number\(combo\.preco\) \/ totalFisico/);
});

await conferir("11 · refrigerantes por unidade, sem estoque de salgados", () => {
  const regra = regraQuantidadeModalidade("bebida");
  assert.equal(regra.minimo, 1);
  assert.equal(regra.passo, 1);
  assert.equal(regra.permitirDigitacao, false);
  assert.equal(validarQuantidadeModalidade("bebida", "3").valor, 3);
  assert.match(pdv, /modalidade: "bebida",[\s\S]{0,120}saborChave: ""/);
  assert.match(pdv, /Math\.max\(0, Math\.floor\(Number\(p\.estoque \?\? 0\) \|\| 0\)\)/);
});

await conferir("12 · matriz de digitação aplicada no PDV e na comanda", () => {
  const usos = (pdv.match(/<SeletorQuantidade/g) ?? []).length;
  assert.ok(usos >= 6, `seletores encontrados: ${usos}`);
  assert.match(seletor, /type="text"/);
  assert.match(seletor, /inputMode="numeric"/);
  assert.match(seletor, /readOnly=\{!digitavel\}/);
  assert.equal(regraQuantidadeModalidade("monte-combo").permitirDigitacao, true);
  assert.equal(regraQuantidadeModalidade("sabor-50").permitirDigitacao, false);
  assert.equal(regraQuantidadeModalidade("congelado").permitirDigitacao, true);
  assert.equal(regraQuantidadeModalidade("combo-pronto").permitirDigitacao, false);
  assert.equal(regraQuantidadeModalidade("bebida").permitirDigitacao, false);
  assert.match(pdv, /digitavel=\{regra\.permitirDigitacao\}/);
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
  const escalados = reescalarComponentes({
    componentes: [{ produtoId: "a", quantidade: 20 }],
    composicaoBase: [
      { produtoId: "a", quantidade: 20 },
      { produtoId: "b", quantidade: 20 },
      { produtoId: "c", quantidade: 10 },
    ],
    baseQuantidade: 50,
  }, 150);
  assert.deepEqual(escalados, [
    { produtoId: "a", quantidade: 60 },
    { produtoId: "b", quantidade: 60 },
    { produtoId: "c", quantidade: 30 },
  ]);
  assert.equal(escalados.reduce((soma, componente) => soma + componente.quantidade, 0), 150);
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

await conferir("15 · Todos veda salgado avulso e congelado não entra em fritura", () => {
  assert.match(pdv, /cat === "todos" && ehSalgadoPreparado/);
  assert.match(pdv, /Salgado preparado não é vendido avulso/);
  assert.equal(classificarProcesso({ nome: "Coxinha congelada", categoriaSlug: "fritos" }), "ignorar");
  assert.equal(classificarProcesso({ nome: "Coxinha preparada", categoriaSlug: "fritos" }), "fritura");
});

await conferir("16 · personalizado tem sabores permitidos e total, sem quantidades fixas", () => {
  const sabores = [
    { chave: "coxinha-frango", nome: "Coxinha", categoria: "fritos", produto_id: "p1" },
    { chave: "pastel-carne", nome: "Pastel", categoria: "mini-pasteis", produto_id: "p2" },
  ];
  const dados = {
    id: "personalizado",
    nome: "Monte 50 Fritos",
    categoria: "Fritos",
    descricao: "",
    preco: 42.5,
    disponivel: false,
    composicao: "personalizada",
    quantidades: {},
    quantidadeTotal: 50,
    saboresPermitidos: ["coxinha-frango"],
  };
  const valido = validarComboCadastro(dados, sabores);
  assert.equal(valido.ok, true);
  assert.equal(valido.total, 50);
  const misto = validarComboCadastro({
    ...dados,
    saboresPermitidos: ["coxinha-frango", "pastel-carne"],
  }, sabores);
  assert.equal(misto.ok, false);
  assert.match(misto.erros.join(" "), /misturar categorias|categoria comercial/);
});

await conferir("17 · finanças, flags e contratos 0144/0145 preservados", () => {
  assert.equal(
    itensBloqueadosParaContratoAtual([{ componentes: [{ produtoId: "x", quantidade: 1 }] }]),
    true,
  );
  // Fail-closed: com o contrato 0144 ligado, itens com composição só seguem
  // quando o catálogo canônico NÃO está carregado (bloqueio reforçado).
  assert.match(pdv, /BUILD_PDV_CONTRATO_0144 && !catalogo\.pronto && itensBloqueadosParaContratoAtual\(itens\)/);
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
  const aumentar = async (testId, vezes = 1) => {
    for (let indice = 0; indice < vezes; indice += 1) {
      await clicar(`[data-testid="seletor-${testId}"] button[aria-label^="Aumentar"]`);
    }
  };
  const textoComanda = async () =>
    pagina.$eval("[data-testid='comanda-lista']", (el) => el.innerText.replace(/\s+/g, " "));
  const alertas = async () =>
    pagina.$$eval("[role='alert']", (els) => els.map((el) => el.textContent?.trim() ?? ""));
  const limpar = () => clicar("[aria-label='Limpar comanda']");
  const raizTexto = async () => pagina.evaluate(() => document.body.innerText.replace(/\s+/g, " "));

  // “Todos” não oferece salgado preparado avulso; bebidas continuam avulsas.
  assert.equal(await pagina.$("[aria-label='Adicionar Coxinha de Frango']"), null);
  assert.ok(await pagina.$("[aria-label='Adicionar Coca-Cola 2L']"));
  console.log("OK   18 · interface: Todos sem venda avulsa de salgado preparado");

  // Modalidade B — somente −/+ de 50, vários sabores e estoque agregado.
  await clicar("[data-testid='cat-fritos-50']");
  assert.equal(await pagina.$eval("[data-testid='seletor-coxinha-frango'] input", (el) => el.readOnly), true);
  await aumentar("coxinha-frango", 2);
  await clicarTexto("[data-testid='cartao-sabor-coxinha-frango'] button", "Adicionar");
  assert.match(await textoComanda(), /Coxinha de frango\s+3 × 50 un\./);
  await aumentar("coxinha-frango", 5);
  assert.equal(await pagina.$eval("[data-testid='seletor-coxinha-frango'] input", (el) => el.value), "5");
  await clicarTexto("[data-testid='cartao-sabor-coxinha-frango'] button", "Adicionar");
  assert.match(await textoComanda(), /Coxinha de frango\s+8 × 50 un\./);
  assert.equal(await pagina.$eval("[data-testid='cartao-sabor-coxinha-frango'] button:last-child", (el) => el.disabled), true);
  console.log("OK   19 · interface: porções de 50, campo informativo e bloqueio antecipado");

  await clicarTexto("[data-testid='cartao-sabor-bolinha-queijo'] button", "Adicionar");
  const comandaSabores = await textoComanda();
  assert.match(comandaSabores, /Coxinha de frango\s+8 × 50 un\./);
  assert.match(comandaSabores, /Bolinha de queijo\s+1 × 50 un\./);
  console.log("OK   20 · interface: vários sabores na mesma comanda");

  // Modalidade A — digitação por sabor, edição e rascunho por categoria.
  await limpar();
  await clicar("[data-testid='cat-monte-combo']");
  assert.equal(await pagina.$eval("[data-testid='seletor-monte-coxinha-frango'] input", (el) => el.readOnly), false);
  await definir("monte-coxinha-frango", "13");
  await definir("monte-bolinha-queijo", "12");
  await definir("monte-risoles-presunto-queijo", "9");
  await definir("monte-croquete", "8");
  await definir("monte-kibe", "8");
  const painelMonte = await raizTexto();
  assert.match(painelMonte, /Selecionado: 50 · Combos inteiros: 1/);
  assert.doesNotMatch(painelMonte, /1\.02 combo/);
  await clicarTexto("[aria-label='Monte seu Combo'] button", "Adicionar combo");
  assert.match(await textoComanda(), /Combo de fritos\s+1 × 50 un\./);
  await clicarTexto("[aria-label='Monte seu Combo'] button", "Mini Pastéis");
  assert.match(await raizTexto(), /Faltam 50 para o próximo combo/);
  await definir("monte-pastel-carne", "50");
  await clicarTexto("[aria-label='Monte seu Combo'] button", "Adicionar combo");
  assert.match(await textoComanda(), /Combo de mini pastéis\s+1 × 50 un\./);

  await clicarTexto("[data-testid='comanda-lista'] button", "Editar");
  await definir("monte-coxinha-frango", "14");
  await definir("monte-bolinha-queijo", "11");
  await clicarTexto("[aria-label='Monte seu Combo'] button", "Salvar composição");
  assert.match(await textoComanda(), /Combo de fritos\s+1 × 50 un\./);
  assert.equal(await pagina.$eval("[data-testid='comanda-lista']", (el) => el.querySelectorAll(":scope > li").length), 2);

  await clicarTexto("[aria-label='Monte seu Combo'] button", "Mini Pastéis");
  await definir("monte-pastel-carne", "10");
  await clicarTexto("[aria-label='Monte seu Combo'] button", "Fritos");
  await clicarTexto("[aria-label='Monte seu Combo'] button", "Preservar e trocar");
  await clicarTexto("[aria-label='Monte seu Combo'] button", "Mini Pastéis");
  assert.equal(await pagina.$eval("[data-testid='seletor-monte-pastel-carne'] input", (el) => el.value), "10");
  console.log("OK   21 · interface: Monte digitável, edição segura e rascunho preservado");

  // Modalidade C — 26 cartões, 1 e 17 unidades com preço próprio.
  await limpar();
  await clicar("[data-testid='cat-congelados']");
  assert.equal((await pagina.$$("[data-testid^='cartao-congelado-']")).length, 26);
  const chaveCongelado = "bolinho-azeitona";
  await definir(`cong-${chaveCongelado}`, "1");
  await clicarTexto(`[data-testid='cartao-congelado-${chaveCongelado}'] button`, "Adicionar");
  assert.match(await textoComanda(), /Bolinho de azeitona congelado\s+1 un\./);
  await limpar();
  await definir(`cong-${chaveCongelado}`, "0017");
  await clicarTexto(`[data-testid='cartao-congelado-${chaveCongelado}'] button`, "Adicionar");
  assert.match(await textoComanda(), /Bolinho de azeitona congelado\s+17 un\./);
  console.log("OK   22 · interface: 26 sabores congelados e quantidades 1/17");

  // Modalidade D — 2 e 3 combos completos, sem digitação.
  await limpar();
  await clicar("[data-testid='cat-combos-prontos']");
  await clicarTexto("[data-testid='cartao-combo-combo-teste-fritos'] button", "Confirmar para venda");
  await aumentar("combo-teste-fritos");
  await clicarTexto("[data-testid='cartao-combo-combo-teste-fritos'] button", "Adicionar combo completo");
  assert.match(await textoComanda(), /TESTE 50 FRITOS\s+2 × 50 un\./);
  assert.equal(await pagina.$eval("[data-testid='seletor-comanda-combo:combo-teste-fritos:p4250'] input", (el) => el.readOnly), true);
  await aumentar("comanda-combo:combo-teste-fritos:p4250");
  assert.match(await textoComanda(), /TESTE 50 FRITOS\s+3 × 50 un\./);
  console.log("OK   23 · interface: combo pronto em unidades de combo e física exata");

  // Modalidade E — refrigerantes por unidade, sem digitação.
  await limpar();
  await clicar("[data-testid='cat-refrigerantes']");
  const idBebida = "44444444-4444-4444-8444-000000000009";
  await aumentar(`beb-${idBebida}`, 2);
  await clicarTexto(`[data-testid='cartao-bebida-${idBebida}'] button`, "Adicionar");
  assert.match(await textoComanda(), /Coca-Cola 2L\s+3 un\./);
  console.log("OK   24 · interface: refrigerantes por unidade e sem digitação");

  assert.deepEqual(errosPagina, [], `erros de página: ${errosPagina.join(" | ")}`);
  console.log(`\nE02.3 — ${ok + 7} verificações concluídas (${ok} regras + 7 de interface).`);
} finally {
  await navegador?.close();
  await servidor?.close();
  rmSync(envDir, { recursive: true, force: true });
}
