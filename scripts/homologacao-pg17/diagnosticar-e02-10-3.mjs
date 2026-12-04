import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [pacote, pastaPrivada] = process.argv.slice(2);
if (!pacote || !pastaPrivada || !statSync(pastaPrivada).isDirectory()) {
  throw new Error("Informe o pacote aprovado e a pasta privada criada pelo PowerShell.");
}

const nomeDump = "database-full.dump";
const caminhoDump = join(pacote, nomeDump);
const dumpHash = createHash("sha256").update(readFileSync(caminhoDump)).digest("hex");
const inventario = JSON.parse(readFileSync(join(pacote, "RESULT.json"), "utf8"));
if (inventario.project !== "lflzlcqinarrcgncafol" || inventario.stage !== "EXPORTS_READY" ||
    dumpHash !== "29ed0ff329aec63a65449d5fa438c5115fabc59513029aa754ad05875e2319c6") {
  throw new Error("Origem ou hash do dump divergente.");
}

const nomes = [
  "reservas_estoque", "reserva_proveniencia", "reserva_consumos", "lotes",
  "estoque_movimentacoes", "estoque_mov", "insumo_movimentacoes", "pedidos",
  "pedido_itens", "pedido_item_componentes", "pedido_status_historico", "pedido_notas",
  "pedido_edicoes_auditoria", "pedido_pagamento_eventos", "sabores_estoque", "produtos",
  "reserva_proveniencia_config",
];
const pg = "C:\\Program Files\\PostgreSQL\\17\\bin\\pg_restore.exe";
const ambiente = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("PG")));
const args = ["--data-only", "--schema=public", "--file=-", ...nomes.flatMap((nome) => ["--table", nome]), caminhoDump];
const sql = execFileSync(pg, args, {
  encoding: "utf8", windowsHide: true, env: ambiente, maxBuffer: 8 * 1024 * 1024,
});

const tabelas = new Map();
let destino;
let colunas;
for (const linha of sql.split(/\r?\n/)) {
  const inicio = /^COPY public\.([a-z_]+) \(([^)]+)\) FROM stdin;$/.exec(linha);
  if (inicio) {
    if (!nomes.includes(inicio[1]) || tabelas.has(inicio[1])) throw new Error("COPY inesperado.");
    destino = [];
    colunas = inicio[2].split(", ");
    tabelas.set(inicio[1], destino);
  } else if (linha === "\\.") {
    destino = undefined;
  } else if (destino) {
    const campos = linha.split("\t");
    if (campos.length !== colunas.length) throw new Error("Linha COPY não reconhecida.");
    destino.push(Object.fromEntries(colunas.map((coluna, i) => [coluna, campos[i] === "\\N" ? null : campos[i]])));
  }
}
if (destino || tabelas.size !== nomes.length) throw new Error("Seleção de tabelas incompleta.");

const tabela = (nome) => tabelas.get(nome);
const idsPorProduto = new Map(tabela("produtos").map((p) => [p.id, p.nome]));
const reservas = tabela("reservas_estoque").filter((r) => r.status === "ativa" && r.produto_id === null);
if (reservas.length !== 10 || reservas.some((r) => r.sabor_chave)) throw new Error("Casos divergentes do checkpoint.");

