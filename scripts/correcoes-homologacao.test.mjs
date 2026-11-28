// Correções da homologação manual da Fase 1 — regras puras + barreiras estáticas.
// Sem banco, sem rede, sem credenciais e sem escrita remota.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { test } from "node:test";
register("./alias-loader.mjs", import.meta.url);

const { composicaoOperacionalPendenteH02 } = await import("@/lib/pedidos-h02");
const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), "utf8");
const detalhes = ler("../src/components/admin/pedidos-h02-detalhes.tsx");
const central = ler("../src/components/central-pedidos.tsx");
const ledger = ler("../src/lib/pedido-pagamento-ledger.ts");
const recebimentos = ler("../src/components/recebimentos-pedido.tsx");
const financeiro = ler("../src/routes/financeiro.tsx");
const alertas = ler("../src/components/alertas-operacionais.tsx");
const css = ler("../src/components/admin/pedidos-h02.css");
const pdv = ler("../src/routes/pdv.tsx");
const criacao = ler("../src/lib/criacao-atomica.ts");
const sql0142 = ler("../drizzle/migrations/0142_forma_efetiva_pagamentos.sql");
const sql0143 = ler("../drizzle/migrations/0143_pdv_retirada_sem_telefone.sql");

test("P0.01 — falha do caixa passa a informar o status devolvido pela RPC", () => {
  assert.match(financeiro, /registrar_movimento_caixa/);
  assert.match(financeiro, /nao_autorizado:/);
  assert.match(financeiro, /executar_financeiro/);
  assert.match(financeiro, /dados_invalidos:/);
  assert.match(financeiro, /chave_idempotencia_conflitante:/);
  assert.doesNotMatch(financeiro, /toast\.error\("O movimento não foi registrado\."\)/);
});

test("P0.02 — PDV preserva a distribuição e não chama a RPC legada", () => {
  for (const trecho of ["pagtos", "dividirPagamento", "presetPagamento", "observacoes"])
    assert.ok(pdv.includes(trecho), `PDV não preserva ${trecho}`);
  assert.doesNotMatch(pdv, /registrar_pagamento_pedido/);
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
  assert.match(central, /semComposicao/);
  assert.match(central, /composição operacional não cadastrada/);
  assert.match(central, /combos não registrados na produção/);
  assert.doesNotMatch(central, /Combos não informados/);
});

test("P1.02 — padrão aprovado visível e restaurável sem apagar preferências automaticamente", () => {
  assert.match(alertas, /CONFIG_ALERTA_PADRAO/);
  assert.match(alertas, /Padrão aprovado: ativo, 75%/);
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

test("Nenhuma correção reescreve ledger nem inventa valores ausentes", () => {
  assert.doesNotMatch(sql0142, /UPDATE public\.pedido_pagamento_eventos/);
  assert.match(ledger, /Não registrada neste lançamento/);
  assert.match(ledger, /TROCO_NAO_REGISTRADO/);
});
