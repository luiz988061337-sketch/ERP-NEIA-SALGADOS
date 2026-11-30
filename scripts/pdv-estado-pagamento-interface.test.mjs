/**
 * Ensaio de INTERFACE do estado de pagamento do PDV.
 *
 * Abre o componente real `PDV` em um servidor Vite isolado, com catálogo
 * fictício, sessão fictícia e Supabase em memória. Todos os cenários usam
 * cliques e alters reais no DOM. Nenhuma rede remota, nenhuma escrita e nenhum
 * banco são acessados.
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import puppeteer from "puppeteer-core";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, "..");
const caminho = (relativo) => join(raiz, relativo);

const CHROME = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].find(existsSync);
if (!CHROME) throw new Error("Chrome/Edge não encontrado para o ensaio de interface.");

const envDir = mkdtempSync(join(tmpdir(), "neia-pdv-interface-"));
writeFileSync(
  join(envDir, ".env.test"),
  [
    "VITE_SUPABASE_URL=https://pdv-interface-test.supabase.co",
    "VITE_SUPABASE_PROJECT_ID=pdv-interface-test",
    "VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_teste_pdv_estado_pagamento",
    "SUPABASE_URL=https://pdv-interface-test.supabase.co",
    "SUPABASE_PROJECT_ID=pdv-interface-test",
    "NEIA_AMBIENTE=teste",
    "VITE_NEIA_AMBIENTE=teste",
    "VITE_DEMO_PREVIEW=1",
    "VITE_FF_PDV_CONTRATO_0144=on",
    "VERCEL=0",
    "VERCEL_ENV=development",
  ].join("\n") + "\n",
);

Object.assign(process.env, {
  VITE_SUPABASE_URL: "https://pdv-interface-test.supabase.co",
  VITE_SUPABASE_PROJECT_ID: "pdv-interface-test",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_teste_pdv_estado_pagamento",
  SUPABASE_URL: "https://pdv-interface-test.supabase.co",
  SUPABASE_PROJECT_ID: "pdv-interface-test",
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
    plugins: [react(), tsconfigPaths({ root: raiz })],
    resolve: {
      alias: [
        {
          find: /^@\/lib\/session$/,
          replacement: caminho("scripts/fixtures/pdv-sessao-fake.ts"),
        },
        {
          find: /^@\/integrations\/supabase\/client$/,
          replacement: caminho("scripts/fixtures/pdv-supabase-fake.ts"),
        },
        {
          find: /^@\/components\/admin\/admin-shell$/,
          replacement: caminho("scripts/fixtures/pdv-admin-shell-fake.tsx"),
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
  await pagina.setViewport({ width: 1440, height: 1000 });
  await pagina.evaluateOnNewDocument(() => {
    window.__PDV_RPC_CHAMADAS__ = [];
    window.__PDV_CAIXA_ABERTA__ = true;
    window.__PDV_PEDIDO_ID__ = "pedido-pdv-interface";
    window.__PDV_ACEITE_FALHA__ = false;
  });
  pagina.on("pageerror", (erro) => errosPagina.push(String(erro)));
  pagina.on("console", (mensagem) => {
    if (mensagem.type() === "error") errosPagina.push(mensagem.text());
  });

  const PRODUTO = 'button[aria-label="Adicionar Kit Reunião 50 Mini"]';
  const VALOR = 'input[aria-label="Valor líquido do pagamento em reais"]';
  const FORMA_LINHA = 'select[aria-label^="Forma de pagamento:"]';
  const ENTREGUE = 'input[aria-label="Valor entregue pelo cliente em reais"]';
  const PLANEJADA = 'select[aria-label="Forma prevista de pagamento na retirada"]';
  const MODO = 'div[role="group"][aria-label="Momento do pagamento"] button';

  const normalizar = (texto) => String(texto ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();

  async function reiniciar() {
    await pagina.goto(`${base}/src/isolated-pdv-pagamento/index.html`, {
      waitUntil: "domcontentloaded",
    });
    await pagina.waitForSelector(PRODUTO, { timeout: 20000 });
  }

  async function clicarTexto(seletor, texto) {
    for (const alvo of await pagina.$$(seletor)) {
      const atual = await alvo.evaluate((el) => el.textContent ?? "");
      if (normalizar(atual).includes(texto)) {
        await alvo.click();
        return;
      }
    }
    throw new Error(`Botão não encontrado: ${texto}`);
  }

  async function clicarModo(texto) {
    await clicarTexto(MODO, texto);
  }

  async function valoresPagamento() {
    return pagina.$$eval(VALOR, (elementos) => elementos.map((el) => el.value));
  }

  async function preencher(seletor, indice, valor) {
    const elementos = await pagina.$$(seletor);
    assert.ok(elementos[indice], `campo ${seletor}[${indice}] não encontrado`);
    await elementos[indice].evaluate((elemento, novoValor) => {
      const definir = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      definir?.call(elemento, novoValor);
      elemento.dispatchEvent(new Event("input", { bubbles: true }));
    }, valor);
  }

  async function marcarConfirmacao(indice) {
    const caixas = await pagina.$$('input[type="checkbox"]');
    assert.ok(caixas[indice], `confirmação ${indice} não encontrada`);
    await caixas[indice].click();
  }

  async function registrar() {
    await clicarTexto("button", "Registrar pedido");
  }

  async function textoCorpo() {
    return normalizar(await pagina.evaluate(() => document.body.innerText));
  }

  async function esperarToast(texto) {
    await pagina.waitForFunction(
      (procurado) =>
        [...document.querySelectorAll("[data-sonner-toast]")].some((el) =>
          (el.textContent ?? "").includes(procurado),
        ),
      { timeout: 8000 },
      texto,
    );
  }

  async function chamadasRpc() {
    return pagina.evaluate(() => window.__PDV_RPC_CHAMADAS__ ?? []);
  }

  async function ultimoPayload() {
    const chamadas = await chamadasRpc();
    const venda = chamadas.filter((c) => c.nome === "registrar_venda_pdv_atomica").at(-1);
    assert.ok(
      venda,
      `a RPC atômica não foi chamada; página: ${(await textoCorpo()).slice(-1200)}; erros: ${errosPagina.join(" | ")}`,
    );
    return venda.args;
  }

  async function chamadasAceite() {
    return (await chamadasRpc()).filter((c) => c.nome === "aceitar_pedido_atendente");
  }

  let cenarios = 0;
  const concluir = (mensagem) => {
    cenarios += 1;
    console.log(`  ✔ ${mensagem}`);
  };

  // 1. Abrir o PDV, adicionar o Kit e escolher retirada + Dinheiro.
  await reiniciar();
  await pagina.click(PRODUTO);
  await clicarModo("Pagar na retirada");
  await pagina.select(PLANEJADA, "dinheiro");
  const diagnostico = await pagina.evaluate(() => ({
    flag: window.__PDV_FLAG_0144__,
    atestacao: window.__PDV_ATTESTACAO_0144__,
  }));
  assert.equal(diagnostico.flag, true, `flag 0144 do bundle de ensaio: ${JSON.stringify(diagnostico)}`);
  assert.deepEqual(
    diagnostico.atestacao,
    { migration_0142: true, migration_0143: true, migration_0144: true, fallback_legado_removido: true },
    `attestation 0144 do bundle de ensaio: ${JSON.stringify(diagnostico)}`,
  );
  concluir("PDV aberto com Kit Reunião de R$ 94,90, retirada e Dinheiro previsto");

  // 2. Nenhuma linha automática de R$ 94,90.
  assert.deepEqual(await valoresPagamento(), [], "nenhuma linha de recebimento automático");
  assert.match(await textoCorpo(), /Saldo pendente\s*R\$ 94,90/);
  concluir("selecionar forma prevista não criou linha automática de R$ 94,90");

  // 3. Registrar pedido sem pagamento e com aceite operacional automático.
  await registrar();
  let payload = await ultimoPayload();
  assert.equal(payload.p_dados.modo_recebimento, "retirada");
  assert.equal(payload.p_dados.forma_pagamento, "dinheiro");
  assert.deepEqual(payload.p_pagamentos, []);
  assert.equal(payload.p_caixa_sessao_id, null);
  assert.match(normalizar(payload.p_dados.observacoes), /pagar na retirada: dinheiro; saldo R\$ 94,90/);
  const aceites = await chamadasAceite();
  assert.equal(aceites.length, 1, "aceite automático deve ser chamado uma vez");
  assert.deepEqual(aceites[0].args, { p_pedido_id: "pedido-pdv-interface" });
  await esperarToast("Pedido #4242 registrado. Aguardando pagamento na retirada.");
  concluir("pedido registrado sem pagamento, sem caixa e aceito automaticamente via RPC canônica");

  // 4. Formas previstas não criam pagamentos efetivos.
  await reiniciar();
  await pagina.click(PRODUTO);
  await clicarModo("Pagar na retirada");
  for (const meio of ["pix", "dinheiro", "credito", "debito"]) {
    await pagina.select(PLANEJADA, meio);
    assert.equal(await pagina.$eval(PLANEJADA, (el) => el.value), meio);
    assert.deepEqual(await valoresPagamento(), [], `forma prevista ${meio} gerou pagamento`);
  }
  // A forma prevista é trocada somente pelo seletor canônico: não existem
  // atalhos que transformem a previsão em recebimento efetivo.
  assert.deepEqual(await valoresPagamento(), []);
  concluir("Pix, dinheiro, crédito e débito trocam só a forma prevista");

  // 5. Alternância de modos: a linha automática não vira adiantamento confirmado.
  await reiniciar();
  await pagina.click(PRODUTO);
  await clicarModo("Receber agora");
  assert.deepEqual(await valoresPagamento(), [""], "Receber agora abre linha automática vazia");
  await clicarModo("Pagar na retirada");
  assert.deepEqual(await valoresPagamento(), []);
  await clicarModo("Receber agora");
  assert.deepEqual(await valoresPagamento(), [""], "Receber agora retoma uma linha vazia");
  await pagina.select(FORMA_LINHA, "dinheiro");
  assert.equal(await pagina.$eval(FORMA_LINHA, (el) => el.value), "dinheiro");
  assert.deepEqual(await valoresPagamento(), [""]);
  await clicarModo("Pagar na retirada");
  assert.deepEqual(await valoresPagamento(), []);
  concluir("alternância de modos descarta só sugestões automáticas não confirmadas");

  // 6. Adiantamento confirmado preserva saldo restante.
  await reiniciar();
  await pagina.click(PRODUTO);
  await clicarModo("Pagar na retirada");
  await clicarTexto("button", "Registrar adiantamento");
  await preencher(VALOR, 0, "40.00");
  await preencher(ENTREGUE, 0, "50.00");
  await marcarConfirmacao(0);
  assert.match(await textoCorpo(), /Saldo restante\s*R\$ 54,90/);
  await registrar();
  payload = await ultimoPayload();
  assert.equal(payload.p_dados.modo_recebimento, "retirada");
  assert.equal(payload.p_pagamentos.length, 1);
  assert.equal(payload.p_pagamentos[0].valor_centavos, 4000);
  assert.equal(payload.p_pagamentos[0].valor_entregue_centavos, 5000);
  assert.match(normalizar(payload.p_dados.observacoes), /saldo R\$ 54,90/);
  concluir("adiantamento confirmado de R$ 40 com saldo R$ 54,90");

  // 7. Adiantamento intencional não confirmado continua bloqueado.
  await reiniciar();
  await pagina.click(PRODUTO);
  await clicarModo("Pagar na retirada");
  await clicarTexto("button", "Registrar adiantamento");
  await preencher(VALOR, 0, "40.00");
  await registrar();
  await esperarToast("Confirme efetivamente cada pagamento antes de finalizar.");
  assert.equal((await chamadasRpc()).length, 0, "RPC não deve ser chamada sem confirmação");
  concluir("adiantamento intencional não confirmado bloqueado com a mensagem correta");

  // 8. Múltiplos adiantamentos parciais confirmados.
  await reiniciar();
  await pagina.click(PRODUTO);
  await clicarModo("Pagar na retirada");
  await clicarTexto("button", "Registrar adiantamento");
  await clicarTexto("button", "Dividir pagamento");
  await preencher(VALOR, 0, "30.00");
  await preencher(ENTREGUE, 0, "30.00");
  await preencher(VALOR, 1, "20.00");
  await preencher(ENTREGUE, 1, "20.00");
  await marcarConfirmacao(0);
  await marcarConfirmacao(1);
  assert.match(await textoCorpo(), /Saldo restante\s*R\$ 44,90/);
  await registrar();
  payload = await ultimoPayload();
  assert.equal(payload.p_pagamentos.length, 2);
  assert.deepEqual(
    payload.p_pagamentos.map((p) => p.valor_centavos).sort((a, b) => a - b),
    [2000, 3000],
  );
  concluir("múltiplos adiantamentos parciais preservados");

  // 9. Receber agora com troco e caixa aberto.
  await reiniciar();
  await pagina.click(PRODUTO);
  await clicarModo("Receber agora");
  await pagina.select(FORMA_LINHA, "dinheiro");
  await preencher(VALOR, 0, "94.90");
  await preencher(ENTREGUE, 0, "100.00");
  await marcarConfirmacao(0);
  assert.match(await textoCorpo(), /Troco a devolver\s*R\$ 5,10/);
  await registrar();
  payload = await ultimoPayload();
  assert.equal(payload.p_dados.modo_recebimento, "agora");
  assert.equal(payload.p_pagamentos.length, 1);
  assert.equal(payload.p_pagamentos[0].valor_centavos, 9490);
  assert.equal(payload.p_pagamentos[0].valor_entregue_centavos, 10000);
  assert.equal(payload.p_caixa_sessao_id, "sessao-caixa-teste");
  concluir("recebimento imediato com troco de R$ 5,10");

  // 10. Pedido pendente com caixa fechado.
  await reiniciar();
  await pagina.evaluate(() => {
    window.__PDV_CAIXA_ABERTA__ = false;
  });
  await pagina.click(PRODUTO);
  await clicarModo("Pagar na retirada");
  await registrar();
  payload = await ultimoPayload();
  assert.equal(payload.p_dados.modo_recebimento, "retirada");
  assert.deepEqual(payload.p_pagamentos, []);
  assert.equal(payload.p_caixa_sessao_id, null);
  await esperarToast("Pedido #4242 registrado. Aguardando pagamento na retirada.");
  concluir("pedido pendente registrado com caixa fechado");

  // 11. Falha do aceite não é disfarçada de sucesso.
  await reiniciar();
  await pagina.evaluate(() => {
    window.__PDV_ACEITE_FALHA__ = true;
  });
  await pagina.click(PRODUTO);
  await clicarModo("Pagar na retirada");
  await registrar();
  payload = await ultimoPayload();
  assert.equal(payload.p_dados.modo_recebimento, "retirada");
  assert.equal((await chamadasAceite()).length, 1);
  await esperarToast("Aceite automático não registrado; a Central precisará aceitar manualmente.");
  concluir("falha do aceite automático é informada sem simular aceitação");

  assert.deepEqual(errosPagina, [], `erros de página: ${errosPagina.join(" | ")}`);
  console.log(`ENSAIOS_INTERFACE_PDV_OK (${cenarios} cenários, cliques reais, payload conferido)`);
} finally {
  if (navegador) await navegador.close();
  if (servidor) await servidor.close();
  rmSync(envDir, { recursive: true, force: true });
}
