import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";
import type { Produto } from "@/lib/catalog";
import type { CategoriaSaborEstoque } from "@/lib/catalogo-sabores-estoque";
import type { ComboCadastro } from "@/lib/combo-cadastro";
import type {
  ConfiguracaoComercialProduto,
  ConfiguracaoModalidades,
} from "@/lib/configuracao-comercial";

type LinhaProduto = {
  produto_id: string;
  sabor_chave: string | null;
  categoria: string | null;
  bebida_chave: string | null;
  nome: string;
  monte_combo: boolean;
  venda_sabor_50: boolean;
  venda_congelada: boolean;
  disponivel_pdv: boolean;
  disponivel_cardapio: boolean;
  liberado: boolean;
  preco_monte_50_centavos: number | null;
  preco_sabor_50_centavos: number | null;
  preco_congelado_centavos: number | null;
  preco_bebida_centavos: number | null;
  fisico: number | null;
  reservado: number;
  disponivel: number | null;
};
type CatalogoResposta = {
  reserva_controlada: boolean;
  produtos: LinhaProduto[];
  excecoes?: Record<string, Pick<LinhaProduto,
    "preco_monte_50_centavos" | "preco_sabor_50_centavos" | "preco_congelado_centavos">>;
  precos: {
    categoria_sabor: CategoriaSaborEstoque;
    modalidade: "monte_combo" | "sabor_50" | "congelado";
    preco_centavos: number;
  }[];
  combos: {
    chave: string;
    nome: string;
    descricao: string;
    imagem_url: string | null;
    categoria: string;
    composicao: "fixa" | "personalizada";
    preco_base_centavos: number;
    desconto_centavos: number | null;
    quantidade_base: number;
    disponivel: boolean;
    disponivel_pdv: boolean;
    disponivel_cardapio: boolean;
    sabores: Record<string, number>;
    sabores_permitidos: string[];
    bebidas: Record<string, number>;
  }[];
};

const BRL = (centavos: number | null) => centavos === null ? null : centavos / 100;
const categoriasVazias = {
  fritos: null, "mini-pasteis": null, assados: null, empadas: null, "mini-pizzas": null,
};
const chavesPreco = {
  monte_combo: "monteCombo", sabor_50: "vendaSabor50", congelado: "congelados",
} as const;

function mapearCatalogo(data: CatalogoResposta | undefined) {
  const produtos = new Map((data?.produtos ?? []).map((p) => [p.produto_id, p]));
  const configuracaoModalidades: ConfiguracaoModalidades = {
    monteCombo: { ...categoriasVazias }, vendaSabor50: { ...categoriasVazias }, congelados: { ...categoriasVazias },
  };
  for (const p of data?.precos ?? []) {
    configuracaoModalidades[chavesPreco[p.modalidade]][p.categoria_sabor] = BRL(p.preco_centavos);
  }
  const configuracoesProdutos: Record<string, ConfiguracaoComercialProduto> = {};
  const saldos: Record<string, Pick<LinhaProduto,"fisico"|"reservado"|"disponivel">> = {};
  const vinculos: { chave: string; produtoId: string }[] = [];
  for (const p of produtos.values()) {
    const precos = data?.excecoes?.[p.produto_id] ?? p;
    configuracoesProdutos[p.produto_id] = {
      produtoId: p.produto_id,
      monteCombo: p.monte_combo,
      vendaSabor50: p.venda_sabor_50,
      vendaCongelada: p.venda_congelada,
      disponivelPdv: p.disponivel_pdv,
      disponivelCardapio: p.disponivel_cardapio,
      precoMonte50: BRL(precos.preco_monte_50_centavos),
      precoSabor50: BRL(precos.preco_sabor_50_centavos),
      precoCongelado: BRL(precos.preco_congelado_centavos),
    };
    saldos[p.produto_id] = {
      fisico: p.fisico,
      reservado: p.reservado,
      disponivel: data?.reserva_controlada ? p.disponivel : null,
    };
    if (p.sabor_chave) vinculos.push({ chave: p.sabor_chave, produtoId: p.produto_id });
  }
  const combos: ComboCadastro[] = (data?.combos ?? []).map((c) => ({
    id: c.chave,
    nome: c.nome,
    categoria: c.categoria,
    descricao: c.descricao,
    imagemUrl: c.imagem_url,
    preco: (c.preco_base_centavos - (c.desconto_centavos ?? 0)) / 100,
    descontoCentavos: c.desconto_centavos,
    disponivel: c.disponivel,
    disponivelPdv: c.disponivel_pdv,
    disponivelCardapio: c.disponivel_cardapio,
    composicao: c.composicao,
    quantidades: c.sabores,
    refrigerantes: c.bebidas,
    quantidadeTotal: c.quantidade_base,
    saboresPermitidos: c.sabores_permitidos,
  }));
  return { produtos, configuracaoModalidades, configuracoesProdutos, combos, vinculos, saldos };
}

type CanalCatalogoComercial = "checkout" | "pdv" | "cadastro";

export async function consultarCatalogoComercial(canal: CanalCatalogoComercial, signal?: AbortSignal) {
  const consulta = supabase.rpc("consultar_catalogo_comercial_venda", {
    p_canal: canal,
  });
  const { data, error } = await (signal ? consulta.abortSignal(signal) : consulta);
  if (error) throw error;
  if (!data || typeof data.reserva_controlada !== "boolean" ||
      !Array.isArray(data.produtos) || !Array.isArray(data.precos) || !Array.isArray(data.combos)) {
    throw new Error("Catálogo comercial indisponível.");
  }
  return data as CatalogoResposta;
}

export function useCatalogoComercialBanco(canal: CanalCatalogoComercial, ativo = true) {
  const consulta = useQuery({
    queryKey: ["catalogo-comercial-banco", canal],
    enabled: ativo,
    refetchInterval: 30_000,
    refetchOnReconnect: "always",
    queryFn: ({ signal }) => consultarCatalogoComercial(canal, signal),
  });
  const dados = consulta.isSuccess ? consulta.data : undefined;
  const catalogo = useMemo(() => mapearCatalogo(dados), [dados]);
  return { ...catalogo, pronto: dados !== undefined, consulta };
}

/** Acrescenta dados visuais do cadastro aos produtos identificados pelo contrato de venda. */
export function projetarProdutosComerciais(
  produtos: Produto[] | undefined,
  catalogo: ReturnType<typeof mapearCatalogo>,
): Produto[] | undefined {
  return produtos?.flatMap((produto) => {
    const linha = catalogo.produtos.get(produto.id);
    if (!linha) return [];
    return [{
      ...produto,
      nome: linha.nome,
      disponivel: linha.liberado,
      estoque: catalogo.saldos[produto.id]?.disponivel ?? 0,
      preco: linha.preco_bebida_centavos !== null
        ? linha.preco_bebida_centavos / 100 : (linha.preco_sabor_50_centavos ?? 0) / 5000,
      preco_promocional: null,
    }];
  });
}
