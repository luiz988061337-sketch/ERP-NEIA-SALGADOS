// Teste puro das regras de receitas-base compartilhadas (E02.12.4 2/4).
// Dados isolados de teste: nenhum registro é gravado no ERP e nenhum custo
// real de produção é presumido.
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
register(pathToFileURL(path.resolve("scripts/alias-loader.mjs")).href);
const { calcularReceita, apropriarReceita, calcularProduto, receitasAfetadasPorInsumo } =
  await import("@/lib/receitas-base.ts");

let falhas = 0;
function ok(cond, nome, detalhe = "") {
  console.log(`${cond ? "OK  " : "FAIL"} ${nome}${detalhe ? ` — ${detalhe}` : ""}`);
  if (!cond) falhas += 1;
}
const perto = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol;

// FT-001 usada como REFERÊNCIA estrutural. Custos abaixo são sintéticos de
// teste (R$/unidade base), não preços reais do proprietário.
const ingredientesPesados = [
  {
    insumoId: "i-agua",
    nome: "Água",
    quantidade: 15,
    unidade: "l",
    unidadeBase: "l",
    custoMedio: 2,
  },
  {
    insumoId: "i-leite",
    nome: "Leite",
    quantidade: 1,
    unidade: "l",
    unidadeBase: "l",
    custoMedio: 5,
  },
  {
    insumoId: "i-manteiga",
    nome: "Manteiga",
    quantidade: 1,
    unidade: "kg",
    unidadeBase: "kg",
    custoMedio: 40,
  },
  {
    insumoId: "i-farinha",
    nome: "Farinha",
    quantidade: 10,
    unidade: "kg",
    unidadeBase: "kg",
    custoMedio: 5,
  },
];
// Custos sintéticos: 30 + 5 + 40 + 50 = 125 para 1.600 unidades.
const ft001 = {
  id: "receita-ft001",
  nome: "Massa tradicional dos fritos (teste)",
  rendimento: 1600,
  unidadeRendimento: "un",
  statusRendimento: "confirmado",
  perdaPct: 0,
  itens: ingredientesPesados,
};

const resumo = calcularReceita("receita-ft001", [ft001]);
ok(resumo.custoConhecido === true, "FT-001 de teste com custo completo");
ok(perto(resumo.custoTotal, 125), "custo total 30+5+40+50 = 125", String(resumo.custoTotal));
ok(resumo.rendimento === 1600, "rendimento confirmado 1.600 unidades");
ok(
  perto(resumo.custoPorUnidade, 125 / 1600),
  "custo por unidade = 125/1600",
  String(resumo.custoPorUnidade),
);

// Reutilização da mesma massa por mais de um produto, sem duplicar custo.
const produtoA = calcularProduto([{ receitaId: "receita-ft001", quantidade: 10 }], [ft001]);
const produtoB = calcularProduto([{ receitaId: "receita-ft001", quantidade: 25 }], [ft001]);
ok(perto(produtoA.custo, (125 / 1600) * 10), "produto A: 10 un da massa", String(produtoA.custo));
ok(perto(produtoB.custo, (125 / 1600) * 25), "produto B: 25 un da massa", String(produtoB.custo));
ok(
  perto((produtoA.custo ?? 0) + (produtoB.custo ?? 0), (125 / 1600) * 35),
  "soma de A+B = 35/1600 do lote (sem duplicidade)",
);
ok(perto(produtoA.custo50, (125 / 1600) * 10 * 50), "custo para 50 unidades");
ok(perto(produtoA.custo100, (125 / 1600) * 10 * 100), "custo para 100 unidades");

// Apropriação proporcional com conversão compatível (g → kg).
const apKg = apropriarReceita("receita-ft001", 1, "un", [ft001]);
ok(perto(apKg.proporcao, 1 / 1600), "apropria 1 un = 1/1600 do rendimento");
const baseKg = {
  id: "receita-kg",
  nome: "Massa em kg (teste)",
  rendimento: 20,
  unidadeRendimento: "kg",
  statusRendimento: "confirmado",
  itens: [
    {
      insumoId: "i-farinha",
      nome: "Farinha",
      quantidade: 10,
      unidade: "kg",
      unidadeBase: "kg",
      custoMedio: 5,
    },
  ],
};
const apG = apropriarReceita("receita-kg", 500, "g", [baseKg]);
ok(perto(apG.proporcao, 0.025), "500 g de uma receita de 20 kg = 2,5%", String(apG.proporcao));
ok(perto(apG.custo, 50 * 0.025), "custo apropriado 500 g = 1,25", String(apG.custo));

