/**
 * Regras comerciais do PDV da Néia Salgados (E02.2).
 *
 * Este módulo é puro: não lê banco, não grava, não mexe em pagamento, caixa,
 * reserva ou flag. Ele apenas descreve as modalidades aprovadas, valida as
 * quantidades e converte a seleção em itens com componentes físicos.
 *
 * Os preços de referência do cardácio são EXIBIÇÃO. Nenhum valor cadastrado é
 * sobrescrito automaticamente: o preço efetivo continua vindo do catálogo.
 */
import { escalarComponentes, somaComponentes, type ComponenteCombo } from "./combo-componentes";
import { PASSO_COMBO } from "./totals";

export type ModalidadePDV =
  "monte-combo" | "sabor-50" | "congelado" | "combo-pronto" | "bebida" | "catalogo";

export type CategoriaPDV = {
  id: string;
  rotulo: string;
  modalidade: ModalidadePDV;
  categoriaSabor?: string;
};

/**
 * Navegação compacta do cardápio atual, na ordem informada pelo proprietário.
 *
 * Origem da aba "Sabor Gourmet" (investigada em E02.12.2, sem excluir): é uma
 * entrada fixa desta navegação aprovada em E02.2; não existe coluna `gourmet`
 * no esquema. Um produto entra nela apenas se a categoria (slug) ou o nome
 * contiver "gourmet" (ver `categoriasPDVParaProduto`). Nada é inferido ou
 * excluído automaticamente.
 */
export const CATEGORIAS_PDV: readonly CategoriaPDV[] = [
  { id: "promocoes", rotulo: "Promoções", modalidade: "catalogo" },
  { id: "gourmet", rotulo: "Sabor Gourmet", modalidade: "catalogo" },
  { id: "monte-combo", rotulo: "Monte seu Combo", modalidade: "monte-combo" },
  {
    id: "fritos-50",
    rotulo: "Salgados Fritos — 50 unidades",
    modalidade: "sabor-50",
    categoriaSabor: "fritos",
  },
  {
    id: "pasteis-50",
    rotulo: "Mini Pastéis — 50 unidades",
    modalidade: "sabor-50",
    categoriaSabor: "mini-pasteis",
  },
  {
    id: "assados-50",
    rotulo: "Salgados Assados — 50 unidades",
    modalidade: "sabor-50",
    categoriaSabor: "assados",
  },
  {
    id: "pizzas-50",
    rotulo: "Mini Pizzas — 50 unidades",
    modalidade: "sabor-50",
    categoriaSabor: "mini-pizzas",
  },
  {
    id: "empadas-50",
    rotulo: "Mini Empadas — 50 unidades",
    modalidade: "sabor-50",
    categoriaSabor: "empadas",
  },
  { id: "congelados", rotulo: "Congelados", modalidade: "congelado" },
  { id: "combos-prontos", rotulo: "Combos prontos", modalidade: "combo-pronto" },
  { id: "refrigerantes", rotulo: "Refrigerantes", modalidade: "bebida" },
] as const;

/** Referência comercial fotografada em 30/11/2026. Nunca é gravada. */
export const PRECOS_REFERENCIA_50 = {
  "fritos-50": 42.5,
  "pasteis-50": 45,
  "assados-50": 50,
  "pizzas-50": 54,
  "empadas-50": 54,
} as const;

export const PRECOS_REFERENCIA_BEBIDAS = {
  "coca-cola-2l": 18,
  "fanta-laranja-2l": 15,
  "vedete-taubaina-2l": 12,
} as const;

/**
 * E02.7 — preço de referência por porção de 50, indexado pela categoria
 * canônica de sabor. Mesma referência aprovada exibida no PDV; não é gravada
 * nem sobrescreve preços cadastrados.
 */