const casos = reservas.map((reserva) => {
  const pedido = tabela("pedidos").find((p) => p.id === reserva.pedido_id);
  if (!pedido) throw new Error("Reserva sem pedido correspondente.");
  const itens = tabela("pedido_itens").filter((i) => i.pedido_id === pedido.id);
  const itensIds = new Set(itens.map((i) => i.id));
  const componentes = tabela("pedido_item_componentes").filter((c) => itensIds.has(c.pedido_item_id));
  const ids = new Set([pedido.id, reserva.id, ...itensIds, ...componentes.map((c) => c.id)]);
  const relacionados = (linha) => [linha.referencia_id, linha.referencia, linha.pedido_id, linha.reserva_id]
    .some((id) => id && ids.has(id));
  const notas = tabela("pedido_notas").filter((n) => n.pedido_id === pedido.id);
  const auditoria = tabela("pedido_edicoes_auditoria").filter((n) => n.pedido_id === pedido.id);
  const historico = tabela("pedido_status_historico").filter((h) => h.pedido_id === pedido.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const pagamentos = tabela("pedido_pagamento_eventos").filter((p) => p.pedido_id === pedido.id);
  const movimentos = ["estoque_movimentacoes", "estoque_mov", "insumo_movimentacoes"]
    .flatMap((nome) => tabela(nome).filter(relacionados).map((m) => ({ tabela: nome, id: m.id, tipo: m.tipo })));
  const consumos = tabela("reserva_consumos").filter(relacionados).map((m) => ({ id: m.id, quantidade: m.quantidade }));
  const proveniencia = tabela("reserva_proveniencia").filter(relacionados).map((m) => m.estoque_movimentacao_id);
  const produtos = [...new Set([...itens, ...componentes].map((c) => c.produto_id).filter(Boolean))]
    .map((id) => ({ id, nome: idsPorProduto.get(id) ?? null }));
  return {
    reserva: reserva.id,
    pedido: Number(pedido.numero),
    criadoUTC: reserva.created_at,
    status: pedido.status,
    quantidadeReservada: Number(reserva.quantidade),
    itens: itens.map((i) => ({ nome: i.nome, quantidade: Number(i.quantidade) })),
    componentesGravados: componentes.length,
    produtos,
    lote: reserva.lote_id,
    movimentos,
    consumos,
    proveniencia,
    historico: historico.map((h) => h.para_status),
    cancelamento: historico.some((h) => h.para_status === "cancelado"),
    retiradaClienteUTC: pedido.retirado_em ?? pedido.retirada_em,
    conferenciaUTC: pedido.conferido_em,
    notasOperacionais: notas.length,
    edicoesAuditadas: auditoria.length,
    financeiro: {
      status: pedido.pagamento_status,
      totalCentavos: Math.round(Number(pedido.total) * 100),
      pagamentosCentavos: pagamentos.filter((p) => p.tipo === "pagamento").reduce((s, p) => s + Number(p.valor_centavos), 0),
      eventos: pagamentos.length,
      outrosEventos: pagamentos.filter((p) => p.tipo !== "pagamento").length,
    },
  };
}).sort((a, b) => a.pedido - b.pedido);
const estados = new Map(casos.map((c) => [c.status, 0]));
for (const c of casos) estados.set(c.status, estados.get(c.status) + 1);
if (estados.get("entregue") !== 5 || estados.get("recebido") !== 4 || estados.get("pronto") !== 1) {
  throw new Error("Estados de pedidos divergentes.");
}

const moeda = (c) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(c / 100);
const dataSP = (utc) => new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium",
}).format(new Date(utc.replace(" ", "T").replace(/\+00$/, "Z")));
const celula = (value) => String(value).replaceAll("|", " / ").replace(/[\r\n]/g, " ");
const linhas = casos.map((c) => {
  const composicao = c.itens.map((i) => i.quantidade + " × " + i.nome).join(", ") + "; " + c.componentesGravados + " componentes gravados";
  const movimentacao = c.movimentos.length ? c.movimentos.map((m) => m.tabela + " " + m.id).join(", ") : "Nenhum movimento de estoque com referência direta";
  const retirada = c.lote ? "Lote " + c.lote : "Sem lote atribuído";
  const retiradaCliente = c.retiradaClienteUTC ? " Retirada do cliente às " + dataSP(c.retiradaClienteUTC) + "." : "";
  const conferencia = c.conferenciaUTC ? " Conferência às " + dataSP(c.conferenciaUTC) + "." : "";
  const financeiro = c.financeiro.status + "; " + c.financeiro.eventos + " evento(s); recebimento registrado " +
    moeda(c.financeiro.pagamentosCentavos) + " de " + moeda(c.financeiro.totalCentavos) + ". Preservar ledger.";
  const acao = c.status === "entregue"
    ? "Pendente do proprietário. Conferir registro físico da época e decidir o destino da reserva histórica."
    : c.status === "pronto"
      ? "Pendente do proprietário. Conferir o pedido pronto, sua saída e eventual registro físico."
      : "Pendente do proprietário. Confirmar se o pedido segue em aberto e buscar composição original.";
  return "| " + [c.reserva, c.pedido, dataSP(c.criadoUTC), c.status, c.quantidadeReservada, composicao,
    c.produtos.map((p) => p.id).join(", ") || "Sem produto ou sabor comprovado",
    movimentacao + ". Histórico: " + c.historico.join(" → "),
    retirada + "." + retiradaCliente + conferencia,
    c.consumos.length + " consumos; " + c.proveniencia.length + " marcadores; cancelamento " + (c.cancelamento ? "registrado" : "ausente"),
    acao, "Alta para a ausência de prova no dump. Identidade e destino físico indeterminados.",
    "Preservar o saldo atual, sem crédito ou débito. " + financeiro,
  ].map(celula).join(" | ") + " |";
});
const markdown = [
  "# E02.10.3 — Dez reservas para decisão do proprietário", "",
  "Fonte verificada de 04/12/2026. Datas em America/Sao_Paulo. A quantidade reservada é a da linha histórica; o título do kit não identifica seus sabores ou unidades físicas.",
  "Conferência e retirada pelo cliente são eventos operacionais. A retirada física de estoque exige evidência própria vinculada à reserva ou ao lote.", "",
  "| Reserva | Pedido | Data da reserva | Status | Quantidade | Composição histórica | Produto ou sabor | Movimentações e histórico | Retirada e conferência | Consumo e cancelamento | Tratamento recomendado | Justificativa e certeza | Impacto |",
  "| --- | ---: | --- | --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- |",
  ...linhas, "",
  "A decisão para cada reserva deve registrar a evidência, o responsável e o resultado. Sem comprovação, manter o caso pendente. O histórico de pedidos, os recebimentos e a disponibilidade permanecem preservados.", "",
].join("\n");
const json = { projeto: inventario.project, dumpHash, casos, sabores: tabela("sabores_estoque").length,
  produtosNoSnapshot: tabela("produtos").length, linhasProveniencia: tabela("reserva_proveniencia_config").length };
writeFileSync(join(pastaPrivada, "reservas-e02-10-3.md"), markdown, { flag: "wx" });
writeFileSync(join(pastaPrivada, "reservas-e02-10-3.json"), JSON.stringify(json, null, 2), { flag: "wx" });
console.log(JSON.stringify({ casos: casos.length, contagem: Object.fromEntries(estados) }));
