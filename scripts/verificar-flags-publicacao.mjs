#!/usr/bin/env node
/**
 * Barreira de flags das publicações de homologação.
 *
 * As flags são compile-time. Uma publicação só é liberada quando os valores
 * efeitos do corte aprovado estão presentes e a flag do contrato 0144 está
 * desligada. Nenhum valor de chave é lido ou impresso aqui.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { RAIZ_PROJETO } from "./ambiente-seguro.mjs";

/** Valores aprovados no corte; divergência bloqueia a publicação. */
export const FLAGS_CUT_OVER_APROVADO = Object.freeze({
  VITE_FF_CRIACAO_ATOMICA: "on",
  VITE_FF_CONSUMO_RESERVA: "on",
  VITE_FF_CANCELAMENTO_ATOMICO: "on",
  VITE_FF_RESERVA_ATOMICA: "off",
  VITE_BUILD_VERSION: "1792429500000",
  VITE_VERSAO_MINIMA: "1792429500000",
  VITE_BUILD_LABEL: "cutover-2026-10-19-a1",
});

function lerEnvProduction(raiz) {
  const resultado = {};
  let texto = "";
  try {
    texto = readFileSync(join(raiz, ".env.production"), "utf8");
  } catch {
    return resultado;
  }
  for (const linha of texto.split(/\r?\n/)) {
    const limpa = linha.trim();
    if (!limpa || limpa.startsWith("#")) continue;
    const indice = limpa.indexOf("=");
    if (indice < 0) continue;
    const chave = limpa.slice(0, indice).trim();
    let valor = limpa.slice(indice + 1).trim();
    if (
      (valor.startsWith('"') && valor.endsWith('"')) ||
      (valor.startsWith("'") && valor.endsWith("'"))
    ) {
      valor = valor.slice(1, -1);
    }
    resultado[chave] = valor;
  }
  return resultado;
}

/**
 * @param {{ exigir?: string, raiz?: string, env?: NodeJS.ProcessEnv }} opcoes
 */
export function avaliarFlags({
  exigir = "homologacao",
  raiz = RAIZ_PROJETO,
  env = process.env,
} = {}) {
  if (exigir !== "homologacao") {
    return { ok: false, motivo: "somente homologação é liberada por esta barreira." };
  }

  const arquivo = lerEnvProduction(raiz);
  const efetivo = (chave) => (chave in env ? String(env[chave] ?? "") : (arquivo[chave] ?? ""));

  for (const [chave, esperado] of Object.entries(FLAGS_CUT_OVER_APROVADO)) {
    if (efetivo(chave) !== esperado) {
      return { ok: false, motivo: `${chave} diverge do corte aprovado.` };
    }
  }

  const flag0144 = efetivo("VITE_FF_PDV_CONTRATO_0144").toLowerCase();
  if (flag0144 === "on" || flag0144 === "1" || flag0144 === "true") {
    return { ok: false, motivo: "VITE_FF_PDV_CONTRATO_0144 não pode estar ligada na publicação." };
  }

  const ambienteFrontend = efetivo("VITE_NEIA_AMBIENTE");
  if (ambienteFrontend && ambienteFrontend !== "homologacao") {
    return { ok: false, motivo: "VITE_NEIA_AMBIENTE precisa ser homologacao." };
  }
  if (efetivo("VITE_DEMO_PREVIEW") !== "0") {
    return { ok: false, motivo: "VITE_DEMO_PREVIEW precisa ser 0." };
  }

  return { ok: true, motivo: "flags de publicação de homologação autorizadas." };
}

function principal() {
  const r = avaliarFlags();
  if (r.ok) {
    console.log(`✔ ${r.motivo}`);
    return 0;
  }
  console.error(`✖ publicação bloqueada: ${r.motivo}`);
  return 2;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  process.exit(principal());
}

export { principal };
