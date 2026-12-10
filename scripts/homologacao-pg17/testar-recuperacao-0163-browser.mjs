import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";

// Usa a tela real, com uma ponte HTTP de teste para a cópia PostgreSQL sem rede.
const cid = process.argv[2];
assert.match(cid ?? "", /^[a-f0-9]{64}$/);
const exec = promisify(execFile);
const docker = (...args) => exec("docker", ["--context", "desktop-linux", ...args]);
const { stdout: inspected } = await docker("inspect", cid);
const [container] = JSON.parse(inspected);
assert.equal(container.Id, cid);
assert.equal(container.Config.Labels["neia.ensaio"], "e02-10-3");
assert.equal(container.HostConfig.NetworkMode, "none");
assert.equal(container.HostConfig.ReadonlyRootfs, true);

const usuario = "00000000-0000-4000-8000-000000001301";
const insumo = "00000000-0000-4000-8000-000000001302";
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
async function consultar(sql) {
  const { stdout } = await docker("exec", "-e", "PGHOST=/tmp/neia-e02103/socket",
    "-e", "PGUSER=supabase_admin", cid, "psql", "-X", "-w", "-d", "postgres",
    "-qAt", "-v", "ON_ERROR_STOP=1", "-c", sql);
  return stdout.trim();
}
assert.equal(await consultar(`SELECT current_setting('data_directory') = '/tmp/neia-e02103/data'
  AND inet_server_addr() IS NULL AND current_setting('cron.launch_active_jobs') = 'off';`), "t");
const saldoInicial = Number(await consultar(`SELECT estoque_atual FROM public.insumos WHERE id='${insumo}';`));
assert.ok(saldoInicial >= 2);
const contagem = async () => Number(await consultar(`SELECT count(*) FROM public.insumo_movimentacoes WHERE insumo_id='${insumo}';`));
const movimentosAntes = await contagem();
let ocultarResposta = true;
let aguardarEnvio;
let liberarEnvio;
let gravacoes = 0;
const chaves = [];