export const PRECOS_REFERENCIA_POR_CATEGORIA_SABOR = {
  fritos: PRECOS_REFERENCIA_50["fritos-50"],
  "mini-pasteis": PRECOS_REFERENCIA_50["pasteis-50"],
  assados: PRECOS_REFERENCIA_50["assados-50"],
  empadas: PRECOS_REFERENCIA_50["empadas-50"],
  "mini-pizzas": PRECOS_REFERENCIA_50["pizzas-50"],
} as const;

export type RegraQuantidade = {
  minimo: number;
  passo: number;
  /** `false` significa que somente múltiplos do passo são aceitos. */
  digitacaoLivre: boolean;
  /** Controla o campo da interface; os botões −/+ continuam disponíveis. */
  permitirDigitacao: boolean;
  rotulo: string;
};

export function regraQuantidadeModalidade(modalidade: ModalidadePDV): RegraQuantidade {
  switch (modalidade) {
    case "sabor-50":
      return {
        // A interface trabalha em porções comerciais; o item continua físico.
        minimo: 1,
        passo: 1,
        digitacaoLivre: false,
        permitirDigitacao: false,
        rotulo: "Porções de 50",
      };
    case "congelado":
      return {
        minimo: 1,
        passo: 1,
        digitacaoLivre: true,
        permitirDigitacao: true,
        rotulo: "Unidades avulsas",
      };
    case "combo-pronto":
      return {
        minimo: 1,
        passo: 1,
        digitacaoLivre: true,
        permitirDigitacao: false,
        rotulo: "Combos completos",
      };
    case "bebida":
      return {
        minimo: 1,
        passo: 1,
        digitacaoLivre: true,
        permitirDigitacao: false,
        rotulo: "Unidades",
      };
    case "monte-combo":
      return {
        minimo: PASSO_COMBO,
        passo: 1,
        digitacaoLivre: true,
        permitirDigitacao: true,
        rotulo: "Total múltiplo de 50",
      };
    default:
      return {
        minimo: 0,
        passo: 0,
        digitacaoLivre: false,
        permitirDigitacao: false,
        rotulo: "—",
      };
  }
}

export type ValidacaoQuantidade = {
  ok: boolean;
  valor: number;
  erro: string | null;
};

/**
 * Valida a quantidade digitada sem arredondar nem corrigir silenciosamente.
 * `disponivel === null` indica disponibilidade desconhecida (bloqueio fechado
 * apenas para vendas por sabor/combo; a interface decide onde aplicar).
 */
export function validarQuantidadeModalidade(
  modalidade: ModalidadePDV,
  entrada: unknown,
  disponivel: number | null = null,
): ValidacaoQuantidade {
  const regra = regraQuantidadeModalidade(modalidade);
  const texto = typeof entrada === "string" ? entrada.trim() : String(entrada ?? "");
  if (!/^\d+$/.test(texto)) {
    return { ok: false, valor: 0, erro: "Informe um número inteiro válido." };
  }
  const valor = Number(texto);
  if (!Number.isSafeInteger(valor) || valor < regra.minimo) {
    return { ok: false, valor, erro: `A quantidade mínima é ${regra.minimo}.` };
  }
  if (!regra.digitacaoLivre && valor % regra.passo !== 0) {
    return { ok: false, valor, erro: `Use múltiplos de ${regra.passo}.` };
  }
  if (disponivel !== null && valor > disponivel) {
    return { ok: false, valor, erro: `Somente ${disponivel} unidade(s) disponíveis.` };
  }
  return { ok: true, valor, erro: null };
}

export type SelecaoSaborCombo = {
  chave: string;
  nome: string;
  categoria: string;
  quantidade: number;
  produtoId: string | null;
  disponivel: number | null;
};

export type ValidacaoCombo = {
  ok: boolean;
  erros: string[];
  avisos: string[];
  totalFisico: number;
  combos: number;
  faltantes: number;
  categoria: string | null;
  componentes: ComponenteCombo[];
};

