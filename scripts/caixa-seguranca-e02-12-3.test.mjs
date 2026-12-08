/**
 * E02.12.3 item 2 — segurança das operações de caixa e contrato 0144.
 *
 * Cobre, sem banco e sem rede:
 *   - abertura/fechamento de caixa (sessão única e claim atômico);
 *   - cálculo de falta/sobra e justificativa obrigatória;
 *   - permissões e idempotência de suprimento/sangria
 *     (`registrar_movimento_caixa`, 0106, exige admin/financeiro);
 *   - confirmação efetiva dos recebimentos (`avaliarRecebimentoPdv`);
 *   - pagamentos divididos, parciais e adiantamentos (modo retirada);
 *   - estorno/cancelamento auditável de contas pagas;
 *   - gate e recuperação do contrato 0144 (flag compile-time);
 *   - divergência documentada publicação × Preview, sem alterar a flag;
 *   - arquivos 0144/0145 intocados desde a base `1338951`.
 *
 * Execução: node --experimental-transform-types scripts/caixa-seguranca-e02-12-3.test.mjs
 */
import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";

import { prepararEnvPadrao } from "./env-teste.mjs";

register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);
prepararEnvPadrao();

const PDV = await import("@/lib/pdv-venda-atomica.ts");
const CORTE = await import("@/lib/corte.ts");
const REC = await import("@/lib/pdv-recebimento.ts");
const PAG = await import("@/lib/financeiro-pagamentos.ts");
const { diferencaCaixa } = await import("@/lib/financeiro.ts");

