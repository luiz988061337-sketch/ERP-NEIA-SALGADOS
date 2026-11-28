// Regressão LOCAL da correção P0 do PDV: separar criação, recebimento e retirada.
// Sem rede, sem banco remoto e sem escrita: interface avaliada por funções puras
// e adaptador 0144 exercitado com cliente RPC simulado em memória.
import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

import { prepararEnv } from "./env-teste.mjs";

register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);
prepararEnv({ VITE_FF_PDV_CONTRATO_0144: "on" });

const R = await import("@/lib/pdv-recebimento.ts");
const V = await import("@/lib/pdv-venda-atomica.ts");
const A = await import("@/lib/atendente-aceite.ts");

const ID = "11111111-1111-4111-8111-111111111111";
const PRODUTO = "22222222-2222-4222-8222-222222222222";
const SESSAO = "33333333-3333-4333-8333-333333333333";
const DEPENDENCIAS = V.ATTESTACAO_PDV_0144;
const TOTAL = 9490;

let assercoes = 0;
function ok(condicao, mensagem) {
  assert.ok(condicao, mensagem);
  assercoes += 1;
}

function avaliar(overrides = {}) {
  return R.avaliarRecebimentoPdv({
    modo: "retirada",
    totalCentavos: TOTAL,
    pagamentos: [],
    formaPrevista: "dinheiro",
    caixaAberta: false,
    ...overrides,
  });
}

function clienteRpc(resposta) {
  const chamadas = [];
  return {
    chamadas,
    async rpc(fn, args) {
      chamadas.push({ fn, args });
      return resposta(fn, args, chamadas.length);
    },
  };
}

function entradaVenda(overrides = {}) {
  return {
    pedidoId: ID,
    dados: {
      cliente_nome: "Balcão",
      telefone: "",
      tipo_entrega: "retirada",
      forma_pagamento: "dinheiro",
      total: 94.9,
    },
    itens: [{ produtoId: PRODUTO, quantidade: 1, nome: "Kit Reunião", preco: 94.9 }],
    pagamentos: [],
    caixaSessaoId: null,
    modoRecebimento: "retirada",
    ...overrides,
  };
}

function respostaRpc(status = "criado", pagamentos = []) {
  return (fn) => ({
    data:
      fn === "registrar_venda_pdv_atomica"
        ? { status, pedido_id: ID, numero: "1016", total_centavos: TOTAL, pagamentos }
        : { status: "nao_registrado" },
    error: null,
  });
}

// 1. Kit de R$ 94,90 criado para pagamento na retirada, sem recebimento.
const pendente = avaliar();
ok(pendente.ok, "pedido pendente é válido sem pagamento");
ok(pendente.valorRecebidoCentavos === 0, "nenhum valor recebido");
ok(pendente.saldoRestanteCentavos === 9490, "saldo restante de R$ 94,90");
ok(pendente.exigeCaixa === false, "caixa não é exigido para criar pedido pendente");
ok(
  R.rotuloSituacaoPagamentoPdv({
    temItens: true,
    modo: "retirada",
    valorRecebidoCentavos: 0,
    totalCentavos: TOTAL,
  }) === "Aguardando pagamento",
  "rótulo Aguardando pagamento",
);

// 2. Nenhum evento financeiro e nenhuma sessão de caixa na chamada atômica.
{
  const c = clienteRpc(respostaRpc());
  const r = await V.registrarVendaPdvAtomica(c, entradaVenda(), {
    dependencias: DEPENDENCIAS,
  });
  ok(r.ok, "criação pendente aceita pelo adaptador");
  ok(c.chamadas.length === 1, "uma única RPC atômica");
  const args = c.chamadas[0].args;
  ok(args.p_pagamentos.length === 0, "p_pagamentos vazio: nenhum evento financeiro");
  ok(args.p_caixa_sessao_id === null, "caixa não movimentado");
  ok(args.p_dados.pagamento_imediato === false, "pedido nasce pendente");
  ok(args.p_dados.modo_recebimento === "retirada", "modo enviado ao banco");
  ok(args.p_dados.forma_pagamento === "dinheiro", "forma prevista preservada");
  ok(r.chaves.length === 0, "nenhuma chave de evento criada");
}

