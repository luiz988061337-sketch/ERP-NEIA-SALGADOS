// Integração LOCAL do bundle de corte 0144 ao call site do PDV.
// Processo isolado: a flag é ligada ANTES do import dos módulos. Sem banco,
// sem rede e sem escrita remota — o cliente RPC é simulado em memória.
import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

import { prepararEnv } from "./env-teste.mjs";

register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);
prepararEnv({ VITE_FF_PDV_CONTRATO_0144: "on" });

const CORTE = await import("@/lib/corte.ts");
const PDV = await import("@/lib/pdv-venda-atomica.ts");

const ID = "11111111-1111-4111-8111-111111111111";
const PRODUTO = "22222222-2222-4222-8222-222222222222";
const SESSAO = "33333333-3333-4333-8333-333333333333";
const TODAS = [
  "migration_0142",
  "migration_0143",
  "migration_0144",
  "fallback_legado_removido",
];

let assercoes = 0;
function ok(condicao, mensagem) {
  assert.ok(condicao, mensagem);
  assercoes += 1;
}

function entrada(overrides = {}) {
  return {
    pedidoId: ID,
    dados: {
      cliente_nome: "Balcão",
      telefone: "",
      tipo_entrega: "retirada",
      forma_pagamento: "dinheiro",
      total: 150,
    },
    itens: [{ produtoId: PRODUTO, quantidade: 1, nome: "Item", preco: 150 }],
    pagamentos: [{ meio: "dinheiro", valorCentavos: 10000, valorEntregueCentavos: 12000 }],
    caixaSessaoId: SESSAO,
    ...overrides,
  };
}

function cliente(respostas = {}) {
  const chamadas = [];
  return {
    chamadas,
    async rpc(fn, args) {
      chamadas.push({ fn, args });
      if (respostas[fn]) return respostas[fn](args, chamadas.length);
      return {
        data: {
          status: "registrado",
          evento_id: "evt-1",
          valor_centavos: 100,
        },
        error: null,
      };
    },
  };
}

// 1. Attestation do bundle de corte — nunca a padrão otimista.
ok(CORTE.BUILD_PDV_CONTRATO_0144 === true, "bundle de corte 0144 ligado");
ok(
  TODAS.every((chave) => PDV.DEPENDENCIAS_PDV_0144_PADRAO[chave] === false),
  "attestation padrão continua toda false (fail-closed)",
);
ok(
  TODAS.every((chave) => PDV.DEPENDENCIAS_PDV_0144_CORTE[chave] === true),
  "attestation de corte declara as quatro dependências",
);
ok(
  TODAS.every((chave) => PDV.ATTESTACAO_PDV_0144[chave] === true),
  "attestation efetiva usa a de corte apenas com a flag ligada",
);
{
  const g = PDV.avaliarGatePdv0144(true, PDV.ATTESTACAO_PDV_0144);
  ok(g.ok && g.estado === "habilitado", "gate HABILITADO com attestation de corte", JSON.stringify(g));
}

// 2. Pedido pendente + dinheiro com troco + pagamento dividido.
{
  const c = cliente({
    registrar_venda_pdv_atomica: () => ({
      data: {
        status: "criado",
        pedido_id: ID,
        numero: "2147000304",
        total_centavos: 15000,
        pagamentos: [
          { meio: "dinheiro", valor_centavos: 10000, troco_centavos: 2000, status: "registrado" },
          { meio: "pix", valor_centavos: 5000, troco_centavos: 0, status: "registrado" },
        ],
      },
      error: null,
    }),
  });
  const r = await PDV.registrarVendaPdvAtomica(
    c,
    entrada({
      pagamentos: [
        { meio: "dinheiro", valorCentavos: 10000, valorEntregueCentavos: 12000 },
        { meio: "pix", valorCentavos: 5000, confirmado: true },
      ],
    }),
    { dependencias: PDV.ATTESTACAO_PDV_0144 },
  );
  ok(r.ok && r.estado === "registrado", "venda dividida registrada");
  ok(r.totalCentavos === 15000, "total canônico preservado");
  ok(c.chamadas.length === 1 && c.chamadas[0].fn === "registrar_venda_pdv_atomica", "uma RPC atômica");
  const args = c.chamadas[0].args;
  ok(args.p_dados.pagamento_imediato === false, "pedido nasce PENDENTE");
  ok(args.p_caixa_sessao_id === SESSAO, "sessão de caixa vinculada ao dinheiro");
  ok(args.p_pagamentos[0].valor_entregue_centavos === 12000, "valor entregue preservado");
  ok(args.p_pagamentos[1].confirmado === true, "Pix exige confirmação efetiva");
  ok(r.chaves.length === 2 && r.chaves[0] !== r.chaves[1], "chaves derivadas por linha");
  ok(
    r.pagamentos[0].troco_centavos === 2000 && r.pagamentos[1].troco_centavos === 0,
    "troco separado por linha",
  );
}

