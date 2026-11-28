#!/usr/bin/env node
/**
 * Verificação pós-build de homologação (P0 de 26/11/2026).
 *
 * Uso: node scripts/verificar-bundle-homolog.mjs .output
 *
 * Falha (exit 1) se o bundle contiver qualquer referência de produção.
 * Exige ao menos uma referência ao projeto de homologação.
 * Não imprime segredos: apenas contagens e nomes de arquivos.
 */

import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { PROJETO_HOMOLOGACAO, PROJETOS_PRODUCAO, RAIZ_PROJETO } from "./ambiente-seguro.mjs";

const EXTENSOES = new Set([".js", ".mjs", ".cjs", ".html", ".json", ".css", ".map"]);
const CHAVE_PUBLISHABLE = /^sb_publishable_[A-Za-z0-9_-]+$/;
// Valor encontrado no bundle com login quebrado: apenas o header de um JWT,
// sem a chave publishable esperada pelo projeto de homologação.
const CABECALHO_JWT_INVALIDO = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9";
const PADROES_CHAVE = [
  /VITE_SUPABASE_PUBLISHABLE_KEY\s*:\s*[`"']([^`"']+)[`"']/g,
  /["']VITE_SUPABASE_PUBLISHABLE_KEY["']\s*:\s*[`"']([^`"']+)[`"']/g,
];
/** Hash curto da chave publishable oficial de homologação (não é segredo). */
export const HASH_CHAVE_OFICIAL = "1f2315807669";

function listar(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    let info;
    try {
      info = statSync(caminho);
    } catch {
      continue;
    }
    if (info.isDirectory()) saida.push(...listar(caminho));
    else if (EXTENSOES.has(caminho.slice(caminho.lastIndexOf(".")).toLowerCase()))
      saida.push(caminho);
  }
  return saida;
}

const ambienteVercel = process.env.VERCEL === "1" || process.env.VERCEL_ENV === "preview";
const diretorio = process.argv[2] ?? (ambienteVercel ? ".vercel/output" : ".output");
const alvo = resolve(RAIZ_PROJETO, diretorio);
let arquivos = [];
try {
  arquivos = listar(alvo);
} catch {
  console.error(`✖ diretório de build não encontrado: ${diretorio}`);
  process.exit(1);
}

let homolog = 0;
const producao = [];
const chavesPublicas = new Set();
const arquivosComJwtInvalido = new Set();
for (const arquivo of arquivos) {
  let texto = "";
  try {
    texto = readFileSync(arquivo, "utf8");
  } catch {
    continue;
  }
  if (texto.includes(PROJETO_HOMOLOGACAO)) homolog += 1;
  if (texto.includes(CABECALHO_JWT_INVALIDO)) arquivosComJwtInvalido.add(arquivo);
  for (const padrao of PADROES_CHAVE) {
    padrao.lastIndex = 0;
    let encontrado;
    while ((encontrado = padrao.exec(texto)) !== null) chavesPublicas.add(encontrado[1]);
  }
  for (const ref of PROJETOS_PRODUCAO) {
    if (texto.includes(ref)) producao.push(arquivo);
  }
}

const hashCurto = (valor) => createHash("sha256").update(valor).digest("hex").slice(0, 12);
const chaveEsperada = String(process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "");

console.log(`arquivos verificados: ${arquivos.length}`);
console.log(`arquivos com referência de homologação: ${homolog}`);
console.log(`arquivos com referência de produção: ${new Set(producao).size}`);
console.log(`chaves publishable encontradas no bundle: ${chavesPublicas.size}`);
for (const chave of chavesPublicas) {
  console.log(`hash curto da chave no bundle: ${hashCurto(chave)} (somente hash, sem valor)`);
}
console.log(`arquivos com header JWT truncado: ${arquivosComJwtInvalido.size}`);

if (producao.length > 0) {
  console.error("✖ bundle contém referência de PRODUÇÃO. Publicação bloqueada.");
  process.exit(1);
}
if (homolog === 0) {
  console.error("✖ nenhuma referência ao projeto de homologação foi encontrada.");
  process.exit(1);
}
if (arquivosComJwtInvalido.size > 0) {
  console.error(
    "✖ bundle contém header JWT truncado no lugar da chave publishable. Publicação bloqueada.",
  );
  process.exit(1);
}
if (chavesPublicas.size !== 1) {
  console.error("✖ o bundle precisa conter exatamente uma chave publishable. Publicação bloqueada.");
  process.exit(1);
}
for (const chave of chavesPublicas) {
  if (!CHAVE_PUBLISHABLE.test(chave)) {
    console.error(
      "✖ bundle contém VITE_SUPABASE_PUBLISHABLE_KEY inválida (esperado sb_publishable_...). " +
        "Publicação bloqueada.",
    );
    process.exit(1);
  }
}
if (!CHAVE_PUBLISHABLE.test(chaveEsperada)) {
  console.error(
    "✖ VITE_SUPABASE_PUBLISHABLE_KEY oficial não foi declarada no ambiente da verificação.",
  );
  process.exit(1);
}
for (const chave of chavesPublicas) {
  if (chave !== chaveEsperada) {
    console.error(
      `✖ chave do bundle diverge da oficial (hash ${hashCurto(chave)} vs ${hashCurto(chaveEsperada)}). ` +
        "Publicação bloqueada.",
    );
    process.exit(1);
  }
}
console.log("✔ bundle limpo: homologação, uma chave publishable íntegra e igual à oficial.");
