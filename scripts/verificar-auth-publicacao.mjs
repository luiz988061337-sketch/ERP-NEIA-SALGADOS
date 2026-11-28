#!/usr/bin/env node
/**
 * Barreira de autenticação das publicações de homologação.
 *
 * Confere que /auth/v1/settings responde 200 com a chave publishable oficial.
 * O valor da chave nunca é impresso; apenas o status HTTP.
 */
import { pathToFileURL } from "node:url";
import { ambienteDePublicacao, lerArgumento } from "./env-publicacao.mjs";

export async function verificarAuth({ url = "", chave = "", fetchImpl = globalThis.fetch } = {}) {
  const base = String(url ?? "").trim().replace(/\/+$/, "");
  if (!base || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(String(chave ?? ""))) {
    return {
      ok: false,
      motivo: "URL de homologação e chave publishable válida são obrigatórias.",
    };
  }
  let resposta;
  try {
    resposta = await fetchImpl(`${base}/auth/v1/settings`, { headers: { apikey: chave } });
  } catch {
    return { ok: false, motivo: "falha de rede ao consultar /auth/v1/settings." };
  }
  if (resposta.status !== 200) {
    return { ok: false, motivo: `/auth/v1/settings respondeu HTTP ${resposta.status}.` };
  }
  return { ok: true, motivo: "/auth/v1/settings respondeu HTTP 200." };
}

export async function principal(argv = process.argv.slice(2)) {
  const arquivo = lerArgumento(argv, "env");
  const env = ambienteDePublicacao({ arquivo, env: process.env });
  const r = await verificarAuth({
    url: env.VITE_SUPABASE_URL || env.SUPABASE_URL || "",
    chave: env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHABLE_KEY || "",
  });
  if (r.ok) console.log(`✔ ${r.motivo}`);
  else console.error(`✖ autenticação bloqueada: ${r.motivo}`);
  return r.ok ? 0 : 2;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.exitCode = await principal();
}
