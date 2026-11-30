import { somaComponentes, type ComponenteCombo } from "./combo-componentes";
import { PASSO_COMBO } from "./totals";

export type SaborParaCombo = {
  chave: string;
  nome: string;
  categoria: string;
  produto_id: string | null;
};

export type ComboCadastro = {
  id: string;
  nome: string;
  categoria: string;
  descricao: string;
  preco: number;
  disponivel: boolean;
  composicao: "fixa" | "personalizada";
  quantidades: Record<string, number>;
};

export const CATEGORIAS_COMBO_CADASTRO = [
  "Fritos",
  "Mini Pastéis",
  "Assados",
  "Empadas",
  "Mini Pizzas",
  "Variados",
] as const;

/** Combos de teste preparados para conferência manual; não são gravados no banco. */
export const COMBOS_TESTE: ReadonlyArray<Omit<ComboCadastro, "id" | "disponivel" | "composicao">> = [
  {
    nome: "TESTE 50 FRITOS",
    categoria: "Fritos",
    descricao: "Combo de teste com 50 mini salgados fritos.",
    preco: 42.5,
    quantidades: {
      "coxinha-frango": 10,
      "bolinha-queijo": 10,
      "risoles-presunto-queijo": 10,
      croquete: 10,
      kibe: 10,
    },
  },
  {
    nome: "TESTE 50 VARIADOS",
    categoria: "Variados",
    descricao: "Combo de teste com 50 mini salgados de categorias diferentes.",
    preco: 50,
    quantidades: {
      "coxinha-frango": 10,
      "bolinha-queijo": 10,
      "pastel-carne": 10,
      "esfirra-carne": 10,
      "enroladinho-presunto-queijo": 10,
    },
  },
];

export function componentesDaComposicao(quantidades: Record<string, number>): ComponenteCombo[] {
  return Object.entries(quantidades)
    .filter(([, quantidade]) => Number.isSafeInteger(quantidade) && quantidade > 0)
    .map(([produtoId, quantidade]) => ({ produtoId, quantidade }));
}

export function totalDaComposicao(quantidades: Record<string, number>): number {
  return somaComponentes(componentesDaComposicao(quantidades));
}

export function criarComboTeste(indice: number, id: string): ComboCadastro {
  const base = COMBOS_TESTE[indice];
  if (!base) throw new Error("Combo de teste inexistente.");
  return {
    ...base,
    quantidades: { ...base.quantidades },
    id,
    disponivel: false,
    composicao: "fixa",
  };
}

export function validarComboCadastro(
  dados: ComboCadastro,
  sabores: readonly SaborParaCombo[],
): {
  ok: boolean;
  podeAtivar: boolean;
  erros: string[];
  avisos: string[];
  total: number;
  semVinculo: SaborParaCombo[];
} {
  const erros: string[] = [];
  if (dados.nome.trim().length < 3) erros.push("Informe o nome do combo.");
  if (!(dados.preco > 0)) erros.push("Informe um preço maior que zero.");
  if (!dados.categoria.trim()) erros.push("Selecione a categoria comercial.");

  const componentes = componentesDaComposicao(dados.quantidades);
  const total = somaComponentes(componentes);
  if (!componentes.length) erros.push("Selecione ao menos um sabor oficial.");
  if (total <= 0 || total % PASSO_COMBO !== 0) {
    erros.push(`A quantidade física deve ser um múltiplo de ${PASSO_COMBO}.`);
  }

  const chaves = new Set(sabores.map((sabor) => sabor.chave));
  const desconhecidos = componentes.filter((componente) => !chaves.has(componente.produtoId));
  if (desconhecidos.length) erros.push("A composição contém sabor fora do cadastro oficial.");

  const semVinculo = sabores.filter(
    (sabor) => (dados.quantidades[sabor.chave] ?? 0) > 0 && !sabor.produto_id,
  );
  const avisos = semVinculo.length
    ? [
        `${semVinculo.length} sabor(es) sem vínculo operacional confirmado no estoque canônico.`,
      ]
    : [];

  return {
    ok: erros.length === 0,
    podeAtivar: erros.length === 0 && semVinculo.length === 0,
    erros,
    avisos,
    total,
    semVinculo,
  };
}
