/**
 * Configuração comercial local da E02.3.
 *
 * Não grava no Supabase e não substitui preços já cadastrados. As exceções por
 * produto e os preços padrão por categoria só passam a existir depois de uma
 * ação explícita do operador. A persistência canônica depende de contrato e
 * migration autorizados.
 */
import type { CategoriaSaborEstoque } from "./catalogo-sabores-estoque";

const CHAVE_PRODUTOS = "neia.e02.3.configuracao-produtos.v1";
const CHAVE_MODALIDADES = "neia.e02.3.modalidades.v1";

export type ConfiguracaoComercialProduto = {
  produtoId: string;
  monteCombo: boolean;
  vendaSabor50: boolean;
  vendaCongelada: boolean;
  /** Disponibilidade por canal, além do status geral do produto. */
  disponivelPdv: boolean;
  disponivelCardapio: boolean;
  /** Exceção para a porção de 50 no Monte seu Combo. */
  precoMonte50: number | null;
  /** Exceção para 50 unidades; não é preço por unidade. */
  precoSabor50: number | null;
  /** Preço de uma unidade congelada, separado do salgado preparado. */
  precoCongelado: number | null;
};

export type PrecosPorCategoria = Record<CategoriaSaborEstoque, number | null>;

export type ConfiguracaoModalidades = {
  monteCombo: PrecosPorCategoria;
  vendaSabor50: PrecosPorCategoria;
  congelados: PrecosPorCategoria;
};

export function precoPositivo(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  const preco = Number(valor);
  return Number.isFinite(preco) && preco > 0 ? preco : null;
}

export function configuracaoProdutoPadrao(produtoId: string): ConfiguracaoComercialProduto {
  return {
    produtoId,
    monteCombo: true,
    vendaSabor50: true,
    vendaCongelada: false,
    disponivelPdv: true,
    disponivelCardapio: true,
    precoMonte50: null,
    precoSabor50: null,
    precoCongelado: null,
  };
}

function armazenamento(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function ler(chave: string): unknown {
  const storage = armazenamento();
  if (!storage) return null;
  try {
    const bruto = storage.getItem(chave);
    return bruto ? JSON.parse(bruto) : null;
  } catch {
    return null;
  }
}

export const EVENTO_CATALOGO_LOCAL = "neia:catalogo-comercial-local";

export function avisarCanaisLocais() {
  try {
    if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENTO_CATALOGO_LOCAL));
  } catch {
    /* A persistência local já foi concluída. */
  }
}

function gravar(chave: string, dados: unknown) {
  const storage = armazenamento();
  if (!storage) return;
  try {
    storage.setItem(chave, JSON.stringify(dados));
    avisarCanaisLocais();
  } catch {
    /* O estado em memória da tela continua utilizável. */
  }
}

export function carregarConfiguracoesProdutos(): Record<string, ConfiguracaoComercialProduto> {
  const bruto = ler(CHAVE_PRODUTOS);
  if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return {};
  const resultado: Record<string, ConfiguracaoComercialProduto> = {};
  for (const [produtoId, valor] of Object.entries(bruto)) {
    if (!valor || typeof valor !== "object") continue;
    const parcial = valor as Partial<ConfiguracaoComercialProduto>;
    const padrao = configuracaoProdutoPadrao(produtoId);
    resultado[produtoId] = {
      ...padrao,
      monteCombo: parcial.monteCombo !== false,
      vendaSabor50: parcial.vendaSabor50 !== false,
      vendaCongelada: parcial.vendaCongelada === true,
      disponivelPdv: parcial.disponivelPdv !== false,
      disponivelCardapio: parcial.disponivelCardapio !== false,
      precoMonte50: precoPositivo(parcial.precoMonte50),
      precoSabor50: precoPositivo(parcial.precoSabor50),
      precoCongelado: precoPositivo(parcial.precoCongelado),
    };
  }
  return resultado;
}

export function salvarConfiguracaoProduto(
  configuracao: ConfiguracaoComercialProduto,
): Record<string, ConfiguracaoComercialProduto> {
  const atual = carregarConfiguracoesProdutos();
  const proximo = {
    ...atual,
    [configuracao.produtoId]: {
      ...configuracao,
      precoMonte50: precoPositivo(configuracao.precoMonte50),
      precoSabor50: precoPositivo(configuracao.precoSabor50),
      precoCongelado: precoPositivo(configuracao.precoCongelado),
    },
  };
  gravar(CHAVE_PRODUTOS, proximo);
  return proximo;
}

const precosVazios = (): PrecosPorCategoria => ({
  fritos: null,
  "mini-pasteis": null,
  assados: null,
  empadas: null,
  "mini-pizzas": null,
});

export function carregarConfiguracaoModalidades(): ConfiguracaoModalidades {
  const bruto = ler(CHAVE_MODALIDADES) as Partial<ConfiguracaoModalidades> | null;
  const carregarGrupo = (grupo: unknown): PrecosPorCategoria => {
    const vazio = precosVazios();
    if (!grupo || typeof grupo !== "object") return vazio;
    for (const chave of Object.keys(vazio) as CategoriaSaborEstoque[]) {
      vazio[chave] = precoPositivo((grupo as Record<string, unknown>)[chave]);
    }
    return vazio;
  };
  return {
    monteCombo: carregarGrupo(bruto?.monteCombo),
    vendaSabor50: carregarGrupo(bruto?.vendaSabor50),
    congelados: carregarGrupo(bruto?.congelados),
  };
}

export function salvarConfiguracaoModalidades(
  configuracao: ConfiguracaoModalidades,
): ConfiguracaoModalidades {
  gravar(CHAVE_MODALIDADES, configuracao);
  return configuracao;
}
