import type { ComboCadastro } from "./combo-cadastro";
import { saboresEstoque } from "./catalogo-sabores-estoque";

/**
 * Registros locais de conferência E02.5. Não são produtos do Supabase e não
 * autorizam venda. A aplicação remota depende de script/migration autorizados.
 */
export const PRODUTOS_SABORES_PREPARADOS = saboresEstoque.map(([saborChave, categoria, nome]) => ({
  chaveLocal: `preparado:${saborChave}`,
  saborChave,
  categoria,
  nome,
  descricao: "",
  imagemUrl: null,
  precoSabor50: null,
  precoCongelado: null,
  disponivelPdv: false,
  disponivelCardapio: false,
}));

export const REFRIGERANTES_PREPARADOS = [
  { chaveLocal: "preparado:coca-cola-2l", nome: "Coca-Cola 2L", preco: 18 },
  { chaveLocal: "preparado:fanta-laranja-2l", nome: "Fanta Laranja 2L", preco: 15 },
  { chaveLocal: "preparado:vedete-taubaina-2l", nome: "Vedete Taubaína 2L", preco: 12 },
] as const;

type ComboPreparado = Omit<
  ComboCadastro,
  | "id"
  | "categoria"
  | "preco"
  | "disponivel"
  | "composicao"
  | "quantidadeTotal"
  | "saboresPermitidos"
>;

function categoriaDe(chave: string) {
  return saboresEstoque.find(([oficial]) => oficial === chave)?.[1] ?? null;
}

function combo(
  categoria: "Fritos" | "Mini Pastéis" | "Assados" | "Mini Empadas" | "Mini Pizzas",
  preco: number,
  sequencia: number,
  dados: ComboPreparado,
): ComboCadastro {
  const quantidades = Object.fromEntries(
    Object.entries(dados.quantidades).filter(([, quantidade]) => quantidade > 0),
  );
  const total = Object.values(quantidades).reduce((soma, quantidade) => soma + quantidade, 0);
  if (total !== 50) throw new Error(`${dados.nome}: composição preparada não fecha em 50.`);
  const categoriaId =
    categoria === "Mini Pastéis"
      ? "mini-pasteis"
      : categoria === "Mini Empadas"
        ? "empadas"
        : categoria === "Mini Pizzas"
          ? "mini-pizzas"
          : categoria.toLowerCase();
  for (const chave of Object.keys(quantidades)) {
    if (categoriaDe(chave) !== categoriaId)
      throw new Error(`${dados.nome}: sabor fora da categoria.`);
  }
  return {
    ...dados,
    id: `e02-5-${categoriaId}-${String(sequencia).padStart(2, "0")}`,
    categoria,
    preco,
    disponivel: false,
    composicao: "fixa",
    quantidades,
  };
}

