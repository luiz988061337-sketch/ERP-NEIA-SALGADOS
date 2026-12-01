import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Calculator, Clock, Heart, MessageCircle, Package, Receipt, RotateCcw, Search, Share2, ShieldCheck, ShoppingBag, Truck } from "lucide-react";
import { toast } from "sonner";
import hero from "@/assets/hero.jpg";
import { HeroCarousel, useHeroCarousel } from "@/components/hero-carousel";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/product-card";
import { isPromoAtiva, precoFinal, useAvaliacoes, useCategorias, useProdutos } from "@/lib/catalog";
import { useSession, useStaffOnly } from "@/lib/session";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";
import { useCart } from "@/lib/cart";
import { useCalculadoraConfig } from "@/lib/calculadora-salgados";
import { brl, TAXA_ENTREGA, whatsappLink } from "@/lib/format";
import { prazosAtendimento, useLojaConfig } from "@/lib/loja";
import { cn } from "@/lib/utils";
import { useCatalogoComercialLocal } from "@/lib/use-catalogo-comercial-local";
import { consultarSaldosCanonicosProdutos } from "@/lib/estoque-canonico-sabores";
import { saboresEstoque, categoriaSaborPorSlug, type CategoriaSaborEstoque } from "@/lib/catalogo-sabores-estoque";
import { precoPositivo } from "@/lib/configuracao-comercial";
import { PRECOS_REFERENCIA_POR_CATEGORIA_SABOR } from "@/lib/pdv-modalidades";
import { CombosProntosCardapio } from "@/components/combos-prontos-cardapio";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Néia Salgados — Peça salgados com entrega rápida" },
      {
        name: "description",
        content:
          "Cardápio de salgados fritos, assados, congelados, mini salgados, kits para festa e bebidas com entrega em casa.",
      },
      { property: "og:title", content: "Néia Salgados — Delivery de salgados" },
      {
        property: "og:description",
        content: "Salgados quentinhos, kits para festa e bebidas entregues na sua porta.",
      },
    ],
  }),
  component: Home,
});

