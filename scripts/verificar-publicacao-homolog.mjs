#!/usr/bin/env node
/**
 * Barreira completa de publicação em homologação.
 *
 * Uso:
 *   node scripts/verificar-publicacao-homolog.mjs \
 *     --env=.vercel/.env.preview.local --dir=.vercel/output
 *
 * Executa, em ordem e falhando fechado:
 *   1. destino e ambiente (proteger-build);
 *   2. flags do corte e 0144 desligada, salvo exceção autorizada;
 *   3. autenticação (/auth/v1/settings sem 401);
 *   4. bundle (somente homologação, chave íntegra e igual à oficial).
 *
 * Nenhum valor de chave é impresso.
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { avaliarBuild } from "./proteger-build.mjs";
import { avaliarFlags, EXCECAO_0144_AUTORIZADA } from "./verificar-flags-publicacao.mjs";
import { verificarAuth } from "./verificar-auth-publicacao.mjs";
import { ambienteDePublicacao, lerArgumento } from "./env-publicacao.mjs";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const VERIFICADOR_BUNDLE = fileURLToPath(
  new URL("./verificar-bundle-homolog.mjs", import.meta.url),
);

export async function verificarPublicacao({
  argv = [],
  envSistema = process.env,
  fetchImpl = globalThis.fetch,
  executarBundle = null,
} = {}) {
  const arquivo = lerArgumento(argv, "env");
  const diretorio = lerArgumento(argv, "dir") || ".vercel/output";
  const env = ambienteDePublicacao({ arquivo, env: envSistema });
  const etapas = [];

  const destino = avaliarBuild({ exigir: "homologacao", raiz: RAIZ, env });
  etapas.push(["destino/ambiente", destino.ok, destino.motivo]);
  const flags = avaliarFlags({
    exigir: "homologacao",
    raiz: RAIZ,
    env,
    permitir0144:
      String(env.NEIA_EXCECAO_0144 ?? "").trim() === EXCECAO_0144_AUTORIZADA,
  });
  etapas.push(["flags", flags.ok, flags.motivo]);

  if (destino.ok && flags.ok) {
    const auth = await verificarAuth({
      url: env.VITE_SUPABASE_URL || env.SUPABASE_URL || "",
      chave: env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHABLE_KEY || "",
      fetchImpl,
    });
    etapas.push(["autenticação", auth.ok, auth.motivo]);
  } else {
    etapas.push(["autenticação", false, "pulada: destino/flags reprovados"]);
  }

  if (etapas.every(([, ok]) => ok)) {
    let bundle;
    if (executarBundle) {
      bundle = await executarBundle({ diretorio, env });
    } else {
      const r = spawnSync(process.execPath, [VERIFICADOR_BUNDLE, diretorio], {
        cwd: RAIZ,
        env,
        encoding: "utf8",
      });
      bundle = {
        ok: r.status === 0,
        motivo: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim(),
      };
    }
    etapas.push(["bundle", bundle.ok, bundle.motivo]);
  } else {
    etapas.push(["bundle", false, "pulado: etapas anteriores reprovadas"]);
  }

  for (const [nome, ok, motivo] of etapas) {
    const linha = `${ok ? "✔" : "✖"} ${nome}: ${motivo}`;
    if (ok) console.log(linha);
    else console.error(linha);
  }

  const ok = etapas.every(([, aprovado]) => aprovado);
  if (ok) console.log("✔ publicação de homologação autorizada pelas barreiras locais.");
  else console.error("✖ publicação bloqueada: corrija as etapas reprovadas antes de continuar.");
  return ok ? 0 : 2;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.exitCode = await verificarPublicacao({ argv: process.argv.slice(2) });
}

export { RAIZ };