const ler = (rel) => readFileSync(path.resolve(rel), "utf8");
const semAlteracao = (rel) => {
  try {
    execSync(`git diff --quiet 1338951 -- "${rel}"`, { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
};

const ID = "11111111-1111-4111-8111-111111111111";
const PRODUTO = "22222222-2222-4222-8222-222222222222";
const DEPS_OK = {
  migration_0142: true,
  migration_0143: true,
  migration_0144: true,
  fallback_legado_removido: true,
};

// ---------------------------------------------------------------------------
// Contrato estático: abertura/fechamento, permissões e flag 0144
// ---------------------------------------------------------------------------

test("abertura de caixa: sessão única protegida no banco e mensagem específica", () => {
  const migracao = ler("drizzle/migrations/0072_financeiro_caixa_contas.sql");
  assert.match(migracao, /CREATE UNIQUE INDEX IF NOT EXISTS caixa_sessao_aberta_unica/);
  assert.match(migracao, /caixa_sessao_aberta_unica[\s\S]{0,80}WHERE status = 'aberta'/);

  const rota = ler("src/routes/financeiro.tsx");
  assert.match(rota, /error\.code === "23505"/, "violação de sessão única é tratada");
  assert.match(rota, /Já existe uma sessão de caixa aberta\. Feche a atual antes de abrir outra\./);
});

test("fechamento de caixa: claim atômico impede fechamento duplo silencioso", () => {
  const rota = ler("src/routes/financeiro.tsx");
  assert.match(rota, /\.eq\("status", "aberta"\)\s*\.select\("id"\)/,
    "update condicionado devolve a linha reivindicada");
  assert.match(rota, /if \(!claim \|\| claim\.length === 0\)/,
    "zero linhas = sessão já fechada por outro turno");
  assert.match(rota, /a sessão já foi fechada por outro turno/);
  assert.match(rota, /disabled=\{!fechamentoDisponivel\}/,
    "botão de fechar bloqueado quando a apuração não está confiável");
});

test("conferência: falta/sobra e justificativa obrigatória", () => {
  assert.equal(diferencaCaixa(314.7, 314.7), 0);
  assert.ok(Math.abs(diferencaCaixa(300, 314.7) - -14.7) < 1e-9, "falta é negativa");
  assert.ok(Math.abs(diferencaCaixa(320, 314.7) - 5.3) < 1e-9, "sobra é positiva");

  const rota = ler("src/routes/financeiro.tsx");
  assert.match(rota, /if \(dif !== 0 && !justificativa\)/);
  assert.match(rota, /Informe a justificativa da falta ou sobra antes de fechar\./);
  assert.match(rota, /\[Fechamento /, "nota de fechamento datada");
  assert.match(rota, /dif < 0 \? "Falta" : "Sobra"/, "distingue falta de sobra");
  assert.match(rota, /de \$\{brl\(Math\.abs\(dif\)\)\}: \$\{justificativa\}/,
    "justificativa anexada à observação sem apagar a nota de abertura");
});

test("suprimento/sangria: confirmação explícita, permissão e idempotência no banco", () => {
  const rota = ler("src/routes/financeiro.tsx");
  assert.match(rota, /function confirmarMovimentoCaixa\(kind: "sangria" \| "suprimento", valor: number\)/);
  assert.match(rota, /window\.confirm\(mensagem\)/, "exige confirmação antes de movimentar dinheiro");
  assert.match(rota, /rpc\("registrar_movimento_caixa"[\s\S]{0,200}p_chave_idempotencia: chaveOperacao\(identidade\)/);

  const migracao = ler("drizzle/migrations/0106_financeiro_operacoes_atomicas.sql");
  const inicio = migracao.indexOf("CREATE OR REPLACE FUNCTION public.registrar_movimento_caixa(");
  assert.ok(inicio >= 0, "RPC registrar_movimento_caixa presente");
  const corpo = migracao.slice(inicio, migracao.indexOf("$$;", inicio));
  assert.match(corpo, /has_role\(auth\.uid\(\), 'admin'\) OR public\.has_role\(auth\.uid\(\), 'financeiro'\)/,
    "somente admin/financeiro registra movimento");
  assert.match(corpo, /pg_advisory_xact_lock\(hashtextextended\(p_chave_idempotencia, 0\)\)/);
  assert.match(corpo, /'repetido', 'conta_id'/);
  assert.match(corpo, /'chave_idempotencia_conflitante'/);
  assert.match(corpo, /'dados_invalidos'/);
});

test("contrato 0144: flag literal compile-time, gate e barreira de publicação", () => {
  const corte = ler("src/lib/corte.ts");
  assert.match(corte, /import\.meta\.env\.VITE_FF_PDV_CONTRATO_0144 === "on"/,
    "acesso literal permite constant-folding");
  assert.doesNotMatch(corte, /import\.meta\.env\[/, "sem indexação dinâmica do env");

  const barreira = ler("scripts/verificar-flags-publicacao.mjs");
  assert.match(barreira, /VITE_FF_PDV_CONTRATO_0144 não pode estar ligada na publicação\./);

  assert.equal(CORTE.BUILD_PDV_CONTRATO_0144, false, "build comum desliga a 0144");
  assert.deepEqual(PDV.avaliarGatePdv0144(false, DEPS_OK),
    { ok: false, estado: "desativado", faltando: [] });
  const preparado = PDV.avaliarGatePdv0144(true, {
    migration_0142: false, migration_0143: false, migration_0144: false, fallback_legado_removido: false,
  });
  assert.equal(preparado.estado, "preparado");
  assert.equal(preparado.faltando.length, 4);
  assert.deepEqual(PDV.avaliarGatePdv0144(true, DEPS_OK),
    { ok: true, estado: "habilitado", faltando: [] });
});

test("0144/0145 preservados desde a base e divergência de flag apenas documentada", () => {
  assert.ok(semAlteracao("drizzle/migrations/0144_pdv_atomico_contrato_0142.sql"), "0144 intocada");
  assert.ok(semAlteracao("drizzle/migrations/0145_pdv_pagamento_posterior.sql"), "0145 intocada");
  assert.match(ler("drizzle/migrations/0155_e02_10_7_autoridade_comercial.sql"),
    /811ecf6606108cbea0c7c42e5da36fff/, "0155 mantém o guard do hash da RPC 0145");

  // Publicação homolog gerada com a flag off (corte aprovado); Preview segue on.
  assert.match(ler("docs/projeto-diretor/consolidacao-visual-funcional-v01/relatorio-e02-publicacao.md"),
    /VITE_FF_PDV_CONTRATO_0144=off/);
  if (existsSync(".vercel/.env.preview.local")) {
    assert.match(ler(".vercel/.env.preview.local"), /VITE_FF_PDV_CONTRATO_0144="on"/,
      "Preview mantém a flag on; divergência documentada, não alterada");
  }
});

// ---------------------------------------------------------------------------
// Comportamento puro: recebimentos, parciais e recuperação 0144
// ---------------------------------------------------------------------------

function cliente(respostas = {}) {
  const chamadas = [];
  return {
    chamadas,
    async rpc(fn, args) {
      chamadas.push({ fn, args });
      if (respostas[fn]) return respostas[fn](args);
      return {
        data: { status: "criado", pedido_id: ID, numero: "1", total_centavos: 100, pagamentos: [] },
        error: null,
      };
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

test("venda 0144: gate off não chama RPC e validações bloqueiam entrada incompleta", async () => {
  const c = cliente();
  const desativado = await PDV.registrarVendaPdvAtomica(c, entrada(), { flagAtiva: false });
  assert.equal(desativado.ok, false);
  assert.equal(desativado.estado, "desativado");
  assert.equal(c.chamadas.length, 0, "sem flag não há chamada atômica");

  const semItens = await PDV.registrarVendaPdvAtomica(cliente(), entrada({ itens: [] }),
    { flagAtiva: true, dependencias: DEPS_OK });
  assert.equal(semItens.estado, "entrada_invalida");

  const naoConfirmado = await PDV.registrarVendaPdvAtomica(cliente(), entrada({
    pagamentos: [{ meio: "pix", valorCentavos: 10000, confirmado: false }],
  }), { flagAtiva: true, dependencias: DEPS_OK });
  assert.equal(naoConfirmado.estado, "entrada_invalida");
  assert.equal(naoConfirmado.motivo, "confirmacao_efetiva_requerida");

  const entregueMenor = await PDV.registrarVendaPdvAtomica(cliente(), entrada({
    pagamentos: [{ meio: "dinheiro", valorCentavos: 10000, valorEntregueCentavos: 9000 }],
  }), { flagAtiva: true, dependencias: DEPS_OK });
  assert.equal(entregueMenor.estado, "entrada_invalida");
});

test("venda 0144: sucesso, idempotência do servidor e erro técnico preservam chaves", async () => {
  const c = cliente();
  const ok = await PDV.registrarVendaPdvAtomica(c, entrada(), { flagAtiva: true, dependencias: DEPS_OK });
  assert.equal(ok.ok, true);
  assert.equal(ok.estado, "registrado");
  assert.deepEqual(ok.chaves, [`pdv:${ID}:1`]);
  assert.equal(c.chamadas.length, 1);
  assert.equal(c.chamadas[0].fn, "registrar_venda_pdv_atomica");
  assert.equal(c.chamadas[0].args.p_pagamentos[0].valor_entregue_centavos, 10500);
  assert.equal(c.chamadas[0].args.p_caixa_sessao_id, null);

  const rep = cliente({
    registrar_venda_pdv_atomica: () => ({
      data: { status: "ja_criado", pedido_id: ID, numero: "1", total_centavos: 100, pagamentos: [] },
      error: null,
    }),
  });
  assert.equal((await PDV.registrarVendaPdvAtomica(rep, entrada(), { flagAtiva: true, dependencias: DEPS_OK })).ok, true,
    "repetição idempotente do servidor é sucesso");

  const negocio = cliente({
    registrar_venda_pdv_atomica: () => ({ data: { status: "ja_criado_legado" }, error: null }),
  });
  const recusada = await PDV.registrarVendaPdvAtomica(negocio, entrada(), { flagAtiva: true, dependencias: DEPS_OK });
  assert.equal(recusada.estado, "negocio");
  assert.equal(recusada.status, "ja_criado_legado");

  // supabase-js entrega falhas de rede como `{ error }`, não como exceção.
  const rede = {
    async rpc() { return { data: null, error: { message: "Failed to fetch" } }; },
  };
  const erro = await PDV.registrarVendaPdvAtomica(rede, entrada(), { flagAtiva: true, dependencias: DEPS_OK });
  assert.equal(erro.estado, "erro_tecnico");
  assert.equal(erro.motivo, "erro_rede");
  assert.deepEqual(erro.chaves, [`pdv:${ID}:1`], "chaves ficam disponíveis para recuperação");
});

test("recuperação consulta chaves e nunca cria nova cobrança", async () => {
  const c = cliente({
    verificar_recebimento_por_chave: ({ p_chave_idempotencia }) => p_chave_idempotencia === "k1"
      ? { data: { status: "registrado", evento_id: "evt-1", valor_centavos: 1000 }, error: null }
      : { data: { status: "pendente" }, error: null },
  });
  const resultado = await PDV.verificarRecuperacaoPdv(c, ["k1", "k2"]);
  assert.deepEqual(resultado[0], { chave: "k1", registrado: true, eventoId: "evt-1", valorCentavos: 1000 });
  assert.deepEqual(resultado[1], { chave: "k2", registrado: false, status: "pendente" });
  assert.ok(c.chamadas.every((chamada) => chamada.fn === "verificar_recebimento_por_chave"),
    "recuperação só consulta; nunca chama registrar");

  const indisponivel = cliente({
    verificar_recebimento_por_chave: () => ({ data: null, error: { message: "offline" } }),
  });
  const [falha] = await PDV.verificarRecuperacaoPdv(indisponivel, ["k3"]);
  assert.equal(falha.registrado, false);
  assert.equal(falha.status, "consulta_indisponivel");
});

test("recebimento: confirmação efetiva, troco, dividido, acima do total e caixa fechado", () => {
  const base = { modo: "agora", totalCentavos: 10000, formaPrevista: "dinheiro", caixaAberta: true };

  assert.equal(REC.avaliarRecebimentoPdv({
    ...base, pagamentos: [{ meio: "dinheiro", valor: "100", entregue: "100", confirmado: false }],
  }).motivo, "confirmacao_requerida");

  assert.equal(REC.avaliarRecebimentoPdv({
    ...base, pagamentos: [{ meio: "dinheiro", valor: "100", entregue: "90", confirmado: true }],
  }).motivo, "valor_entregue_invalido");

  const parcial = REC.avaliarRecebimentoPdv({
    ...base, pagamentos: [{ meio: "dinheiro", valor: "60", entregue: "60", confirmado: true }],
  });
  assert.equal(parcial.motivo, "pagamento_requerido");
  assert.equal(parcial.saldoRestanteCentavos, 4000);

  const dividido = REC.avaliarRecebimentoPdv({
    ...base,
    pagamentos: [
      { meio: "dinheiro", valor: "30", entregue: "30", confirmado: true },
      { meio: "pix", valor: "70", confirmado: true },
    ],
  });
  assert.equal(dividido.ok, true);
  assert.equal(dividido.pagamentosEfetivos.length, 2);
  assert.equal(dividido.valorRecebidoCentavos, 10000);

  assert.equal(REC.avaliarRecebimentoPdv({
    ...base, pagamentos: [{ meio: "dinheiro", valor: "110", entregue: "110", confirmado: true }],
  }).motivo, "pagamento_acima_do_total");

  assert.equal(REC.avaliarRecebimentoPdv({
    ...base, caixaAberta: false,
    pagamentos: [{ meio: "dinheiro", valor: "100", entregue: "100", confirmado: true }],
  }).motivo, "caixa_fechado");

  // Flag 0144 off (publicação): comportamento legado sem checkbox, sem entregue.
  const legado = REC.avaliarRecebimentoPdv({
    ...base, exigirConfirmacao: false, pagamentos: [{ meio: "dinheiro", valor: "100" }],
  });
  assert.equal(legado.ok, true);
  assert.equal(legado.pagamentosEfetivos[0].valorEntregueCentavos, 10000);
});

test("retirada: adiantamento parcial, quitação e ausência de saldo", () => {
  const base = { modo: "retirada", totalCentavos: 10000, formaPrevista: "dinheiro", caixaAberta: true };

  const adiantamento = REC.avaliarRecebimentoPdv({
    ...base, pagamentos: [{ meio: "dinheiro", valor: "30", entregue: "30", confirmado: true }],
  });
  assert.equal(adiantamento.ok, true);
  assert.equal(adiantamento.saldoRestanteCentavos, 7000);
  assert.equal(adiantamento.valorRecebidoCentavos, 3000);

  assert.equal(REC.avaliarRecebimentoPdv({
    ...base, pagamentos: [{ meio: "dinheiro", valor: "100", entregue: "100", confirmado: true }],
  }).motivo, "sem_saldo_na_retirada");

  assert.equal(REC.avaliarRecebimentoPdv({
    ...base, formaPrevista: "", pagamentos: [],
  }).motivo, "forma_prevista_invalida");

  const linhas = [
    { id: "a", confirmado: true, valorAutomatico: true },
    { id: "b", confirmado: false, valorAutomatico: true },
    { id: "c", confirmado: false, valorAutomatico: false },
  ];
  assert.deepEqual(REC.pagamentosAoAlternarModo(linhas, "retirada").map((l) => l.id), ["a", "c"],
    "automáticos não confirmados não viram adiantamento");
  assert.equal(REC.pagamentosAoAlternarModo(linhas, "agora").length, 3, "voltar para agora não descarta valores");

  assert.equal(REC.trocoRecebimentoPdv("30", "50"), 2000);
  assert.equal(REC.trocoRecebimentoPdv("50", "30"), 0);
});

test("contas: pagamento parcial idempotente, estorno auditável e cancelamento protegido", () => {
  const conta = (original, extras = {}) => ({
    valorOriginalCentavos: original,
    saldoPagoLegadoCentavos: 0,
    estado: "pendente",
    eventos: [],
    ...extras,
  });

  const inicial = conta(10000);
  const primeiro = PAG.registrarPagamentoParcial(inicial, 4000, "k1", "e1");
  assert.equal(primeiro.ok, true);
  assert.equal(primeiro.conta.estado, "parcial");
  assert.equal(primeiro.conta.eventos.length, 1);

  const repetido = PAG.registrarPagamentoParcial(primeiro.conta, 4000, "k1", "e1");
  assert.equal(repetido.ok, true);
  assert.equal(repetido.repetida, true);
  assert.equal(repetido.conta.eventos.length, 1, "mesma chave não duplica evento");

  assert.equal(PAG.registrarPagamentoParcial(primeiro.conta, 5000, "k1", "e9").motivo,
    "chave_idempotencia_conflitante");
  assert.equal(PAG.registrarPagamentoParcial(primeiro.conta, 7000, "k2", "e2").motivo,
    "pagamento_superior_ao_saldo");

  const quitada = PAG.registrarPagamentoParcial(primeiro.conta, 6000, "k2", "e2");
  assert.equal(quitada.conta.estado, "paga");
  assert.equal(PAG.registrarPagamentoParcial(quitada.conta, 100, "k3", "e3").motivo,
    "conta_sem_saldo_pagavel");

  const estorno = PAG.estornarPagamentoParcial(primeiro.conta, "e1", 1500, "cliente desistiu", "k3", "e3");
  assert.equal(estorno.ok, true);
  const resumo = PAG.resumirContaParcial(estorno.conta);
  assert.equal(resumo.totalPagoCentavos, 2500);
  assert.equal(resumo.saldoCentavos, 7500);
  assert.equal(resumo.estado, "parcial");

  assert.equal(PAG.estornarPagamentoParcial(primeiro.conta, "e1", 5000, "x", "k4", "e4").motivo,
    "estorno_superior_ao_pagamento");
  assert.equal(PAG.estornarPagamentoParcial(primeiro.conta, "e1", 1000, "   ", "k5", "e5").motivo,
    "motivo_e_identidade_obrigatorios");

  const mesmoEstorno = PAG.estornarPagamentoParcial(estorno.conta, "e1", 1500, "cliente desistiu", "k3", "e3");
  assert.equal(mesmoEstorno.repetida, true, "estorno repetido pela chave não duplica");

  assert.equal(PAG.cancelarContaParcial(primeiro.conta).motivo, "historico_pago_exige_estorno",
    "conta com histórico pago exige estorno antes de cancelar");

  const cancelamento = PAG.cancelarContaParcial(inicial);
  assert.equal(cancelamento.ok, true);
  assert.equal(cancelamento.conta.estado, "cancelada");
  assert.equal(PAG.cancelarContaParcial(cancelamento.conta).repetida, true);
  assert.equal(PAG.registrarPagamentoParcial(cancelamento.conta, 1000, "k6", "e6").motivo,
    "conta_sem_saldo_pagavel");
});

console.log("caixa-seguranca-e02-12-3: todos os testes do item 2 passaram");
