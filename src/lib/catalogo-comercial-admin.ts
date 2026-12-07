import { supabaseLoose as supabase } from "@/lib/supabase-loose";
import type { ConfiguracaoComercialProduto, ConfiguracaoModalidades } from "@/lib/configuracao-comercial";
import type { ComboCadastro } from "@/lib/combo-cadastro";

const centavos = (valor: number | null) => valor === null ? null : Math.round(valor * 100);

async function gravar(fn: string, args: Record<string, unknown>, status: readonly string[] = []) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  if (status.length && !status.includes(data?.status)) {
    throw new Error("Operação comercial recusada: " + (data?.status ?? "resposta indisponível"));
  }
}

export function gravarVinculoComercial(chave: string, produtoId: string) {
  return gravar("vincular_sabor_estoque_produto",
    { p_chave: chave, p_produto_id: produtoId }, ["ok", "ja_registrado"]);
}

export function gravarConfiguracaoProduto(configuracao: ConfiguracaoComercialProduto) {
  const p_config = {
    monteCombo: configuracao.monteCombo,
    vendaSabor50: configuracao.vendaSabor50,
    vendaCongelada: configuracao.vendaCongelada,
    disponivelPdv: configuracao.disponivelPdv,
    disponivelCardapio: configuracao.disponivelCardapio,
    precoMonte50Centavos: centavos(configuracao.precoMonte50),
    precoSabor50Centavos: centavos(configuracao.precoSabor50),
    precoCongeladoCentavos: centavos(configuracao.precoCongelado),
  };
  return gravar("salvar_configuracao_comercial", {
    p_produto_id: configuracao.produtoId, p_config, p_precos_categoria: null,
    p_chave_idempotencia: crypto.randomUUID(), p_fingerprint: JSON.stringify(p_config),
  });
}

export function gravarComboComercial(combo: ComboCadastro) {
  const p_sabores = combo.composicao === "fixa" ? combo.quantidades :
    Object.fromEntries((combo.saboresPermitidos ?? []).map((chave) => [chave, null]));
  const p_combo = {
    nome: combo.nome, descricao: combo.descricao, imagemUrl: combo.imagemUrl ?? null,
    composicao: combo.composicao, categoria: combo.categoria,
    quantidadeBase: combo.composicao === "fixa"
      ? Object.values(combo.quantidades).reduce((total, q) => total + q, 0)
      : combo.quantidadeTotal,
    precoBaseCentavos: (centavos(combo.preco) ?? 0) + (combo.descontoCentavos ?? 0),
    descontoCentavos: combo.descontoCentavos ?? null,
    disponivel: combo.disponivel, disponivelPdv: combo.disponivelPdv !== false,
    disponivelCardapio: combo.disponivelCardapio !== false,
    refrigerantes: combo.refrigerantes ?? {},
  };
  return gravar("salvar_combo_comercial", {
    p_chave: combo.id, p_combo, p_sabores, p_chave_idempotencia: crypto.randomUUID(),
    p_fingerprint: JSON.stringify({ p_combo, p_sabores }),
  });
}

export function gravarPrecosCategoria(configuracao: ConfiguracaoModalidades) {
  const grupos = [
    ["monte_combo", configuracao.monteCombo],
    ["sabor_50", configuracao.vendaSabor50],
    ["congelado", configuracao.congelados],
  ] as const;
  return gravar("salvar_precos_categorias_comerciais", {
    p_precos: grupos.flatMap(([modalidade, valores]) =>
      Object.entries(valores).map(([categoria_sabor, preco]) =>
        ({ categoria_sabor, modalidade, preco_centavos: centavos(preco) }))),
  });
}