/** Monte seu Combo: categorias não são misturadas e o total fecha em 50. */
export function validarMonteCombo(selecoes: readonly SelecaoSaborCombo[]): ValidacaoCombo {
  const erros: string[] = [];
  const avisos: string[] = [];
  const escolhidos = selecoes.filter((s) => Number.isSafeInteger(s.quantidade) && s.quantidade > 0);
  const chaves = new Set<string>();
  for (const sabor of escolhidos) {
    if (chaves.has(sabor.chave)) erros.push(`Sabor duplicado: ${sabor.nome}.`);
    chaves.add(sabor.chave);
    if (!sabor.produtoId) avisos.push(`${sabor.nome}: vínculo operacional pendente.`);
    if (sabor.disponivel !== null && sabor.quantidade > sabor.disponivel) {
      erros.push(`${sabor.nome}: quantidade acima do disponível (${sabor.disponivel}).`);
    }
  }
  const categorias = new Set(escolhidos.map((sabor) => sabor.categoria));
  if (categorias.size > 1) {
    erros.push("Não é permitido misturar categorias no mesmo combo personalizado.");
  }
  const totalFisico = somaComponentes(
    escolhidos.map((sabor) => ({
      produtoId: sabor.produtoId ?? sabor.chave,
      quantidade: sabor.quantidade,
    })),
  );
  if (escolhidos.length === 0) erros.push("Selecione ao menos um sabor oficial.");
  if (totalFisico <= 0 || totalFisico % PASSO_COMBO !== 0) {
    erros.push(`O total deve fechar em múltiplos de ${PASSO_COMBO}.`);
  }
  const faltantes =
    totalFisico === 0 ? PASSO_COMBO : (PASSO_COMBO - (totalFisico % PASSO_COMBO)) % PASSO_COMBO;
  return {
    ok: erros.length === 0 && escolhidos.every((sabor) => !!sabor.produtoId),
    erros,
    avisos,
    totalFisico,
    combos: totalFisico / PASSO_COMBO,
    faltantes,
    categoria: categorias.size === 1 ? ([...categorias][0] ?? null) : null,
    componentes: escolhidos.map((sabor) => ({
      produtoId: String(sabor.produtoId ?? ""),
      quantidade: sabor.quantidade,
    })),
  };
}

export type ItemModalidadePDV = {
  id: string;
  produtoId: string;
  nome: string;
  imagem: string;
  /** Quantidade física enviada ao pedido. Um combo completo vale 50. */
  quantidade: number;
  /** Preço por unidade física; o total é preço × quantidade. */
  preco: number;
  passo: number;
  modalidade: ModalidadePDV;
  categoriaSabor: string | null;
  saborChave: string | null;
  componentes: ComponenteCombo[];
  composicaoBase?: ComponenteCombo[];
  baseQuantidade?: number;
};

export function itemDeSabor(params: {
  id: string;
  produtoId: string;
  nome: string;
  imagem: string;
  quantidade: number;
  precoPorUnidade: number;
  modalidade: Extract<ModalidadePDV, "sabor-50" | "congelado" | "bebida">;
  categoriaSabor: string | null;
  saborChave: string;
}): ItemModalidadePDV {
  return {
    id: params.id,
    produtoId: params.produtoId,
    nome: params.nome,
    imagem: params.imagem,
    quantidade: params.quantidade,
    preco: params.precoPorUnidade,
    passo: regraQuantidadeModalidade(params.modalidade).passo,
    modalidade: params.modalidade,
    categoriaSabor: params.categoriaSabor,
    saborChave: params.saborChave,
    componentes: [],
  };
}

export function rotuloQuantidadeCombo(quantidadeFisica: number, base = PASSO_COMBO): string {
  if (
    Number.isSafeInteger(quantidadeFisica) &&
    quantidadeFisica > 0 &&
    Number.isSafeInteger(base) &&
    base > 0 &&
    quantidadeFisica % base === 0
  ) {
    const combos = quantidadeFisica / base;
    return `${combos} × ${base} un.`;
  }
  return `${quantidadeFisica} unidades físicas — composição a revisar`;
}