// 3. Pedido pendente segue elegível para aceite e encaminhamento da Central.
{
  const elegivel = A.elegivelAceiteLocal({
    id: ID,
    status: "recebido",
    aceito_em_atendente: null,
    pagamento_status: "pendente",
  });
  ok(elegivel.elegivel, "Central aceita pedido pendente normalmente");
}

// 4. Recebimento posterior na Central: dinheiro com troco e quitação.
{
  const posterior = avaliar({
    modo: "agora",
    pagamentos: [{ meio: "dinheiro", valor: "94.90", entregue: "100.00", confirmado: true }],
    caixaAberta: true,
  });
  ok(posterior.ok, "recebimento posterior válido");
  ok(posterior.pagamentosEfetivos[0].valorEntregueCentavos === 10000, "valor entregue registrado");
  ok(posterior.saldoRestanteCentavos === 0, "saldo quitado");
  const troco = posterior.pagamentosEfetivos[0].valorEntregueCentavos - posterior.pagamentosEfetivos[0].valorCentavos;
  ok(troco === 510, "troco de R$ 5,10 sem dupla dedução");
}

// 5. Pagamento parcial e múltiplas formas, com saldo remanescente.
{
  const parcial = avaliar({
    pagamentos: [
      { meio: "pix", valor: "40.00", confirmado: true },
      { meio: "credito", valor: "20.00", confirmado: true },
    ],
    formaPrevista: "dinheiro",
  });
  ok(parcial.ok, "parcial antecipado válido");
  ok(parcial.valorRecebidoCentavos === 6000, "R$ 60,00 já recebidos");
  ok(parcial.saldoRestanteCentavos === 3490, "R$ 34,90 restantes");
  const c = clienteRpc(
    respostaRpc("criado", [
      { status: "registrado" },
      { status: "registrado" },
    ]),
  );
  const r = await V.registrarVendaPdvAtomica(
    c,
    entradaVenda({
      pagamentos: [
        { meio: "pix", valorCentavos: 4000, confirmado: true },
        { meio: "credito", valorCentavos: 2000, confirmado: true },
      ],
    }),
    { dependencias: DEPENDENCIAS },
  );
  ok(r.ok && r.chaves.length === 2 && r.chaves[0] !== r.chaves[1], "duas chaves distintas");
}

// 6. Repetição da mesma chave não duplica evento financeiro.
{
  const eventos = new Set();
  const c = clienteRpc((fn, args) => {
    const chave = `pdv:${args.p_id}:1`;
    const repetido = eventos.has(chave);
    eventos.add(chave);
    return {
      data: {
        status: repetido ? "ja_criado" : "criado",
        pedido_id: ID,
        numero: "1017",
        total_centavos: TOTAL,
        pagamentos: [{ status: repetido ? "repetido" : "registrado" }],
      },
      error: null,
    };
  });
  const entrada = entradaVenda({
    pagamentos: [{ meio: "pix", valorCentavos: 4000, confirmado: true }],
  });
  const [a, b] = await Promise.all([
    V.registrarVendaPdvAtomica(c, entrada, { dependencias: DEPENDENCIAS }),
    V.registrarVendaPdvAtomica(c, entrada, { dependencias: DEPENDENCIAS }),
  ]);
  ok(a.ok && b.ok && eventos.size === 1, "idempotência preservada");
  ok(c.chamadas.length === 2, "sem retry automático");
}

