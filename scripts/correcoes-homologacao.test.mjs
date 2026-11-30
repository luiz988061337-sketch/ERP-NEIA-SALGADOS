// Correções da homologação manual da Fase 1 — regras puras + barreiras estáticas.
// Sem banco, sem rede, sem credenciais e sem escrita remota.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { test } from "node:test";
register("./alias-loader.mjs", import.meta.url);

const { composicaoOperacionalPendenteH02 } = await import("@/lib/pedidos-h02");
const { extratoCaixaSessao, montarFluxoCaixaMensal, resumoCaixaSessao } = await import("@/lib/financeiro.ts");
const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");
const detalhes = ler("../src/components/admin/pedidos-h02-detalhes.tsx");
const central = ler("../src/components/central-pedidos.tsx");
const ledger = ler("../src/lib/pedido-pagamento-ledger.ts");
const recebimentos = ler("../src/components/recebimentos-pedido.tsx");
const financeiro = ler("../src/routes/financeiro.tsx");
const retirada = ler("../src/lib/recebimento-retirada.ts");
const guardBuild = ler("../scripts/proteger-build.mjs");
const verificadorBundle = ler("../scripts/verificar-bundle-homolog.mjs");
const alertas = ler("../src/components/alertas-operacionais.tsx");
const css = ler("../src/components/admin/pedidos-h02.css");
const pdv = ler("../src/routes/pdv.tsx");
const criacao = ler("../src/lib/criacao-atomica.ts");
const sql0142 = ler("../drizzle/migrations/0142_forma_efetiva_pagamentos.sql");
const sql0143 = ler("../drizzle/migrations/0143_pdv_retirada_sem_telefone.sql");
const sql0084 = ler("../drizzle/migrations/0084_etapas_operacionais.sql");
const sql0095 = ler("../drizzle/migrations/0095_criar_pedido_com_reserva.sql");
const checkout = ler("../src/routes/checkout.tsx");

test("P0.01 — falha do caixa passa a informar o status devolvido pela RPC", () => {
  assert.match(financeiro, /registrar_movimento_caixa/);
  assert.match(financeiro, /nao_autorizado:/);
  assert.match(financeiro, /executar_financeiro/);
  assert.match(financeiro, /dados_invalidos:/);
  assert.match(financeiro, /chave_idempotencia_conflitante:/);
  assert.doesNotMatch(financeiro, /toast\.error\("O movimento não foi registrado\."\)/);
});