/** 25 rascunhos fixos: cinco por categoria, sempre 50 salgados físicos. */
export const COMBOS_PRONTOS_PREPARADOS: readonly ComboCadastro[] = [
  combo("Fritos", 42.5, 1, {
    nome: "Clássico da Néia",
    descricao: "Os sabores mais tradicionais.",
    quantidades: { "coxinha-frango": 20, "bolinha-queijo": 15, "risoles-presunto-queijo": 15 },
  }),
  combo("Fritos", 42.5, 2, {
    nome: "Festa de Fritos",
    descricao: "Calabresa, kibe, croquete e coxinha.",
    quantidades: { "bolinho-calabresa": 15, kibe: 15, croquete: 10, "coxinha-frango": 10 },
  }),
  combo("Fritos", 42.5, 3, {
    nome: "Queijo e Milho",
    descricao: "Seleção cremosa de queijo e milho.",
    quantidades: {
      "bolinha-queijo": 20,
      "bolinho-milho-queijo": 15,
      "trouxinha-milho-catupiry": 15,
    },
  }),
  combo("Fritos", 42.5, 4, {
    nome: "Da Casa",
    descricao: "Cinco sabores em partes iguais.",
    quantidades: {
      "bolinho-azeitona": 10,
      "coxinha-frango": 10,
      "risoles-presunto-queijo": 10,
      "bolinho-calabresa": 10,
      kibe: 10,
    },
  }),
  combo("Fritos", 42.5, 5, {
    nome: "Sortido Completo",
    descricao: "Os nove sabores oficiais de fritos.",
    quantidades: {
      "coxinha-frango": 8,
      "bolinha-queijo": 8,
      "risoles-presunto-queijo": 6,
      croquete: 6,
      "bolinho-calabresa": 6,
      "bolinho-milho-queijo": 5,
      "bolinho-azeitona": 4,
      "trouxinha-milho-catupiry": 4,
      kibe: 3,
    },
  }),

  combo("Mini Pastéis", 45, 1, {
    nome: "Pastéis da Festa",
    descricao: "Quatro sabores para compartilhar.",
    quantidades: {
      "pastel-carne": 20,
      "pastel-queijo": 15,
      "pastel-pizza": 10,
      "pastel-palmito": 5,
    },
  }),
  combo("Mini Pastéis", 45, 2, {
    nome: "Carne e Queijo",
    descricao: "Metade carne, metade queijo.",
    quantidades: { "pastel-carne": 25, "pastel-queijo": 25 },
  }),
  combo("Mini Pastéis", 45, 3, {
    nome: "Pizza e Palmito",
    descricao: "Seleção leve e saborosa.",
    quantidades: {
      "pastel-pizza": 20,
      "pastel-palmito": 15,
      "pastel-carne": 10,
      "pastel-queijo": 5,
    },
  }),
  combo("Mini Pastéis", 45, 4, {
    nome: "Palmito Especial",
    descricao: "Palmito em destaque.",
    quantidades: { "pastel-palmito": 25, "pastel-queijo": 15, "pastel-pizza": 10 },
  }),
  combo("Mini Pastéis", 45, 5, {
    nome: "Quatro Sabores",
    descricao: "Seleção equilibrada de mini pastéis.",
    quantidades: {
      "pastel-carne": 15,
      "pastel-queijo": 15,
      "pastel-pizza": 10,
      "pastel-palmito": 10,
    },
  }),

  combo("Assados", 50, 1, {
    nome: "Esfirras da Casa",
    descricao: "Carne, frango e presunto com queijo.",
    quantidades: { "esfirra-carne": 20, "esfirra-frango": 15, "enroladinho-presunto-queijo": 15 },
  }),
  combo("Assados", 50, 2, {
    nome: "Assados do Chef",
    descricao: "Brócolis, ricota e clássicos assados.",
    quantidades: {
      "esfirra-brocolis": 15,
      "ricota-zaatar": 15,
      hamburguinho: 10,
      "enroladinho-salsicha": 10,
    },
  }),
  combo("Assados", 50, 3, {
    nome: "Calabresa e Salsicha",
    descricao: "Trouxinhas e enroladinhos assados.",
    quantidades: { "trouxinha-calabresa": 20, "enroladinho-salsicha": 15, "esfirra-carne": 15 },
  }),
  combo("Assados", 50, 4, {
    nome: "Hamburguinho e Cia",
    descricao: "Assados para a festa inteira.",
    quantidades: { hamburguinho: 20, "enroladinho-presunto-queijo": 15, "esfirra-frango": 15 },
  }),
  combo("Assados", 50, 5, {
    nome: "Sortido de Assados",
    descricao: "Os oito sabores oficiais de assados.",
    quantidades: {
      "esfirra-carne": 8,
      "esfirra-frango": 8,
      "esfirra-brocolis": 7,
      "enroladinho-presunto-queijo": 7,
      hamburguinho: 6,
      "ricota-zaatar": 5,
      "trouxinha-calabresa": 5,
      "enroladinho-salsicha": 4,
    },
  }),

  combo("Mini Empadas", 54, 1, {
    nome: "Empadas Meio a Meio",
    descricao: "Palmito e frango em partes iguais.",
    quantidades: { "empada-palmito": 25, "empada-frango": 25 },
  }),
  combo("Mini Empadas", 54, 2, {
    nome: "Mais Frango",
    descricao: "Frango em maior proporção.",
    quantidades: { "empada-frango": 30, "empada-palmito": 20 },
  }),
  combo("Mini Empadas", 54, 3, {
    nome: "Mais Palmito",
    descricao: "Palmito em maior proporção.",
    quantidades: { "empada-palmito": 30, "empada-frango": 20 },
  }),
  combo("Mini Empadas", 54, 4, {
    nome: "Frango Especial",
    descricao: "Seleção com destaque para frango.",
    quantidades: { "empada-frango": 35, "empada-palmito": 15 },
  }),
  combo("Mini Empadas", 54, 5, {
    nome: "Palmito Especial",
    descricao: "Seleção com destaque para palmito.",
    quantidades: { "empada-palmito": 35, "empada-frango": 15 },
  }),

  combo("Mini Pizzas", 54, 1, {
    nome: "Pizzas da Festa",
    descricao: "Calabresa, queijo e presunto com queijo.",
    quantidades: { "pizza-calabresa": 20, "pizza-queijo": 20, "pizza-presunto-queijo": 10 },
  }),
  combo("Mini Pizzas", 54, 2, {
    nome: "Calabresa e Queijo",
    descricao: "Dois sabores em partes iguais.",
    quantidades: { "pizza-calabresa": 25, "pizza-queijo": 25 },
  }),
  combo("Mini Pizzas", 54, 3, {
    nome: "Presunto e Queijo",
    descricao: "Presunto e queijo em destaque.",
    quantidades: { "pizza-presunto-queijo": 25, "pizza-calabresa": 15, "pizza-queijo": 10 },
  }),
  combo("Mini Pizzas", 54, 4, {
    nome: "Muito Queijo",
    descricao: "Queijo em maior proporção.",
    quantidades: { "pizza-queijo": 30, "pizza-calabresa": 10, "pizza-presunto-queijo": 10 },
  }),
  combo("Mini Pizzas", 54, 5, {
    nome: "Trio de Pizzas",
    descricao: "Seleção equilibrada dos três sabores.",
    quantidades: { "pizza-calabresa": 20, "pizza-queijo": 15, "pizza-presunto-queijo": 15 },
  }),
];
