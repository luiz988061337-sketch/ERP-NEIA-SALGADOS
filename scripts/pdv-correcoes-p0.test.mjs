/**
 * Regressão local das correções financeiras P0 apontadas na conferência manual.
 * Exercita exatamente a camada pura usada pelo PDV servido, sem rede, sem banco
 * e sem escrita remota. A confirmação explícita continua sendo a única origem
 * de valor recebido; o ledger só é acionado pela finalização atômica.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { prepararEnv } from "./env-teste.mjs";

register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);
prepararEnv({ VITE_FF_PDV_CONTRATO_0144: "on" });

const R = await import("@/lib/pdv-recebimento.ts");

const TOTAL = 9490;
let assercoes = 0;
function ok(condicao, mensagem) {
  assert.ok(condicao, mensagem);
  assercoes += 1;
}
function avaliar(modo, pagamentos, overrides = {}) {
  return R.avaliarRecebimentoPdv({
    modo,
    totalCentavos: TOTAL,
    pagamentos,
    formaPrevista: "dinheiro",
    caixaAberta: true,
    exigirConfirmacao: true,
    ...overrides,
  });
}

// Cenário 1 — dinheiro e troco: líquido 94,90, entregue 100,00, troco 5,10.
const dinheiro = avaliar("agora", [{
  meio: "dinheiro", valor: "94.90", entregue: "100.00", confirmado: true,
}]);
ok(dinheiro.ok, "pagamento em dinheiro confirmado deve ser válido");
ok(dinheiro.valorRecebidoCentavos === TOTAL, "recebido líquido deve ser 94,90");
ok(R.trocoRecebimentoPdv("94.90", "100.00") === 510, "troco canônico deve ser 5,10");
ok(dinheiro.exigeCaixa, "dinheiro confirmado exige caixa aberto");

// Cenário 2 — simples digitação não confirma recebimento.
const soDigitado = avaliar("agora", [{
  meio: "dinheiro", valor: "94.90", entregue: "100.00", confirmado: false,
}]);
ok(!soDigitado.ok && soDigitado.motivo === "confirmacao_requerida", "digitação não confirma pagamento");
ok(soDigitado.valorRecebidoCentavos === 0, "valor informado não pode virar recebido sem confirmação");

// Cenário 3 — retirada preserva valor manual, mas bloqueia recebimento acima do total.
const acima = avaliar("retirada", [{
  meio: "pix", valor: "100.00", confirmado: true,
}], { formaPrevista: "pix" });
ok(!acima.ok && acima.motivo === "pagamento_acima_do_total", "valor acima do total deve bloquear");
ok(acima.saldoRestanteCentavos === -510, "saldo negativo deve ser detectado, não mascarado");
const retiradaNova = avaliar("retirada", [], { formaPrevista: "pix" });
ok(retiradaNova.ok, "comanda nova na retirada sem adiantamento deve ser válida");
ok(retiradaNova.valorRecebidoCentavos === 0 && retiradaNova.saldoRestanteCentavos === TOTAL,
  "retirada sem adiantamento deve ficar pendente de 94,90");
ok(retiradaNova.pagamentosEfetivos.length === 0, "retirada sem adiantamento não gera linha efetiva");

// Cenário 4 — pagamento parcial confirmado na retirada.
const parcial = avaliar("retirada", [{
  meio: "pix", valor: "40.00", confirmado: true,
}], { formaPrevista: "pix" });
ok(parcial.ok && parcial.valorRecebidoCentavos === 4000, "parcial confirmado deve somar 40,00");
ok(parcial.saldoRestanteCentavos === 5490, "saldo restante deve ser 54,90");

// Cenário 5 — pagamentos múltiplos com estados individuais.
const multiplos = avaliar("agora", [
  { meio: "pix", valor: "40.00", confirmado: true },
  { meio: "dinheiro", valor: "54.90", entregue: "54.90", confirmado: true },
]);
ok(multiplos.ok && multiplos.pagamentosEfetivos.length === 2, "múltiplos confirmados devem ser válidos");
ok(multiplos.valorRecebidoCentavos === TOTAL, "total recebido deve fechar a comanda");
ok(R.trocoRecebimentoPdv("54.90", "54.90") === 0, "sem troco quando entregue igual ao líquido");
const dinheiroSemEntregue = avaliar("agora", [
  { meio: "pix", valor: "40.00", confirmado: true },
  { meio: "dinheiro", valor: "54.90", entregue: "0", confirmado: true },
]);
ok(!dinheiroSemEntregue.ok && dinheiroSemEntregue.motivo === "valor_entregue_invalido",
  "dinheiro entregue zero não pode ser tratado como pago");

// Cenário 6 — Pix confirmado não é invalidado por débito ainda não confirmado.
const mistoPendente = avaliar("agora", [
  { meio: "pix", valor: "40.00", confirmado: true },
  { meio: "debito", valor: "54.90", confirmado: false },
]);
ok(!mistoPendente.ok && mistoPendente.motivo === "confirmacao_requerida",
  "linha pendente bloqueia a finalização sem descartar o Pix confirmado");
ok(mistoPendente.valorRecebidoCentavos === 4000, "recebido confirmado deve permanecer 40,00");
ok(mistoPendente.saldoRestanteCentavos === 5490, "saldo restante deve permanecer 54,90");
ok(mistoPendente.pagamentosEfetivos.length === 1, "somente a linha confirmada é efetiva");
const mistoConfirmado = avaliar("agora", [
  { meio: "pix", valor: "40.00", confirmado: true },
  { meio: "debito", valor: "54.90", confirmado: true },
]);
ok(mistoConfirmado.ok && mistoConfirmado.valorRecebidoCentavos === TOTAL,
  "após confirmar o débito o recebido deve ser 94,90");
ok(mistoConfirmado.saldoRestanteCentavos === 0, "após confirmar o débito o saldo deve zerar");
ok(mistoConfirmado.pagamentosEfetivos.length === 2, "duas linhas confirmadas devem ser efetivas");

// Cenário 7 — linha vazia acrescentada não altera confirmações anteriores.
const comLinhaVazia = avaliar("agora", [
  { meio: "pix", valor: "40.00", confirmado: true },
  { meio: "debito", valor: "", confirmado: false },
]);
ok(!comLinhaVazia.ok && comLinhaVazia.valorRecebidoCentavos === 4000,
  "linha vazia não invalida recebimento confirmado");

// A interface servida precisa separar os estados e usar a mesma regra pura.
const pdv = readFileSync("src/routes/pdv.tsx", "utf8");
ok(pdv.includes("trocoRecebimentoPdv"), "PDV deve usar o cálculo canônico de troco");
ok(pdv.includes("Valor líquido do pagamento em reais"), "campo de valor líquido deve estar explícito");
ok(pdv.includes("Recebido confirmado"), "recebido confirmado deve ser distinto do valor informado");
ok(pdv.includes("Aguardando confirmação") && pdv.includes("situacaoLinhaPagamento"),
  "a tela deve distinguir informado de confirmado sem texto redundante");
ok(!pdv.includes('<table className="visual-v01-tabela">'), "resumo do PDV não deve usar tabela com rolagem horizontal");
ok(pdv.includes("<AdminShell") && !pdv.includes("menuCentralAtendente"),
  "menu lateral do PDV deve vir da fonte única aprovada, sem habilitação por rota");
ok(pdv.includes("Cancelar adiantamento"), "adiantamento sem recebimento pode ser cancelado");
ok(/valor: e\.target\.value,\s*confirmado: false/.test(pdv),
  "editar valor deve invalidar confirmação da linha");
ok(/entregue: e\.target\.value,\s*confirmado: false/.test(pdv),
  "editar dinheiro entregue deve invalidar confirmação da linha");
ok(/p\.confirmado \|\| \(!p\.valorAutomatico/.test(pdv),
  "escolher forma ou abrir adiantamento não pode descartar confirmação");

// E02.12.2 (item 3) — estados vazios, mensagem de disponibilidade, comanda
// vazia e bloqueio de estoque físico em todas as modalidades.
ok(/cat === "todos"\s*\?\s*"Os salgados preparados são vendidos por sabor/.test(pdv),
  "aba Todos vazia explica para onde foram os salgados preparados");
ok(/combosProntosPdv\.length === 0 && \(/.test(pdv) && pdv.includes("canal PDV desativado"),
  "Combos Prontos tem estado vazio mesmo com combos cadastrados fora do canal PDV");
ok(/Nenhum combo pronto ativo para venda no PDV no momento/.test(pdv),
  "Combos Prontos sinaliza quando nenhum está ativo");
ok(/produtosUnitarios\.length === 0 && \(/.test(pdv) && pdv.includes("Nenhum refrigerante disponível no PDV"),
  "Refrigerantes tem estado vazio dedicado");
ok(/sabor\.disponivel === null\s*\?\s*\{\s*texto: "Disponibilidade não confirmada", tom: "text-\[#F5B301\]"\s*\}/.test(pdv),
  "disponibilidade não confirmada deixa de ser verde (aviso âmbar)");
ok(/tom: "text-\[#35C97C\]"\s*\}\s*;?\s*return/.test(pdv) || /texto: "Vínculo confirmado", tom: "text-\[#35C97C\]"/.test(pdv),
  "verde no Monte seu Combo só para vínculo confirmado");
ok(/function dividirPagamento\(\) \{\s*if \(itens\.length === 0\) \{\s*toast\.error\("Comanda vazia\."\)/.test(pdv),
  "dividir pagamento é recusado com comanda vazia");
ok(/onClick=\{dividirPagamento\}\s*disabled=\{itens\.length === 0\}/.test(pdv),
  "botão + Dividir pagamento fica desabilitado com comanda vazia");
ok(/consumidoProduto \+ regra\.passo > disponivelFisico/.test(pdv),
  "venda avulsa (Todos) bloqueia acima do estoque físico do produto");
ok(/consumidoOutros \+ quantidade > disponivel/.test(pdv) && pdv.includes("Avulsos (bebida/catálogo) também não podem passar do estoque físico"),
  "edição da comanda bloqueia avulsos acima do estoque físico");
ok(/cat === "todos" && ehSalgadoPreparado/.test(pdv) && pdv.includes("Salgado preparado não é vendido avulso"),
  "veto de salgado avulso em Todos preservado");
ok(readFileSync("src/lib/pdv-modalidades.ts", "utf8").includes('entrada fixa desta navegação') &&
  readFileSync("src/lib/pdv-modalidades.ts", "utf8").includes('id: "gourmet"'),
  "origem documentada da aba Sabor Gourmet, sem removê-la");

console.log(`pdv-correcoes-p0: ${assercoes} asserções OK`);
