/**
 * Leitura controlada das variáveis oficiais de publicação.
 *
 * Nunca imprime valores. Quando um arquivo de ambiente da Vercel é informado,
 * ele é a autoridade: variáveis Supabase/VITE_FF herdadas do terminal e ausentes
 * do arquivo são descartadas antes de qualquer verificação.
 */
import { readFileSync } from "node:fs";

export function lerEnvArquivo(caminho) {
  const resultado = {};
  const texto = readFileSync(caminho, "utf8");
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

export function ambienteDePublicacao({ arquivo = "", env = process.env } = {}) {
  const efetivo = { ...env };
  const oficial = arquivo ? lerEnvArquivo(arquivo) : {};

  for (const chave of Object.keys(efetivo)) {
    const supabase = chave.startsWith("VITE_SUPABASE_") || chave.startsWith("SUPABASE_");
    const flag = chave.startsWith("VITE_FF_");
    const permitidaForaDoArquivo =
      chave === "VITE_FF_ACEITE_ATENDENTE" || chave === "VITE_FF_RETIRADA";
    if ((supabase || (flag && !permitidaForaDoArquivo)) && !(chave in oficial)) {
      delete efetivo[chave];
    }
  }

  return { ...efetivo, ...oficial };
}

export function lerArgumento(argv, nome) {
  const prefixo = `--${nome}=`;
  for (const arg of argv) {
    if (arg.startsWith(prefixo)) return arg.slice(prefixo.length);
  }
  return "";
}