test("P0.02 — PDV preserva a distribuição e não chama a RPC legada", () => {
  const dividir = pdv.match(/function dividirPagamento\(\)\s*\{[\s\S]*?\n  \}/)?.[0] ?? "";
  assert.ok(dividir, "PDV não preserva a distribuição por linha");
  assert.match(dividir, /calc\.total - somaPagtos/);
  assert.match(dividir, /novoPagto\("dinheiro", valor\)/);

  assert.match(pdv, /pagtos\.map\(\(p\) => \(\s*<div key=\{p\.id\}/);
  assert.match(pdv, /value=\{p\.meio\}/);
  assert.match(pdv, /confirmado: false/);
  assert.match(pdv, /pagamentos: pagtos\.map\(\(p\) => \(\{[\s\S]{0,160}confirmado: p\.confirmado/);
  assert.match(pdv, /avaliacaoPagamento\.pagamentosEfetivos\.map\(/);
  assert.match(pdv, /pagamentosAoAlternarModo\(prev, destino\)/);
  assert.match(pdv, /validos\.length > 1 \?/);
  assert.match(pdv, /Pagtos: \$\{partes\}/);
  assert.match(pdv, /observacoes: obsBits\.join\(" • "\)/);
  assert.doesNotMatch(pdv, /registrar_pagamento_pedido(?!_efetivo)/);
  assert.match(sql0142, /'dados_invalidos', 'detalhe', 'forma efetiva inválida'/);
  assert.match(sql0142, /sem_saldo/);
});

test("P1.01 — minuta local Restaura retirada do PDV sem telefone; diagnóstico inclui o campo", () => {
  assert.match(criacao, /campo \? `\$\{mensagemCriacao\(r\.estado\)\}: \$\{campo\}`/);
  assert.match(sql0143, /MINUTA LOCAL — NÃO APLICADA/);
  assert.match(sql0143, /CREATE OR REPLACE FUNCTION public\.criar_pedido_com_reserva/);
  assert.match(sql0143, /IF v_telefone <> '' THEN/);
  assert.match(sql0143, /ELSIF NOT \(v_canal = 'pdv' AND v_tipo_entrega = 'retirada'\) THEN/);
  assert.doesNotMatch(sql0143, /UPDATE public\.pedidos/);
});

test("P0.03 — Histórico lê a auditoria gravada e mostra responsável, motivo e valores", () => {
  assert.match(detalhes, /from\("pedido_edicoes_auditoria"\)/);
  assert.match(detalhes, /select\("id, campo, valor_anterior, valor_novo, motivo, actor, created_at"\)/);
  assert.match(detalhes, /Observações alteradas/);
  assert.match(detalhes, /Anterior: \{e\.anterior \?\? "—"\} → Posterior: \{e\.posterior \?\? "—"\}/);
  assert.match(detalhes, /Motivo: \{e\.motivo\}/);
  assert.match(detalhes, /queryKey: \["h02-historico", p\.id\]/);
  assert.match(central, /queryKey: \["h02-historico", detalhe\.id\]/);
  assert.doesNotMatch(detalhes, /UPDATE public\.pedido_edicoes_auditoria/);
});

test("P0.03 — ausência de ator e nome ilegível são estados distintos", () => {
  assert.match(ledger, /Nome não disponível para este perfil/);
  assert.match(ledger, /Sem identificação registrada/);
  assert.match(recebimentos, /Sem identificação registrada/);
  assert.doesNotMatch(ledger, /Identificação indisponível/);
  assert.doesNotMatch(recebimentos, /Identificação indisponível/);
});

test("P0.04 — composição ausente é explícita; nenhuma conversão é inferida pelo nome", () => {
  const kit = { produto_id: "kit", nome: "Kit Reunião 50 Mini", quantidade: 1 };
  const kitCatalogo = { id: "kit", tipo_venda: "unidade", unidade_medida: "un", categorias: { slug: "kits-para-festa" } };
  assert.equal(composicaoOperacionalPendenteH02([kit], new Map([["kit", kitCatalogo]])), true);
  assert.equal(
    composicaoOperacionalPendenteH02(
      [{ ...kit, pedido_item_componentes: [{ produto_id: "mini", quantidade: 50 }] }],
      new Map([["kit", kitCatalogo]]),
    ),
    false,
  );
  assert.equal(
    composicaoOperacionalPendenteH02(
      [{ ...kit, produto_id: "mini" }],
      new Map([["mini", { tipo_venda: "unidade", unidade_medida: "un", categorias: { slug: "mini-fritos" } }]]),
    ),
    false,
  );
  const composicao = central.match(/function resumoComposicaoPedido\([\s\S]*?\n\}/)?.[0] ?? "";
  assert.ok(composicao, "resumo de composição ausente na Central");
  assert.match(central, /resumoComposicaoPedido\(detalhe\)/);
  assert.match(composicao, /composicaoOperacionalPendenteH02\(itens, produtos\)/);
  assert.match(composicao, /unidadesSalgadosH02\(itens, produtos\)/);
  assert.match(composicao, /p\.producao_remessas/);
  assert.match(composicao, /semComposicao \? "Composição operacional não cadastrada\."/i);
  assert.match(composicao, /: semComposicao\s*\?\s*"Combos não registrados na produção\."/i);
  assert.match(composicao, /:\s*"Combos não informados\."/);
  assert.doesNotMatch(composicao, /semComposicao\s*\?\s*"Combos não informados\."/i);
});

test("P1.02 — padrão aprovado visível e restaurável sem apagar preferências automaticamente", () => {
  assert.match(alertas, /CONFIG_ALERTA_PADRAO/);
  assert.match(alertas, /Padrão aprovado: ativo, 100% de volume, toque seguido de voz/);
  assert.match(alertas, /Restaurar padrão aprovado/);
});

test("P1.03 — aba Pagamento rola sem cortar e preserva as cinco abas", () => {
  assert.match(css, /\.h02-dialogo \[role="tabpanel"\] \{[\s\S]*overflow-x: auto/);
  assert.match(css, /\.h02-dialogo \.h02-tabela \{[\s\S]*overflow-x: auto/);
  for (const aba of ["Cliente", "Produtos", "Pagamento", "Operação", "Histórico"])
    assert.ok(detalhes.includes(aba), `aba ${aba} ausente`);
});

test("P1.04 — conceitos distintos, eixo legível e responsável da abertura", () => {
  assert.match(financeiro, /Contas a receber \(financeiras\)/);
  assert.match(financeiro, /Baixas de conta sem meio registrado/);
  assert.match(financeiro, /Math\.abs\(reais\) >= 1000/);
  assert.match(financeiro, /fin-caixa-responsavel/);
  assert.match(financeiro, /Aberto em \{dataHora\(caixaAberto\.aberta_em\)\}/);
});

const dashboardDados = ler("../src/lib/dashboard-a01-dados.ts");
const bibliotecaFinanceira = ler("../src/lib/financeiro.ts");

function sessaoHomologada(extras = {}) {
  const abertura = "2026-11-28T12:00:00-03:00";
  const instante = "2026-11-28T12:10:00-03:00";
  const contas = [
    { id: "sup", tipo: "receber", categoria: "suprimento", meio: "dinheiro", status: "paga" },
    { id: "san", tipo: "pagar", categoria: "sangria", meio: "dinheiro", status: "paga" },
  ];
  const eventos = [
    { conta_id: "sup", tipo: "pagamento", valor_centavos: 5000, created_at: instante },
    { conta_id: "san", tipo: "pagamento", valor_centavos: 2000, created_at: instante },
  ];
  const pedidos = [
    {
      pedido_id: "1014", tipo: "pagamento", valor_centavos: 9490,
      forma_pagamento_efetiva: "dinheiro", valor_entregue_centavos: 9490,
      troco_centavos: 0, caixa_sessao_id: "sessao-0144", created_at: instante,
    },
    {
      pedido_id: "1015", tipo: "pagamento", valor_centavos: 9490,
      forma_pagamento_efetiva: "dinheiro", valor_entregue_centavos: 10000,
      troco_centavos: 510, caixa_sessao_id: "sessao-0144", created_at: instante,
    },
  ];
  const fluxo = montarFluxoCaixaMensal({
    competencias: ["2026-11"],
    eventos,
    eventosPedidos: [...pedidos, ...(extras.eventosPedidos ?? [])],
    contas,
    pedidosPagos: extras.pedidosPagos ?? [],
    aPartirDe: abertura,
    antesDe: "2026-11-28T23:59:59-03:00",
    meiosIncluidos: ["dinheiro"],
    caixaSessaoId: "sessao-0144",
  });
  return resumoCaixaSessao(fluxo, 100);
}

test("P0.05 — Dashboard, Financeiro e fechamento usam a mesma fonte canônica da sessão", () => {
  const resumo = sessaoHomologada();
  assert.equal(resumo.entradasCentavos, 23980);
  assert.equal(resumo.saidasCentavos, 2000);
  assert.equal(resumo.saldoCentavos, 31980);
  for (const codigo of [bibliotecaFinanceira, dashboardDados, financeiro]) {
    assert.match(codigo, /resumoCaixaSessao/);
  }
  assert.doesNotMatch(financeiro, /entPedidos \+ entContas/);
  assert.match(financeiro, /entradas: periodo\.entradasOperacionaisCentavos \/ 100/);
  assert.match(financeiro, /saidas: periodo\.saidasOperacionaisCentavos \/ 100/);
  assert.match(financeiro, /caixaSessaoId: caixaAberto\?\.id/);
  assert.match(dashboardDados, /caixaSessaoId: sessao\.id/);
});

test("P0.06 — pendente não entra, parcial conta só o recebido e troco não é receita", () => {
  const instante = "2026-11-28T12:11:00-03:00";
  const pendente = sessaoHomologada({
    pedidosPagos: [
      { id: "pendente", total: 94.9, pagamento_status: "pendente", status: "confirmado", pagamento_em: instante },
    ],
  });
  assert.equal(pendente.saldoCentavos, 31980);
  const parcial = sessaoHomologada({
    eventosPedidos: [{
      pedido_id: "parcial", tipo: "pagamento", valor_centavos: 5000,
      forma_pagamento_efetiva: "dinheiro", valor_entregue_centavos: 5000,
      caixa_sessao_id: "sessao-0144", created_at: instante,
    }],
    pedidosPagos: [{ id: "parcial", total: 94.9, pagamento_status: "pago", status: "confirmado", pagamento_em: instante }],
  });
  assert.equal(parcial.entradasCentavos, 28980);
  const pix = sessaoHomologada({
    eventosPedidos: [{
      pedido_id: "pix", tipo: "pagamento", valor_centavos: 9490,
      forma_pagamento_efetiva: "pix", caixa_sessao_id: "sessao-0144", created_at: instante,
    }],
  });
  assert.equal(pix.entradasCentavos, 23980);
  const outraSessao = sessaoHomologada({
    eventosPedidos: [{
      pedido_id: "outra", tipo: "pagamento", valor_centavos: 9490,
      forma_pagamento_efetiva: "dinheiro", caixa_sessao_id: "outra-sessao", created_at: instante,
    }],
  });
  assert.equal(outraSessao.entradasCentavos, 23980);
});

test("P0.07 — PDV separa recebimento imediato de pagamento posterior; Central mostra a fonte canônica", () => {
  assert.match(pdv, /Receber agora/);
  assert.match(pdv, /Pagar na retirada/);
  assert.match(pdv, /Registrar pedido/);
  assert.match(pdv, /Recebi agora/);
  assert.match(pdv, /Valor entregue pelo cliente em reais/);
  assert.match(pdv, /p\.meio === "dinheiro" \? trocoRecebimentoPdv\(p\.valor, p\.entregue\) \/ 100 : 0/);
  assert.match(pdv, /pagtos\.reduce\(\(soma, p\) => soma \+ trocoLinha\(p\), 0\)/);
  assert.match(pdv, /Troco a devolver[\s\S]{0,180}brl\(trocoLinha\(p\)\)/);
  assert.match(pdv, /Troco a devolver[\s\S]{0,180}brl\(trocoTotal\)/);
  assert.match(pdv, /step="0\.01"/);
  assert.match(pdv, /caixaAberta: preview \|\| !!sessaoCaixaPdv/);
  assert.match(pdv, /Caixa \{preview \? "em prévia" : sessaoCaixaPdv \? "aberto" : "fechado"\}/);
  assert.match(pdv, /Comanda vazia/);
  assert.match(pdv, /const situacaoLinhaPagamento = \(p: PagamentoPdv\) =>[\s\S]{0,200}"Recebi agora"/);
  assert.doesNotMatch(pdv, /Já recebido/);
  assert.match(pdv, /Saldo restante/);
  assert.match(pdv, /Aguardando pagamento/);
  assert.match(pdv, /Pagamento confirmado/);
  assert.doesNotMatch(pdv, /Pagamento fechado/);
  assert.doesNotMatch(
    pdv,
    /Confirme o recebimento em dinheiro \(Recebi agora\) antes de finalizar\./,
  );
  assert.match(central, /ResumoPagamentoCanonico/);
  assert.match(central, /Troco previsto/);
  assert.match(central, /Saldo pendente/);
  assert.match(central, /Aceitar ou encaminhar à produção não registra pagamento/);
});

test("P0.08 — entradas e saídas brutas preservam o saldo e não descontam o troco duas vezes", () => {
  const resumo = sessaoHomologada();
  assert.equal(resumo.trocoCentavos, 510);
  assert.equal(resumo.entradasBrutasCentavos, 24490);
  assert.equal(resumo.saidasBrutasCentavos, 2510);
  assert.equal(resumo.entradasBrutasCentavos - resumo.saidasBrutasCentavos, 21980);
  assert.equal(resumo.saldoCentavos, 31980);
  assert.match(financeiro, /resumoSessao\.entradasBrutasCentavos \/ 100/);
  assert.match(financeiro, /resumoSessao\.saidasBrutasCentavos \/ 100/);
  assert.match(financeiro, /resumoSessao\.trocoCentavos \/ 100/);
  assert.match(financeiro, /titulo="Entradas brutas"[\s\S]{0,240}brl\(entradasBrutasCaixa\)/);
  assert.match(financeiro, /titulo="Saídas brutas"[\s\S]{0,240}brl\(saidasBrutasCaixa\)/);
  assert.match(financeiro, /\+ " · Troco " \+ brl\(trocoCaixa\)/);
  assert.match(financeiro, /troco não é deduzido duas vezes/i);
});

test("P0.09 — extrato detalhado vem do ledger, com sessão, pedido, horário e responsável", () => {
  const instante = "2026-11-28T12:10:00-03:00";
  const linhas = extratoCaixaSessao({
    aPartirDe: "2026-11-28T12:00:00-03:00",
    antesDe: "2026-11-28T23:59:59-03:00",
    caixaSessaoId: "sessao-0144",
    contas: [
      { id: "conta-sup", tipo: "receber", categoria: "suprimento", meio: "dinheiro", created_by: "ator-caixa" },
      { id: "conta-san", tipo: "pagar", categoria: "sangria", meio: "dinheiro", created_by: "ator-caixa" },
    ],
    eventosConta: [
      { id: "ev-sup", conta_id: "conta-sup", tipo: "pagamento", valor_centavos: 5000, created_at: instante, actor: "ator-caixa" },
      { id: "ev-san", conta_id: "conta-san", tipo: "pagamento", valor_centavos: 2000, created_at: instante, actor: "ator-caixa" },
    ],
    pedidos: [{ id: "1014", numero: 1014 }, { id: "1015", numero: 1015 }],
    eventosPedidos: [
      { id: "ev-1014", pedido_id: "1014", tipo: "pagamento", valor_centavos: 9490, forma_pagamento_efetiva: "dinheiro", valor_entregue_centavos: 9490, troco_centavos: 0, caixa_sessao_id: "sessao-0144", created_at: instante, actor: "ator-atendente" },
      { id: "ev-1015", pedido_id: "1015", tipo: "pagamento", valor_centavos: 9490, forma_pagamento_efetiva: "dinheiro", valor_entregue_centavos: 10000, troco_centavos: 510, caixa_sessao_id: "sessao-0144", created_at: instante, actor: "ator-atendente" },
      { id: "ev-fora", pedido_id: "9999", tipo: "pagamento", valor_centavos: 9990, forma_pagamento_efetiva: "dinheiro", caixa_sessao_id: "outra-sessao", created_at: instante },
      { id: "ev-pix", pedido_id: "8888", tipo: "pagamento", valor_centavos: 9490, forma_pagamento_efetiva: "pix", caixa_sessao_id: "sessao-0144", created_at: instante },
    ],
  });
  assert.equal(linhas.length, 4);
  const porId = new Map(linhas.map((linha) => [linha.id, linha]));
  assert.equal(porId.get("ev-1015").valorEntregueCentavos, 10000);
  assert.equal(porId.get("ev-1015").trocoCentavos, 510);
  assert.equal(porId.get("ev-1015").valorCentavos, 9490);
  assert.equal(porId.get("ev-1015").pedidoNumero, "1015");
  assert.equal(porId.get("ev-1015").responsavelId, "ator-atendente");
  assert.equal(porId.get("ev-sup").tipo, "suprimento");
  assert.equal(porId.get("ev-sup").sinal, 1);
  assert.equal(porId.get("ev-san").tipo, "sangria");
  assert.equal(porId.get("ev-san").sinal, -1);
  assert.equal(linhas.filter((linha) => linha.origem === "pedido").length, 2);
  assert.ok(linhas.every((linha) => linha.horario === instante));
});

test("P0.10 — retirada mostra as quatro formas efetivas, aceita múltiplos recebimentos e preserva antecipados", () => {
  assert.match(retirada, /\["dinheiro", "pix", "credito", "debito"\]/);
  assert.match(central, /FORMAS_EFETIVAS\.map/);
  assert.match(central, /Ainda há saldo a receber/);
  assert.match(central, /registrar_pagamento_pedido_efetivo/);
  assert.match(central, /status !== "quitado"/);
  assert.match(central, /verificarTentativa/);
  assert.match(central, /A forma prevista pode ser ajustada neste campo antes do recebimento/);
});

test("P0.11 — modalidade Online é identificada como pagamento, não como canal da venda", () => {
  assert.match(detalhes, /Modalidade de pagamento/);
  assert.match(detalhes, /Pagamento online \(confirmação\)/);
  assert.doesNotMatch(detalhes, /"Online"/);
  const canonico = central.match(/function ResumoPagamentoCanonico\([\s\S]*?\n\}/)?.[0] ?? "";
  assert.ok(canonico, "ResumoPagamentoCanonico ausente na Central");
  assert.match(central, /validarRecebimentoBalcao\(\{/);
  assert.match(central, /Troco previsto:[\s\S]{0,180}valoresRecebidos\.troco \/ 100/);
  assert.match(central, /registrado\s+somente após a confirmação do recebimento/);
  assert.match(canonico, /useRecebimentosPedido\(/);
  assert.match(canonico, /valor_entregue_centavos[\s\S]{0,120}valor_centavos/);
  assert.match(canonico, /Troco previsto \/ registrado[\s\S]{0,200}trocoRegistradoCentavos/);
  assert.match(central, /preview=\{preview\}/);
});

test("P0.12 — nomes indisponíveis têm origem comum e o build não usa fallback legado", () => {
  assert.match(financeiro, /Nome não disponível para este perfil/);
  assert.match(ledger, /Nome não disponível para este perfil/);
  assert.doesNotMatch(financeiro, /fallbackLegadoDisponivel/);
  assert.match(guardBuild, /HASH_CHAVE_OFICIAL/);
  assert.match(verificadorBundle, /1f2315807669/);
  assert.doesNotMatch(guardBuild, /sb_publishable_[A-Za-z0-9_-]{20,}/);
});

test("P0.13 — PDV nasce aceito pela RPC canônica; site mantém aceite manual e produção não é iniciada", () => {
  assert.match(pdv, /executarAceiteAtendente/);
  assert.match(pdv, /autor: \{ id: user\?\.id \?\? null, papeis: roles \?\? null \}/);
  assert.match(pdv, /Aceite automático não registrado/);
  assert.doesNotMatch(pdv, /Finalizar [Pp]edido/);
  assert.doesNotMatch(pdv, /mudarStatus\(/);
  assert.match(sql0084, /aceito_em_atendente = now\(\), aceito_por = v_uid/);
  assert.match(sql0084, /pagamento_status[\s\S]{0,240}jamais são tocados aqui/);
  assert.match(sql0095, /'criacao_atomica:' \|\| v_canal/);
  assert.doesNotMatch(checkout, /executarAceiteAtendente|aceitar_pedido_atendente/);
});

test("Nenhuma correção reescreve ledger nem inventa valores ausentes", () => {
  assert.doesNotMatch(sql0142, /UPDATE public\.pedido_pagamento_eventos/);
  assert.match(ledger, /Não registrada neste lançamento/);
  assert.match(ledger, /TROCO_NAO_REGISTRADO/);
});
