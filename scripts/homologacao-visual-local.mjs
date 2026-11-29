#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { parseEnv } from "node:util";

const [acao, arquivo, porta = "8171"] = process.argv.slice(2);
if (!["build", "servir", "provar"].includes(acao) || !arquivo || !/^[0-9]+$/.test(porta) || Number(porta) < 1024 || Number(porta) > 65535) {
  throw new Error("Uso: node scripts/homologacao-visual-local.mjs build|servir|provar CAMINHO_ENV_HOMOLOGACAO [PORTA]");
}
const raiz = fileURLToPath(new URL("..", import.meta.url));
const configuracao = parseEnv(readFileSync(resolve(arquivo), "utf8"));
const excecaoPdv = process.env.NEIA_EXCECAO_0144;
const projeto = "lflzlcqinarrcgncafol";
const destino = "https://" + projeto + ".supabase.co";
if (configuracao.NEIA_AMBIENTE !== "homologacao" || configuracao.VITE_DEMO_PREVIEW !== "0" ||
    configuracao.VITE_SUPABASE_URL !== destino || configuracao.SUPABASE_URL !== destino ||
    configuracao.VITE_SUPABASE_PROJECT_ID !== projeto || configuracao.SUPABASE_PROJECT_ID !== projeto) {
  throw new Error("O arquivo deve apontar exclusivamente ao Supabase de homologação e usar VITE_DEMO_PREVIEW=0.");
}

for (const chave of Object.keys(process.env)) {
  if (/SUPABASE|^VITE_|^NEIA_|^VERCEL|^NITRO/i.test(chave)) delete process.env[chave];
}
for (const [chave, valor] of Object.entries(configuracao)) {
  if (/^VITE_|^NEIA_AMBIENTE$|^NEIA_EXCECAO_0144$|^SUPABASE_(URL|PROJECT_ID|PUBLISHABLE_KEY)$/.test(chave)) {
    process.env[chave] = valor;
  }
}
if (excecaoPdv && !process.env.NEIA_EXCECAO_0144) {
  process.env.NEIA_EXCECAO_0144 = excecaoPdv;
}
process.env.NITRO_PRESET = "node-server";
process.env.HOST = "127.0.0.1";
process.env.PORT = porta;

function executar(args) {
  const resultado = spawnSync(process.execPath, args, { cwd: raiz, stdio: "inherit" });
  if (resultado.status !== 0) process.exit(resultado.status ?? 1);
}

if (acao === "build") {
  executar(["scripts/proteger-build.mjs", "--exigir", "homologacao"]);
  executar(["node_modules/vite/bin/vite.js", "build"]);
  executar(["scripts/verificar-bundle-homolog.mjs"]);
} else {
  const manifesto = JSON.parse(readFileSync(resolve(raiz, ".output/nitro.json"), "utf8"));
  if (manifesto.preset !== "node-server") {
    throw new Error("Execute build com este script para gerar a saída Node local antes de servir.");
  }
  executar(["scripts/proteger-dev.mjs"]);
  await import(pathToFileURL(resolve(raiz, ".output/server/index.mjs")).href);
  if (acao === "provar") {
    const rotas = ["/api/versao", "/admin", "/clientes", "/financeiro", "/equipe", "/fiscal", "/contador", "/impressao", "/pdv", "/auth"];
    for (const rota of rotas) {
      const resposta = await fetch("http://127.0.0.1:" + porta + rota, { signal: AbortSignal.timeout(8000) });
      const conteudo = await resposta.text();
      console.log(rota, resposta.status);
      if (!resposta.ok || (rota !== "/api/versao" && !conteudo.includes("<html"))) process.exitCode = 1;
    }
    process.exit(process.exitCode ?? 0);
  }
}