// 7. Recebimento imediato e contrato atômico 0144 permanecem intactos.
{
  const imediato = avaliar({
    modo: "agora",
    pagamentos: [{ meio: "dinheiro", valor: "94.90", entregue: "100.00", confirmado: true }],
    caixaAberta: true,
  });
  ok(imediato.ok && imediato.exigeCaixa, "dinheiro imediato continua exigindo caixa");
  const c = clienteRpc(respostaRpc("criado", [{ status: "registrado" }]));
  const r = await V.registrarVendaPdvAtomica(
    c,
    entradaVenda({
      modoRecebimento: "agora",
      pagamentos: [{ meio: "dinheiro", valorCentavos: 9490, valorEntregueCentavos: 10000 }],
      caixaSessaoId: SESSAO,
    }),
    { dependencias: DEPENDENCIAS },
  );
  ok(r.ok, "venda imediata registrada");
  ok(c.chamadas[0].args.p_dados.modo_recebimento === "agora", "modo agora enviado");
  ok(c.chamadas[0].args.p_caixa_sessao_id === SESSAO, "sessão vinculada ao dinheiro");
}

// 8. Caixa fechado: bloqueia receber dinheiro, mas não criar pedido pendente.
{
  const semCaixa = avaliar({
    pagamentos: [{ meio: "dinheiro", valor: "94.90", entregue: "100.00", confirmado: true }],
    caixaAberta: false,
  });
  ok(!semCaixa.ok && semCaixa.motivo === "caixa_fechado", "dinheiro sem caixa bloqueado");
  const pendenteSemCaixa = avaliar({ caixaAberta: false });
  ok(pendenteSemCaixa.ok, "pedido pendente com caixa fechado permitido");
}

// 9. Proteções contra pagamento acima do total e ausência de confirmação.
{
  const acima = avaliar({
    pagamentos: [{ meio: "pix", valor: "100.00", confirmado: true }],
  });
  ok(!acima.ok && acima.motivo === "pagamento_acima_do_total", "valor acima do total recusado");
  const semConfirmacao = avaliar({
    pagamentos: [{ meio: "pix", valor: "40.00", confirmado: false }],
  });
  ok(!semConfirmacao.ok && semConfirmacao.motivo === "confirmacao_requerida", "sem confirmação recusado");
  const invalido = await V.registrarVendaPdvAtomica(
    clienteRpc(respostaRpc()),
    entradaVenda({ pagamentos: [{ meio: "pix", valorCentavos: 4000, confirmado: false }] }),
    { dependencias: DEPENDENCIAS },
  );
  ok(!invalido.ok && invalido.estado === "entrada_invalida", "adaptador fail-closed");
}

// 10. Rótulos financeiros e ausência de "Pagamento fechado" no aguardo.
{
  const aguardando = R.rotuloSituacaoPagamentoPdv({
    temItens: true,
    modo: "retirada",
    valorRecebidoCentavos: 6000,
    totalCentavos: TOTAL,
  });
  const confirmado = R.rotuloSituacaoPagamentoPdv({
    temItens: true,
    modo: "agora",
    valorRecebidoCentavos: TOTAL,
    totalCentavos: TOTAL,
  });
  ok(aguardando === "Aguardando pagamento", "saldo parcial exibe Aguardando pagamento");
  ok(confirmado === "Pagamento confirmado", "quitação exibe Pagamento confirmado");
  ok(!aguardando.includes("Pagamento fechado"), "rótulo antigo eliminado");
}

// 11. Transição de modo descarta só sugestão automática não confirmada.
{
  const automatico = { meio: "pix", valor: "94.90", confirmado: false, valorAutomatico: true };
  const intencional = { meio: "dinheiro", valor: "40.00", confirmado: false, valorAutomatico: false };
  const confirmado = { meio: "credito", valor: "20.00", confirmado: true, valorAutomatico: true };
  const entradas = [automatico, intencional, confirmado];
  assert.deepEqual(R.pagamentosAoAlternarModo(entradas, "retirada"), [intencional, confirmado]);
  assert.deepEqual(R.pagamentosAoAlternarModo(entradas, "agora"), entradas);
  assercoes += 2;
}

console.log(`pdv-pagamento-posterior: ${assercoes} asserções OK.`);
