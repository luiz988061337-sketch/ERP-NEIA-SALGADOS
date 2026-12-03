import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useCatalogoComercialLocal } from "@/lib/use-catalogo-comercial-local";
import { consultarSaldosCanonicosProdutos, consultarVinculosCanonicos } from "@/lib/estoque-canonico-sabores";
import { componentesDoCombo, mapaProdutoParaChave } from "@/lib/vinculos-operacionais";
import { componentesValidos, somaComponentes } from "@/lib/combo-componentes";
import { consumoFisicoPorChave } from "@/lib/pdv-modalidades";
import { saboresEstoque } from "@/lib/catalogo-sabores-estoque";
import { validarComboCadastro } from "@/lib/combo-cadastro";
import { regraQuantidade } from "@/lib/quantidade";
import { useCart } from "@/lib/cart";
import { brl } from "@/lib/format";
import { Button } from "@/components/ui/button";

/** Mesmos combos/vínculos do Admin e PDV; nenhum dado interno é exposto. */
export function CombosProntosCardapio() {
  const { combos } = useCatalogoComercialLocal();
  const { add, items } = useCart();
  const { data: vinculos = [] } = useQuery({
    queryKey: ["cardapio-vinculos-canonicos"],
    queryFn: ({ signal }) => consultarVinculosCanonicos(signal),
    enabled: combos.some((combo) => combo.disponivel && combo.disponivelCardapio !== false),
  });
  const chavePorProduto = useMemo(() => mapaProdutoParaChave(vinculos), [vinculos]);
  const sabores = saboresEstoque.map(([chave, categoria, nome]) => ({
    chave,
    categoria,
    nome,
    produto_id: vinculos.find((vinculo) => vinculo.chave === chave)?.produtoId ?? null,
  }));
  const candidatos = combos.filter(
    (combo) =>
      combo.composicao === "fixa" &&
      combo.disponivel &&
      combo.disponivelCardapio !== false &&
      combo.preco > 0,
  );
  const ids = [
    ...new Set(
      candidatos.flatMap((combo) =>
        componentesDoCombo(combo, vinculos).map((componente) => componente.produtoId),
      ),
    ),
  ].sort();
  const { data: saldos } = useQuery({
    queryKey: ["cardapio-combos-saldos", ids],
    enabled: ids.length > 0,
    queryFn: ({ signal }) => consultarSaldosCanonicosProdutos(ids, signal),
  });
  const consumo = consumoFisicoPorChave(
    items.map((item) => ({
      componentes: item.componentes ?? [],
      quantidade: item.quantidade,
      saborChave: item.produtoId ? chavePorProduto.get(item.produtoId) : null,
    })),
    chavePorProduto,
  );

  const disponiveis = candidatos.flatMap((combo) => {
    const componentes = componentesDoCombo(combo, vinculos);
    const total = somaComponentes(componentes);
    if (
      !componentesValidos(componentes, total) ||
      total !== 50 ||
      !validarComboCadastro(combo, sabores).podeAtivar
    )
      return [];
    const restantes = componentes.map((componente) => {
      const chave = chavePorProduto.get(componente.produtoId);
      const disponivel = componente.produtoId ? saldos?.[componente.produtoId]?.disponivel : null;
      return disponivel === null || disponivel === undefined || !chave
        ? null
        : disponivel - (consumo.get(chave) ?? 0);
    });
    if (restantes.some((restante) => restante === null)) return [];
    const limite = Math.min(
      ...componentes.map((componente, indice) =>
        Math.floor(Math.max(0, restantes[indice] ?? 0) / componente.quantidade),
      ),
    );
    return [{ combo, componentes, limite }];
  });

  if (!disponiveis.length) return null;
  return (
    <section className="mb-8" aria-label="Combos prontos" data-testid="cardapio-combos-prontos">
      <h2 className="mb-3 font-display text-2xl">Combos prontos</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {disponiveis.map(({ combo, componentes, limite }) => (
          <article
            key={combo.id}
            className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)]"
          >
            {combo.imagemUrl && (
              <img
                src={combo.imagemUrl}
                alt={combo.nome}
                className="mb-3 aspect-[4/3] w-full rounded-xl object-cover"
                loading="lazy"
              />
            )}
            <h3 className="font-display text-lg">{combo.nome}</h3>
            <p className="text-xs text-muted-foreground">{combo.categoria} · 50 salgados</p>
            <p className="mt-1 font-display text-lg text-primary">{brl(combo.preco)}</p>
            <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
              {Object.entries(combo.quantidades)
                .filter(([, quantidade]) => quantidade > 0)
                .map(([chave, quantidade]) => (
                  <li key={chave} className="flex justify-between gap-2">
                    <span>{sabores.find((sabor) => sabor.chave === chave)?.nome ?? chave}</span>
                    <b>{quantidade}</b>
                  </li>
                ))}
            </ul>
            <Button
              type="button"
              className="mt-3 w-full"
              disabled={limite < 1}
              onClick={() => {
                add(
                  {
                    id: `combo-pronto:${combo.id}:p${Math.round(combo.preco * 100)}`,
                    nome: combo.nome,
                    preco: combo.preco / 50,
                    imagem: combo.imagemUrl ?? null,
                    produtoId: null,
                    combo: true,
                    regra: regraQuantidade({ tipo_venda: "combo_50", unidade_medida: "un" }),
                    componentes,
                  },
                  50,
                );
                toast.success("1 combo completo de 50 adicionado.");
              }}
            >
              <Plus className="size-4" /> {limite > 0 ? "Adicionar 1 combo" : "Indisponível"}
            </Button>
          </article>
        ))}
      </div>
    </section>
  );
}