export function itemDeCombo(
  params: Omit<ItemModalidadePDV, "passo" | "modalidade" | "preco"> & {
    precoPorUnidade: number;
    modalidade: Extract<ModalidadePDV, "monte-combo" | "combo-pronto">;
  },
): ItemModalidadePDV {
  const { precoPorUnidade, modalidade, ...resto } = params;
  const componentes = resto.componentes;
  const baseQuantidade = somaComponentes(componentes);
  return {
    ...resto,
    preco: precoPorUnidade,
    passo: PASSO_COMBO,
    modalidade,
    baseQuantidade,
    composicaoBase: componentes.map((componente) => ({ ...componente })),
    nome: resto.nome,
  };
}

type ItemComComposicao = {
  componentes: readonly ComponenteCombo[];
  composicaoBase?: readonly ComponenteCombo[] | null | undefined;
  baseQuantidade?: number | null | undefined;
};

/** Reescala sem arredondamento divergente: a soma final é exatamente a venda. */
export function reescalarComponentes(
  item: ItemComComposicao,
  quantidade: number,
): ComponenteCombo[] {
  const base = item.composicaoBase;
  const baseQuantidade = item.baseQuantidade ?? somaComponentes(base ?? []);
  if (!base?.length || baseQuantidade <= 0) return [];
  return escalarComponentes(base, baseQuantidade, quantidade);
}

/** Formato aceito por `decidirCriacaoAtomica` (0095) — sem tocar no contrato 0144. */
export function itemParaCriacaoAtomica(item: {
  produtoId?: string | null;
  produto_id?: string | null;
  nome: string;
  quantidade: number;
  componentes: readonly ComponenteCombo[];
  observacao?: string | null;
  modalidade?: ModalidadePDV;
  preco?: number;
  saborChave?: string | null;
  baseQuantidade?: number | null | undefined;
  id?: string;
}) {
  if (item.modalidade === "combo-pronto" && item.id && item.baseQuantidade) {
    return {
      kitChave: item.id.replace(/^combo:/, "").replace(/:p\d+$/, ""),
      quantidade: item.quantidade / item.baseQuantidade,
      preco: item.preco === undefined ? undefined : item.preco * item.baseQuantidade,
    };
  }
  const resultado: {
    produtoId?: string;
    nome: string;
    quantidade: number;
    observacao?: string;
    componentes?: ComponenteCombo[];
    modalidade?: ModalidadePDV;
    preco?: number;
    saborChave?: string;
  } = {
    nome: item.nome,
    quantidade: item.quantidade,
  };
  const produtoId = item.produtoId ?? item.produto_id ?? "";
  // A 0095 exige produto_id nulo quando há componentes gravados.
  if (!item.componentes.length && produtoId) resultado.produtoId = produtoId;
  if (item.componentes.length) resultado.componentes = [...item.componentes];
  if (item.modalidade) resultado.modalidade = item.modalidade;
  if (item.preco !== undefined) resultado.preco = item.preco;
  if (item.saborChave && item.modalidade !== "bebida") resultado.saborChave = item.saborChave;
  if (item.observacao) resultado.observacao = item.observacao;
  return resultado;
}

/** Rótulo comercial compacto; a quantidade persistida continua física. */
export function rotuloQuantidadeComercial(item: {
  quantidade: number;
  modalidade: ModalidadePDV;
  baseQuantidade?: number | null | undefined;
}): string {
  if (["sabor-50", "monte-combo", "combo-pronto"].includes(item.modalidade)) {
    // A unidade comercial aprovada é sempre uma porção/combo de 50, mesmo
    // quando a composição atual soma 100, 150 etc.
    return rotuloQuantidadeCombo(item.quantidade, PASSO_COMBO);
  }
  return `${item.quantidade} un.`;
}

