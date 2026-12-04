/**
 * Cadastro comercial de embalagens (E02.7.2).
 *
 * O saldo físico continua em `insumos` (InsumosAdmin). Este módulo guarda
 * apenas as regras de catálogo — capacidade, categorias vinculadas e regras de
 * pedido — em armazenamento local, sem criar cadastros paralelos nem gravar no
 * banco. Nenhuma embalagem é criada automaticamente.
 */
import type { CategoriaSaborEstoque } from "./catalogo-sabores-estoque";

export const TIPOS_EMBALAGEM = {
  caixa_50: "Caixa pequena (50 unidades)",
  caixa_100: "Caixa grande (100 unidades)",
  saquinho_pequeno: "Saquinho pequeno",
  saquinho_grande: "Saquinho grande",
  saco: "Saco (cadastro anterior)",
  avulsa: "Avulsa",
} as const;

export type TipoEmbalagem = keyof typeof TIPOS_EMBALAGEM;

export const EMBALAGENS_APROVADAS = {
  caixa_50: { capacidade: 50, aceitaCongelados: false },
  caixa_100: { capacidade: 100, aceitaCongelados: false },
  saquinho_pequeno: { capacidade: null, aceitaCongelados: true },
  saquinho_grande: { capacidade: null, aceitaCongelados: true },
} as const;

export function regraEmbalagemAprovada(tipo: TipoEmbalagem) {
  return tipo in EMBALAGENS_APROVADAS
    ? EMBALAGENS_APROVADAS[tipo as keyof typeof EMBALAGENS_APROVADAS]
    : undefined;
}

export function sugerirCaixas(quantidade: number, observacoes: string) {
  const separado = /separad[oa]s?\s+(?:em\s+)?(?:caixas?\s+de\s+)?50\b/i.test(observacoes);
  const grandes = separado ? 0 : Math.floor(quantidade / 100);
  return { grandes, pequenas: Math.ceil((quantidade - grandes * 100) / 50) };
}

export type CadastroEmbalagem = {
  /** Id do insumo correspondente — o cadastro é único, sem duplicação. */
  insumoId: string;
  tipo: TipoEmbalagem;
  /** Unidades por embalagem. `null` = ainda a definir. */
  capacidade: number | null;
  categorias: CategoriaSaborEstoque[];
  /** O pedido permanece fechado em caixas de 50. */
  pedidoEmCaixa50: boolean;
  aceitaCongelados: boolean;
  observacao: string;
};

const CHAVE = "neia.e02.7.embalagens.v1";

function armazenamento(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function carregarCadastroEmbalagens(): Record<string, CadastroEmbalagem> {
  const storage = armazenamento();
  if (!storage) return {};
  try {
    const bruto = storage.getItem(CHAVE);
    const dados = bruto ? (JSON.parse(bruto) as unknown) : {};
    if (!dados || typeof dados !== "object" || Array.isArray(dados)) return {};
    return dados as Record<string, CadastroEmbalagem>;
  } catch {
    return {};
  }
}

export function salvarCadastroEmbalagem(cadastro: CadastroEmbalagem) {
  const storage = armazenamento();
  const atuais = carregarCadastroEmbalagens();
  const proximo = { ...atuais, [cadastro.insumoId]: cadastro };
  if (!storage) return proximo;
  try {
    storage.setItem(CHAVE, JSON.stringify(proximo));
  } catch {
    /* armazenamento indisponível */
  }
  return proximo;
}

export function removerCadastroEmbalagem(insumoId: string) {
  const atuais = carregarCadastroEmbalagens();
  const proximo = { ...atuais };
  delete proximo[insumoId];
  const storage = armazenamento();
  if (storage) {
    try {
      storage.setItem(CHAVE, JSON.stringify(proximo));
    } catch {
      /* armazenamento indisponível */
    }
  }
  return proximo;
}

/** Regras operacionais padrão, sem inventar capacidade nem custo. */
export function cadastroPadrao(insumoId: string): CadastroEmbalagem {
  return {
    insumoId,
    tipo: "caixa_50",
    capacidade: null,
    categorias: [],
    pedidoEmCaixa50: true,
    aceitaCongelados: false,
    observacao: "",
  };
}
