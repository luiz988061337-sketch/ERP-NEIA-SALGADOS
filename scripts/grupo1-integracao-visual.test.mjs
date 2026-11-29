/**
 * Testes direcionados da integração visual do Grupo 1 (F1-01 a F1-10).
 * Verificam apenas a ligação das propostas às fontes canônicas: nenhuma regra
 * financeira, de pagamento, de aceite ou de retirada é reimplementada aqui.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const pdv = readFileSync("src/routes/pdv.tsx", "utf8");
const financeiro = readFileSync("src/routes/financeiro.tsx", "utf8");
const central = readFileSync("src/components/central-pedidos.tsx", "utf8");
const componente = readFileSync("src/components/admin/recebimento-visual-v01.tsx", "utf8");

test("F1-05 a F1-08 — o painel visual do PDV é alimentado pelo estado operacional", () => {
  assert.match(pdv, /RecebimentoPdvVisualV01/);
  assert.match(pdv, /Recebido confirmado/);
  assert.match(pdv, /avaliacaoPagamento\.valorRecebidoCentavos/);
  assert.match(pdv, /avaliacaoPagamento\.saldoRestanteCentavos/);
  assert.match(pdv, /trocoTotal/);
  assert.match(pdv, /Registrar pedido/);
  assert.match(pdv, /Receber agora/);
  assert.match(pdv, /Pagar na retirada/);
  assert.match(pdv, /situacaoLinhaPagamento/);
  assert.match(pdv, /PAGAMENTO_LABEL\[p\.meio\]/);
  assert.match(pdv, /\+ Dividir pagamento/);
});

test("F1-09 e F1-10 — Central usa indicadores visuais sem trocar as ações canônicas", () => {
  assert.match(central, /RetiradaAtendenteVisualV01/);
  assert.match(central, /PainelVisual titulo="Detalhes financeiros"/);
  assert.match(central, /ResumoPagamentoCanonico pedido=\{detalhe\}/);
  assert.match(central, /confirmarRetirada\(\)/);
  assert.match(central, /confirmarRecebimento\(\)/);
  assert.match(central, /pode_receber/);
  assert.match(componente, /ConferenciaOperacional/);
  assert.doesNotMatch(componente, /supabase|rpc\(|from\(/);
});

test("F1-01 a F1-04 — caixa conserva as fontes canônicas e não usa valores ilustrativos", () => {
  assert.match(financeiro, /resumoCaixaSessao\(fluxoSessao/);
  assert.match(financeiro, /extratoCaixaSessao\(\{/);
  assert.match(financeiro, /diferencaCaixa\(informado, esperado\)/);
  assert.match(financeiro, /diferencaCaixa\(Number\(saldoContadoVisual\), esperado\)/);
  assert.match(financeiro, /movimentosInternosCaixa/);
  assert.match(financeiro, /Suprimentos e sangrias/);
});

test("F1-03 — justificativa de falta/sobra é exigida e persistida na observação da sessão", () => {
  assert.match(financeiro, /name="justificativa"/);
  assert.match(financeiro, /dif !== 0 && !justificativa/);
  assert.match(financeiro, /observacao: notaFechamento/);
  assert.match(financeiro, /caixaAberto\.observacao/);
  assert.match(financeiro, /\[Fechamento \$/);
});

test("Conferência manual — ajustes visuais e operacionais da Fase 1", () => {
  // PDV: identidade A01, resumo compacto, catálogo com rolagem própria e
  // campos de pagamento recolhíveis na retirada.
  assert.match(pdv, /adiantamentoAberto/);
  assert.match(pdv, /Registrar adiantamento/);
  assert.match(pdv, /camposPagamentoVisiveis/);
  assert.match(pdv, /aria-label="Catálogo de produtos"/);
  assert.match(pdv, /menuCentralAtendente/);
  assert.doesNotMatch(pdv, /Já recebido/);
  assert.match(pdv, /Recebido confirmado/);
  const componenteFonte = readFileSync("src/components/admin/recebimento-visual-v01.tsx", "utf8");
  assert.match(componenteFonte, /visual-v01-resumo-compacto/);
  const css = readFileSync("src/components/admin/visual-v01.css", "utf8");
  assert.match(css, /\.admin-pdv-l1/);
  assert.match(css, /visual-v01-resumo-compacto/);
  // Compactação definitiva: painel único, colunas com rolagem própria e sem banners.
  assert.match(pdv, /pdv-grade/);
  assert.match(pdv, /pdv-catalogo-lista/);
  assert.match(pdv, /pdv-acoes-fixas/);
  assert.doesNotMatch(pdv, /Salgados sempre fresquinhos/);
  assert.doesNotMatch(pdv, /COMBOS ESPECIAIS/);
  assert.doesNotMatch(pdv, /bg-gradient/);
  assert.match(css, /pdv-app-frame/);
  assert.match(css, /overscroll-behavior: contain/);

  // F1-02/F1-03/F1-04: estado do caixa, diferença destacada e confirmação
  // explícita nas movimentações internas.
  assert.match(financeiro, /Caixa aberto — \{responsavelCaixaRotulo\}/);
  assert.match(financeiro, /Conferência correta/);
  assert.match(financeiro, /Falta de caixa/);
  assert.match(financeiro, /Sobra de caixa/);
  assert.match(financeiro, /confirmarMovimentoCaixa/);
  assert.match(financeiro, /Suprimento \(entrada\)/);
  assert.match(financeiro, /Sangria \(saída\)/);
  assert.match(financeiro, /totalSuprimentosCaixa/);
  assert.match(financeiro, /totalSangriasCaixa/);

  // Central: indicadores seguem o filtro e alertas sonoros são recolhíveis.
  assert.match(central, /metricasCentral\(filtrados, agora\)/);
  assert.match(central, /ca-audio-painel/);
  assert.match(central, /Indicadores e colunas refletem o filtro ativo/);
  const cssCentral = readFileSync("src/components/central-pedidos.css", "utf8");
  assert.match(cssCentral, /overscroll-behavior: contain/);
  assert.match(cssCentral, /\.ca-proxima/);

  // F1-10: histórico individual sem duplicar o ledger.
  assert.match(central, /ca-financeiro-historico/);
  assert.match(central, /evento\.autorNome/);
  assert.match(central, /ResumoPagamentoCanonico/);
});

test("Financeiro Premium — estrutura superior única e Caixa sem cabeçalhos dourados", () => {
  const css = readFileSync("src/components/financeiro-premium/premium.css", "utf8");
  const layout = readFileSync("src/components/financeiro-premium/layout.tsx", "utf8");
  // Um único .fp-app por rota: o resumo operacional deixa de abrir outro contêiner.
  assert.match(financeiro, /financeiro-operacional-premium financeiro-a01 fp-app/);
  assert.doesNotMatch(financeiro, /className="fp-app fp-resumo-operacional"/);
  assert.match(financeiro, /className="fp-resumo-operacional"/);
  assert.match(layout, /className="financeiro-a01 fp-app"/);
  // Fundo contínuo A01 e ausência de faixas/degradês dourados decorativos.
  assert.match(css, /--fp-fundo: #0a1015/);
  assert.match(css, /background: var\(--fp-fundo\)/);
  assert.doesNotMatch(css, /#050807/);
  assert.doesNotMatch(css, /linear-gradient\(115deg/);
  assert.match(css, /thead \{ background: #151c22/);
  // Caixa F1-01 a F1-04 com tipografia própria e sem ícones dourados no cabeçalho.
  assert.match(financeiro, /className="fp-painel-op caixa-a01 visual-v01 space-y-4"/);
  assert.match(css, /\.financeiro-a01 \.caixa-a01 \.visual-v01-titulo > svg/);
  assert.match(css, /\.financeiro-a01 \.caixa-a01 h1 \{ font-size:/);
  assert.doesNotMatch(financeiro, /Caixa — Extrato detalhado da sessão/);
  assert.doesNotMatch(financeiro, /Apuração da sessão · entradas brutas/);
  // Fórmulas e ações canônicas permanecem ligadas.
  assert.match(financeiro, /resumoCaixaSessao\(fluxoSessao/);
  assert.match(financeiro, /confirmarMovimentoCaixa/);
});
