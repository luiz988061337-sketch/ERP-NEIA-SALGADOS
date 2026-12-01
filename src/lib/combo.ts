import { MINIMO_COMBO, PASSO_COMBO } from "./totals";
import { PRECOS_REFERENCIA_POR_CATEGORIA_SABOR } from "./pdv-modalidades";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";

export { MINIMO_COMBO, PASSO_COMBO };

export type ComboCategoria = {
  slug: string;
  nome: string;
  descricao: string;
  /** Preço por unidade comercial de uma porção de 50 salgados. */
  precoUnit: number;
};

/**
 * Fallback estático (usado enquanto não há dados no banco ou em build).
 * Valores de referência aprovados (E02.7): Fritos R$ 42,50 · Mini Pastéis R$ 45,00 ·
 * Assados R$ 50,00 · Mini Empadas R$ 54,00 · Mini Pizzas R$ 54,00 — cada um por porção
 * de 50 unidades (uma unidade comercial = 50 salgados).
 */
export const COMBO_CATEGORIAS_FALLBACK: ComboCategoria[] = [
  {
    slug: "mini-fritos",
    nome: "Mini Fritos",
    descricao:
      "Coxinha de frango, bolinha de queijo, risole, croquete, kibe e bolinho de milho com queijo",
    precoUnit: PRECOS_REFERENCIA_POR_CATEGORIA_SABOR.fritos / PASSO_COMBO,
  },
  {
    slug: "mini-assados",
    nome: "Mini Assados",
    descricao:
      "Esfirra de carne, esfirra de frango, esfirra de brócolis, enroladinho de presunto e queijo, trouxinha e hamburguinho",
    precoUnit: PRECOS_REFERENCIA_POR_CATEGORIA_SABOR.assados / PASSO_COMBO,
  },
  {
    slug: "mini-pasteis",
    nome: "Mini Pastéis",
    descricao:
      "Pastel de carne, pastel de queijo, pastel de pizza, pastel de palmito e pastel de ricota",
    precoUnit: PRECOS_REFERENCIA_POR_CATEGORIA_SABOR["mini-pasteis"] / PASSO_COMBO,
  },
  {
    slug: "mini-pizzas",
    nome: "Mini Pizzas",
    descricao: "Pizza de calabresa, pizza de queijo, pizza de presunto e queijo e pizza salgada",
    precoUnit: PRECOS_REFERENCIA_POR_CATEGORIA_SABOR["mini-pizzas"] / PASSO_COMBO,
  },
  {
    slug: "mini-empadinhas",
    nome: "Mini Empadas",
    descricao: "Empada de palmito, empada de frango, empada de queijo e empada de carne",
    precoUnit: PRECOS_REFERENCIA_POR_CATEGORIA_SABOR.empadas / PASSO_COMBO,
  },
];

/** Busca categorias elegíveis para combo (tipo_venda = combo_50) do banco. */
export async function getComboCategorias(): Promise<ComboCategoria[]> {
  try {
    const { data, error } = await supabase
      .from("categorias")
      .select("slug, nome, descricao")
      .eq("ativo", true)
      .order("ordem");

    if (error || !data) {
      console.warn("Erro ao buscar categorias do combo, usando fallback:", error?.message);
      return COMBO_CATEGORIAS_FALLBACK;
    }

    // Busca preço unitário médio por categoria (produtos combo_50)
    const { data: produtos } = await supabase
      .from("produtos")
      .select("categoria_id, preco, tipo_venda")
      .eq("tipo_venda", "combo_50")
      .eq("disponivel", true);

    const precoPorCat = new Map<string, number>();
    const countPorCat = new Map<string, number>();

    for (const p of (produtos ?? []) as Array<{ categoria_id: string; preco: number }>) {
      const cat = p.categoria_id;
      if (!cat) continue;
      const atual = precoPorCat.get(cat) ?? 0;
      const count = countPorCat.get(cat) ?? 0;
      precoPorCat.set(cat, atual + (p.preco ?? 0));
      countPorCat.set(cat, count + 1);
    }

    const result: ComboCategoria[] = [];
    for (const cat of data) {
      const count = countPorCat.get(cat.id) ?? 0;
      if (count === 0) continue; // só categorias com produtos combo_50
      const media = (precoPorCat.get(cat.id) ?? 0) / count;
      result.push({
        slug: cat.slug,
        nome: cat.nome,
        descricao: cat.descricao ?? "",
        precoUnit: Number(media.toFixed(2)),
      });
    }

    return result.length > 0 ? result : COMBO_CATEGORIAS_FALLBACK;
  } catch (e) {
    console.warn("Erro em getComboCategorias:", e);
    return COMBO_CATEGORIAS_FALLBACK;
  }
}

/** Compatibilidade: exporta fallback para código síncrono. */
export const COMBO_CATEGORIAS = COMBO_CATEGORIAS_FALLBACK;

/** Nome curto do sabor para o resumo do combo (tira o "25un" do fim). */
export function saborCurto(nome: string): string {
  return nome.replace(/\s+\d+un$/, "").replace(/^Mini\s+/i, "");
}
