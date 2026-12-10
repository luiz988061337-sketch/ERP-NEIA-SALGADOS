// Teste puro dos adaptadores de persistencia da E02.12.4.2.
// Nao grava nada: valida apenas a leitura das respostas das RPCs 0156-0160
// (tipagem, status e recusas) e o detector de RPC ausente.
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);

const {
  ehRpcAusente,
  lerApuradoCmv,
  lerConsumoInsumo,
  lerFabricacaoCusto,
  lerNecessidades,
  lerRecebimento,
  lerResultadoCmv,
  lerStatusCusto,
} = await import("@/lib/persistencia-e02-12-4.ts");

let falhas = 0;
function ok(cond, nome, detalhe = "") {
  console.log(`${cond ? "OK  " : "FAIL"} ${nome}${detalhe ? ` - ${detalhe}` : ""}`);
  if (!cond) falhas += 1;
}

// ===========================================================================
// 1. Detector de RPC ausente (compatibilidade com o banco publicado)
// ===========================================================================
ok(ehRpcAusente({ code: "PGRST202", message: "function public.x does not exist" }), "RPC ausente detectada por codigo");
ok(ehRpcAusente({ code: "42883", message: "function does not exist" }), "RPC ausente detectada por 42883");
ok(!ehRpcAusente({ code: "P0001", message: "sem_permissao_cmv" }), "erro de negocio nao e tratado como RPC ausente");
ok(!ehRpcAusente(null), "null nao e RPC ausente");

// ===========================================================================
// 2. Recebimento de compra com custo historico
// ===========================================================================
const rec = lerRecebimento({
  status: "recebido",
  lote_id: "11111111-1111-1111-1111-111111111111",
  quantidade_base: 1000,
  custo_unitario_base: 0.01,
  custo_status: "confirmado",
});
ok(rec.ok, "recebimento lido", JSON.stringify(rec));
ok(rec.ok && rec.valor.custoUnitarioBase === 0.01, "custo unitario base preservado");
ok(rec.ok && rec.valor.custoStatus === "confirmado", "status de custo preservado");
const recReplay = lerRecebimento({
  status: "ja_recebido",
  lote_id: "x",
  quantidade_base: 10,
  custo_unitario_base: 0.02,
  custo_status: "estimado",
});
ok(recReplay.ok && recReplay.valor.status === "ja_recebido", "replay de recebimento reconhecido");
const recSemLote = lerRecebimento({ status: "recebido" });
ok(!recSemLote.ok, "resposta de recebimento sem lote e recusada");

// ===========================================================================
// 3. Consumo FEFO: custo incompleto nunca vira zero confirmado
// ===========================================================================
const consumo = lerConsumoInsumo({
  status: "consumido_parcial",
  movimento_id: "m1",
  custo_total: 0,
  custo_status: "desconhecido",
  alocacoes: [{ lote_id: "l1", quantidade: 10, custo_unitario: null, custo: 0 }],
  lotes_sem_custo: ["l1"],
});
ok(consumo.ok, "consumo lido");
ok(consumo.ok && consumo.valor.custoIncompleto, "custo incompleto sinalizado");
ok(consumo.ok && consumo.valor.custoStatus === "desconhecido", "status desconhecido preservado");
const consumoOk = lerConsumoInsumo({
  status: "consumido",
  custo_total: 3,
  custo_status: "confirmado",
  alocacoes: [{ lote_id: "l1", quantidade: 300, custo_unitario: 0.01, custo: 3 }],
  lotes_sem_custo: [],
});
ok(consumoOk.ok && !consumoOk.valor.custoIncompleto, "consumo completo nao sinalizado como incompleto");
ok(consumoOk.ok && consumoOk.valor.custoTotal === 3, "custo total do consumo preservado");

// ===========================================================================
// 4. Necessidades de receita/ficha
// ===========================================================================
const nec = lerNecessidades([
  { insumo_id: "i1", quantidade_base: 27.5, status: "ok" },
  { insumo_id: "i2", quantidade_base: 10, status: "unidade_incompativel" },
]);
ok(nec.ok && nec.valor.necessidades.length === 2, "necessidades lidas");
ok(nec.ok && nec.valor.parcial, "necessidade parcial sinalizada");
ok(!lerNecessidades([{ quantidade_base: 1, status: "ok" }]).ok, "necessidade sem insumo e recusada");

// ===========================================================================
// 5. Fabricacao com custo
// ===========================================================================
const fab = lerFabricacaoCusto({
  lotes: [{ lote_id: "l1", sabor: "coxinha", quantidade: 10 }],
  custos: [
    {
      lote_id: "l1",
      status: "confirmado",
      custo_insumos: 10,
      custo_operacional: 2,
      custo_total: 12,
      custo_unitario: 1.2,
    },
  ],
});
ok(fab.ok, "fabricacao lida");
ok(fab.ok && fab.valor.custos[0].custoUnitario === 1.2, "custo unitario da fabricacao preservado");
ok(fab.ok && fab.valor.custos[0].custoTotal === 12, "custo total da fabricacao preservado");
ok(!lerFabricacaoCusto({ lotes: [], custos: [] }).ok, "fabricacao sem lotes e recusada");

// ===========================================================================
// 6. CMV e apurado
// ===========================================================================
const cmv = lerResultadoCmv({
  status: "cmv_reconhecido",
  evento_id: "e1",
  custo: 8,
  cmv_status: "confirmado",
});
ok(cmv.ok && cmv.valor.custo === 8, "CMV lido");
ok(cmv.ok && cmv.valor.custoStatus === "confirmado", "status do CMV lido");
const cmvNaoEfetivado = lerResultadoCmv({ status: "venda_nao_efetivada" });
ok(cmvNaoEfetivado.ok && cmvNaoEfetivado.valor.custo === null, "venda nao efetivada e resposta valida sem custo");
const apurado = lerApuradoCmv({
  cmv: 8,
  cmv_parcial: 8,
  perdas: 0,
  receita: 32,
  status: "confirmado",
  cmv_status: "confirmado",
  pedidos: 1,
  excluidos_teste: ["p9"],
});
ok(apurado.ok && apurado.valor.cmv === 8, "apurado de CMV lido");
ok(apurado.ok && apurado.valor.pedidosTesteExcluidos.length === 1, "pedidos de teste excluidos lidos");
const apuradoParcial = lerApuradoCmv({
  cmv: null,
  cmv_parcial: 5,
  perdas: 1,
  receita: 20,
  status: "parcial",
  cmv_status: "parcial",
  pedidos: 2,
  excluidos_teste: [],
});
ok(apuradoParcial.ok && apuradoParcial.valor.cmv === null, "CMV nao confirmado permanece nulo (nunca zero) ");
ok(apuradoParcial.ok && apuradoParcial.valor.cmvParcial === 5, "CMV parcial preservado para aviso");
ok(apuradoParcial.ok && apuradoParcial.valor.status === "parcial", "status parcial do apurado preservado");
ok(lerStatusCusto("confirmado") === "confirmado", "status de custo conhecido");
ok(lerStatusCusto("qualquer_coisa") === "desconhecido", "status de custo desconhecido cai para desconhecido");

if (falhas) {
  console.error(`\n${falhas} verificacao(oes) falharam.`);
  process.exit(1);
}
console.log("\nAdaptadores de persistencia E02.12.4.2: todas as regras passando.");
