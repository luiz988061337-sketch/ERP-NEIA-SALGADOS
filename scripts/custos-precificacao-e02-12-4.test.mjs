// Teste puro da composição de custos e precificação (E02.12.4 3/4).
// Dados sintéticos isolados: nenhum preço, custo ou rendimento real é gravado.
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);
const { montarComposicao, calcularComboComposicao, custosPorQuantidade } =
  await import("@/lib/custos-precificacao.ts");

let falhas = 0;
function ok(cond, nome, detalhe = "") {
  console.log(`${cond ? "OK  " : "FAIL"} ${nome}${detalhe ? ` — ${detalhe}` : ""}`);
  if (!cond) falhas += 1;
}
const perto = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

function fichaResumo({ custo, perdas = 0, conhecido = true, pendencias = [] }) {
  return {
    temFicha: true,
    temIngredientes: true,
    itens: [],
    custoInsumosBase: custo,
    custoPerdas: perdas,
    custoInsumos: custo,
    itensSemCusto: conhecido ? 0 : 1,
    itensSemConversao: 0,
    custoConhecido: conhecido,
    rendimento: 100,
    rendimentoPadrao: false,
    situacao: conhecido ? "completa" : "custo_incompleto",
    pendencias,
  };
}

const valoresConfirmados = {
  embalagem: { valor: 0.5, confirmado: true },
  maoDeObra: { valor: 1, confirmado: true },
  oleo: { valor: 0.3, confirmado: true },
  energiaGas: { valor: 0.2, confirmado: true },
  outros: { valor: 0.4, confirmado: true },
  rateioFixo: { valor: 2, confirmado: true },
};

// 1) Custo completo confirmado.
const completo = montarComposicao({
  modalidade: "frito",
  precoAtual: 10,
  margemDesejadaPct: 40,
  taxaCanalPct: 5,
  ficha: fichaResumo({ custo: 5 }),
  fichaConfirmada: true,
  ...valoresConfirmados,
});
ok(completo.status === "confirmado", "custo completo confirmado");
ok(
  perto(completo.custoTotal, 9.4),
  "custo total = 5+0,5+1+0,3+0,2+0,4+2 = 9,4",
  String(completo.custoTotal),
);
ok(completo.margemDefinitiva === true, "margem definitiva com custo confirmado");
ok(perto(completo.margemAposRateioReais, 0.1), "margem após rateio = 9,5 − 9,4 = 0,1");
ok(perto(completo.margemAposRateioPct, 0.01), "margem percentual = 1%");
ok(perto(completo.markupPct, ((10 - 9.4) / 9.4) * 100), "markup sobre custo ≠ margem sobre preço");
ok(
  perto(completo.precoMinimo, Math.round((9.4 / 0.95) * 100) / 100),
  "preço mínimo cobre custo + taxa",
);
ok(
  perto(completo.precoSugerido, 17.09),
  "preço sugerido com margem 40% e taxa 5% = 17,09",
  String(completo.precoSugerido),
);
ok(completo.podeAplicarPreco === true, "preço pode ser aplicado quando confirmado");

// 2) Custo parcial: margem definitiva bloqueada.
const parcial = montarComposicao({
  modalidade: "frito",
  precoAtual: 10,
  ficha: fichaResumo({ custo: 5, conhecido: false, pendencias: ["1 insumo sem custo"] }),
  ...valoresConfirmados,
});
ok(parcial.status === "parcial", "custo parcial identificado");
ok(
  parcial.margemAposRateioReais === null && parcial.margemAposRateioPct === null,
  "parcial não apresenta margem definitiva",
);
ok(parcial.margemDefinitiva === false, "parcial não é definitivo");
ok(parcial.podeAplicarPreco === false, "parcial bloqueia aplicação de preço");
ok(parcial.bloqueios.length > 0, "parcial expõe bloqueios");

// 3) Custo desconhecido (sem ficha/receita).
const desconhecido = montarComposicao({
  modalidade: "frito",
  precoAtual: 10,
  ...valoresConfirmados,
});
ok(desconhecido.status === "desconhecido", "sem insumos → custo desconhecido");
ok(
  desconhecido.custoTotal === 4.4,
  "custo desconhecido soma apenas o que existe (sem inventar insumo)",
  String(desconhecido.custoTotal),
);
ok(desconhecido.margemAposRateioPct === null, "desconhecido não calcula margem");
ok(desconhecido.podeAplicarPreco === false, "desconhecido bloqueia preço");

// 4) Zero não é custo confirmado.
const zero = montarComposicao({
  modalidade: "frito",
  precoAtual: 10,
  ficha: fichaResumo({ custo: 0, conhecido: false, pendencias: ["custo não informado"] }),
  embalagem: { valor: 0, confirmado: true },
});
ok(zero.status !== "confirmado", "valor zero não vira custo confirmado");
ok(
  zero.linhas.find((l) => l.chave === "embalagem").origem === "desconhecido",
  "embalagem zero é desconhecida",
);

