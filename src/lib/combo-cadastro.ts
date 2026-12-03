import { somaComponentes, type ComponenteCombo } from "./combo-componentes";
import { PASSO_COMBO } from "./totals";
import {
  COMBOS_COM_REFRIGERANTES_RASCUNHOS,
  REFRIGERANTES_PREPARADOS,
} from "./catalogo-comercial-preparado";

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
  imagemUrl?: string | null;
  preco: number;
  disponivel: boolean;
  disponivelPdv?: boolean;
  disponivelCardapio?: boolean;
  composicao: "fixa" | "personalizada";
  /** Somente combos fixos têm quantidades fechadas por sabor. */
  quantidades: Record<string, number>;
  refrigerantes?: Record<string, number>;
  descontoCentavos?: number | null;
  /** Personalizado: limite comercial e sabores que o cliente pode escolher. */
  quantidadeTotal?: number;
  saboresPermitidos?: string[];
};

export const CATEGORIAS_COMBO_CADASTRO = [
  "Fritos",
  "Mini Pastéis",
  "Assados",
  "Mini Empadas",
  "Mini Pizzas",
  "Variados",
] as const;

/** Combos de teste preparados para conferência manual; não são gravados no banco. */
export const COMBOS_TESTE: ReadonlyArray<Omit<ComboCadastro, "id" | "disponivel" | "composicao">> =
  [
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

export function temRefrigerantes(combo: ComboCadastro) {
  return Object.values(combo.refrigerantes ?? {}).some((quantidade) => quantidade !== 0);
}

export function comboAguardaLiberacao(combo: ComboCadastro) {
  return (
    temRefrigerantes(combo) || COMBOS_COM_REFRIGERANTES_RASCUNHOS.some(({ id }) => id === combo.id)
  );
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

const CATEGORIA_ID: Record<string, string> = {
  Fritos: "fritos",
  "Mini Pastéis": "mini-pasteis",
  Assados: "assados",
  Empadas: "empadas",
  "Mini Empadas": "empadas",
  "Mini Pizzas": "mini-pizzas",
};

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
  if (!Number.isFinite(dados.preco) || dados.preco <= 0)
    erros.push("Informe um preço maior que zero.");
  if (!dados.categoria.trim()) erros.push("Selecione a categoria comercial.");

  const personalizado = dados.composicao === "personalizada";
  const comBebidas = temRefrigerantes(dados);
  const bebidasValidas = new Set<string>(
    REFRIGERANTES_PREPARADOS.map(({ chaveLocal }) => chaveLocal),
  );
  if (
    Object.entries(dados.refrigerantes ?? {}).some(
      ([chave, quantidade]) =>
        !bebidasValidas.has(chave) || !Number.isSafeInteger(quantidade) || quantidade < 0,
    )
  )
    erros.push("Confira os refrigerantes e as quantidades inteiras por garrafa.");
  if (personalizado && comBebidas)
    erros.push("Refrigerantes só entram em combos de composição fixa.");
  const desconto = dados.descontoCentavos ?? 0;
  if (!Number.isSafeInteger(desconto) || desconto < 0 || desconto >= Math.round(dados.preco * 100))
    erros.push("O desconto deve ser menor que o preço do combo.");
  const componentes = personalizado ? [] : componentesDaComposicao(dados.quantidades);
  // Rascunhos personalizados antigos são lidos sem recriar quantidades fixas.
  const permitidos = personalizado
    ? (dados.saboresPermitidos ??
      Object.keys(dados.quantidades).filter((chave) => (dados.quantidades[chave] ?? 0) > 0))
    : componentes.map((componente) => componente.produtoId);
  const total = personalizado
    ? Math.max(0, Math.trunc(dados.quantidadeTotal ?? totalDaComposicao(dados.quantidades)))
    : somaComponentes(componentes);
  if (!permitidos.length) {
    erros.push(
      personalizado
        ? "Selecione ao menos um sabor permitido."
        : "Selecione ao menos um sabor oficial.",
    );
  }
  if (total <= 0 || total % PASSO_COMBO !== 0) {
    erros.push(`A quantidade física deve ser um múltiplo de ${PASSO_COMBO}.`);
  }
  if (personalizado && dados.categoria === "Variados") {
    erros.push("Combos personalizados não podem misturar categorias.");
  }

  const porChave = new Map(sabores.map((sabor) => [sabor.chave, sabor]));
  const desconhecidos = permitidos.filter((chave) => !porChave.has(chave));
  if (desconhecidos.length) erros.push("A composição contém sabor fora do cadastro oficial.");
  const categorias = new Set(
    permitidos
      .map((chave) => porChave.get(chave)?.categoria)
      .filter((categoria): categoria is string => !!categoria),
  );
  if (personalizado && categorias.size > 1) {
    erros.push("Não é permitido misturar categorias no combo personalizado.");
  }
  const categoriaEsperada = CATEGORIA_ID[dados.categoria];
  if (categoriaEsperada && [...categorias].some((categoria) => categoria !== categoriaEsperada)) {
    erros.push("Os sabores devem pertencer à categoria comercial selecionada.");
  }

  const semVinculo = permitidos
    .map((chave) => porChave.get(chave))
    .filter((sabor): sabor is SaborParaCombo => !!sabor && !sabor.produto_id);
  const avisos = semVinculo.length
    ? [`${semVinculo.length} sabor(es) sem vínculo operacional confirmado no estoque canônico.`]
    : [];
  if (comBebidas) avisos.push("A ativação exige o contrato de reserva de bebidas.");

  return {
    ok: erros.length === 0,
    podeAtivar: erros.length === 0 && semVinculo.length === 0 && !comboAguardaLiberacao(dados),
    erros,
    avisos,
    total,
    semVinculo,
  };
}