/** Disponível restante após o consumo já presente na comanda. */
export function disponibilidadeRestante(
  disponivel: number | null | undefined,
  consumoAtual: number,
): number | null {
  return disponivel === null || disponivel === undefined ? null : disponivel - Math.max(0, consumoAtual);
}

export function mensagemEstoqueInsuficiente(params: {
  nome: string;
  atual: number;
  solicitado: number;
  disponivel: number | null | undefined;
}): string {
  if (params.disponivel === null || params.disponivel === undefined) {
    return `${params.nome}: estoque físico não cadastrado; venda bloqueada.`;
  }
  const restante = Math.max(0, params.disponivel - params.atual);
  return `${params.nome}: atual ${params.atual}, solicitado ${params.solicitado}, restante ${restante} (físico disponível ${params.disponivel}).`;
}

/** Consumo físico agregado por sabor, usado para checar estoque compartilhado. */
export function consumoFisicoPorChave(
  itens: readonly {
    componentes: readonly ComponenteCombo[];
    quantidade: number;
    saborChave?: string | null | undefined;
  }[],
  produtoIdParaChave: ReadonlyMap<string, string>,
): Map<string, number> {
  const consumo = new Map<string, number>();
  const somar = (chave: string, quantidade: number) => {
    if (!chave || quantidade <= 0) return;
    consumo.set(chave, (consumo.get(chave) ?? 0) + quantidade);
  };
  for (const item of itens) {
    if (item.componentes.length) {
      for (const componente of item.componentes) {
        somar(produtoIdParaChave.get(componente.produtoId) ?? "", componente.quantidade);
      }
    } else if (item.saborChave) {
      somar(item.saborChave, item.quantidade);
    }
  }
  return consumo;
}

export function itensBloqueadosParaContratoAtual(
  itens: readonly { componentes: readonly ComponenteCombo[] }[],
): boolean {
  return itens.some((item) => item.componentes.length > 0);
}

/** Classificação de categorias do catálogo para a navegação do cardápio. */
export function categoriasPDVParaProduto(params: {
  slug: string;
  nome: string;
  promocaoAtiva: boolean;
  gourmet?: boolean | null;
}): string[] {
  const slug = params.slug.toLowerCase();
  const nome = params.nome.toLowerCase();
  const categorias: string[] = [];
  if (params.promocaoAtiva) categorias.push("promocoes");
  if (params.gourmet || slug.includes("gourmet") || nome.includes("gourmet"))
    categorias.push("gourmet");
  if (slug.includes("congelado")) categorias.push("congelados");
  else if (slug.includes("pastel")) categorias.push("pasteis-50");
  else if (slug.includes("pizza")) categorias.push("pizzas-50");
  else if (slug.includes("empad")) categorias.push("empadas-50");
  else if (slug.includes("assad")) categorias.push("assados-50");
  else if (slug.includes("frito") || slug.includes("mini")) categorias.push("fritos-50");
  else if (slug.includes("bebida") || slug.includes("refrigerante"))
    categorias.push("refrigerantes");
  return categorias;
}

export function categoriaPDV(id: string): CategoriaPDV | undefined {
  return CATEGORIAS_PDV.find((categoria) => categoria.id === id);
}

/** Regras prontas para reutilização futura pelo cardápio digital (sem reformulá-lo). */
export function regrasParaCardapioDigital() {
  return {
    passo: PASSO_COMBO,
    modalidades: CATEGORIAS_PDV.map((categoria) => ({
      id: categoria.id,
      rotulo: categoria.rotulo,
      regra: regraQuantidadeModalidade(categoria.modalidade),
    })),
    precosReferencia: {
      por50: PRECOS_REFERENCIA_50,
      bebidas: PRECOS_REFERENCIA_BEBIDAS,
    },
  };
}