function Home() {
  const { data: categorias, isLoading: loadingCats } = useCategorias();
  const { data: produtos, isLoading: loadingProds } = useProdutos();
  const { data: avaliacoes } = useAvaliacoes();
  const { configuracoesProdutos, configuracaoModalidades, vinculos } = useCatalogoComercialLocal();
  const { user } = useSession();
  const { staffOnly, painel } = useStaffOnly();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { subtotal, totalItens } = useCart();
  const [busca, setBusca] = useState("");
  const [catAtiva, setCatAtiva] = useState<string | null>(null);
  const carregando = loadingCats || loadingProds;
  const { itens: heroItens, carregando: heroCarregando } = useHeroCarousel();
const { data: lojaConfig } = useLojaConfig();
const { data: cfgCalculadora } = useCalculadoraConfig();
const prazos = prazosAtendimento(lojaConfig);
const telefoneLoja = (lojaConfig?.telefone ?? "").trim() || (cfgCalculadora?.zap_contato ?? "").trim();

  useEffect(() => {
    if (staffOnly && painel) navigate({ to: painel, replace: true });
  }, [staffOnly, painel, navigate]);

  // Link rastreável de campanha (?campanha=xxx): guarda a origem p/ atribuir o pedido depois.
  useEffect(() => {
    try {
      const camp = new URLSearchParams(window.location.search).get("campanha");
      if (camp) {
        const slug = camp.slice(0, 60);
        localStorage.setItem("neia-campanha", slug);
        const chave = `neia-clique-${slug}`;
        if (!sessionStorage.getItem(chave)) {
          sessionStorage.setItem(chave, "1");
          void supabase.from("campanha_cliques").insert({ slug }).then(() => undefined, () => undefined);
        }
      }
    } catch {
      /* ignore */
    }
  }, []);

  function compartilhar() {
    const url = `${window.location.origin}/`;
    const texto = "Cardápio Néia Salgados — salgados, combos e kits para festa!";
    if (typeof navigator !== "undefined" && (navigator as any).share) {
      (navigator as any).share({ title: "Néia Salgados", text: texto, url }).catch(() => undefined);
    } else {
      window.open(`https://wa.me/?text=${encodeURIComponent(`${texto} ${url}`)}`, "_blank", "noopener");
    }
  }

  const { data: favoritos } = useQuery({
    queryKey: ["favoritos", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.from("favoritos").select("produto_id");
      if (error) throw error;
      return (data ?? []).map((f: { produto_id: string }) => f.produto_id);
    },
  });

  const idsVinculados = useMemo(() => vinculos.map((vinculo) => vinculo.produtoId).sort(), [vinculos]);
  const { data: saldosCanonicos } = useQuery({
    queryKey: ["cardapio-saldos-canonicos", idsVinculados],
    enabled: idsVinculados.length > 0,
    queryFn: ({ signal }) => consultarSaldosCanonicosProdutos(idsVinculados, signal),
  });
  const chavePorProduto = useMemo(() => new Map(vinculos.map((vinculo) => [vinculo.produtoId, vinculo.chave])), [vinculos]);
  const categoriaPorChave = useMemo(() => new Map<string, CategoriaSaborEstoque>(saboresEstoque.map(([chave, categoria]) => [chave, categoria])), []);
  const chaveOficialPorCategoria = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const [chave, categoria] of saboresEstoque) mapa.set(categoria, chave);
    return mapa;
  }, []);

  const notas = useMemo(() => {
    const map = new Map<string, { soma: number; qtd: number }>();
    for (const a of avaliacoes ?? []) {
      const cur = map.get(a.produto_id) ?? { soma: 0, qtd: 0 };
      map.set(a.produto_id, { soma: cur.soma + a.nota, qtd: cur.qtd + 1 });
    }
    return map;
  }, [avaliacoes]);

  async function toggleFavorito(produtoId: string) {
    if (!user) {
      toast.info("Um instante — preparando seu acesso para favoritar...");
      return;
    }
    if (favoritos?.includes(produtoId)) {
      await supabase.from("favoritos").delete().eq("produto_id", produtoId).eq("user_id", user.id);
    } else {
      await supabase.from("favoritos").insert({ produto_id: produtoId, user_id: user.id });
    }
    queryClient.invalidateQueries({ queryKey: ["favoritos"] });
  }

  const termo = busca.trim().toLowerCase();
  const listaFiltrada = (produtos ?? []).filter((p) =>
    configuracoesProdutos[p.id]?.disponivelCardapio !== false &&
    (termo
      ? p.nome.toLowerCase().includes(termo) || (p.descricao ?? "").toLowerCase().includes(termo)
      : true),
  );

  const catsVisiveis = (categorias ?? []).filter((c) => !catAtiva || c.id === catAtiva);
  const slugPorId = useMemo(() => new Map((categorias ?? []).map((c) => [c.id, c.slug])), [categorias]);
  const ofertas = useMemo(() => (produtos ?? []).filter((p) => isPromoAtiva(p) && p.disponivel && configuracoesProdutos[p.id]?.disponivelCardapio !== false), [produtos, configuracoesProdutos]);
  const destaques = useMemo(() => (produtos ?? []).filter((p) => p.destaque && p.disponivel && configuracoesProdutos[p.id]?.disponivelCardapio !== false), [produtos, configuracoesProdutos]);
  function propsComercial(p: NonNullable<typeof produtos>[number]) {
    const saborChaveLocal = chavePorProduto.get(p.id);
    const configuracao = configuracoesProdutos[p.id];
    const categoria = saborChaveLocal ? categoriaPorChave.get(saborChaveLocal) : undefined;
    const slugCategoria = slugPorId.get(p.categoria_id) ?? "";
    // E02.7: o cardápio resolve a categoria oficial de sabor pelo cadastro do
    // produto (slug da categoria), sem depender exclusivamente do vínculo local.
    const categoriaSabor = categoria ?? categoriaSaborPorSlug(slugCategoria);
    const saborChave =
      saborChaveLocal ?? (categoriaSabor ? chaveOficialPorCategoria.get(categoriaSabor) : undefined);
    const base = precoPositivo(precoFinal(p));
    const habilitadoPreco = configuracao?.vendaSabor50 !== false;
    const preco50 =
      saborChave && habilitadoPreco
        ? precoPositivo(configuracao?.precoSabor50) ??
          (categoriaSabor ? precoPositivo(configuracaoModalidades.vendaSabor50[categoriaSabor]) : null) ??
          // E02.7: referência oficial por porção de 50 (nunca o preço unitário
          // legado do cadastro, que é o valor por unidade física).
          (categoriaSabor ? PRECOS_REFERENCIA_POR_CATEGORIA_SABOR[categoriaSabor] : null) ??
          (base === null ? null : base * 50)
        : null;
    return {
      configuracao,
      saborChave,
      preco50,
      estoqueCanonico: saborChave ? saldosCanonicos?.[p.id]?.disponivel ?? null : undefined,
    };
  }

  if (staffOnly) {
    return <p className="p-10 text-center text-muted-foreground">Abrindo seu painel...</p>;
  }

  return (
    <div>
      {/* HOMO-CLIENTE-14: um único banner principal. Com slides ativos em
          hero_carousel, o carrossel OCUPA o hero; sem slides, mantém-se o
          fallback estático aprovado. Nunca há dois blocos gigantes. */}
      {heroItens.length > 0 || heroCarregando ? (
        <HeroCarousel itens={heroItens} carregando={heroCarregando} />
      ) : (
      <section className="relative h-[320px] w-full overflow-hidden sm:h-[420px]">
        <img
          src={hero}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 size-full scale-110 object-cover blur-2xl"
        />
        <img
          src={hero}
          alt="Bandeja de salgados variados"
          width={1600}
          height={912}
          className="relative size-full object-contain"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-foreground/80 via-foreground/35 to-transparent" />
        <div className="absolute inset-y-0 left-0 w-full max-w-2xl bg-gradient-to-r from-foreground/70 to-transparent sm:w-3/5" />
        <div className="absolute inset-0 flex items-center">
          <div className="mx-auto w-full max-w-6xl px-4">
            <div className="max-w-lg text-background">
              <h1 className="font-display text-3xl leading-tight text-white sm:text-5xl">
                Salgados quentinhos na sua porta
              </h1>
              <p className="mt-3 text-sm text-white/85 sm:text-base">
                Fritos, assados, congelados e kits para festa. Peça agora e receba em minutos.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-white/85 sm:text-sm">
                <span className="flex items-center gap-1.5">
                  <Clock className="size-4" /> Retirada: {prazos.retiradaMin} a {prazos.retiradaMax} min
                </span>
                <span className="flex items-center gap-1.5">
                  <Truck className="size-4" /> Entrega: {prazos.entregaMin} a {prazos.entregaMax} min
                </span>
                <span className="flex items-center gap-1.5" data-testid="banner-taxa-entrega">
                  <Truck className="size-4" /> Taxa mínima de entrega: {brl(TAXA_ENTREGA)} — valor calculado conforme endereço.
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="size-4" /> Pagamento na entrega ou PIX
                </span>
                <button
                  type="button"
                  onClick={compartilhar}
                  className="flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 font-semibold text-white backdrop-blur hover:bg-white/30"
                >
                  <Share2 className="size-4" /> Compartilhar
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
      )}

      {/* Faixa compacta: mantém taxa/prazos sem criar um segundo hero. */}
      <div
        className="border-b border-[#F0D9A8] bg-[#FFFBF4] px-4 py-2 text-center text-[11px] text-[#60524C] sm:text-xs"
        data-testid="faixa-entrega"
      >
        Retirada: {prazos.retiradaMin} a {prazos.retiradaMax} min · Entrega: {prazos.entregaMin} a {prazos.entregaMax} min · Taxa mínima de entrega: {brl(TAXA_ENTREGA)} — valor calculado conforme endereço.
      </div>

      <div className="sticky top-16 z-40 border-b border-border/60 bg-background/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar no cardápio..."
              className="pl-9"
            />
          </div>
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setCatAtiva(null)}
              className={cn(
                "shrink-0 rounded-full border border-border px-3 py-1.5 text-sm transition-colors",
                !catAtiva ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
              )}
            >
              Tudo
            </button>
            {(categorias ?? []).map((c) => (
              <button
                key={c.id}
                onClick={() => setCatAtiva(c.id)}
                className={cn(
                  "shrink-0 rounded-full border border-border px-3 py-1.5 text-sm transition-colors",
                  catAtiva === c.id ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
                )}
              >
                {c.nome}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-6 pb-28" id="cardapio">
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <Link
            to="/combo"
            className="brand-gradient flex items-center gap-3 rounded-2xl p-4 text-white shadow-[var(--shadow-card)]"
          >
            <span className="rounded-xl bg-white/20 p-2">
              <Package className="size-5" />
            </span>
            <span className="flex-1">
              <span className="block font-display text-lg leading-tight">Monte seu combo</span>
              <span className="block text-xs text-white/85">Misture sabores à vontade — total por categoria em múltiplos de 50</span>
            </span>
            <ArrowRight className="size-5" />
          </Link>
          <Link
            to="/calculadora"
            className="brand-gradient flex items-center gap-3 rounded-2xl p-4 text-white shadow-[var(--shadow-card)]"
          >
            <span className="rounded-xl bg-white/20 p-2">
              <Calculator className="size-5" />
            </span>
            <span className="flex-1">
              <span className="block font-display text-lg leading-tight">Orçamento de salgados</span>
              <span className="block text-xs text-white/85">Calculamos a quantidade e o valor — fornecemos só os salgados, sem buffet</span>
            </span>
            <ArrowRight className="size-5" />
          </Link>
        </div>

        <nav aria-label="Atalhos" className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Atalho href="#cardapio" icon={<ShoppingBag className="size-4" />} texto="Fazer pedido" />
          <Atalho to="/calculadora" icon={<Calculator className="size-4" />} texto="Calcular quantidade" />
          <Atalho to="/conta" icon={<RotateCcw className="size-4" />} texto="Repetir pedido" />
          <Atalho to="/conta" icon={<Heart className="size-4" />} texto="Favoritos" />
          <Atalho to="/conta" icon={<Receipt className="size-4" />} texto="Meus pedidos" />
          {telefoneLoja ? (
            <a
              href={whatsappLink(telefoneLoja, "Olá! Vim pelo site e quero fazer um pedido.")}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[56px] items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-muted"
            >
              <MessageCircle className="size-4 text-primary" />
              Falar no WhatsApp
            </a>
          ) : null}
        </nav>

        {carregando ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Carregando cardápio">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex animate-pulse flex-col overflow-hidden rounded-2xl border border-border bg-card">
                <div className="aspect-[4/3] w-full bg-muted" />
                <div className="space-y-2 p-3">
                  <div className="h-4 w-2/3 rounded bg-muted" />
                  <div className="h-3 w-full rounded bg-muted" />
                  <div className="h-5 w-1/3 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : null}
        {!carregando && !termo && !catAtiva ? (
          <>
            {ofertas.length > 0 ? (
              <section className="mb-8" aria-label="Ofertas da semana">
                <h2 className="mb-3 font-display text-2xl">🔥 Ofertas da semana</h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {ofertas.slice(0, 8).map((p) => (
                    <ProductCard
                      key={p.id}
                      produto={p}
                      slugCategoria={slugPorId.get(p.categoria_id) ?? ""}
                      nota={(() => { const n = notas.get(p.id); return n ? n.soma / n.qtd : null; })()}
                      favorito={favoritos?.includes(p.id)}
                      onToggleFavorito={() => toggleFavorito(p.id)}
                       {...propsComercial(p)}
                    />
                  ))}
                </div>
              </section>
            ) : null}
            {destaques.length > 0 ? (
              <section className="mb-8" aria-label="Destaques">
                <h2 className="mb-3 font-display text-2xl">⭐ Destaques</h2>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {destaques.slice(0, 8).map((p) => (
                    <ProductCard
                      key={p.id}
                      produto={p}
                      slugCategoria={slugPorId.get(p.categoria_id) ?? ""}
                      nota={(() => { const n = notas.get(p.id); return n ? n.soma / n.qtd : null; })()}
                      favorito={favoritos?.includes(p.id)}
                      onToggleFavorito={() => toggleFavorito(p.id)}
                       {...propsComercial(p)}
                    />
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : null}
        {!carregando && !termo && !catAtiva ? <CombosProntosCardapio /> : null}
        {!carregando
          ? catsVisiveis.map((cat) => {
              const itens = listaFiltrada.filter((p) => p.categoria_id === cat.id);
              if (itens.length === 0) return null;
              return (
                <section key={cat.id} className="mb-8">
                  <h2 className="mb-3 font-display text-2xl">{cat.nome}</h2>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                    {itens.map((p) => {
                      const n = notas.get(p.id);
                      return (
                        <ProductCard
                          key={p.id}
                          produto={p}
                          slugCategoria={cat.slug}
                          nota={n ? n.soma / n.qtd : null}
                          favorito={favoritos?.includes(p.id)}
                          onToggleFavorito={() => toggleFavorito(p.id)}
                       {...propsComercial(p)}
                        />
                      );
                    })}
                  </div>
                </section>
              );
            })
          : null}

        {!carregando && listaFiltrada.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-muted-foreground">
              {termo ? `Nenhum produto encontrado para “${busca.trim()}”.` : "Nenhum produto encontrado."}
            </p>
            {termo ? (
              <Button variant="outline" className="mt-4" onClick={() => { setBusca(""); setCatAtiva(null); }}>
                Limpar busca
              </Button>
            ) : null}
          </div>
        ) : null}

        <section className="mb-8 rounded-2xl border border-border bg-card p-5" aria-label="Como funciona">
          <h2 className="font-display text-2xl">Como funciona</h2>
          <ol className="mt-3 grid gap-3 sm:grid-cols-3">
            <li className="rounded-xl bg-muted p-4 text-sm"><p className="font-bold">1. Escolha seus salgados</p><p className="mt-1 text-muted-foreground">Escolha produtos e sabores no cardápio ou monte seu combo.</p></li>
            <li className="rounded-xl bg-muted p-4 text-sm"><p className="font-bold">2. Monte seu pedido</p><p className="mt-1 text-muted-foreground">Combine sabores em múltiplos de 50. Congelados vendem por unidade.</p></li>
            <li className="rounded-xl bg-muted p-4 text-sm"><p className="font-bold">3. Receba em casa</p><p className="mt-1 text-muted-foreground">Informe endereço, escolha PIX ou pagamento na entrega e receba.</p></li>
          </ol>
        </section>

        <section className="mb-4 flex flex-wrap gap-2 text-xs sm:text-sm" aria-label="Informações de confiança">
          <span className="rounded-full border border-border bg-card px-3 py-1.5" title="Prazos cadastrados pela loja, sujeitos à disponibilidade operacional">🚚 Retirada: {prazos.retiradaMin}–{prazos.retiradaMax} min · Entrega: {prazos.entregaMin}–{prazos.entregaMax} min</span>
          <span className="rounded-full border border-border bg-card px-3 py-1.5">📦 Pedidos para festas e eventos</span>
          <span className="rounded-full border border-border bg-card px-3 py-1.5">🔢 Combos a partir de 50 unidades</span>
          <span className="rounded-full border border-border bg-card px-3 py-1.5">🧊 Congelados vendidos por unidade</span>
          <span className="rounded-full border border-border bg-card px-3 py-1.5">💳 PIX e pagamento na entrega</span>
        </section>
      </div>

      {totalItens > 0 ? (
        <div className="fixed inset-x-0 bottom-4 z-40 mx-auto hidden w-[min(100%-2rem,32rem)] md:block">
          <Button asChild size="lg" className="w-full justify-between shadow-[var(--shadow-float)]">
            <Link to="/carrinho">
              <span className="flex items-center gap-2">
                <ShoppingBag className="size-4" /> Ver carrinho ({totalItens})
              </span>
              <span>{brl(subtotal)}</span>
            </Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function Atalho({ to, href, icon, texto }: { to?: string; href?: string; icon: React.ReactNode; texto: string }) {
  const classe =
    "flex min-h-[56px] items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium transition-colors hover:bg-muted";
  const conteudo = (
    <>
      <span className="text-primary">{icon}</span>
      {texto}
    </>
  );
  if (href) {
    return (
      <a href={href} className={classe}>
        {conteudo}
      </a>
    );
  }
  return (
    <Link to={to ?? "/"} className={classe}>
      {conteudo}
    </Link>
  );
}