// 3. Concorrência e idempotência: mesma chave, um pedido, um evento lógico.
{
  const IDs = new Set();
  let criado = 0;
  const c = cliente({
    registrar_venda_pdv_atomica: (args) => {
      const chave = `pdv:${args.p_id}:1`;
      const repetido = IDs.has(chave);
      IDs.add(chave);
      if (!repetido) criado += 1;
      return {
        data: {
          status: repetido ? "ja_criado" : "criado",
          pedido_id: ID,
          numero: "2147000305",
          total_centavos: 10000,
          pagamentos: [{ status: repetido ? "repetido" : "registrado", chave_idempotencia: chave }],
        },
        error: null,
      };
    },
  });
  const entradaUnica = entrada();
  const [a, b] = await Promise.all([
    PDV.registrarVendaPdvAtomica(c, entradaUnica, { dependencias: PDV.ATTESTACAO_PDV_0144 }),
    PDV.registrarVendaPdvAtomica(c, entradaUnica, { dependencias: PDV.ATTESTACAO_PDV_0144 }),
  ]);
  ok(a.ok && b.ok, "duas chamadas simultâneas terminam em sucesso");
  ok(criado === 1 && IDs.size === 1, "idempotência: um pedido, uma chave lógica");
  ok(c.chamadas.length === 2, "sem retry automático além das duas chamadas do operador");
  ok(a.pedidoId === b.pedidoId && a.chaves.join() === b.chaves.join(), "mesma resposta e mesmas chaves");
}

// 4. Permissão recusada pelo banco é propagada, sem novo pedido.
{
  const c = cliente({
    registrar_venda_pdv_atomica: () => ({ data: { status: "nao_autorizado" }, error: null }),
  });
  const r = await PDV.registrarVendaPdvAtomica(c, entrada(), {
    dependencias: PDV.ATTESTACAO_PDV_0144,
  });
  ok(!r.ok && r.estado === "negocio" && r.status === "nao_autorizado", "nao_autorizado propagado");
  ok(c.chamadas.length === 1, "recusa não gera nova tentativa");
}

// 5. Resposta inconclusiva: consulta por chave, nunca reenvio nem nova cobrança.
{
  const c = cliente({
    registrar_venda_pdv_atomica: () => ({ data: null, error: { message: "Failed to fetch" } }),
    verificar_recebimento_por_chave: () => ({
      data: {
        status: "registrado",
        evento_id: "evt-pdv-1",
        valor_centavos: 10000,
        origem: "pdv",
        caixa_sessao_id: SESSAO,
        troco_centavos: 2000,
      },
      error: null,
    }),
  });
  const falha = await PDV.registrarVendaPdvAtomica(c, entrada(), {
    dependencias: PDV.ATTESTACAO_PDV_0144,
  });
  ok(!falha.ok && falha.estado === "erro_tecnico" && falha.motivo === "erro_rede", "falha classificada");
  ok(c.chamadas.length === 1, "nenhum retry automático");
  const situacoes = await PDV.verificarRecuperacaoPdv(c, falha.chaves);
  ok(situacoes.length === 1 && situacoes[0].registrado === true, "recuperação confirmou o evento");
  ok(situacoes[0].eventoId === "evt-pdv-1", "evento identificado pela chave");
  ok(c.chamadas.at(-1).fn === "verificar_recebimento_por_chave", "consulta pela chave idempotente");
}

{
  const c = cliente({
    registrar_venda_pdv_atomica: () => ({ data: { status: "kit_indisponivel" }, error: null }),
  });
  const dados = entrada();
  dados.itens = [{ kitChave: "kit-da-casa", quantidade: 2 }];
  const r = await PDV.registrarVendaPdvAtomica(c, dados, {
    dependencias: PDV.ATTESTACAO_PDV_0144,
  });
  ok(!r.ok && r.status === "kit_indisponivel", "recusa canônica do kit preservada");
  ok(c.chamadas[0].args.p_itens[0].kit_chave === "kit-da-casa", "somente a chave identifica o kit");
  ok(c.chamadas[0].args.p_itens[0].produto_id === undefined, "kit não ganha produto de estoque independente");
}

console.log(`pdv-0144-integracao: ${assercoes} asserções OK.`);