// 5) Receitas compartilhadas: mesma massa em dois produtos, sem duplicar.
const ft001 = {
  id: "receita-ft001",
  nome: "Massa dos fritos (teste)",
  rendimento: 1600,
  unidadeRendimento: "un",
  statusRendimento: "confirmado",
  perdaPct: 0,
  itens: [
    {
      insumoId: "i-farinha",
      nome: "Farinha",
      quantidade: 10,
      unidade: "kg",
      unidadeBase: "kg",
      custoMedio: 5,
    },
    {
      insumoId: "i-agua",
      nome: "Água",
      quantidade: 15,
      unidade: "l",
      unidadeBase: "l",
      custoMedio: 2,
    },
  ],
};
// custo 50 + 30 = 80 para 1.600 un.
const produtoA = montarComposicao({
  modalidade: "porcao_50",
  precoAtual: 25,
  margemDesejadaPct: 40,
  taxaCanalPct: 5,
  receitas: { consumos: [{ receitaId: "receita-ft001", quantidade: 50 }], catalogo: [ft001] },
  embalagem: { valor: 1, confirmado: true },
  maoDeObra: { valor: 1, confirmado: true },
  oleo: { valor: 0.5, confirmado: true },
  energiaGas: { valor: 0.5, confirmado: true },
  rateioFixo: { valor: 2, confirmado: true },
});
ok(
  perto(produtoA.linhas.find((l) => l.chave === "insumos").valor, (80 / 1600) * 50),
  "50 un da massa = 50/1600 do lote",
);
ok(produtoA.status === "estimado", "receita sem confirmação explícita → estimado");
ok(
  produtoA.margemDefinitiva === false && produtoA.podeAplicarPreco === false,
  "estimado não aplica preço",
);
ok(
  perto(produtoA.margemAposRateioPct, (25 * 0.95 - (2.5 + 1 + 1 + 0.5 + 0.5 + 2)) / 25),
  "margem considera custo compartilhado",
);

// 6) Rateio sem duplicidade: fixo uma vez, taxa fora do custo.
ok(
  perto(completo.custoFixo, 2.4),
  "custo fixo = outros 0,4 + rateio 2",
  String(completo.custoFixo),
);
ok(
  perto(completo.custoVariavel, 7),
  "custo variável = insumos+embalagem+mão+óleo+energia = 7",
  String(completo.custoVariavel),
);
ok(
  perto(completo.custoTotal, completo.custoVariavel + completo.custoFixo),
  "total = variável + fixo, sem repetir rateio",
);
ok(completo.taxaValor === 0.5, "taxa de 5% sobre R$ 10 = R$ 0,50");
ok(
  !completo.linhas.find((l) => l.chave === "taxa").contaNoCustoTotal,
  "taxa não entra no custo total",
);

// 7) Congelado não recebe fritura/forno/óleo.
const baseCongelado = {
  modalidade: "congelado",
  precoAtual: 10,
  ficha: fichaResumo({ custo: 5 }),
  fichaConfirmada: true,
  embalagem: { valor: 1, confirmado: true },
  maoDeObra: { valor: 0.8, confirmado: true },
  oleo: { valor: 9, confirmado: true },
  energiaGas: { valor: 9, confirmado: true },
  rateioFixo: { valor: 2, confirmado: true },
};
const congelado = montarComposicao(baseCongelado);
const oleoCong = congelado.linhas.find((l) => l.chave === "oleo");
const energiaCong = congelado.linhas.find((l) => l.chave === "energia");
ok(oleoCong.origem === "nao_aplicavel", "congelado não recebe óleo de fritura");
ok(energiaCong.origem === "nao_aplicavel", "congelado não recebe gás/forno");
ok(
  perto(congelado.custoTotal, 8.8),
  "congelado = insumos+embalagem+mão+rateio = 8,8",
  String(congelado.custoTotal),
);

const frito = montarComposicao({ ...baseCongelado, modalidade: "frito" });
ok(
  frito.linhas.find((l) => l.chave === "oleo").origem === "confirmado",
  "frito inclui óleo quando informado",
);
ok(
  frito.linhas.find((l) => l.chave === "energia").origem === "confirmado",
  "frito inclui gás/energia quando informado",
);
ok(frito.custoTotal > congelado.custoTotal, "frito custa mais que congelado com óleo/gás reais");

// 8) Custo de 50 e 100 unidades.
const porQtd = custosPorQuantidade(0.75);
ok(perto(porQtd.cinquenta, 37.5), "custo de 50 = unitário × 50");
ok(perto(porQtd.cem, 75), "custo de 100 = unitário × 100");
ok(custosPorQuantidade(null).cem === null, "sem custo unitário não inventa 100 unidades");