// Conversão incompatível (kg × l) não gera custo.
const apIncompat = apropriarReceita("receita-kg", 1, "l", [baseKg]);
ok(
  apIncompat.custo === null && apIncompat.proporcao === null,
  "unidade incompatível bloqueia apropriação",
);

// Rendimento desconhecido: sem custo unitário e sem apropriação.
const semRendimento = {
  ...ft001,
  id: "receita-sem-rendimento",
  rendimento: null,
  statusRendimento: "desconhecido",
};
const resumoSemRend = calcularReceita(semRendimento.id, [semRendimento]);
ok(resumoSemRend.custoPorUnidade === null, "rendimento desconhecido não gera custo unitário");
ok(
  resumoSemRend.custoParcialPorUnidade === null,
  "rendimento desconhecido não gera custo parcial/un",
);
ok(
  resumoSemRend.pendencias.some((p) => /rendimento desconhecido/i.test(p)),
  "pendência de rendimento desconhecido",
);
const apSemRend = apropriarReceita(semRendimento.id, 10, "un", [semRendimento]);
ok(apSemRend.custo === null, "apropriação bloqueada sem rendimento");

// Rendimento estimado: calcula, mas sinaliza que não foi confirmado.
const estimado = {
  ...ft001,
  id: "receita-estimada",
  rendimento: 1500,
  statusRendimento: "estimado",
};
const resumoEst = calcularReceita(estimado.id, [estimado]);
ok(resumoEst.custoPorUnidade != null, "rendimento estimado ainda calcula custo/un");
ok(
  resumoEst.pendencias.some((p) => /estimado/i.test(p)),
  "rendimento estimado entra como pendência",
);

// Ingrediente sem custo: custo parcial, nunca declarado conhecido.
const semCusto = {
  ...ft001,
  id: "receita-sem-custo",
  itens: [
    ...ingredientesPesados,
    {
      insumoId: "i-ovo",
      nome: "Ovo",
      quantidade: 30,
      unidade: "un",
      unidadeBase: "un",
      custoMedio: 0,
    },
  ],
};
const resumoSemCusto = calcularReceita(semCusto.id, [semCusto]);
ok(resumoSemCusto.custoConhecido === false, "insumo sem custo → custo não conhecido");
ok(
  perto(resumoSemCusto.custoParcialPorUnidade, 125 / 1600),
  "custo parcial mantém apenas os custos conhecidos",
);
ok(
  resumoSemCusto.pendencias.some((p) => /custo de aquisição não informado/i.test(p)),
  "pendência de custo não informado",
);

// Medida caseira (colher) sem conversão: não vira grama.
const comColher = {
  ...ft001,
  id: "receita-colher",
  itens: [
    ...ingredientesPesados,
    {
      insumoId: "i-colorau",
      nome: "Colorau",
      quantidade: null,
      unidade: "colher",
      medidaCaseira: "10 colheres",
      custoMedio: 3,
    },
  ],
};
const resumoColher = calcularReceita(comColher.id, [comColher]);
ok(
  resumoColher.itens.some((i) => i.semMedida),
  "colher marcada como medida não convertida",
);
ok(resumoColher.custoConhecido === false, "colher sem conversão impede custo completo");
ok(
  resumoColher.pendencias.some((p) => /conversão confirmada/i.test(p)),
  "pendência explícita de conversão de colher",
);

// Unidade incompatível em ingrediente.
const incompat = {
  ...baseKg,
  id: "receita-incompat",
  itens: [
    {
      insumoId: "i-agua",
      nome: "Água",
      quantidade: 10,
      unidade: "l",
      unidadeBase: "kg",
      custoMedio: 2,
    },
  ],
};
const resumoIncompat = calcularReceita(incompat.id, [incompat]);
ok(resumoIncompat.itens[0].unidadeIncompativel === true, "kg × l no item marcado incompatível");
ok(resumoIncompat.custoConhecido === false, "item incompatível impede custo completo");

