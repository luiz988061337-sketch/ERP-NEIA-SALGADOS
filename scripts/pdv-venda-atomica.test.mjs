// Teste funcional LOCAL do adaptador da venda atômica do PDV (0142/0143/0144).
// Sem banco, sem rede, sem escrita remota: um cliente RPC é simulado em memória.
import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

import { prepararEnvPadrao } from "./env-teste.mjs";

register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);
prepararEnvPadrao();

const PDV = await import("@/lib/pdv-venda-atomica.ts");
const CORTE = await import("@/lib/corte.ts");

const ID = "11111111-1111-4111-8111-111111111111";
const PRODUTO = "22222222-2222-4222-8222-222222222222";
const DEPS_OK = {
  migration_0142: true,
  migration_0143: true,
  migration_0144: true,
  fallback_legado_removido: true,
};

function cliente(respostas = {}) {
  const chamadas = [];
  return {
    chamadas,
    async rpc(fn, args) {
      chamadas.push({ fn, args });
      if (respostas[fn]) return respostas[fn](args);
      return { data: { status: "registrado", evento_id: "evt-1", valor_centavos: 100 }, error: null };
    },
  };
}

function entrada(overrides = {}) {
  return {
    pedidoId: ID,
    dados: { cliente_nome: "Balcão", tipo_entrega: "retirada", total: 100 },
    itens: [{ produtoId: PRODUTO, quantidade: 1, nome: "Item", preco: 100 }],
    pagamentos: [{ meio: "dinheiro", valorCentavos: 10000, valorEntregueCentavos: 10500 }],
    ...overrides,
  };
}

let assercoes = 0;
function ok(condicao, mensagem) {
  assert.ok(condicao, mensagem);
  assercoes += 1;
}

// 1. Padrão seguro: flag desligada no build comum.
ok(CORTE.BUILD_PDV_CONTRATO_0144 === false, "flag VITE_FF_PDV_CONTRATO_0144 desligada por padrão");
{
  const gate = PDV.avaliarGatePdv0144(false, DEPS_OK);
  ok(!gate.ok && gate.estado === "desativado", "gate desativado com flag off");
}
{
  const c = cliente();
  const r = await PDV.registrarVendaPdvAtomica(c, entrada());
  ok(!r.ok && r.estado === "desativado", "sem flag não chama a RPC");
  ok(c.chamadas.length === 0, "nenhuma RPC emitida com flag off");
}

// 2. Flag ligada sem dependências: fail-closed, continua "preparado".
{
  const gate = PDV.avaliarGatePdv0144(true);
  ok(!gate.ok && gate.estado === "preparado", "gate preparado faltam dependências");
  ok(gate.faltando.length === 4, "quatro dependências faltando");
  const c = cliente();
  const r = await PDV.registrarVendaPdvAtomica(c, entrada(), { flagAtiva: true });
  ok(!r.ok && r.estado === "preparado", "sem migrations não registra venda");
  ok(c.chamadas.length === 0, "nenhuma RPC emitida no estado preparado");
}

// 3. Gate habilitado: mapeamento fiel dos 5 argumentos da RPC.
{
  const c = cliente({
    registrar_venda_pdv_atomica: () => ({
      data: {
        status: "criado",
        pedido_id: ID,
        numero: "2147000303",
        total_centavos: 10000,
        pagamentos: [{ status: "registrado", troco_centavos: 500 }],
      },
      error: null,
    }),
  });
  const r = await PDV.registrarVendaPdvAtomica(c, entrada({ caixaSessaoId: "33333333-3333-4333-8333-333333333333" }), {
    flagAtiva: true,
    dependencias: DEPS_OK,
  });
  ok(r.ok && r.estado === "registrado", "venda registrada com dependências completas");
  ok(r.numero === "2147000303" && r.totalCentavos === 10000, "resposta canonica interpretada");
  ok(c.chamadas.length === 1 && c.chamadas[0].fn === "registrar_venda_pdv_atomica", "uma única RPC");
  const args = c.chamadas[0].args;
  ok(Object.keys(args).sort().join(",") === "p_caixa_sessao_id,p_dados,p_id,p_itens,p_pagamentos", "cinco argumentos da RPC");
  ok(args.p_dados.pagamento_imediato === false, "pedido nasce pendente");
  ok(Array.isArray(args.p_itens) && args.p_itens[0].produto_id === PRODUTO, "itens mapeados para produto_id");
  ok(args.p_pagamentos[0].valor_entregue_centavos === 10500, "valor entregue preservado");
  ok(r.chaves.join(",") === `pdv:${ID}:1`, "chave de idempotência derivada do pedido");
}

// 4. Pix exige confirmação efetiva; cartão também.
for (const meio of ["pix", "credito", "debito"]) {
  const c = cliente();
  const r = await PDV.registrarVendaPdvAtomica(
    c,
    entrada({ pagamentos: [{ meio, valorCentavos: 10000, confirmado: false }] }),
    { flagAtiva: true, dependencias: DEPS_OK },
  );
  ok(!r.ok && r.motivo === "confirmacao_efetiva_requerida", `${meio} sem confirmação recusado`);
  ok(c.chamadas.length === 0, `${meio} sem confirmação não chama RPC`);
}

// 5. Dinheiro sem valor entregue suficiente é recusado localmente.
{
  const c = cliente();
  const r = await PDV.registrarVendaPdvAtomica(
    c,
    entrada({ pagamentos: [{ meio: "dinheiro", valorCentavos: 10000, valorEntregueCentavos: 9000 }] }),
    { flagAtiva: true, dependencias: DEPS_OK },
  );
  ok(!r.ok && r.estado === "entrada_invalida", "troco negativo recusado");
}

// 6. Respostas de negócio não são tratadas como sucesso.
{
  const c = cliente({
    registrar_venda_pdv_atomica: () => ({
      data: { status: "caixa_fechado", detalhe: "caixa_sessoes" },
      error: null,
    }),
  });
  const r = await PDV.registrarVendaPdvAtomica(c, entrada(), {
    flagAtiva: true,
    dependencias: DEPS_OK,
  });
  ok(!r.ok && r.estado === "negocio" && r.status === "caixa_fechado", "caixa fechado propagado");
}

// 7. Erro técnico classifica e devolve chaves para recuperação, sem retry.
{
  const c = cliente({
    registrar_venda_pdv_atomica: () => ({ data: null, error: { message: "Failed to fetch" } }),
  });
  const r = await PDV.registrarVendaPdvAtomica(c, entrada(), {
    flagAtiva: true,
    dependencias: DEPS_OK,
  });
  ok(!r.ok && r.estado === "erro_tecnico" && r.motivo === "erro_rede", "erro de rede classificado");
  ok(r.chaves?.length === 1, "chaves devolvidas para consulta posterior");
  ok(c.chamadas.length === 1, "sem retry automático");

  const situacoes = await PDV.verificarRecuperacaoPdv(c, r.chaves);
  ok(situacoes.length === 1 && situacoes[0].registrado === true, "recuperação encontra evento");
  ok(situacoes[0].eventoId === "evt-1", "evento ID exposto na recuperação");
  ok(c.chamadas.at(-1).fn === "verificar_recebimento_por_chave", "consulta pela chave idempotente");
}

console.log(`pdv-venda-atomica: ${assercoes} asserções OK.`);
