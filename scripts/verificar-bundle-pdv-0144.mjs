#!/usr/bin/env node
/**
 * Verificação LOCAL do bundle do contrato atômico do PDV (0144).
 *
 * Uso:
 *   node scripts/verificar-bundle-pdv-0144.mjs --esperar=on --dir=.output-pdv-on
 *   node scripts/verificar-bundle-pdv-0144.mjs --esperar=corte-off --dir=.output-pdv-off
 *   node scripts/verificar-bundle-pdv-0144.mjs --esperar=legado --dir=.output-dev
 *
 * `on`: flag 0144 ligada no bundle de corte. O bloco legado é eliminado e a
 * RPC atômica precisa estar presente.
 *
 * `corte-off`: bundle de corte aprovado com a flag 0144 desligada (estado atual
 * de homologação). O fallback legado já é eliminado por `BUILD_DE_CORTE`, e o
 * bloco atômico também não é compilado. Nada de "meio legado" pode restar.
 *
 * `legado`: build não de corte, usado só para provar que o comportamento
 * aprovado fora do corte continua intacto e o contrato atômico não vaza.
 *
 * Somente leitura de arquivos locais. Não publica, não conecta ao Supabase.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const EXTENSOES = new Set([".js", ".mjs", ".cjs", ".html"]);

// Marcas EXCLUSIVAS do bloco legado do PDV. `pagamento_modalidade` não serve:
// é campo comum a checkout/Admin/atendente e permanece no bundle de corte por
// outros fluxos aprovados — usá-lo como marca daria falso positivo.
const MARCAS_LEGADO = [
  "Falha ao gravar itens — venda desfeita, comanda mantida. Tente de novo.",
  "pdv balcão agendado",
];

// `verificar_recebimento_por_chave` é a RPC canônica da 0142, usada também pela
// Central; sua presença não significa que o contrato 0144 foi compilado.
//
// A marca de UI usa o `aria-label` do campo de dinheiro do bloco atômico. O texto
// visível "Valor entregue em dinheiro" foi removido pela correção P0 de pagamento
// posterior (0145), mas o campo continua exclusivo de `BUILD_PDV_CONTRATO_0144`
// e este rótulo existe antes e depois da correção. Trocar a marca não enfraquece
// a barreira: a RPC atômica continua obrigatória e o legado continua proibido.
const MARCAS_ATOMICAS = [
  "registrar_venda_pdv_atomica",
  "Valor entregue pelo cliente em reais",
];

function lerArgumento(argv, nome) {
  const prefixo = `--${nome}=`;
  for (const arg of argv) {
    if (arg.startsWith(prefixo)) return arg.slice(prefixo.length);
  }
  return "";
}

function listar(diretorio) {
  const saida = [];
  for (const nome of readdirSync(diretorio)) {
    const caminho = join(diretorio, nome);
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

function procurar(arquivos, marcas) {
  const encontradas = new Map(marcas.map((m) => [m, new Set()]));
  for (const arquivo of arquivos) {
    let texto = "";
    try {
      texto = readFileSync(arquivo, "utf8");
    } catch {
      continue;
    }
    for (const marca of marcas) {
      if (texto.includes(marca)) encontradas.get(marca).add(arquivo);
    }
  }
  return encontradas;
}

const esperar = lerArgumento(process.argv.slice(2), "esperar").toLowerCase();
const diretorio = lerArgumento(process.argv.slice(2), "dir");
if (!["on", "corte-off", "legado"].includes(esperar) || !diretorio) {
  console.error("Uso: --esperar=on|corte-off|legado --dir=<diretório do bundle>");
  process.exit(2);
}

let arquivos;
try {
  arquivos = listar(resolve(diretorio));
} catch {
  console.error(`✖ bundle não encontrado: ${diretorio}`);
  process.exit(1);
}

const legado = procurar(arquivos, MARCAS_LEGADO);
const atomico = procurar(arquivos, MARCAS_ATOMICAS);
const resumo = (mapa) =>
  [...mapa.entries()]
    .map(([marca, arquivos]) => `${arquivos.size ? "PRESENTE" : "AUSENTE"} ${marca.slice(0, 46)}`)
    .join("\n  ");

let falhas = 0;
console.log(`bundle: ${diretorio}`);
console.log(`arquivos verificados: ${arquivos.length}`);
console.log(`marcas legadas:\n  ${resumo(legado)}`);
console.log(`marcas atômicas:\n  ${resumo(atomico)}`);

function exigirAusente(mapa, descricao) {
  for (const [marca, encontrados] of mapa) {
    if (encontrados.size) {
      console.error(`✖ ${descricao}: ${marca}`);
      console.error(`  em: ${[...encontrados].join(", ")}`);
      falhas += 1;
    }
  }
}

function exigirPresente(mapa, descricao) {
  for (const [marca, encontrados] of mapa) {
    if (!encontrados.size) {
      console.error(`✖ ${descricao}: ${marca}`);
      falhas += 1;
    }
  }
}

if (esperar === "on") {
  exigirAusente(legado, "caminho legado VIVO no bundle de corte 0144");
  exigirPresente(atomico, "contrato atômico AUSENTE no bundle de corte 0144");
  if (!falhas) console.log("✔ bundle de corte 0144: legado eliminado e RPC atômica conectada.");
} else if (esperar === "corte-off") {
  exigirAusente(legado, "fallback legado VIVO no bundle de corte com 0144 desligada");
  exigirAusente(atomico, "contrato atômico compilado com a flag 0144 desligada");
  if (!falhas) console.log("✔ bundle de corte com 0144 desligada: sem legado e sem contrato atômico.");
} else {
  exigirPresente(legado, "bundle não de corte perdeu o caminho legado aprovado");
  exigirAusente(atomico, "contrato atômico vazou para o bundle não de corte");
  if (!falhas) console.log("✔ bundle não de corte: comportamento legado aprovado preservado.");
}

if (falhas) process.exit(1);