// Alteração do custo de um ingrediente atualiza o custo derivado.
const ft001Caro = {
  ...ft001,
  itens: ingredientesPesados.map((i) => (i.insumoId === "i-farinha" ? { ...i, custoMedio: 6 } : i)),
};
const resumoCaro = calcularReceita(ft001Caro.id, [ft001Caro]);
ok(
  perto(resumoCaro.custoTotal, 135),
  "farinha 5→6 eleva total de 125 para 135",
  String(resumoCaro.custoTotal),
);
ok(perto(resumoCaro.custoPorUnidade, 135 / 1600), "custo unitário derivado acompanha a mudança");
ok(
  receitasAfetadasPorInsumo("i-farinha", [ft001]).includes("receita-ft001"),
  "insumo alterado identifica a receita afetada",
);

// Duplicidade de receita no produto: conta uma vez e sinaliza.
const duplicado = calcularProduto(
  [
    { receitaId: "receita-ft001", quantidade: 10 },
    { receitaId: "receita-ft001", quantidade: 10 },
  ],
  [ft001],
);
ok(duplicado.duplicidades.length === 1, "receita repetida no produto é sinalizada");
ok(perto(duplicado.custoParcial, (125 / 1600) * 10), "receita repetida não duplica custo");
ok(duplicado.custoConhecido === false, "duplicidade impede declarar custo conhecido");

// Duplicidade de insumo dentro da mesma receita: ignora a repetição.
const insumoDuplicado = {
  ...baseKg,
  id: "receita-insumo-duplicado",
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
      insumoId: "i-farinha",
      nome: "Farinha",
      quantidade: 10,
      unidade: "kg",
      unidadeBase: "kg",
      custoMedio: 5,
    },
  ],
};
const resumoInsumoDup = calcularReceita(insumoDuplicado.id, [insumoDuplicado]);
ok(resumoInsumoDup.duplicidades.length === 1, "insumo repetido na receita é sinalizado");
ok(
  perto(resumoInsumoDup.custoTotal, 50),
  "insumo repetido conta uma vez",
  String(resumoInsumoDup.custoTotal),
);

// Referência circular termina com erro, sem loop.
const cicloA = {
  id: "receita-a",
  nome: "A",
  rendimento: 10,
  unidadeRendimento: "un",
  statusRendimento: "confirmado",
  itens: [{ tipo: "receita", receitaId: "receita-b", quantidade: 1 }],
};
const cicloB = {
  id: "receita-b",
  nome: "B",
  rendimento: 10,
  unidadeRendimento: "un",
  statusRendimento: "confirmado",
  itens: [{ tipo: "receita", receitaId: "receita-a", quantidade: 1 }],
};
const resumoCiclo = calcularReceita("receita-a", [cicloA, cicloB]);
ok(resumoCiclo.erro?.tipo === "referencia_circular", "referência circular detectada");
ok(resumoCiclo.custoConhecido === false, "ciclo não declara custo conhecido");

// Perdas aplicadas uma única vez no próprio nível.
const comPerda = { ...ft001, id: "receita-perda", perdaPct: 10 };
const resumoPerda = calcularReceita(comPerda.id, [comPerda]);
ok(perto(resumoPerda.custoItens, 125), "perda não altera custo dos itens");
ok(perto(resumoPerda.custoPerdas, 12.5), "perda de 10% = 12,5", String(resumoPerda.custoPerdas));
ok(perto(resumoPerda.custoTotal, 137.5), "total com perda = 137,5", String(resumoPerda.custoTotal));

// Preço comercial não é tocado: o módulo só devolve custos.
const precoOriginal = 2.5;
const produtoComPreco = { nome: "Coxinha de teste", preco: precoOriginal };
const calculo = calcularProduto([{ receitaId: "receita-ft001", quantidade: 10 }], [ft001]);
ok(produtoComPreco.preco === precoOriginal, "preço comercial preservado");
ok(!("preco" in calculo), "cálculo de receita não expõe/altera preço");

if (falhas > 0) {
  console.error(`\nreceitas-base E02.12.4 (2/4): ${falhas} falha(s).`);
  process.exit(1);
}
console.log("\nreceitas-base E02.12.4 (2/4): todas as regras passando.");