// 9) Combo soma componentes, sem custo físico independente.
const combo = calcularComboComposicao({
  componentes: [
    { id: "a", nome: "Frito A", custoUnitario: 2, status: "confirmado" },
    { id: "b", nome: "Assado B", custoUnitario: 3, status: "confirmado" },
  ],
  embalagemCombo: { valor: 1, confirmado: true },
  precoCombo: 12,
  taxaCanalPct: 5,
  margemDesejadaPct: 40,
});
ok(perto(combo.custoTotal, 6), "combo = 2+3+1, sem custo independente", String(combo.custoTotal));
ok(combo.status === "confirmado", "combo confirmado quando componentes e embalagem confirmados");
ok(perto(combo.margemAposRateioReais, 12 * 0.95 - 6), "margem do combo após taxa");
const comboDuplicado = calcularComboComposicao({
  componentes: [
    { id: "a", custoUnitario: 2, status: "confirmado" },
    { id: "a", custoUnitario: 2, status: "confirmado" },
  ],
  embalagemCombo: { valor: 1, confirmado: true },
  precoCombo: 12,
});
ok(comboDuplicado.duplicidades.length === 1, "componente repetido no combo é sinalizado");
ok(perto(comboDuplicado.custoTotal, 3), "componente repetido conta uma vez");

// 10) Margem versus markup.
const margemMarkup = montarComposicao({
  modalidade: "frito",
  precoAtual: 10,
  ficha: fichaResumo({ custo: 5 }),
  fichaConfirmada: true,
  embalagem: { valor: 0, confirmado: false },
  maoDeObra: { valor: 0, confirmado: false },
  oleo: { valor: 0, confirmado: false },
  energiaGas: { valor: 0, confirmado: false },
  rateioFixo: { valor: 0, confirmado: false },
});
ok(!margemMarkup.margemDefinitiva, "zeros não confirmados mantêm status parcial/desconhecido");
const margemSimples = calcularComboComposicao({
  componentes: [{ id: "x", custoUnitario: 5, status: "confirmado" }],
  embalagemCombo: { valor: 0.0001, confirmado: true },
  precoCombo: 10,
});
ok(perto(margemSimples.margemAposRateioPct, (10 - 5.0001) / 10), "margem é sobre o preço");
ok(perto(margemSimples.markupPct, ((10 - 5.0001) / 5.0001) * 100), "markup é sobre o custo");
ok(
  margemSimples.markupPct > margemSimples.margemAposRateioPct * 100,
  "markup > margem no mesmo preço",
);

// 11) Alteração de custo refletida na simulação, sem alterar a entrada.
const entradaSim = {
  modalidade: "frito",
  precoAtual: 10,
  ficha: fichaResumo({ custo: 5 }),
  fichaConfirmada: true,
  ...valoresConfirmados,
};
const antes = montarComposicao(entradaSim);
const depois = montarComposicao(entradaSim, { custoInsumos: 6 });
ok(perto(depois.custoTotal - antes.custoTotal, 1), "aumento de insumo reflete no total");
ok((depois.precoSugerido ?? 0) > (antes.precoSugerido ?? 0), "preço sugerido acompanha o custo");
ok(entradaSim.ficha.custoInsumos === 5, "simulação não altera a ficha de entrada");
ok(depois.simulado === true && antes.simulado === false, "resultado sinaliza simulação");

// 12) Preço comercial preservado.
const precoAntes = entradaSim.precoAtual;
const comPrecoSimulado = montarComposicao(entradaSim, { preco: 20 });
ok(entradaSim.precoAtual === precoAntes, "preço real preservado na simulação");
ok(
  comPrecoSimulado.precoConsiderado === 20 && comPrecoSimulado.precoAtual === 10,
  "preço simulado separado do preço atual",
);

// 13) Bloqueio definitivo com dados insuficientes.
ok(
  parcial.podeAplicarPreco === false && parcial.margemDefinitiva === false,
  "dados insuficientes bloqueiam cálculo definitivo",
);
ok(desconhecido.podeAplicarPreco === false, "custo desconhecido bloqueia aplicação");
ok(produtoA.podeAplicarPreco === false, "estimado bloqueia aplicação até confirmação");

// 14) Perdas já incluídas não são somadas de novo.
const comPerda = montarComposicao({
  modalidade: "frito",
  precoAtual: 10,
  ficha: fichaResumo({ custo: 5, perdas: 2 }),
  fichaConfirmada: true,
  ...valoresConfirmados,
});
ok(perto(comPerda.custoTotal, 9.4), "perda já embutida não entra duas vezes no total");
ok(perto(comPerda.perdasJaIncluidas, 2), "perda informada apenas para transparência");

if (falhas > 0) {
  console.error(`\ncustos/precificação E02.12.4 (3/4): ${falhas} falha(s).`);
  process.exit(1);
}
console.log("\ncustos/precificação E02.12.4 (3/4): todas as regras passando.");