const pacote = await build({
  bundle: true,
  write: false,
  jsx: "automatic",
  format: "iife",
  loader: { ".css": "empty" },
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      import React from "react";
      import { createRoot } from "react-dom/client";
      import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
      import { Toaster } from "sonner";
      import { InsumosAdmin } from "@/components/admin/estoque/insumos-admin";
      const client = new QueryClient({defaultOptions:{queries:{retry:false}}});
      createRoot(document.getElementById("root")).render(
        <QueryClientProvider client={client}><InsumosAdmin/><Toaster/></QueryClientProvider>);
    `,
    loader: "tsx",
  },
  plugins: [{
    name: "ponte-local-0163",
    setup(b) {
      b.onResolve({ filter: /^@\/lib\/(supabase-loose|operacao)$/ }, ({ path }) => ({ path, namespace: "ponte" }));
      b.onLoad({ filter: /.*/, namespace: "ponte" }, ({ path }) => ({
        contents: path.endsWith("/operacao") ? "export async function logAdmin() {}" : `
          const consulta = (tabela) => {
            const leitura = {select:()=>leitura,eq:()=>leitura,order:()=>leitura,limit:()=>leitura,
              then:(ok,erro)=>fetch("/leitura/"+tabela).then(r=>r.json()).then(ok,erro)};
            return leitura;
          };
          export const supabaseLoose = {
            auth: {getSession:async()=>({data:{session:{user:{id:"${usuario}"}}}})},
            from:consulta,
            rpc:async (nome,args)=>fetch("/rpc", {method:"POST",body:JSON.stringify({nome,args})}).then(r=>r.json()),
          };
        `,
        loader: "js",
      }));
    },
  }],
});
const html = '<!doctype html><meta charset="utf-8"><div id="root"></div><script src="/app.js"></script>';
const server = createServer(async (req, res) => {
  try {
    if (req.url === "/") return res.end(html);
    if (req.url === "/app.js") {
      res.setHeader("Content-Type", "application/javascript");
      return res.end(pacote.outputFiles[0].text);
    }
    if (req.url === "/leitura/insumos") {
      const data = JSON.parse(await consultar(`SELECT json_agg(i) FROM public.insumos i WHERE id='${insumo}';`));
      return res.end(JSON.stringify({ data }));
    }
    if (req.url.startsWith("/leitura/")) return res.end('{"data":[]}');
    if (req.url !== "/rpc" || req.method !== "POST") return res.end("{}");
    let body = "";
    for await (const c of req) body += c;
    const { nome, args } = JSON.parse(body);
    assert.equal(nome, "operacao_estoque_recuperavel");
    assert.equal(args.p_tipo, "perda");
    assert.match(args.p_chave, uuid);
    const dados = args.p_dados;
    if (dados) {
      assert.equal(dados.p_insumo_id, insumo);
      assert.equal(dados.p_quantidade, 1);
      gravacoes++;
      chaves.push(args.p_chave);
    }
    const json = dados ? `convert_from(decode('${Buffer.from(JSON.stringify(dados)).toString("hex")}','hex'),'UTF8')::jsonb` : "NULL";
    const resultado = await consultar(`BEGIN; SET LOCAL ROLE authenticated;
      SET LOCAL request.jwt.claim.sub = '${usuario}';
      SELECT public.operacao_estoque_recuperavel('perda','${args.p_chave}',${json}); COMMIT;`);
    if (dados && ocultarResposta) {
      ocultarResposta = false;
      res.statusCode = 502;
      return res.end("Gateway de teste descartou a resposta após COMMIT");
    }
    if (dados && aguardarEnvio) await aguardarEnvio;
    res.end(JSON.stringify({ data: resultado ? JSON.parse(resultado) : null }));
  } catch (error) {
    console.error("Ponte local:", error.message);
    res.statusCode = 500;
    res.end(JSON.stringify({error:{message:error.message}}));
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origem = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true, args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const abrir = async () => {
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    await page.setRequestInterception(true);
    page.on("request", (req) => void (req.url().startsWith(origem + "/") ? req.continue() : req.abort()));
    page.on("pageerror", error => console.error(error.message));
    await page.goto(origem);
    await page.waitForFunction(() => document.querySelectorAll("button").length > 0);
    return page;
  };
  const foco = async (p) => {
    await p.waitForFunction(() => Array.from(document.querySelectorAll("button")).some((el) => el.textContent.trim() === "Postcommit E02 teste"));
    await p.evaluate(() => Array.from(document.querySelectorAll("button")).find((el) => el.textContent.trim() === "Postcommit E02 teste").click());
    await p.waitForSelector('input[name="qtd"]');
  };
  const enviar = async (page) => {
    await foco(page);
    await page.type('input[name="qtd"]', "1");
    await page.$eval('input[name="qtd"]', (input) => input.form.requestSubmit());
  };
  let page = await abrir();
  await enviar(page);
  await page.waitForFunction(() => ["O banco não confirmou a operação","O banco não confirmou a perda"].some(texto => document.body.textContent.includes(texto)));
  assert.equal(await contagem(), movimentosAntes + 1);
  assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((c) => c.startsWith("neia:estoque:0163:")).length), 1);
  await page.close();
  page = await abrir();
  await page.waitForFunction(() => document.body.textContent.includes("O banco confirmou a operação pendente"));
  assert.equal(await contagem(), movimentosAntes + 1);
  assert.equal(gravacoes, 1);

  ocultarResposta = true;
  await enviar(page);
  await page.waitForFunction(() => ["O banco não confirmou a operação","O banco não confirmou a perda"].some(texto => document.body.textContent.includes(texto)));
  await page.reload();
  await page.waitForFunction(() => document.body.textContent.includes("O banco confirmou a operação pendente"));
  assert.equal(await contagem(), movimentosAntes + 2);
  assert.equal(gravacoes, 2);
  assert.notEqual(chaves[0], chaves[1]);
  assert.equal(Number(await consultar(`SELECT estoque_atual FROM public.insumos WHERE id='${insumo}';`)), saldoInicial - 2);
  const outraAba = await abrir();
  aguardarEnvio = new Promise((resolve) => { liberarEnvio = resolve; });
  await enviar(page);
  for (let i = 0; i < 100 && gravacoes < 3; i++) await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(gravacoes, 3);
  await enviar(outraAba);
  await outraAba.waitForFunction(() => document.body.textContent.includes("Já existe uma operação em andamento em outra aba."));
  assert.equal(gravacoes, 3);
  liberarEnvio();
  await page.bringToFront();
  await page.waitForFunction(() => !Object.keys(localStorage).some((chave) => chave.startsWith("neia:estoque:0163:")));
  assert.equal(await contagem(), movimentosAntes + 3);
  console.log("TELA_INSUMOS_FECHAR_REABRIR_RECARREGAR_RECIBO_REAL_OK");
  console.log("DUAS_ABAS_UMA_GRAVACAO_OK");
} finally {
  liberarEnvio?.();
  await browser.close();
  server.close();
}
