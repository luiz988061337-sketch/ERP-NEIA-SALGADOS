import { projetarProdutosComerciais, useCatalogoComercialBanco } from "@/lib/catalogo-comercial-banco";
import { horaPrometida, limitePrometido } from "@/lib/prazo-pedido";
import { ErroAcessoPainel } from "@/components/admin/acesso-painel";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Droplet,
  Flame,
  LayoutGrid,
  Minus,
  Plus,
  ReceiptText,
  Search,
  Settings,
  Package,
  Pencil,
  Snowflake,
  TicketPercent,
  Trash2,
  Truck,
  UtensilsCrossed,
  ChartColumn,
  ClipboardList,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AdminShell } from "@/components/admin/admin-shell";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";
import { brl, dataHora, PAGAMENTO_LABEL } from "@/lib/format";
import { useRoles, useSession } from "@/lib/session";
import {
  precoFinal,
  tipoVendaProduto,
  useCategorias,
  useProdutos,
  imagemProduto,
} from "@/lib/catalog";
import { calcTotals, isMultiploCombo } from "@/lib/totals";
import { regraQuantidade } from "@/lib/quantidade";
import { decidirCriacaoAtomica, type RpcClient } from "@/lib/criacao-atomica";
import {
  ATTESTACAO_PDV_0144,
  registrarVendaPdvAtomica,
  verificarRecuperacaoPdv,
  type ClienteRpcPdv,
} from "@/lib/pdv-venda-atomica";
import { BUILD_DE_CORTE, BUILD_PDV_CONTRATO_0144 } from "@/lib/corte";
import {
  avaliarRecebimentoPdv,
  mensagemRecebimentoPdv,
  pagamentosAoAlternarModo,
  rotuloSituacaoPagamentoPdv,
  trocoRecebimentoPdv,
  type ModoRecebimentoPdv,
} from "@/lib/pdv-recebimento";
import { logAdmin } from "@/lib/operacao";
import { executarAceiteAtendente } from "@/lib/atendente-aceite";
import { RecebimentoPdvVisualV01 } from "@/components/admin/recebimento-visual-v01";
import { SeletorQuantidade } from "@/components/pdv/seletor-quantidade";
import { isPromoAtiva } from "@/lib/catalog";
import {
  categoriasProdutosSalgados,
  categoriasSaboresEstoque,
  normalizarNomeSabor,
  saboresEstoque,
} from "@/lib/catalogo-sabores-estoque";
import { componentesValidos, somaComponentes } from "@/lib/combo-componentes";
import {
  carregarConfiguracaoModalidades,
  carregarConfiguracoesProdutos,
  EVENTO_CATALOGO_LOCAL,
  precoPositivo,
} from "@/lib/configuracao-comercial";
import { PASSO_COMBO } from "@/lib/totals";
import {
  CATEGORIAS_PDV,
  validarMonteCombo,
  validarQuantidadeModalidade,
  consumoFisicoPorChave,
  itensBloqueadosParaContratoAtual,
  reescalarComponentes,
  categoriasPDVParaProduto,
  itemDeCombo,
  itemDeSabor,
  itemParaCriacaoAtomica,
  regraQuantidadeModalidade,
  rotuloQuantidadeComercial,
  mensagemEstoqueInsuficiente,
  type ItemModalidadePDV,
  type ModalidadePDV,
  type SelecaoSaborCombo,
} from "@/lib/pdv-modalidades";
import {
  carregarCombosLocais,
  carregarVinculos,
  componentesDoCombo,
  confirmarComboLocal,
  mapaChaveParaProduto,
  mapaProdutoParaChave,
  SUGESTOES_CONFIRMADAS,
  type VinculoManual,
} from "@/lib/vinculos-operacionais";
import { validarComboCadastro, type ComboCadastro } from "@/lib/combo-cadastro";

export const Route = createFileRoute("/pdv")({
  head: () => ({ meta: [{ title: "PDV Balcão — Néia Salgados" }] }),
  component: PDV,
});

type Item = {
  /** Chave estável da linha: evita colisão entre sabores/combos sem produto. */
  id: string;
  produto_id: string;
  nome: string;
  imagem: string;
  preco: number;
  /** Quantidade FÍSICA. Um combo de 50 vale 50 salgados, nunca 1. */
  quantidade: number;
  passo: number;
  modalidade: ModalidadePDV;
  saborChave: string | null;
  categoriaSabor: string | null;
  componentes: ItemModalidadePDV["componentes"];
  composicaoBase?: ItemModalidadePDV["composicaoBase"] | undefined;
  baseQuantidade?: number | undefined;
  disponivel: number | null;
};

type PagamentoPdv = {
  id: number;
  meio: string;
  valor: string;
  entregue: string;
  confirmado: boolean;
  /**
   * Valor sugerido automaticamente pelo botão de meio de pagamento.
   * Não é um adiantamento intencional e pode ser descartado ao alternar para
   * "Pagar na retirada". Qualquer edição do valor, do troco ou da confirmação
   * transforma a linha em recebimento informado pelo operador.
   */
  valorAutomatico: boolean;
};

type InconclusoPdv = {
  pedidoId: string;
  chaves: string[];
};

function novoPagto(meio: string, valor = "", valorAutomatico = false): PagamentoPdv {
  return {
    id: Date.now() + Math.random(),
    meio,
    valor,
    // Valor entregue nunca é presumido: o operador informa o que recebeu.
    entregue: "",
    confirmado: false,
    valorAutomatico,
  };
}

function mensagemErroVendaPdv(resultado: {
  status?: string | undefined;
  detalhe?: string | undefined;
  motivo?: string | undefined;
}): string {
  if (resultado.status === "caixa_fechado")
    return "Abra o caixa antes de receber em dinheiro.";
  if (resultado.status === "confirmacao_efetiva_requerida")
    return "Confirme efetivamente Pix, crédito ou débito antes de finalizar.";
  if (resultado.status === "nao_autorizado")
    return "Seu perfil precisa da capacidade de receber pagamentos.";
  if (resultado.status === "soma_pagamentos_divergente")
    return "A soma dos pagamentos não fecha com o total da venda.";
  if (resultado.status === "ja_criado_legado")
    return "Este pedido já existe no fluxo antigo. Não foi registrado novo pagamento.";
  if (resultado.status === "idempotencia_divergente_sessao")
    return "A mesma venda já estava vinculada a outra sessão de caixa.";
  return resultado.detalhe || resultado.status || resultado.motivo || "Não foi possível finalizar a venda.";
}

const ICONES_CATEGORIA: Record<string, typeof LayoutGrid> = {
  todos: LayoutGrid,
  promocoes: TicketPercent,
  gourmet: UtensilsCrossed,
  "monte-combo": Package,
  "fritos-50": Droplet,
  "pasteis-50": UtensilsCrossed,
  "assados-50": Flame,
  "pizzas-50": Package,
  "empadas-50": Package,
  congelados: Snowflake,
  "combos-prontos": Package,
  refrigerantes: Droplet,
};

const CATEGORIAS = [
  { id: "todos", label: "Todos", icon: LayoutGrid },
  ...CATEGORIAS_PDV.map((categoria) => ({
    id: categoria.id,
    label: categoria.rotulo,
    icon: ICONES_CATEGORIA[categoria.id] ?? Package,
  })),
] as const;

function categoriasDoProduto(p: any, slug: string): string[] {
  const ids = categoriasPDVParaProduto({
    slug,
    nome: String(p?.nome ?? ""),
    promocaoAtiva: isPromoAtiva(p),
    gourmet: !!p?.gourmet,
  });
  if (slug.includes("combo") || slug.includes("kit")) ids.push("combos-prontos");
  return ids;
}

const NOMES_SABORES_OFICIAIS = new Set(
  saboresEstoque.flatMap((sabor) => sabor.slice(2).map((nome) => normalizarNomeSabor(nome))),
);

function ehSalgadoPreparado(p: any, slug: string, vinculado: boolean): boolean {
  const normalizado = slug.toLowerCase();
  if (["congelad", "bebida", "refrigerante", "combo", "kit"].some((termo) => normalizado.includes(termo))) {
    return false;
  }
  return (
    vinculado ||
    categoriasProdutosSalgados.includes(normalizado) ||
    NOMES_SABORES_OFICIAIS.has(normalizarNomeSabor(String(p?.nome ?? "")))
  );
}

function agoraSP(): Date {
  return new Date();
}

/**
 * Tela do PDV/Balcão.
 *
 * `preview` existe apenas para a conferência visual (rota /preview-l2-pdv):
 * injeta catálogo fictício local e não exige sessão — nenhuma escrita no
 * Supabase acontece nesse modo. Na rota real (/pdv) o comportamento é
 * exatamente o de sempre (sessão, papéis, estoque, pedido e impressão).
 */
export function PDV({
  preview = false,
  produtosInjetados,
  categoriasInjetadas,
  saldosInjetados,
}: {
  preview?: boolean;
  produtosInjetados?: any[];
  categoriasInjetadas?: any[];
  /** Somente ensaios isolados: disponibilidade canônica explícita por sabor_chave. */
  saldosInjetados?: Readonly<Record<string, number | null>>;
} = {}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, loading } = useSession();
  const { data: roles, isError: erroAcesso, refetch: refetchAcesso, isFetching: verificandoAcesso } = useRoles(user?.id);
  const permitido = preview ? true : roles?.includes("admin") || roles?.includes("atendente");
  const { data: produtosHook, isPending: carregandoProdutos, isError: erroProdutos } = useProdutos(!preview && !!permitido);
  const { data: categoriasHook, isPending: carregandoCategorias, isError: erroCategorias } = useCategorias(!preview && !!permitido);
  const catalogo = useCatalogoComercialBanco("pdv", !preview && !!permitido);
  const produtos = useMemo(() => preview ? produtosInjetados : projetarProdutosComerciais(produtosHook, catalogo), [preview, produtosInjetados, produtosHook, catalogo.produtos]);
  const categorias = categoriasInjetadas ?? categoriasHook;

  const [cat, setCat] = useState<string>("todos");
  const [busca, setBusca] = useState("");
  const [itens, setItens] = useState<Item[]>([]);
  const [pagtos, setPagtos] = useState<PagamentoPdv[]>([novoPagto("pix", "", true)]);
  const [modoRecebimento, setModoRecebimento] = useState<ModoRecebimentoPdv>("agora");
  /** Na retirada os campos de pagamento só aparecem quando há adiantamento. */
  const [adiantamentoAberto, setAdiantamentoAberto] = useState(false);
  const [formaPrevista, setFormaPrevista] = useState("dinheiro");
  const [inconcluso, setInconcluso] = useState<InconclusoPdv | null>(null);
  const [nomeCli, setNomeCli] = useState("");
  const [telCli, setTelCli] = useState("");
  const [tel2Cli, setTel2Cli] = useState("");
  const [endCli, setEndCli] = useState("");
  const [agendadoPara, setAgendadoPara] = useState("");
  const [descontoLib, setDescontoLib] = useState(false);
  const [desconto, setDesconto] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [ultimos, setUltimos] = useState<Item[]>([]);
  const [painel, setPainel] = useState<"venda" | "pedidos" | "vendas" | "config">("venda");
  const [soFavoritos] = useState(false);
  const [relogio, setRelogio] = useState(agoraSP());
  // E02.2 — estado local das modalidades. Nenhum destes valores é gravado no
  // banco nesta etapa; vínculos são confirmados manualmente pelo operador.
  const [vinculosLocais, setVinculos] = useState<VinculoManual[]>(() => carregarVinculos());
  const vinculos = preview ? vinculosLocais : catalogo.vinculos;
  const [combosPreview, setCombosLocais] = useState<ComboCadastro[]>(() => carregarCombosLocais());
  const combosLocais = preview ? combosPreview : catalogo.combos;
  const [saborSelecionado, setSaborSelecionado] = useState("");
  const [monteCategoria, setMonteCategoria] = useState("fritos");
  const [selecoesMonte, setSelecoesMonte] = useState<Record<string, number>>({});
  const [rascunhosMonte, setRascunhosMonte] = useState<Record<string, Record<string, number>>>({});
  const [montePendenteTroca, setMontePendenteTroca] = useState<string | null>(null);
  const [monteTentouAdicionar, setMonteTentouAdicionar] = useState(false);
  const [congeladoCategoria, setCongeladoCategoria] = useState("todas");
  const [edicaoMonteId, setEdicaoMonteId] = useState<string | null>(null);
  const [erroEdicaoMonte, setErroEdicaoMonte] = useState<string | null>(null);
  const [digitacao, setDigitacao] = useState<Record<string, string>>({});
  const [errosQtd, setErrosQtd] = useState<Record<string, string | null>>({});
  const [configuracoesPreview, setConfiguracoesProdutos] = useState(() => carregarConfiguracoesProdutos());
  const [modalidadesPreview, setConfiguracaoModalidades] = useState(() => carregarConfiguracaoModalidades());
  const configuracoesProdutos = preview ? configuracoesPreview : catalogo.configuracoesProdutos;
  const configuracaoModalidades = preview ? modalidadesPreview : catalogo.configuracaoModalidades;
  // Idempotência: mesma chave por tentativa; reenvio retorna o mesmo pedido.
  const chaveRef = useRef("");

  useEffect(() => {
    if (preview) return;
    if (!loading && !user) navigate({ to: "/auth", search: { redirect: "/pdv" }, replace: true });
  }, [loading, user, navigate, preview]);

  useEffect(() => {
    const t = setInterval(() => setRelogio(agoraSP()), 10000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!preview) return;
    const sincronizar = () => {
      setVinculos(carregarVinculos());
      setCombosLocais(carregarCombosLocais());
      setConfiguracoesProdutos(carregarConfiguracoesProdutos());
      setConfiguracaoModalidades(carregarConfiguracaoModalidades());
    };
    window.addEventListener(EVENTO_CATALOGO_LOCAL, sincronizar);
    window.addEventListener("storage", sincronizar);
    return () => {
      window.removeEventListener(EVENTO_CATALOGO_LOCAL, sincronizar);
      window.removeEventListener("storage", sincronizar);
    };
  }, [preview]);

  const slugPorCategoria = useMemo(
    () => new Map((categorias ?? []).map((c) => [c.id, c.slug ?? ""])),
    [categorias],
  );
  const produtoPorId = useMemo(
    () => new Map((produtos ?? []).map((p: any) => [String(p.id), p])),
    [produtos],
  );
  const saborPorChave = useMemo(() => mapaChaveParaProduto(vinculos), [vinculos]);
  const chavePorProduto = useMemo(() => mapaProdutoParaChave(vinculos), [vinculos]);
  const saldosCanonicosBanco = catalogo.saldos;
  const erroEstoqueCanonico = catalogo.consulta.isError;
  /** Estoque único: lotes/reservas; produtos.estoque nunca substitui o físico. */
  const saldosPorChave = useMemo(() => {
    const saldos = new Map<string, number | null>();
    for (const [chave] of saboresEstoque) {
      if (saldosInjetados !== undefined) {
        saldos.set(chave, Object.prototype.hasOwnProperty.call(saldosInjetados, chave) ? saldosInjetados[chave] ?? null : null);
        continue;
      }
      const produtoId = saborPorChave.get(chave);
      saldos.set(chave, produtoId ? saldosCanonicosBanco?.[produtoId]?.disponivel ?? null : null);
    }
    return saldos;
  }, [saldosInjetados, saborPorChave, saldosCanonicosBanco]);
  const consumoComandaPorChave = useMemo(
    () => consumoFisicoPorChave(itens, chavePorProduto),
    [itens, chavePorProduto],
  );
  const restantePorChave = useMemo(() => {
    const restante = new Map<string, number | null>();
    for (const [chave, disponivel] of saldosPorChave) {
      restante.set(chave, disponivel === null ? null : disponivel - (consumoComandaPorChave.get(chave) ?? 0));
    }
    return restante;
  }, [saldosPorChave, consumoComandaPorChave]);

  const grade = useMemo(() => {
    const t = busca.trim().toLowerCase();
    const categoriaAtiva = CATEGORIAS_PDV.find((item) => item.id === cat);
    return (produtos ?? []).filter((p: any) => {
      if (p.disponivel === false || configuracoesProdutos[String(p.id)]?.disponivelPdv === false) return false;
      if (soFavoritos && !p.destaque) return false;
      if (
        t &&
        !String(p.nome ?? "")
          .toLowerCase()
          .includes(t)
      )
        return false;
      const slug = slugPorCategoria.get(p.categoria_id) ?? "";
      if (cat === "todos" && ehSalgadoPreparado(p, slug, chavePorProduto.has(String(p.id)))) {
        return false;
      }
      if (categoriaAtiva && !categoriasDoProduto(p, slug).includes(cat)) return false;
      return true;
    });
  }, [produtos, slugPorCategoria, cat, busca, soFavoritos, chavePorProduto, configuracoesProdutos]);

  const saboresDaCategoria = useMemo(() => {
    const categoria = CATEGORIAS_PDV.find((item) => item.id === cat);
    if (!categoria?.categoriaSabor) return [];
    const termo = busca.trim().toLowerCase();
    return saboresEstoque
      .filter(([, categoriaSabor, nome]) =>
        categoriaSabor === categoria.categoriaSabor &&
        (!termo || nome.toLowerCase().includes(termo)),
      )
      .map(([chave, categoriaSabor, nome]) => {
        const produtoId = saborPorChave.get(chave) ?? null;
        const produto = produtoId ? (produtoPorId.get(produtoId) as any) : null;
        const configuracao = produtoId ? configuracoesProdutos[produtoId] : undefined;
        const preco50 = produtoId
          ? precoPositivo(configuracao?.precoSabor50) ??
            precoPositivo(configuracaoModalidades.vendaSabor50[categoriaSabor])
          : null;
        const disponivel = saldosPorChave.get(chave) ?? null;
        const restante = restantePorChave.get(chave) ?? null;
        const bloqueio = !produtoId
          ? "Vínculo pendente"
          : !produto || produto.disponivel === false || configuracao?.disponivelPdv === false
            ? "Produto indisponível no PDV"
            : configuracao?.vendaSabor50 === false
              ? "Venda por sabor desativada"
              : preco50 === null
                ? "Preço não configurado"
                : disponivel === null
                  ? "Estoque físico não cadastrado"
                  : restante === null || restante < PASSO_COMBO
                    ? `Restante insuficiente (${Math.max(0, restante ?? 0)} un.)`
                  : null;
        return {
          chave,
          categoria: categoriaSabor,
          nome,
          produtoId,
          produto,
          disponivel,
          restante,
          preco50,
          imagem: produto?.imagem_url
            ? imagemProduto(produto.imagem_url, slugPorCategoria.get(produto.categoria_id) ?? "")
            : null,
          bloqueio,
        };
      });
  }, [cat, busca, saborPorChave, saldosPorChave, restantePorChave, produtoPorId, configuracoesProdutos, configuracaoModalidades, slugPorCategoria]);

  /** Itens industriais/bebidas: mesma grade, com regra por unidade. */
  const produtosUnitarios = useMemo(() => {
    const categoria = CATEGORIAS_PDV.find((item) => item.id === cat);
    if (!categoria || !["congelados", "refrigerantes"].includes(categoria.id)) return [];
    return grade.filter((p: any) => {
      const slug = slugPorCategoria.get(p.categoria_id) ?? "";
      const ids = categoriasPDVParaProduto({
        slug,
        nome: String(p.nome ?? ""),
        promocaoAtiva: isPromoAtiva(p),
      });
      return ids.includes(categoria.id);
    });
  }, [grade, cat, slugPorCategoria]);

  /** Combos prontos exibidos no PDV (composição fixa e canal PDV ligado). */
  const combosProntosPdv = useMemo(
    () => combosLocais.filter((combo) => combo.composicao === "fixa" && combo.disponivelPdv !== false),
    [combosLocais],
  );

  const saboresCongelados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return saboresEstoque
      .filter(([chave, categoria, nome]) =>
        (congeladoCategoria === "todas" || categoria === congeladoCategoria) &&
        (!termo || nome.toLowerCase().includes(termo) || chave.includes(termo)),
      )
      .map(([chave, categoria, nome]) => {
        const produtoId = saborPorChave.get(chave) ?? null;
        const produto = produtoId ? (produtoPorId.get(produtoId) as any) : null;
        const slug = produto ? String(slugPorCategoria.get(produto.categoria_id) ?? "") : "";
        const configuracao = produtoId ? configuracoesProdutos[produtoId] : undefined;
        const preco = produtoId
          ? precoPositivo(configuracao?.precoCongelado) ??
            precoPositivo(configuracaoModalidades.congelados[categoria]) ??
            (preview && slug.includes("congelad") ? precoPositivo(precoFinal(produto)) : null)
          : null;
        const disponivel = saldosPorChave.get(chave) ?? null;
        const restante = restantePorChave.get(chave) ?? null;
        const bloqueio = !produtoId
          ? "Vínculo pendente"
          : !produto || produto.disponivel === false || configuracao?.disponivelPdv === false
            ? "Produto indisponível no PDV"
            : configuracao?.vendaCongelada !== true && (!preview || !slug.includes("congelad"))
              ? "Venda congelada desativada"
              : preco === null
                ? "Preço não configurado"
                : disponivel === null
                  ? "Estoque físico não cadastrado"
                  : restante === null || restante < 1
                    ? `Restante insuficiente (${Math.max(0, restante ?? 0)} un.)`
                  : null;
        return {
          chave,
          categoria,
          nome,
          produtoId,
          produto,
          disponivel,
          restante,
          preco,
          imagem: produto?.imagem_url ? imagemProduto(produto.imagem_url, slug) : null,
          bloqueio,
        };
      });
  }, [busca, congeladoCategoria, saborPorChave, produtoPorId, slugPorCategoria, configuracoesProdutos, configuracaoModalidades, saldosPorChave, restantePorChave]);

  const subtotal = itens.reduce((a, i) => a + i.preco * i.quantidade, 0);
  const calc = calcTotals({ subtotal, taxaEntrega: 0, desconto });

  const hojeISO = new Date().toISOString().slice(0, 10);
  const { data: vendasHoje } = useQuery({
    queryKey: ["pdv-vendas-hoje", hojeISO],
    enabled: !preview && !!permitido && (painel === "vendas" || painel === "pedidos"),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pedidos")
        .select(
          "id, numero, total, forma_pagamento, pagamento_status, status, created_at, cliente_nome, agendado_para, prazo_prometido_em",
        )
        .gte("created_at", `${hojeISO}T00:00:00`)
        .neq("status", "cancelado")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });

  const { data: sessaoCaixaPdv } = useQuery({
    queryKey: ["pdv-caixa-aberta"],
    enabled: !preview && !!permitido,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("caixa_sessoes")
        .select("id, aberta_em, saldo_inicial")
        .eq("status", "aberta")
        .order("aberta_em", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as { id: string; aberta_em: string; saldo_inicial: number } | null;
    },
  });

  const comandaN = String((vendasHoje?.length ?? 0) + 1).padStart(4, "0");

  // Regra dos Hooks: TODO hook fica ANTES de qualquer early-return de permissão
  // (roles muda de undefined para carregado e, se um hook vier depois do
  // return condicional, o React quebra a renderização por número de hooks
  // diferente entre renders).
  const totaisVendas = useMemo(() => {
    const lista = vendasHoje ?? [];
    const total = lista.reduce((s: number, v: any) => s + (Number(v.total) || 0), 0);
    const porMeio: Record<string, number> = {};
    for (const v of lista)
      porMeio[String(v.forma_pagamento ?? "?")] =
        (porMeio[String(v.forma_pagamento ?? "?")] ?? 0) + (Number(v.total) || 0);
    return { qtd: lista.length, total, porMeio };
  }, [vendasHoje]);

  function nomeCategoriaSabor(categoriaId: string): string {
    const nome = categoriasSaboresEstoque.find((categoria) => categoria.id === categoriaId)?.nome ?? categoriaId;
    return categoriaId === "empadas" ? "Mini Empadas" : nome;
  }

  function imagemSaborPorId(produtoId: string | null): string | null {
    const produto = produtoId ? (produtoPorId.get(produtoId) as any) : null;
    return produto?.imagem_url
      ? imagemProduto(produto.imagem_url, slugPorCategoria.get(produto.categoria_id) ?? "")
      : null;
  }

  function precoMonteConfigurado(categoriaId: string): number | null {
    const local = precoPositivo(
      configuracaoModalidades.monteCombo[categoriaId as keyof typeof configuracaoModalidades.monteCombo],
    );
    if (local !== null || !preview) return local;
    const alvo = normalizarNomeSabor(nomeCategoriaSabor(categoriaId));
    const categoria = (categorias as any[] | undefined)?.find((item) => {
      const nome = normalizarNomeSabor(String(item.nome ?? ""));
      return nome === alvo || (categoriaId === "empadas" && nome === "empadas");
    });
    return precoPositivo(categoria?.combo_preco_unit);
  }

  function validacaoComboParaVenda(combo: ComboCadastro) {
    return validarComboCadastro(
      combo,
      saboresEstoque.map(([chave, categoria, nome]) => ({
        chave,
        categoria,
        nome,
        produto_id: saborPorChave.get(chave) ?? null,
      })),
    );
  }

  function componentesComerciaisValidos(componentes: readonly { produtoId: string }[]): boolean {
    return componentes.every((componente) => {
      const produto = produtoPorId.get(componente.produtoId);
      return !!produto && produto.disponivel !== false && configuracoesProdutos[componente.produtoId]?.disponivelPdv !== false;
    });
  }

  function erroEstoqueCandidato(item: ItemModalidadePDV, ignorarId?: string): string | null {
    const outros = itens.filter((atual) => atual.id !== ignorarId);
    const consumoAtual = consumoFisicoPorChave(outros, chavePorProduto);
    const consumoCandidato = consumoFisicoPorChave([item], chavePorProduto);
    for (const [chave, solicitado] of consumoCandidato) {
      const disponivel = saldosPorChave.get(chave);
      const atual = consumoAtual.get(chave) ?? 0;
      if (disponivel === null || disponivel === undefined || atual + solicitado > disponivel) {
        const nome = saboresEstoque.find(([oficial]) => oficial === chave)?.[2] ?? chave;
        return mensagemEstoqueInsuficiente({ nome, atual, solicitado, disponivel });
      }
    }
    return null;
  }

  function inserirItem(item: ItemModalidadePDV) {
    const produto = produtoPorId.get(item.produtoId) as any;
    const disponivel = item.saborChave
      ? (saldosPorChave.get(item.saborChave) ?? null)
      : produto && produto.disponivel !== false
        ? Math.max(0, Math.floor(Number(produto.estoque ?? 0) || 0))
        : null;
    setItens((prev) => {
      const ex = prev.find((i) => i.id === item.id);
      if (ex) {
        const quantidade = ex.quantidade + item.quantidade;
        return prev.map((i) =>
          i.id === item.id
            ? {
                ...i,
                quantidade,
                componentes: reescalarComponentes(i, quantidade),
                nome: i.nome,
              }
            : i,
        );
      }
      return [
        ...prev,
        {
          id: item.id,
          produto_id: item.produtoId,
          nome: item.nome,
          imagem: item.imagem,
          preco: item.preco,
          quantidade: item.quantidade,
          passo: item.passo,
          modalidade: item.modalidade,
          saborChave: item.saborChave,
          categoriaSabor: item.categoriaSabor,
          componentes: [...item.componentes],
          composicaoBase: item.composicaoBase?.map((componente) => ({ ...componente })),
          baseQuantidade: item.baseQuantidade,
          disponivel,
        },
      ];
    });
  }

  /** Catálogo comercial (Modalidade A genérica): preserva o comportamento atual. */
  function adicionar(p: any) {
    const slug = slugPorCategoria.get(p.categoria_id) ?? "";
    if (ehSalgadoPreparado(p, slug, chavePorProduto.has(String(p.id)))) {
      toast.error("Salgado preparado não é vendido avulso. Use Venda por sabor ou Monte seu Combo.");
      return;
    }
    const regra = regraQuantidade(p, slug);
    const preco = Number(precoFinal(p));
    const chave = chavePorProduto.get(String(p.id)) ?? null;
    // Venda avulsa também respeita o estoque físico do produto (fail-closed).
    const disponivelFisico = Math.max(0, Math.floor(Number(p.estoque ?? 0) || 0));
    const consumidoProduto = itens
      .filter((atual) => atual.produto_id === String(p.id) && atual.componentes.length === 0)
      .reduce((soma, atual) => soma + atual.quantidade, 0);
    if (consumidoProduto + regra.passo > disponivelFisico) {
      toast.error(mensagemEstoqueInsuficiente({
        nome: String(p.nome ?? "Produto"),
        atual: consumidoProduto,
        solicitado: regra.passo,
        disponivel: disponivelFisico,
      }));
      return;
    }
    inserirItem({
      id: `produto:${p.id}`,
      produtoId: String(p.id),
      nome: String(p.nome ?? ""),
      imagem: imagemProduto(p.imagem_url, slug),
      quantidade: regra.passo,
      preco,
      passo: regra.passo,
      modalidade: "catalogo",
      categoriaSabor: null,
      saborChave: chave,
      componentes: [],
    });
  }

  /** Modalidade B — venda por sabor oficial, passo 50, estoque compartilhado. */
  function adicionarSabor(sabor: (typeof saboresDaCategoria)[number], texto: string) {
    const chave = `sabor:${sabor.chave}`;
    if (sabor.bloqueio || !sabor.produtoId || sabor.preco50 === null) {
      setErrosQtd((prev) => ({ ...prev, [chave]: sabor.bloqueio ?? "Preço não configurado" }));
      return;
    }
    const porcoesRestantes = sabor.restante === null ? null : Math.max(0, Math.floor(sabor.restante / PASSO_COMBO));
    const validacao = validarQuantidadeModalidade("sabor-50", texto, porcoesRestantes);
    if (!validacao.ok) {
      setErrosQtd((prev) => ({ ...prev, [chave]: validacao.erro }));
      return;
    }
    const item = itemDeSabor({
      id: `${chave}:p${Math.round(sabor.preco50 * 100)}`,
      produtoId: sabor.produtoId,
      nome: sabor.nome,
      imagem: sabor.imagem ?? "",
      quantidade: validacao.valor * PASSO_COMBO,
      precoPorUnidade: sabor.preco50 / PASSO_COMBO,
      modalidade: "sabor-50",
      categoriaSabor: sabor.categoria,
      saborChave: sabor.chave,
    });
    const erroEstoque = erroEstoqueCandidato(item);
    if (erroEstoque) {
      setErrosQtd((prev) => ({ ...prev, [chave]: erroEstoque }));
      return;
    }
    inserirItem(item);
    setErrosQtd((prev) => ({ ...prev, [chave]: null }));
  }

  /** Modalidade C — os mesmos 26 sabores, preço congelado e estoque por sabor. */
  function adicionarCongelado(sabor: (typeof saboresCongelados)[number], texto: string) {
    const chaveItem = `congelado:${sabor.chave}`;
    if (sabor.bloqueio || !sabor.produtoId || sabor.preco === null) {
      setErrosQtd((prev) => ({ ...prev, [chaveItem]: sabor.bloqueio ?? "Preço não configurado" }));
      return;
    }
    const validacao = validarQuantidadeModalidade("congelado", texto, sabor.restante);
    if (!validacao.ok) {
      setErrosQtd((prev) => ({ ...prev, [chaveItem]: validacao.erro }));
      return;
    }
    const item = itemDeSabor({
      id: chaveItem,
      produtoId: sabor.produtoId,
      nome: `${sabor.nome} congelado`,
      imagem: sabor.imagem ?? "",
      quantidade: validacao.valor,
      precoPorUnidade: sabor.preco,
      modalidade: "congelado",
      categoriaSabor: sabor.categoria,
      saborChave: sabor.chave,
    });
    const erroEstoque = erroEstoqueCandidato(item);
    if (erroEstoque) {
      setErrosQtd((prev) => ({ ...prev, [chaveItem]: erroEstoque }));
      return;
    }
    inserirItem(item);
    setErrosQtd((prev) => ({ ...prev, [chaveItem]: null }));
  }

  /** Modalidade E — refrigerantes por unidade, sem estoque de salgados. */
  function adicionarBebida(p: any, texto: string) {
    const slug = slugPorCategoria.get(p.categoria_id) ?? "";
    const disponivel = Math.max(0, Math.floor(Number(p.estoque ?? 0) || 0));
    const preco = precoPositivo(precoFinal(p));
    const validacao = validarQuantidadeModalidade("bebida", texto, disponivel);
    if (!validacao.ok || preco === null) {
      setErrosQtd((prev) => ({ ...prev, [`bebida:${p.id}`]: validacao.erro ?? "Preço não configurado" }));
      return;
    }
    const jaNaComanda = itens.find((item) => item.id === `bebida:${p.id}`)?.quantidade ?? 0;
    if (jaNaComanda + validacao.valor > disponivel) {
      setErrosQtd((prev) => ({ ...prev, [`bebida:${p.id}`]: `Somente ${disponivel} unidade(s) disponíveis.` }));
      return;
    }
    inserirItem(
      itemDeSabor({
        id: `bebida:${p.id}`,
        produtoId: String(p.id),
        nome: String(p.nome ?? ""),
        imagem: imagemProduto(p.imagem_url, slug),
        quantidade: validacao.valor,
        precoPorUnidade: preco,
        modalidade: "bebida",
        categoriaSabor: null,
        saborChave: "",
      }),
    );
    setErrosQtd((prev) => ({ ...prev, [`bebida:${p.id}`]: null }));
  }

  /** Modalidade D — combos prontos com composição cadastrada e confirmada. */
  function adicionarComboPronto(combo: ComboCadastro, texto: string) {
    const chave = `combo:${combo.id}`;
    const validacao = validarQuantidadeModalidade("combo-pronto", texto);
    if (!validacao.ok) {
      setErrosQtd((prev) => ({ ...prev, [chave]: validacao.erro }));
      return;
    }
    if (!combo.disponivel || combo.composicao !== "fixa" || !(Number(combo.preco) > 0)) {
      setErrosQtd((prev) => ({ ...prev, [chave]: "Combo indisponível ou sem preço configurado." }));
      return;
    }
    if (!validacaoComboParaVenda(combo).podeAtivar) {
      setErrosQtd((prev) => ({ ...prev, [chave]: "Categoria, composição ou vínculos do combo precisam de revisão." }));
      return;
    }
    const componentes = componentesDoCombo(combo, vinculos);
    const totalFisico = somaComponentes(componentes);
    if (!componentesComerciaisValidos(componentes)) {
      setErrosQtd((prev) => ({ ...prev, [chave]: "Há produto inativo ou indisponível no PDV na composição." }));
      return;
    }
    if (!componentesValidos(componentes, totalFisico) || totalFisico % PASSO_COMBO !== 0) {
      setErrosQtd((prev) => ({ ...prev, [chave]: "Composição física ou vínculos incompletos." }));
      return;
    }
    const item = itemDeCombo({
      id: `${chave}:p${Math.round(Number(combo.preco) * 100)}`,
      produtoId: "",
      nome: combo.nome,
      imagem: "",
      quantidade: validacao.valor * totalFisico,
      precoPorUnidade: Number(combo.preco) / totalFisico,
      modalidade: "combo-pronto",
      categoriaSabor: combo.categoria,
      saborChave: null,
      componentes,
    });
    const erroEstoque = erroEstoqueCandidato(item);
    if (erroEstoque) {
      setErrosQtd((prev) => ({ ...prev, [chave]: erroEstoque }));
      return;
    }
    inserirItem(item);
    setErrosQtd((prev) => ({ ...prev, [chave]: null }));
  }

  const selecoesMonteValidas = useMemo<SelecaoSaborCombo[]>(() => {
    const categoria = categoriasSaboresEstoque.find((item) => item.id === monteCategoria);
    const cadastros = combosLocais.filter((combo) => combo.composicao === "personalizada" && normalizarNomeSabor(combo.categoria) === normalizarNomeSabor(nomeCategoriaSabor(monteCategoria)));
    const configurado = cadastros.length > 0;
    const ativo = cadastros.find((combo) => combo.disponivel);
    const permitidos = configurado ? new Set(ativo?.saboresPermitidos ?? []) : null;
    return saboresEstoque
      .filter(([chave, categoriaSabor]) => categoriaSabor === monteCategoria && (!permitidos || permitidos.has(chave)))
      .map(([chave, categoriaSabor, nome]) => ({
        chave,
        nome,
        categoria: categoria?.nome ?? categoriaSabor,
        quantidade: Number(selecoesMonte[chave] ?? 0),
        produtoId: saborPorChave.get(chave) ?? null,
        disponivel: restantePorChave.get(chave) ?? null,
      }));
  }, [monteCategoria, selecoesMonte, saborPorChave, restantePorChave, combosLocais]);
  const validacaoMonte = useMemo(() => validarMonteCombo(selecoesMonteValidas), [selecoesMonteValidas]);
  const precoMonteAtual = precoMonteConfigurado(monteCategoria);
  const combosMonteInteiros = Math.floor(validacaoMonte.totalFisico / PASSO_COMBO);
  const progressoProximoCombo = validacaoMonte.totalFisico % PASSO_COMBO;
  const estoqueMontePendente = selecoesMonteValidas.some((sabor) => sabor.quantidade > 0 && sabor.disponivel === null);
  const monteCompletoValido = validacaoMonte.ok && precoMonteAtual !== null && !estoqueMontePendente;

  /** Modalidade A — Monte seu Combo, sem misturar categorias. */
  function adicionarMonteCombo() {
    setMonteTentouAdicionar(true);
    if (erroEdicaoMonte) {
      toast.error(erroEdicaoMonte);
      return;
    }
    if (!validacaoMonte.ok) {
      toast.error(validacaoMonte.erros[0] ?? validacaoMonte.avisos[0] ?? "Revise a composição do combo.");
      return;
    }
    const participacaoBloqueada = selecoesMonteValidas.find(
      (sabor) => sabor.quantidade > 0 && sabor.produtoId && configuracoesProdutos[sabor.produtoId]?.monteCombo === false,
    );
    if (participacaoBloqueada) {
      toast.error(`${participacaoBloqueada.nome}: participação no Monte seu Combo desativada.`);
      return;
    }
    const preco = precoMonteConfigurado(monteCategoria);
    if (preco === null) {
      toast.error("Preço não configurado para esta categoria do Monte seu Combo.");
      return;
    }
    const idEmEdicao = edicaoMonteId;
    const item = itemDeCombo({
      id: idEmEdicao ?? `monte:${monteCategoria}:${validacaoMonte.componentes.map((c) => `${c.produtoId}:${c.quantidade}`).join("|")}:p${Math.round(preco * 100)}`,
      produtoId: "",
      nome: `Combo de ${nomeCategoriaSabor(monteCategoria).toLocaleLowerCase("pt-BR")}`,
      imagem: "",
      quantidade: validacaoMonte.totalFisico,
      precoPorUnidade: preco / PASSO_COMBO,
      modalidade: "monte-combo",
      categoriaSabor: monteCategoria,
      saborChave: null,
      componentes: validacaoMonte.componentes,
    });
    const erroEstoque = erroEstoqueCandidato(item, idEmEdicao ?? undefined);
    if (erroEstoque) {
      toast.error(erroEstoque);
      return;
    }
    if (idEmEdicao) {
      setItens((prev) => prev.map((atual) => atual.id === idEmEdicao ? {
        ...atual,
        nome: item.nome,
        preco: item.preco,
        quantidade: item.quantidade,
        componentes: item.componentes,
        composicaoBase: item.composicaoBase,
        baseQuantidade: item.baseQuantidade,
        categoriaSabor: item.categoriaSabor,
      } : atual));
      toast.success("Composição atualizada sem duplicar o item.");
    } else {
      inserirItem(item);
    }
    setEdicaoMonteId(null);
    setErroEdicaoMonte(null);
    setSelecoesMonte({});
    setRascunhosMonte((prev) => {
      const proximo = { ...prev };
      delete proximo[monteCategoria];
      return proximo;
    });
    setMonteTentouAdicionar(false);
    setDigitacao((prev) => {
      const proximo = { ...prev };
      for (const sabor of selecoesMonteValidas) delete proximo[`monte:${sabor.chave}`];
      return proximo;
    });
  }

  function solicitarTrocaMonteCategoria(destino: string) {
    if (destino === monteCategoria) return;
    if (edicaoMonteId) {
      toast.error("Conclua ou cancele a edição antes de trocar a categoria.");
      return;
    }
    if (selecoesMonteValidas.some((sabor) => sabor.quantidade > 0)) {
      setMontePendenteTroca(destino);
      return;
    }
    trocarMonteCategoria(destino, false);
  }

  function trocarMonteCategoria(destino: string, descartar: boolean) {
    setRascunhosMonte((prev) => {
      const proximo = { ...prev };
      if (descartar) delete proximo[monteCategoria];
      else if (selecoesMonteValidas.some((sabor) => sabor.quantidade > 0)) {
        proximo[monteCategoria] = { ...selecoesMonte };
      }
      return proximo;
    });
    setSelecoesMonte(rascunhosMonte[destino] ?? {});
    setMonteCategoria(destino);
    setMontePendenteTroca(null);
    setMonteTentouAdicionar(false);
    setDigitacao((prev) => Object.fromEntries(Object.entries(prev).filter(([chave]) => !chave.startsWith("monte:"))));
    setErrosQtd((prev) => Object.fromEntries(Object.entries(prev).filter(([chave]) => !chave.startsWith("monte:"))));
  }

  function removerItem(id: string) {
    setItens((prev) => prev.filter((item) => item.id !== id));
    setDigitacao((prev) => ({ ...prev, [id]: "" }));
    setErrosQtd((prev) => ({ ...prev, [id]: null }));
    if (edicaoMonteId === id) setEdicaoMonteId(null);
  }

  function iniciarEdicaoMonte(item: Item) {
    if (item.modalidade !== "monte-combo" || !item.categoriaSabor) return;
    const quantidades: Record<string, number> = {};
    const textos: Record<string, string> = {};
    let pendente = false;
    for (const componente of item.composicaoBase ?? item.componentes) {
      const chave = chavePorProduto.get(componente.produtoId);
      if (!chave) pendente = true;
      else {
        quantidades[chave] = componente.quantidade;
        textos[`monte:${chave}`] = String(componente.quantidade);
      }
    }
    setMonteCategoria(item.categoriaSabor);
    setSelecoesMonte(quantidades);
    setDigitacao((prev) => ({ ...prev, ...textos }));
    setErroEdicaoMonte(pendente ? "Há componente sem vínculo confirmado. Revise o cadastro antes de salvar." : null);
    setEdicaoMonteId(item.id);
    setCat("monte-combo");
    setPainel("venda");
  }

  function cancelarEdicaoMonte() {
    setEdicaoMonteId(null);
    setErroEdicaoMonte(null);
    setSelecoesMonte({});
    setDigitacao((prev) => Object.fromEntries(Object.entries(prev).filter(([chave]) => !chave.startsWith("monte:"))));
  }

  function mudarQuantidadeComboPronto(item: Item, texto: string) {
    const validacao = validarQuantidadeModalidade("combo-pronto", texto);
    if (!validacao.ok) {
      setErrosQtd((prev) => ({ ...prev, [item.id]: validacao.erro }));
      return;
    }
    const combo = combosLocais.find((atual) => atual.id === item.id.replace(/^combo:/, "").replace(/:p\d+$/, ""));
    const componentes = combo ? componentesDoCombo(combo, vinculos) : [];
    const base = somaComponentes(componentes);
    if (!combo || !combo.disponivel || combo.composicao !== "fixa" || !(Number(combo.preco) > 0) || !validacaoComboParaVenda(combo).podeAtivar || !componentesComerciaisValidos(componentes) || !componentesValidos(componentes, base) || base % PASSO_COMBO !== 0) {
      setErrosQtd((prev) => ({ ...prev, [item.id]: "Cadastro, preço, categoria ou vínculos do combo ficaram indisponíveis." }));
      return;
    }
    const candidato = itemDeCombo({
      id: item.id,
      produtoId: "",
      nome: combo.nome,
      imagem: item.imagem,
      quantidade: validacao.valor * base,
      precoPorUnidade: Number(combo.preco) / base,
      modalidade: "combo-pronto",
      categoriaSabor: combo.categoria,
      saborChave: null,
      componentes,
    });
    const erroEstoque = erroEstoqueCandidato(candidato, item.id);
    if (erroEstoque) {
      setErrosQtd((prev) => ({ ...prev, [item.id]: erroEstoque }));
      return;
    }
    setItens((prev) => prev.map((atual) => atual.id === item.id ? {
      ...atual,
      nome: candidato.nome,
      preco: candidato.preco,
      quantidade: candidato.quantidade,
      categoriaSabor: candidato.categoriaSabor,
      componentes: candidato.componentes,
      composicaoBase: candidato.composicaoBase,
      baseQuantidade: candidato.baseQuantidade,
    } : atual));
    setDigitacao((prev) => ({ ...prev, [item.id]: "" }));
    setErrosQtd((prev) => ({ ...prev, [item.id]: null }));
  }

  function mudarQtd(id: string, texto: string) {
    const item = itens.find((i) => i.id === id);
    if (!item) return;
    if (/^0+$/.test(texto)) {
      removerItem(id);
      return;
    }
    if (item.componentes.length) {
      setErrosQtd((prev) => ({ ...prev, [id]: "Use Editar composição ou o seletor de combos; a edição física genérica está bloqueada." }));
      return;
    }
    const modalidadeValidacao: ModalidadePDV = item.modalidade === "catalogo"
      ? item.passo === PASSO_COMBO ? "sabor-50" : "bebida"
      : item.modalidade;
    const validacao = validarQuantidadeModalidade(modalidadeValidacao, texto);
    if (!validacao.ok) {
      setDigitacao((prev) => ({ ...prev, [id]: texto }));
      setErrosQtd((prev) => ({ ...prev, [id]: validacao.erro }));
      return;
    }
    const quantidade = modalidadeValidacao === "sabor-50" ? validacao.valor * PASSO_COMBO : validacao.valor;
    if (item.saborChave) {
      const consumoOutros = consumoFisicoPorChave(itens.filter((atual) => atual.id !== id), chavePorProduto);
      const atual = consumoOutros.get(item.saborChave) ?? 0;
      const disponivel = saldosPorChave.get(item.saborChave);
      if (disponivel === null || disponivel === undefined || atual + quantidade > disponivel) {
        setErrosQtd((prev) => ({ ...prev, [id]: mensagemEstoqueInsuficiente({
          nome: item.nome,
          atual,
          solicitado: quantidade,
          disponivel,
        }) }));
        return;
      }
    } else if (item.produto_id) {
      // Avulsos (bebida/catálogo) também não podem passar do estoque físico do produto.
      const produto = produtoPorId.get(item.produto_id) as any;
      const disponivel = produto && produto.disponivel !== false
        ? Math.max(0, Math.floor(Number(produto.estoque ?? 0) || 0))
        : null;
      const consumidoOutros = itens
        .filter((atual) => atual.id !== id && atual.produto_id === item.produto_id && atual.componentes.length === 0)
        .reduce((soma, atual) => soma + atual.quantidade, 0);
      if (disponivel === null || consumidoOutros + quantidade > disponivel) {
        setDigitacao((prev) => ({ ...prev, [id]: texto }));
        setErrosQtd((prev) => ({ ...prev, [id]: mensagemEstoqueInsuficiente({
          nome: item.nome,
          atual: consumidoOutros,
          solicitado: quantidade,
          disponivel,
        }) }));
        return;
      }
    }
    setItens((prev) => prev.map((atual) => atual.id === id ? { ...atual, quantidade } : atual));
    setDigitacao((prev) => ({ ...prev, [id]: "" }));
    setErrosQtd((prev) => ({ ...prev, [id]: null }));
  }

  function alterarSelecaoMonte(chave: string, texto: string, disponivel: number | null) {
    setMonteTentouAdicionar(false);
    setDigitacao((prev) => ({ ...prev, [`monte:${chave}`]: texto }));
    if (texto === "") {
      setErrosQtd((prev) => ({ ...prev, [`monte:${chave}`]: null }));
      setSelecoesMonte((prev) => ({ ...prev, [chave]: 0 }));
      return;
    }
    if (!/^\d+$/.test(texto)) {
      setErrosQtd((prev) => ({ ...prev, [`monte:${chave}`]: "Informe um inteiro válido." }));
      return;
    }
    const quantidade = Number(texto);
    const sabor = selecoesMonteValidas.find((item) => item.chave === chave);
    const produto = sabor?.produtoId ? produtoPorId.get(sabor.produtoId) : null;
    const bloqueio = quantidade > 0 && !sabor?.produtoId
      ? "Confirme o vínculo antes de selecionar."
      : quantidade > 0 && (!produto || produto.disponivel === false || (sabor?.produtoId && configuracoesProdutos[sabor.produtoId]?.disponivelPdv === false))
        ? "Produto inativo ou indisponível no PDV."
      : quantidade > 0 && sabor?.produtoId && configuracoesProdutos[sabor.produtoId]?.monteCombo === false
        ? "Participação no Monte seu Combo desativada."
        : quantidade > 0 && disponivel === null
          ? "Disponibilidade não confirmada."
          : null;
    if (bloqueio || !Number.isSafeInteger(quantidade) || (disponivel !== null && quantidade > disponivel)) {
      setErrosQtd((prev) => ({
        ...prev,
        [`monte:${chave}`]: bloqueio ?? (disponivel !== null ? `Somente ${disponivel} unidade(s) disponíveis.` : "Quantidade inválida."),
      }));
      return;
    }
    setErrosQtd((prev) => ({ ...prev, [`monte:${chave}`]: null }));
    setSelecoesMonte((prev) => ({ ...prev, [chave]: quantidade }));
  }

  async function sair() {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  // Soma dos pagamentos efetivamente informados (tolerância de centavos).
  const somaPagtos = pagtos.reduce((a, p) => a + (Number(p.valor) || 0), 0);
  const faltaPagar = Math.round((calc.total - somaPagtos) * 100) / 100;
  const avaliacaoPagamento = avaliarRecebimentoPdv({
    modo: modoRecebimento,
    totalCentavos: Math.round(calc.total * 100),
    pagamentos: pagtos.map((p) => ({
      meio: p.meio,
      valor: p.valor,
      entregue: p.entregue,
      confirmado: p.confirmado,
    })),
    formaPrevista,
    caixaAberta: preview || !!sessaoCaixaPdv,
    exigirConfirmacao: BUILD_PDV_CONTRATO_0144,
  });
  const rotuloPagamento = rotuloSituacaoPagamentoPdv({
    temItens: itens.length > 0,
    modo: modoRecebimento,
    valorRecebidoCentavos: avaliacaoPagamento.valorRecebidoCentavos,
    totalCentavos: Math.round(calc.total * 100),
  });
  // Troco usa a mesma regra canônica do cálculo financeiro. É apenas uma
  // prévia da operação: nenhum valor é gravado antes da finalização atômica.
  const trocoLinha = (p: PagamentoPdv) =>
    p.meio === "dinheiro" ? trocoRecebimentoPdv(p.valor, p.entregue) / 100 : 0;
  const trocoTotal = pagtos.reduce((soma, p) => soma + trocoLinha(p), 0);
  const valorInformadoCentavos = pagtos.reduce(
    (soma, p) => soma + Math.max(0, Math.round((Number(p.valor) || 0) * 100)),
    0,
  );
  const acimaDoTotal = valorInformadoCentavos > Math.round(calc.total * 100) + 0;
  const camposPagamentoVisiveis = modoRecebimento === "agora" || adiantamentoAberto;
  const temRecebimentoConfirmado = pagtos.some(
    (p) => p.confirmado && (Number(p.valor) || 0) > 0,
  );
  const situacaoLinhaPagamento = (p: PagamentoPdv) =>
    p.confirmado
      ? p.meio === "dinheiro" || modoRecebimento === "retirada"
        ? "Recebi agora"
        : "Confirmado"
      : BUILD_PDV_CONTRATO_0144
        ? "Aguardando confirmação"
        : "Informado";

  function dividirPagamento() {
    if (itens.length === 0) {
      toast.error("Comanda vazia.");
      return;
    }
    const falta = Math.max(0, Math.round((calc.total - somaPagtos) * 100) / 100);
    const valor = falta > 0 ? String(falta) : "";
    // A linha foi adicionada explicitamente pelo operador: é um adiantamento
    // informado, ainda sujeito à confirmação efetiva.
    setPagtos((prev) => [...prev, novoPagto("dinheiro", valor)]);
  }

  function alternarModo(destino: ModoRecebimentoPdv) {
    setModoRecebimento(destino);
    setAdiantamentoAberto(destino === "agora");
    setPagtos((prev) => {
      const preservados = pagamentosAoAlternarModo(prev, destino);
      if (destino === "agora" && preservados.length === 0) {
        return [novoPagto("pix", "", true)];
      }
      return preservados;
    });
  }

  async function finalizar() {
    if (preview) {
      toast.info("Prévia visual: finalização desativada (nenhum pedido é criado).");
      return;
    }
    if (itens.length === 0) {
      toast.error("Comanda vazia.");
      return;
    }
    for (const i of itens) {
      const p = (produtos ?? []).find((x: any) => x.id === i.produto_id) as any;
      if (p) {
        const slug = slugPorCategoria.get(p.categoria_id) ?? "";
        if (tipoVendaProduto(p, slug) === "combo_50" && !isMultiploCombo(i.quantidade)) {
          toast.error(`"${i.nome}": combos em múltiplos de 50.`);
          return;
        }
      }
      if ((["monte-combo", "combo-pronto"].includes(i.modalidade) && !i.componentes.length) ||
          (i.componentes.length && !componentesValidos(i.componentes, i.quantidade))) {
        toast.error(`"${i.nome}": composição física ausente ou divergente. Revise os vínculos e a quantidade.`);
        return;
      }
    }
    // Composição só segue ao contrato financeiro com o catálogo canônico confirmado.
    if (BUILD_PDV_CONTRATO_0144 && !catalogo.pronto && itensBloqueadosParaContratoAtual(itens)) {
      toast.error(
        "Itens com composição por sabor não são suportados pelo contrato financeiro 0144 ativo. Finalize sem montagem ou aguarde o contrato autorizado.",
      );
      return;
    }
    // Estoque único por sabor: soma o consumo de todas as modalidades e bloqueia
    // quando a disponibilidade conhecida é insuficiente.
    const consumo = consumoFisicoPorChave(itens, chavePorProduto);
    for (const [chave, quantidade] of consumo) {
      const disponivel = saldosPorChave.get(chave);
      if (disponivel === null || disponivel === undefined || quantidade > disponivel) {
        const nome = saboresEstoque.find(([oficial]) => oficial === chave)?.[2] ?? chave;
        toast.error(mensagemEstoqueInsuficiente({ nome, atual: 0, solicitado: quantidade, disponivel }));
        return;
      }
    }
    const validos = pagtos.filter((p) => (Number(p.valor) || 0) > 0 && p.meio);
    if (acimaDoTotal) {
      toast.error("Os valores informados passaram do total da comanda. Revise antes de finalizar.");
      return;
    }
    if (!avaliacaoPagamento.ok) {
      toast.error(mensagemRecebimentoPdv(avaliacaoPagamento.motivo));
      return;
    }
    let agendadoISO: string | null = null;
    if (agendadoPara.trim()) {
      const dt = new Date(agendadoPara);
      if (Number.isNaN(+dt) || dt.getTime() < Date.now() - 60000) {
        toast.error("Informe data/hora futura para agendar.");
        return;
      }
      agendadoISO = dt.toISOString();
    }
    setEnviando(true);
    try {
      const principal = validos.length
        ? validos.reduce((a, b) =>
            (Number(b.valor) || 0) > (Number(a.valor) || 0) ? b : a,
          )
        : null;
      const forma =
        modoRecebimento === "retirada"
          ? formaPrevista
          : (principal?.meio ?? formaPrevista);
      const temPix = validos.some((p) => p.meio === "pix");
      // Na retirada o pedido nasce pendente mesmo com pagamento antecipado
      // parcial; a quitação só ocorre com a última linha efetiva.
      let pagoNaHora = modoRecebimento === "agora" && !temPix;
      const partes = [...validos]
        .sort((a, b) => Number(b.valor) - Number(a.valor))
        .map((p) => `${brl(Number(p.valor))} ${p.meio}`)
        .join(" + ");
      const obsBits = [
        "PDV balcão",
        desconto > 0 ? `desconto autorizado R$ ${desconto.toFixed(2)}` : "",
        tel2Cli.trim() ? `Contato 2: ${tel2Cli.trim()}` : "",
        agendadoISO ? `agendado ${new Date(agendadoISO).toLocaleString("pt-BR")}` : "",
        validos.length > 1 ? `Pagtos: ${partes}` : "",
        modoRecebimento === "retirada"
          ? `pagar na retirada: ${formaPrevista}; saldo ${brl(avaliacaoPagamento.saldoRestanteCentavos / 100)}`
          : "",
      ].filter(Boolean);
      if (!chaveRef.current) chaveRef.current = crypto.randomUUID();

      let atomico = false;
      let pedidoId = "";
      let numero = 0;

      // Contrato financeiro canônico (0142/0143/0144): criação pendente e
      // confirmação na própria finalização. Nenhum fallback legado é executado
      // quando esta flag está ligada.
      if (BUILD_PDV_CONTRATO_0144) {
        let caixaSessaoId: string | null = null;
        if (avaliacaoPagamento.exigeCaixa) {
          const { data: sessao, error: erroSessao } = await supabase
            .from("caixa_sessoes")
            .select("id")
            .eq("status", "aberta")
            .order("aberta_em", { ascending: false })
            .limit(1)
            .maybeSingle();
          if (erroSessao) throw erroSessao;
          if (!sessao) {
            toast.error("Abra o caixa antes de receber em dinheiro.");
            return;
          }
          caixaSessaoId = (sessao as any).id as string;
        }

        // Apenas linhas efetivamente recebidas viram evento financeiro.
        const pagamentos = avaliacaoPagamento.pagamentosEfetivos.map((p) => ({
          meio: p.meio,
          valorCentavos: p.valorCentavos,
          ...(p.meio === "dinheiro"
            ? { valorEntregueCentavos: p.valorEntregueCentavos ?? p.valorCentavos }
            : { confirmado: true }),
        }));

        const resultado = await registrarVendaPdvAtomica(
          supabase as unknown as ClienteRpcPdv,
          {
            pedidoId: chaveRef.current,
            dados: {
              cliente_nome: nomeCli.trim() || "Balcão",
              telefone: telCli.trim(),
              endereco: endCli.trim() || "Balcão",
              bairro: "-",
              cidade: "-",
              tipo_entrega: "retirada",
              forma_pagamento: forma,
              observacoes: obsBits.join(" • "),
              agendado_para: agendadoISO,
              desconto_manual: Number(desconto) || 0,
              total: calc.total,
              pagamento_imediato: false,
            },
            itens: itens.map((i) => itemParaCriacaoAtomica(i)),
            pagamentos,
            caixaSessaoId,
            modoRecebimento,
          },
          // Attestation explícita do bundle de corte: a flag sozinha nunca
          // habilita a RPC. Com a flag OFF esta attestation é toda `false` e
          // o bloco legado abaixo continua sendo o único caminho; com a flag
          // ON o bloco legado é eliminado do bundle e as dependências são as
          // verificadas nos ensaios locais documentados.
          {
            dependencias: ATTESTACAO_PDV_0144,
            dependenciasComponentes: {
              catalogo_canonico: catalogo.pronto,
              criacao_com_componentes: catalogo.pronto,
              preco_canonico: catalogo.pronto,
              reserva_e_cobertura_por_sabor: catalogo.pronto,
            },
          },
        );

        if (!resultado.ok) {
          if (resultado.estado === "erro_tecnico" && resultado.chaves?.length) {
            setInconcluso({ pedidoId: chaveRef.current, chaves: resultado.chaves });
            toast.error("Registro inconclusivo. Consulte as chaves antes de repetir a venda.");
          } else {
            toast.error(mensagemErroVendaPdv(resultado));
          }
          return;
        }

        pedidoId = resultado.pedidoId;
        numero = Number(String(resultado.numero).replace(/\D/g, "")) || 0;
        pagoNaHora = modoRecebimento === "agora";
        setInconcluso(null);
      }

      // Criação atômica (0095) — atrás de flag OFF. Flag OFF => caminho legado
      // intacto. Flag ON + sucesso => pula o legado. Flag ON sem attestation/
      // erro => aborta (NUNCA cai no fallback inseguro).
      if (!BUILD_PDV_CONTRATO_0144) {
        const decisao = await decidirCriacaoAtomica(supabase as unknown as RpcClient, {
          pedidoId: chaveRef.current,
          canal: "pdv",
          dados: {
            cliente_nome: nomeCli.trim() || "Balcão",
            telefone: telCli.trim(),
            endereco: endCli.trim() || "Balcão",
            bairro: "-",
            cidade: "-",
            tipo_entrega: "retirada",
            forma_pagamento: forma,
            observacoes: obsBits.join(" • "),
            agendado_para: agendadoISO,
            desconto_manual: Number(desconto) || 0,
            pagamento_imediato: pagoNaHora,
          },
          itens: itens.map((i) => itemParaCriacaoAtomica(i)),
        });
        if (decisao.modo === "erro") {
          toast.error(decisao.mensagem);
          return;
        }
        // Falha fechada: item com composição nunca entra no caminho legado,
        // que gravaria 1 linha comercial e perderia os componentes físicos.
        if (decisao.modo !== "atomico" && itens.some((i) => i.componentes.length > 0)) {
          toast.error(
            "A criação atômica não está disponível; itens com composição não podem ser gravados pelo caminho legado.",
          );
          return;
        }
        if (decisao.modo === "atomico") {
          pedidoId = decisao.pedido.id;
          numero = decisao.pedido.numero;
          atomico = true;
        }

        // No BUILD DE CORTE o caminho legado NAO e compilado: o bloco e removido
        // do bundle (constant-folding de !BUILD_DE_CORTE). Nao ha fallback.
        if (!BUILD_DE_CORTE && !atomico) {
          const res = await supabase
            .from("pedidos")
            .insert({
              id: chaveRef.current,
              user_id: user!.id,
              cliente_nome: nomeCli.trim() || "Balcão",
              telefone: telCli.trim(),
              endereco: endCli.trim() || "Balcão",
              bairro: "-",
              cidade: "-",
              tipo_entrega: "retirada",
              forma_pagamento: forma,
              pagamento_modalidade: "online",
              pagamento_status: pagoNaHora ? "pago" : "pendente",
              pagamento_em: pagoNaHora ? new Date().toISOString() : null,
              subtotal,
              taxa_entrega: 0,
              desconto: calc.desconto,
              total: calc.total,
              agendado_para: agendadoISO,
              observacoes: obsBits.join(" • "),
            })
            .select("id, numero")
            .single();
          if (res.error || !res.data) {
            if ((res.error as any)?.code === "23505") {
              // Reenvio: recupera o pedido da mesma chave em vez de duplicar.
              const rec = await supabase
                .from("pedidos")
                .select("id, numero")
                .eq("id", chaveRef.current)
                .single();
              if (!rec.error && rec.data) {
                toast.success(`Venda #${(rec.data as any).numero} já estava registrada.`);
                chaveRef.current = "";
                return;
              }
            }
            throw res.error ?? new Error("insert falhou");
          }
          pedidoId = (res.data as any).id as string;
          numero = (res.data as any).numero as number;
          const { error: e2 } = await supabase.from("pedido_itens").insert(
            itens.map((i) => ({
              pedido_id: pedidoId,
              produto_id: i.produto_id,
              nome: i.nome,
              preco_unitario: i.preco,
              quantidade: i.quantidade,
            })),
          );
          if (e2) {
            // Compensação: desfaz o pedido vazio e mantém a comanda.
            try {
              await supabase.from("pedidos").delete().eq("id", pedidoId);
            } catch {
              /* best-effort */
            }
            throw new Error(
              "Falha ao gravar itens — venda desfeita, comanda mantida. Tente de novo.",
            );
          }
          try {
            await supabase.from("pedido_status_historico").insert({
              pedido_id: pedidoId,
              de_status: null,
              para_status: "recebido",
              motivo: agendadoISO ? "pdv balcão agendado" : "pdv balcão",
            });
          } catch {
            /* sem migration — segue */
          }
        }
      }
      // Aceite operacional do PDV (regra P0 aprovada): reutiliza a RPC canônica
      // 0084, que grava aceito_em_atendente/aceito_por sem tocar status,
      // pagamento, agendamento ou produção. Pedidos do site seguem com aceite
      // manual na Central. Reenvio da mesma chave devolve `conflito`; nesse
      // caso o pedido já está aceito e não é uma falha.
      let aceiteAutomatico: boolean = preview;
      if (!preview && pedidoId) {
        const aceite = await executarAceiteAtendente({
          cliente: supabase as unknown as {
            rpc: (
              nome: string,
              args: Record<string, unknown>,
            ) => Promise<{ data: unknown; error: unknown }>;
          },
          pedido: {
            id: pedidoId,
            status: "recebido",
            aceito_em_atendente: null,
            pagamento_status: pagoNaHora ? "pago" : "pendente",
          },
          autor: { id: user?.id ?? null, papeis: roles ?? null },
        });
        aceiteAutomatico = aceite.ok || aceite.codigo === "conflito";
      }

      void logAdmin(
        "pedido_pdv",
        `#${numero} ${nomeCli.trim() || "Balcão"} ${brl(calc.total)} (${partes}${pagoNaHora ? ", pago" : ""}${aceiteAutomatico ? ", aceite automático PDV" : ""})`,
      );
      const mensagemSucesso = pagoNaHora
        ? `Venda #${numero} registrada.`
        : `Pedido #${numero} registrado. Aguardando pagamento na retirada.`;
      if (aceiteAutomatico) {
        toast.success(mensagemSucesso);
      } else {
        toast.error(
          `${mensagemSucesso} Aceite automático não registrado; a Central precisará aceitar manualmente.`,
        );
      }
      setUltimos(itens);
      setItens([]);
      setDesconto(0);
      setDescontoLib(false);
      setPagtos(modoRecebimento === "retirada" ? [] : [novoPagto("pix", "", true)]);
      setInconcluso(null);
      setNomeCli("");
      setTelCli("");
      setTel2Cli("");
      setEndCli("");
      setAgendadoPara("");
      chaveRef.current = "";
      queryClient.invalidateQueries({ queryKey: ["pdv-vendas-hoje"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível finalizar.");
    } finally {
      setEnviando(false);
    }
  }

  async function consultarInconcluso() {
    if (!inconcluso) return;
    setEnviando(true);
    try {
      const situacoes = await verificarRecuperacaoPdv(
        supabase as unknown as ClienteRpcPdv,
        inconcluso.chaves,
      );
      const registradas = situacoes.filter((s) => s.registrado).length;
      if (registradas === situacoes.length) {
        setInconcluso(null);
        toast.success("Recebimentos confirmados no ledger. Nenhuma nova cobrança foi criada.");
        queryClient.invalidateQueries({ queryKey: ["pdv-vendas-hoje"] });
      } else {
        toast.error(
          `${registradas}/${situacoes.length} recebimentos confirmados. As demais chaves permanecem sem registro; não repita a venda.`,
        );
      }
    } finally {
      setEnviando(false);
    }
  }

  function repetir() {
    if (ultimos.length === 0) {
      toast.error("Nenhuma venda anterior neste turno.");
      return;
    }
    setItens(ultimos);
    setPainel("venda");
    toast.success("Última comanda repetida.");
  }

  function compartilharWhats() {
    if (itens.length === 0) {
      toast.error("Comanda vazia.");
      return;
    }
    const linhas = itens
      .map((i) => `${i.nome} · ${rotuloQuantidadeComercial(i)} — ${brl(i.preco * i.quantidade)}`)
      .join("\n");
    const texto = `Néia Salgados — Comanda\n${linhas}\nTotal: ${brl(calc.total)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank");
  }

  if (!preview && erroAcesso) return <ErroAcessoPainel nome="PDV" tentando={verificandoAcesso} onTentar={() => void refetchAcesso()} />;
  if (!preview && (loading || !user || !roles))
    return <p role="status" className="p-6 text-muted-foreground">Verificando acesso ao PDV…</p>;
  if (!preview && !permitido) {
    return (
      <main className="mx-auto max-w-md p-10 text-center text-muted-foreground">
        PDV restrito a atendente/admin.
      </main>
    );
  }

  return (
    <AdminShell
      aba="pdv"
      menuDemonstrativo={preview}
      onAba={() => {}}
      onRefresh={() => queryClient.invalidateQueries()}
      usuario={user?.email ?? null}
      onSair={sair}
    >
      <div className="admin-pdv-l1 l1-pdv-preview flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="pdv-grade grid flex-1 gap-3 p-3 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Catálogo */}
        <main className="pdv-catalogo-coluna min-w-0 space-y-3 overflow-hidden">
          {/* Cabeçalho do módulo (como na referência) */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4A94A] bg-[#121110] px-4 py-3 shadow-card">
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#D4A94A] bg-[#1A1712]">
                <ReceiptText className="size-4 text-[#F2CE6B]" aria-hidden />
              </span>
              <div className="min-w-0">
                <h1 className="font-display text-lg font-bold uppercase leading-tight tracking-wide text-foreground sm:text-xl">
                  PDV — Atendimento e Caixa
                </h1>
                <p className="text-sm text-muted-foreground">
                  Registro de pedidos, pagamentos e impressão de comandas
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#35C97C]/55 bg-[#35C97C]/12 px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#35C97C]">
              <span className="size-1.5 rounded-full bg-[#35C97C]" aria-hidden />
              PDV
            </span>
          </section>
          {/* Busca + atalhos */}
          <section className="rounded-2xl border border-[#D4A94A] bg-[#121110] p-3 shadow-card">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex min-h-[44px] min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-[#D4A94A]/50 bg-[#17150F] px-3">
                <Search className="size-4 shrink-0 text-[#C9A24B]" aria-hidden />
                <input
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar produto por nome ou código…"
                  aria-label="Buscar produto"
                  className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-[#8A8278]"
                />
              </div>
              {[
                { id: "pedidos", label: "Pedidos", icon: ClipboardList },
                { id: "desconto", label: "Desconto", icon: TicketPercent },
                { id: "vendas", label: "Vendas", icon: ChartColumn },
                { id: "config", label: "Config", icon: Settings },
              ].map((m: any) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    if (m.id === "desconto") {
                      setDescontoLib((v) => !v);
                      setPainel("venda");
                      if (!descontoLib) toast.success("Desconto autorizado liberado na comanda.");
                      return;
                    }
                    setPainel(m.id);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#2A2721] bg-[#17150F] px-3 text-xs font-medium text-[#C9C2B8] transition-colors hover:border-[#D4A94A]/60 hover:text-[#F2CE6B]"
                >
                  <m.icon className="size-4 text-[#C9A24B]" />
                  {m.label}
                </button>
              ))}
            </div>

            {/* Categorias (chips, como na referência) */}
            <div className="mt-3 flex flex-wrap gap-2">
              {CATEGORIAS.map((c) => {
                const ativo = cat === c.id && painel === "venda";
                return (
                  <button
                    key={c.id}
                    data-testid={`cat-${c.id}`}
                    type="button"
                    onClick={() => {
                      setCat(c.id);
                      setPainel("venda");
                    }}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors ${
                      ativo
                        ? "erp-btn-gold border-[#ffd252] bg-[#ffd252] text-[#17110a]"
                        : "border-[#2A2721] bg-[#17150F] text-[#C9C2B8] hover:border-[#D4A94A]/60 hover:text-[#F2CE6B]"
                    }`}
                  >
                    <c.icon className={`size-4 ${ativo ? "text-[#14120C]" : "text-[#C9A24B]"}`} />
                    {c.label}
                  </button>
                );
              })}
            </div>
          </section>
          <div className="pdv-catalogo-conteudo min-h-0 flex-1 space-y-3 overflow-y-auto pr-2">
          {erroEstoqueCanonico && <p role="alert" className="rounded-xl border border-[#F16A6A]/60 p-3 text-xs text-[#F16A6A]">Não foi possível confirmar o estoque físico canônico. As vendas por sabor permanecem bloqueadas.</p>}
          {painel === "venda" && (
            <>
              {/* Modalidade A — Monte seu Combo */}
              {cat === "monte-combo" && (
                <section className="space-y-3 rounded-2xl border border-[#D4A94A] bg-[#121110] p-3 shadow-card" aria-label="Monte seu Combo">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-bold uppercase text-[#F2CE6B]">{edicaoMonteId ? "Editar composição" : "Monte seu Combo"}</h2>
                      <p className="text-xs text-[#A09A8E]">Mínimo 50, múltiplos de 50, sem misturar categorias. Escolha sabor por sabor.</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {categoriasSaboresEstoque.map((categoria) => (
                        <button
                          key={categoria.id}
                          type="button"
                          onClick={() => solicitarTrocaMonteCategoria(categoria.id)}
                          aria-pressed={monteCategoria === categoria.id}
                          className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold ${monteCategoria === categoria.id ? "border-[#ffd252] bg-[#ffd252] text-[#17110a]" : "border-[#2A2721] bg-[#17150F] text-[#C9C2B8]"}`}
                        >{categoria.nome}</button>
                      ))}
                    </div>
                  </div>
                  {montePendenteTroca && (
                    <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-[#D4A94A]/60 bg-[#2A2111] p-3 text-xs text-[#F2CE6B]">
                      <span className="min-w-52 flex-1">Há um rascunho em {nomeCategoriaSabor(monteCategoria)}. Escolha se deseja preservá-lo antes de trocar.</span>
                      <button type="button" className="rounded-lg border border-[#D4A94A] px-3 py-2" onClick={() => trocarMonteCategoria(montePendenteTroca, false)}>Preservar e trocar</button>
                      <button type="button" className="rounded-lg border border-[#F16A6A] px-3 py-2 text-[#F16A6A]" onClick={() => trocarMonteCategoria(montePendenteTroca, true)}>Descartar e trocar</button>
                      <button type="button" className="px-3 py-2 underline" onClick={() => setMontePendenteTroca(null)}>Continuar editando</button>
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                    {selecoesMonteValidas.map((sabor) => {
                      // Verde só para vínculo confirmado com disponibilidade conhecida;
                      // "Disponibilidade não confirmada" é aviso (âmbar), nunca sucesso.
                      const vinculo = !sabor.produtoId
                        ? { texto: "Vínculo pendente", tom: "text-[#F16A6A]" }
                        : configuracoesProdutos[sabor.produtoId]?.monteCombo === false
                          ? { texto: "Não participa desta modalidade", tom: "text-[#F5B301]" }
                          : sabor.disponivel === null
                            ? { texto: "Disponibilidade não confirmada", tom: "text-[#F5B301]" }
                            : { texto: "Vínculo confirmado", tom: "text-[#35C97C]" };
                      return (
                      <div key={sabor.chave} data-testid={`cartao-monte-${sabor.chave}`} className="space-y-2 rounded-xl border border-[#2A2721] bg-[#17150F] p-2">
                        {imagemSaborPorId(sabor.produtoId) && (
                          <img src={imagemSaborPorId(sabor.produtoId) ?? ""} alt={sabor.nome} className="h-20 w-full rounded-lg object-cover" loading="lazy" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">{sabor.nome}</p>
                          <p className={`text-[11px] ${vinculo.tom}`}>{vinculo.texto}</p>
                        </div>
                        <SeletorQuantidade
                          id={`monte-${sabor.chave}`}
                          rotulo={`Quantidade de ${sabor.nome}`}
                          compacto
                          digitavel={regraQuantidadeModalidade("monte-combo").permitirDigitacao}
                          valor={digitacao[`monte:${sabor.chave}`] ?? sabor.quantidade}
                          onChange={(texto) => alterarSelecaoMonte(sabor.chave, texto, sabor.disponivel)}
                          passo={1}
                          minimo={0}
                          disponivel={sabor.disponivel}
                          erro={errosQtd[`monte:${sabor.chave}`]}
                        />
                      </div>
                      );
                    })}
                  </div>
                  <div className={`sticky bottom-2 z-20 space-y-2 rounded-xl border px-3 py-3 text-sm shadow-card ${monteCompletoValido ? "border-[#35C97C] bg-[#10231A]" : "border-[#D4A94A]/45 bg-[#17150F]"}`} data-testid="totalizador-monte-combo" data-completo={monteCompletoValido ? "sim" : "nao"}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <b className={monteCompletoValido ? "text-[#63eb9e]" : "text-[#F2CE6B]"}>Selecionado: {validacaoMonte.totalFisico} · Combos inteiros: {combosMonteInteiros}</b>
                        <p className="text-xs text-[#C9C2B8]">
                          {validacaoMonte.faltantes > 0 ? `Faltam ${validacaoMonte.faltantes} para o próximo combo.` : "Combo completo; próximo combo em 0/50."}
                          {" · "}{precoMonteAtual === null ? "Preço não configurado" : `${brl(precoMonteAtual)} por combo de 50`}
                        </p>
                        {combosMonteInteiros > 0 && precoMonteAtual !== null && (
                          <p className="text-xs font-semibold text-[#F2CE6B]">Total dos combos completos: {brl(combosMonteInteiros * precoMonteAtual)}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={adicionarMonteCombo}
                        disabled={!monteCompletoValido}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#ffd252] bg-[#ffd252] px-4 text-sm font-bold text-[#17110a] disabled:opacity-40"
                      >
                        <Plus className="size-4" aria-hidden /> {edicaoMonteId ? "Salvar composição" : "Adicionar combo"}
                      </button>
                      {edicaoMonteId && <button type="button" onClick={cancelarEdicaoMonte} className="min-h-[44px] rounded-xl border border-[#D4A94A]/55 px-4 text-xs font-semibold text-[#F2CE6B]">Cancelar edição</button>}
                    </div>
                    {erroEdicaoMonte && <p role="alert" className="text-xs text-[#F16A6A]">{erroEdicaoMonte}</p>}
                    <div aria-label={`Progresso do próximo combo: ${progressoProximoCombo} de ${PASSO_COMBO}`}>
                      <div className="h-2 overflow-hidden rounded-full bg-[#2A2721]"><div className="h-full bg-[#F2CE6B] transition-all" style={{ width: `${(progressoProximoCombo / PASSO_COMBO) * 100}%` }} /></div>
                      <p className="mt-1 text-[11px] text-[#A09A8E]">Próximo combo: {progressoProximoCombo}/{PASSO_COMBO}</p>
                    </div>
                    {validacaoMonte.totalFisico > 0 && validacaoMonte.avisos.map((aviso) => <p key={aviso} className="text-xs text-[#F5B301]">{aviso}</p>)}
                    {(monteTentouAdicionar || validacaoMonte.totalFisico > 0) && validacaoMonte.erros.map((erro) => <p key={erro} role="alert" className="text-xs text-[#F16A6A]">{erro}</p>)}
                  </div>
                </section>
              )}

              {/* Modalidade B — venda por sabor, 50 unidades */}
              {cat.endsWith("-50") && (
                <section className="space-y-3" aria-label="Venda por sabor">
                  <div className="rounded-2xl border border-[#D4A94A] bg-[#121110] p-3">
                    <h2 className="font-display text-lg font-bold uppercase text-[#F2CE6B]">
                      {CATEGORIAS.find((item) => item.id === cat)?.label}
                    </h2>
                    <p className="text-xs text-[#A09A8E]">Cada unidade comercial é uma porção de 50 salgados físicos do mesmo sabor.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                    {saboresDaCategoria.map((sabor) => {
                      const chave = `sabor:${sabor.chave}`;
                      const porcoesRestantes = sabor.restante === null ? null : Math.max(0, Math.floor(sabor.restante / PASSO_COMBO));
                      const porcoesTexto = digitacao[chave] ?? "1";
                      const porcoes = Number(porcoesTexto);
                      const quantidadeInvalida = !/^\d+$/.test(porcoesTexto) || porcoes < 1 || (porcoesRestantes !== null && porcoes > porcoesRestantes);
                      return (
                        <div key={sabor.chave} data-testid={`cartao-sabor-${sabor.chave}`} className="space-y-2 rounded-2xl border border-[#D4A94A]/45 bg-[#121110] p-2">
                          {sabor.imagem && <img src={sabor.imagem} alt={sabor.nome} className="h-24 w-full rounded-lg object-cover" loading="lazy" />}
                          <button type="button" onClick={() => setSaborSelecionado(sabor.chave)} className="w-full text-left">
                            <p className="truncate text-xs font-semibold text-foreground">{sabor.nome}</p>
                            <p className={`text-xs font-bold ${sabor.preco50 === null ? "text-[#F16A6A]" : "text-[#F2CE6B]"}`}>
                              {sabor.preco50 === null ? "Preço não configurado" : `${brl(sabor.preco50)} / 50 un.`}
                            </p>
                            <p className={`text-[11px] ${sabor.bloqueio ? "text-[#F5B301]" : "text-[#35C97C]"}`}>
                              {sabor.bloqueio ?? "Disponível para venda por sabor"}
                            </p>
                          </button>
                          <SeletorQuantidade
                            id={sabor.chave}
                            rotulo={`Quantidade de ${sabor.nome}`}
                            compacto
                            digitavel={regraQuantidadeModalidade("sabor-50").permitirDigitacao}
                            valor={porcoesTexto}
                            onChange={(texto) => setDigitacao((prev) => ({ ...prev, [chave]: texto }))}
                            passo={1}
                            minimo={1}
                            disponivel={porcoesRestantes}
                            erro={errosQtd[chave]}
                          />
                          <p className="text-[11px] text-[#A09A8E]">{Number.isSafeInteger(porcoes) && porcoes > 0 ? `${porcoes * PASSO_COMBO} unidades físicas` : "1 porção = 50 unidades"}</p>
                          <button
                            type="button"
                            disabled={!!sabor.bloqueio || quantidadeInvalida}
                            onClick={() => adicionarSabor(sabor, porcoesTexto)}
                            className="flex min-h-[40px] w-full items-center justify-center gap-1 rounded-xl border border-[#ffd252] bg-[#ffd252] text-xs font-bold text-[#17110a] disabled:opacity-40"
                          >
                            <Plus className="size-4" aria-hidden /> Adicionar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {saboresDaCategoria.length === 0 && (
                    <p className="rounded-xl border border-[#D4A94A]/45 p-3 text-sm text-[#A09A8E]">Nenhum sabor nesta categoria.</p>
                  )}
                  {saborSelecionado && (
                    <div className="rounded-xl border border-[#7A5B1F] bg-[#2A2111] p-3 text-xs text-[#F2CE6B]">
                      <b>Sabor {saborSelecionado}:</b> vínculos são confirmados no Cadastro de Produtos ou em Estoque/Vínculos.
                      {" "}{SUGESTOES_CONFIRMADAS.filter((sugestao) => sugestao.chave === saborSelecionado).map((sugestao) => sugestao.rotulo).join(", ") || "Sem sugestão nominal."}
                      <button type="button" className="ml-2 underline" onClick={() => setSaborSelecionado("")}>Fechar</button>
                    </div>
                  )}
                </section>
              )}

              {/* Modalidade C — congelados: os mesmos 26 sabores e o mesmo estoque por sabor */}
              {cat === "congelados" && (
                <section className="space-y-3" aria-label="Congelados">
                  <div className="rounded-2xl border border-[#D4A94A] bg-[#121110] p-3">
                    <h2 className="font-display text-lg font-bold uppercase text-[#F2CE6B]">Congelados — 26 sabores oficiais</h2>
                    <p className="text-xs text-[#A09A8E]">Destino: separação, embalagem e conferência, sem fritura. Preço próprio por unidade congelada.</p>
                    <div className="mt-3 flex flex-wrap gap-1.5" aria-label="Filtrar congelados por categoria">
                      <button type="button" aria-pressed={congeladoCategoria === "todas"} onClick={() => setCongeladoCategoria("todas")} className={`min-h-[36px] rounded-full border px-3 text-xs ${congeladoCategoria === "todas" ? "border-[#ffd252] bg-[#ffd252] text-[#17110a]" : "border-[#2A2721] bg-[#17150F] text-[#C9C2B8]"}`}>Todas</button>
                      {categoriasSaboresEstoque.map((categoria) => (
                        <button key={categoria.id} type="button" aria-pressed={congeladoCategoria === categoria.id} onClick={() => setCongeladoCategoria(categoria.id)} className={`min-h-[36px] rounded-full border px-3 text-xs ${congeladoCategoria === categoria.id ? "border-[#ffd252] bg-[#ffd252] text-[#17110a]" : "border-[#2A2721] bg-[#17150F] text-[#C9C2B8]"}`}>
                          {categoria.id === "empadas" ? "Mini Empadas" : categoria.nome}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4" data-testid="grade-congelados">
                    {saboresCongelados.map((sabor) => {
                      const chave = `congelado:${sabor.chave}`;
                      const quantidadeTexto = digitacao[chave] ?? "1";
                      const quantidade = Number(quantidadeTexto);
                      const quantidadeInvalida = !/^\d+$/.test(quantidadeTexto) || quantidade < 1 || (sabor.restante !== null && quantidade > sabor.restante);
                      return (
                        <div key={sabor.chave} data-testid={`cartao-congelado-${sabor.chave}`} className="space-y-2 rounded-2xl border border-[#D4A94A]/45 bg-[#121110] p-2">
                          {sabor.imagem && <img src={sabor.imagem} alt={sabor.nome} className="h-20 w-full rounded-lg object-cover" loading="lazy" />}
                          <p className="truncate text-xs font-semibold text-foreground">{sabor.nome}</p>
                          <p className="text-[11px] text-[#A09A8E]">{nomeCategoriaSabor(sabor.categoria)}</p>
                          <p className={`text-xs font-bold ${sabor.preco === null ? "text-[#F16A6A]" : "text-[#F2CE6B]"}`}>
                            {sabor.preco === null ? "Preço não configurado" : `${brl(sabor.preco)} / unidade congelada`}
                          </p>
                          <p className={`text-[11px] ${sabor.bloqueio ? "text-[#F5B301]" : "text-[#35C97C]"}`}>{sabor.bloqueio ?? "Disponível para separação"}</p>
                          <SeletorQuantidade
                            id={`cong-${sabor.chave}`}
                            rotulo={`Quantidade congelada de ${sabor.nome}`}
                            compacto
                            digitavel={regraQuantidadeModalidade("congelado").permitirDigitacao}
                            valor={quantidadeTexto}
                            onChange={(texto) => setDigitacao((prev) => ({ ...prev, [chave]: texto }))}
                            passo={1}
                            minimo={1}
                            disponivel={sabor.restante}
                            erro={errosQtd[chave]}
                          />
                          <button type="button" disabled={!!sabor.bloqueio || quantidadeInvalida} onClick={() => adicionarCongelado(sabor, quantidadeTexto)} className="flex min-h-[40px] w-full items-center justify-center gap-1 rounded-xl border border-[#ffd252] bg-[#ffd252] text-xs font-bold text-[#17110a] disabled:opacity-40">
                            <Plus className="size-4" aria-hidden /> Adicionar
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {saboresCongelados.length === 0 && <p className="rounded-xl border border-[#D4A94A]/45 p-3 text-sm text-[#A09A8E]">Nenhum sabor oficial neste filtro.</p>}
                </section>
              )}

              {/* Modalidade D — combos prontos cadastrados */}
              {cat === "combos-prontos" && (
                <section className="space-y-2" aria-label="Combos prontos">
                  {combosProntosPdv.length === 0 && (
                    <p className="rounded-xl border border-[#D4A94A]/45 p-3 text-sm text-[#A09A8E]">
                      {combosLocais.some((combo) => combo.composicao === "fixa")
                        ? "Todos os combos prontos cadastrados estão com o canal PDV desativado. Revise em Administração → Cadastro de Produtos → Combos."
                        : "Nenhum combo fixo cadastrado. Cadastre e confirme a composição em Administração → Cadastro de Produtos → Combos."}
                    </p>
                  )}
                  {combosProntosPdv.map((combo) => {
                    const componentes = componentesDoCombo(combo, vinculos);
                    const total = somaComponentes(componentes);
                    const chave = `combo:${combo.id}`;
                    const vinculosCompletos = componentes.length === Object.values(combo.quantidades).filter((quantidade) => quantidade > 0).length;
                    const cadastroValido = validacaoComboParaVenda(combo).podeAtivar;
                    const disponibilidadeCombos = componentes.length && vinculosCompletos
                      ? componentes.reduce<number | null>((limite, componente) => {
                          if (limite === null) return null;
                          const chaveSabor = chavePorProduto.get(componente.produtoId);
                          const restante = chaveSabor ? restantePorChave.get(chaveSabor) : null;
                          return restante === null || restante === undefined ? null : Math.min(limite, Math.floor(Math.max(0, restante) / componente.quantidade));
                        }, Number.POSITIVE_INFINITY)
                      : null;
                    const operacional = combo.disponivel && cadastroValido && vinculosCompletos && componentesComerciaisValidos(componentes) && total > 0 && total % PASSO_COMBO === 0 && Number(combo.preco) > 0 && disponibilidadeCombos !== null && disponibilidadeCombos >= 1;
                    const quantidadeComboTexto = digitacao[chave] ?? "1";
                    const quantidadeCombo = Number(quantidadeComboTexto);
                    const quantidadeComboInvalida = !/^\d+$/.test(quantidadeComboTexto) || quantidadeCombo < 1 || (disponibilidadeCombos !== null && quantidadeCombo > disponibilidadeCombos);
                    return (
                      <div key={combo.id} data-testid={`cartao-combo-${combo.id}`} className="space-y-2 rounded-2xl border border-[#D4A94A]/45 bg-[#121110] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-foreground">{combo.nome}</p>
                            <p className="text-xs text-[#A09A8E]">{total} salgados · {Number(combo.preco) > 0 ? brl(Number(combo.preco)) : "Preço não configurado"} · {operacional ? "ativo" : combo.disponivel ? "indisponível" : "rascunho"}{disponibilidadeCombos !== null ? ` · ${disponibilidadeCombos} combo(s) restante(s)` : " · estoque não confirmado"}</p>
                          </div>
                          <button
                            type="button"
                            disabled={!preview || (!combo.disponivel && (!cadastroValido || !vinculosCompletos || !componentesComerciaisValidos(componentes) || total <= 0 || total % PASSO_COMBO !== 0 || !(Number(combo.preco) > 0) || disponibilidadeCombos === null || disponibilidadeCombos < 1))}
                            onClick={() => {
                              const proximo = confirmarComboLocal(combo.id, !combo.disponivel);
                              setCombosLocais(proximo);
                              toast.success(combo.disponivel ? "Combo desativado localmente." : "Combo confirmado para venda local.");
                            }}
                            className="min-h-[38px] rounded-lg border border-[#D4A94A]/55 px-3 text-xs font-semibold text-[#F2CE6B] disabled:opacity-40"
                          >{combo.disponivel ? "Desativar" : "Confirmar para venda"}</button>
                        </div>
                        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#C9C2B8]" aria-label={`Componentes de ${combo.nome}`}>
                          {Object.entries(combo.quantidades).filter(([, quantidade]) => quantidade > 0).map(([chaveSabor, quantidade]) => (
                            <li key={chaveSabor}>{saboresEstoque.find(([oficial]) => oficial === chaveSabor)?.[2] ?? chaveSabor}: <b>{quantidade}</b></li>
                          ))}
                        </ul>
                        {operacional && (
                          <div className="flex flex-wrap items-end gap-3">
                            <SeletorQuantidade
                              id={combo.id}
                              rotulo={`Combos ${combo.nome}`}
                              compacto
                              valor={quantidadeComboTexto}
                              onChange={(texto) => setDigitacao((prev) => ({ ...prev, [chave]: texto }))}
                              passo={1}
                              minimo={1}
                              disponivel={disponibilidadeCombos}
                              digitavel={regraQuantidadeModalidade("combo-pronto").permitirDigitacao}
                              erro={errosQtd[chave]}
                            />
                            <button type="button" disabled={quantidadeComboInvalida} onClick={() => adicionarComboPronto(combo, quantidadeComboTexto)} className="min-h-[44px] rounded-xl border border-[#ffd252] bg-[#ffd252] px-4 text-xs font-bold text-[#17110a] disabled:opacity-40">
                              Adicionar combo completo
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {combosProntosPdv.length > 0 && !combosProntosPdv.some((combo) => combo.disponivel && validacaoComboParaVenda(combo).podeAtivar) && (
                    <p className="rounded-xl border border-[#D4A94A]/45 p-3 text-sm text-[#A09A8E]">
                      Nenhum combo pronto ativo para venda no PDV no momento. A ativação exige cadastro válido e estoque canônico confirmado.
                    </p>
                  )}
                </section>
              )}

              {/* Modalidade E — refrigerantes */}
              {cat === "refrigerantes" && (
                <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4" aria-label="Refrigerantes">
                  {produtosUnitarios.map((p: any) => {
                    const slug = slugPorCategoria.get(p.categoria_id) ?? "";
                    const chave = `bebida:${p.id}`;
                    const quantidadeTexto = digitacao[chave] ?? "1";
                    const quantidade = Number(quantidadeTexto);
                    const disponivelBebida = Math.max(0, Math.floor(Number(p.estoque ?? 0) || 0)) - (itens.find((item) => item.id === chave)?.quantidade ?? 0);
                    const quantidadeInvalida = !/^\d+$/.test(quantidadeTexto) || quantidade < 1 || quantidade > disponivelBebida || !(Number(precoFinal(p)) > 0);
                    return (
                      <div key={p.id} data-testid={`cartao-bebida-${p.id}`} className="space-y-2 rounded-2xl border border-[#D4A94A]/45 bg-[#121110] p-2">
                        <img src={imagemProduto(p.imagem_url, slug)} alt={p.nome} className="h-20 w-full rounded-lg object-cover" loading="lazy" />
                        <p className="truncate text-xs font-semibold text-foreground">{p.nome}</p>
                        <p className="text-xs font-bold text-[#F2CE6B]">{brl(Number(precoFinal(p)))}</p>
                        <SeletorQuantidade
                          id={`beb-${p.id}`}
                          rotulo={`Quantidade de ${p.nome}`}
                          compacto
                          digitavel={regraQuantidadeModalidade("bebida").permitirDigitacao}
                          valor={quantidadeTexto}
                          onChange={(texto) => setDigitacao((prev) => ({ ...prev, [chave]: texto }))}
                          passo={1}
                          minimo={1}
                          disponivel={Math.max(0, disponivelBebida)}
                          erro={errosQtd[chave]}
                        />
                        <button type="button" disabled={quantidadeInvalida} onClick={() => adicionarBebida(p, quantidadeTexto)} className="flex min-h-[40px] w-full items-center justify-center gap-1 rounded-xl border border-[#ffd252] bg-[#ffd252] text-xs font-bold text-[#17110a] disabled:opacity-40">
                          <Plus className="size-4" aria-hidden /> Adicionar
                        </button>
                      </div>
                    );
                  })}
                  {produtosUnitarios.length === 0 && (
                    <p className="rounded-xl border border-[#D4A94A]/45 p-3 text-sm text-[#A09A8E]">
                      Nenhum refrigerante disponível no PDV neste momento. Cadastre a bebida e ative o canal PDV em Administração → Cadastro de Produtos.
                    </p>
                  )}
                </section>
              )}

              {/* Catálogo comercial: Todos, Promoções e Sabor Gourmet */}
              {cat !== "monte-combo" && !cat.endsWith("-50") && !["congelados", "combos-prontos", "refrigerantes"].includes(cat) && (
                <>
                  <div className="pdv-catalogo-lista grid min-h-0 grid-cols-2 gap-3 pr-1 sm:grid-cols-3 xl:grid-cols-4" aria-label="Catálogo de produtos">
                    {grade.map((p: any) => {
                      const slug = slugPorCategoria.get(p.categoria_id) ?? "";
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => adicionar(p)}
                          className="group overflow-hidden rounded-2xl border border-[#D4A94A]/45 bg-[#121110] text-left shadow-card transition-all hover:border-[#F2CE6B] hover:shadow-[0_0_20px_rgba(212,169,74,.28)]"
                          aria-label={`Adicionar ${p.nome}`}
                        >
                          <img
                            src={imagemProduto(p.imagem_url, slug)}
                            alt={p.nome}
                            className="h-24 w-full object-cover"
                            loading="lazy"
                          />
                          <div className="flex items-center justify-between gap-1 p-2.5">
                            <div className="min-w-0">
                              <p className="break-words text-sm font-semibold text-foreground">{p.nome}</p>
                              <p className="text-sm font-bold text-[#F2CE6B]">{brl(precoFinal(p))}</p>
                            </div>
                            <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-[#ffd252] bg-[#ffd252] text-[#17110a] transition-transform group-hover:scale-105">
                              <Plus className="size-4" />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {grade.length === 0 && (
                    <p className="mt-6 rounded-2xl border border-[#D4A94A]/45 bg-[#121110] py-6 text-center text-sm text-[#A09A8E]">
                      {cat === "todos"
                        ? "Os salgados preparados são vendidos por sabor (50 un.), no Monte seu Combo ou em Congelados — use as categorias específicas. Aqui aparecem apenas vendas avulsas (ex.: refrigerantes) com o canal PDV ativo no cadastro."
                        : "Nenhum produto nesta categoria."}
                    </p>
                  )}
                </>
              )}
              {!preview && (erroProdutos || erroCategorias) ? (
                <p role="alert" className="rounded-xl border border-destructive/60 p-3 text-sm text-destructive">
                  Não foi possível carregar o catálogo. Use “Atualizar dados” para tentar novamente.
                </p>
              ) : null}
              {!preview && (carregandoProdutos || carregandoCategorias) ? (
                <p role="status" className="p-3 text-sm text-muted-foreground">Carregando catálogo…</p>
              ) : null}
            </>
          )}

          {painel === "pedidos" && (
            <div className="rounded-2xl border border-[#D4A94A] bg-[#121110] p-4 shadow-card">
              <h2 className="font-display text-xl text-[#F2CE6B]">Pedidos de hoje</h2>
              <ul className="mt-2 space-y-1 text-sm">
                {(vendasHoje ?? []).map((v: any) => {
                  const prazo = limitePrometido(v);
                  return (
                    <li
                      key={v.id}
                      className="flex justify-between gap-2 rounded-xl border border-[#2A2721] bg-[#17150F] px-3 py-2"
                    >
                      <span className="text-[#C9C2B8]">
                        #{v.numero} • {v.cliente_nome} • {v.forma_pagamento} • {v.pagamento_status}
                        {prazo && (
                          <span className="block text-xs">Prazo prometido: {horaPrometida(prazo)}</span>
                        )}
                      </span>
                      <b className="text-[#F2CE6B]">{brl(v.total)}</b>
                    </li>
                  );
                })}
                {(vendasHoje ?? []).length === 0 && (
                  <li className="text-[#A09A8E]">Sem vendas hoje.</li>
                )}
              </ul>
            </div>
          )}

          {painel === "vendas" && (
            <div className="rounded-2xl border border-[#D4A94A] bg-[#121110] p-4 shadow-card">
              <h2 className="font-display text-xl text-[#F2CE6B]">Vendas do dia</h2>
              <p className="mt-2 font-display text-3xl font-bold text-foreground">
                {brl(totaisVendas.total)}
              </p>
              <p className="text-sm text-[#A09A8E]">{totaisVendas.qtd} venda(s)</p>
              <ul className="mt-2 space-y-1 text-sm">
                {Object.entries(totaisVendas.porMeio).map(([m, v]) => (
                  <li
                    key={m}
                    className="flex justify-between rounded-xl border border-[#2A2721] bg-[#17150F] px-3 py-2"
                  >
                    <span className="text-[#C9C2B8]">{m}</span>
                    <b className="text-[#F2CE6B]">{brl(v)}</b>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {painel === "config" && (
            <div className="rounded-2xl border border-[#D4A94A] bg-[#121110] p-4 text-sm shadow-card">
              <h2 className="font-display text-xl text-[#F2CE6B]">Configurações</h2>
              <ul className="mt-2 space-y-1 text-[#C9C2B8]">
                <li className="flex items-center gap-2">
                  <Truck className="size-4 text-[#C9A24B]" />
                  Impressora: Tanca TP-550 (fila automática)
                </li>
                <li className="flex items-center gap-2">
                  <ReceiptText className="size-4 text-[#C9A24B]" />
                  Cupom impresso ao confirmar a venda paga
                </li>
              </ul>
            </div>
          )}
          </div>
        </main>

        {/* Comanda e recebimento — F1-05 a F1-08 */}
        <aside className="pdv-comanda-coluna min-w-0">
          <RecebimentoPdvVisualV01
            compacto
            indicadores={[]}
            tituloItens={`Comanda #${comandaN}`}
            tituloConferencia="Pagamento"
            itens={
              <>
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {itens.length === 0
                ? "Toque em + para montar o pedido."
                : "Confira os itens e o total antes de receber."}
            </p>
            <button
              type="button"
              onClick={() => {
                setItens([]);
                setDesconto(0);
              }}
              aria-label="Limpar comanda"
              className="grid size-9 place-items-center rounded-xl border border-[#2A2721] bg-[#17150F] text-[#A09A8E] transition-colors hover:border-[#F16A6A]/60 hover:text-[#F16A6A]"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
          <ul data-testid="comanda-lista" className="mt-2 max-h-[32rem] space-y-2 overflow-y-auto">
            {itens.map((i) => {
              const base = i.baseQuantidade || PASSO_COMBO;
              const regra = i.modalidade === "catalogo"
                ? { ...regraQuantidadeModalidade("bebida"), passo: i.passo, minimo: 0 }
                : regraQuantidadeModalidade(i.modalidade);
              const disponivelFisicoItem = i.saborChave
                ? (restantePorChave.get(i.saborChave) ?? null) === null ? null : (restantePorChave.get(i.saborChave) ?? 0) + i.quantidade
                : i.disponivel;
              const disponivelSeletor = i.modalidade === "sabor-50" && disponivelFisicoItem !== null
                ? Math.max(0, Math.floor(disponivelFisicoItem / PASSO_COMBO))
                : disponivelFisicoItem;
              const disponivelComboPronto = i.modalidade === "combo-pronto" && i.composicaoBase?.length
                ? i.composicaoBase.reduce<number | null>((limite, componente) => {
                    if (limite === null) return null;
                    const chaveSabor = chavePorProduto.get(componente.produtoId);
                    const restante = chaveSabor ? restantePorChave.get(chaveSabor) : null;
                    return restante === null || restante === undefined ? null : Math.min(limite, Math.floor((restante + componente.quantidade) / componente.quantidade));
                  }, Number.POSITIVE_INFINITY)
                : null;
              return (
                <li key={i.id} className="space-y-2 rounded-xl border border-[#2A2721] bg-[#17150F] p-2">
                  <div className="flex items-start gap-2">
                    {i.imagem && <img src={i.imagem} alt="" className="size-10 shrink-0 rounded-lg object-cover" />}
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-xs font-semibold text-foreground">{i.nome}</p>
                      <p className="text-xs text-[#A09A8E]">{rotuloQuantidadeComercial(i)}</p>
                    </div>
                    <b className="shrink-0 text-xs text-[#F2CE6B]">{brl(i.preco * i.quantidade)}</b>
                  </div>

                  {i.componentes.length > 0 && (
                    <ul className="space-y-0.5 text-[11px] text-[#C9C2B8]" aria-label={`Sabores de ${i.nome}`}>
                      {i.componentes.map((componente) => (
                        <li key={componente.produtoId} className="flex justify-between gap-2"><span>{String(produtoPorId.get(componente.produtoId)?.nome ?? componente.produtoId)}</span><b>{componente.quantidade}</b></li>
                      ))}
                    </ul>
                  )}

                  <div className="flex flex-wrap gap-3 text-xs">
                    {i.modalidade === "monte-combo" && (
                      <button type="button" onClick={() => iniciarEdicaoMonte(i)} className="inline-flex min-h-[32px] items-center gap-1 font-semibold text-[#F2CE6B] underline"><Pencil className="size-3.5" /> Editar</button>
                    )}
                    <button type="button" aria-label={`Remover ${i.nome}`} onClick={() => removerItem(i.id)} className="inline-flex min-h-[32px] items-center gap-1 font-semibold text-[#F16A6A] underline"><Trash2 className="size-3.5" /> Excluir</button>
                  </div>

                  {i.modalidade === "combo-pronto" ? (
                    <SeletorQuantidade
                      id={`comanda-${i.id}`}
                      rotulo={`Combos de ${i.nome}`}
                      compacto
                      digitavel={regraQuantidadeModalidade("combo-pronto").permitirDigitacao}
                      valor={digitacao[i.id] ?? Math.floor(i.quantidade / base)}
                      onChange={(texto) => mudarQuantidadeComboPronto(i, texto)}
                      passo={1}
                      minimo={1}
                      disponivel={disponivelComboPronto}
                      erro={errosQtd[i.id]}
                    />
                  ) : !i.componentes.length ? (
                    <SeletorQuantidade
                      id={`comanda-${i.id}`}
                      rotulo={`Quantidade de ${i.nome}`}
                      compacto
                      digitavel={regra.permitirDigitacao}
                      valor={digitacao[i.id] ?? (i.modalidade === "sabor-50" ? i.quantidade / PASSO_COMBO : i.quantidade)}
                      onChange={(texto) => mudarQtd(i.id, texto)}
                      passo={regra.passo}
                      minimo={i.modalidade === "catalogo" ? 0 : regra.minimo}
                      disponivel={disponivelSeletor}
                      erro={errosQtd[i.id]}
                    />
                  ) : errosQtd[i.id] ? <p role="alert" className="text-xs text-[#F16A6A]">{errosQtd[i.id]}</p> : null}
                </li>
              );
            })}
          </ul>
          <div className="mt-3 space-y-1 border-t border-[#D4A94A]/35 pt-2 text-sm">
            <p className="flex justify-between text-[#C9C2B8]">
              <span>Subtotal</span>
              <b className="text-foreground">{brl(subtotal)}</b>
            </p>
            <p className="flex items-center justify-between text-[#C9C2B8]">
              <span>Desconto{!descontoLib && " (bloqueado)"}</span>
              {descontoLib ? (
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={desconto || ""}
                  onChange={(e) => setDesconto(Math.max(0, Number(e.target.value) || 0))}
                  className="h-8 w-24 bg-[#121110] text-right text-foreground"
                  aria-label="Desconto"
                />
              ) : (
                <b className="text-foreground">{brl(0)}</b>
              )}
            </p>
          </div>
          <details className="mt-2 rounded-xl border border-[#2A2721] bg-[#17150F] text-sm">
            <summary className="cursor-pointer px-3 py-2 font-semibold text-[#C9C2B8]">
              Cliente (opcional)
            </summary>
            <div className="grid gap-2 p-2">
              <input
                value={nomeCli}
                onChange={(e) => setNomeCli(e.target.value)}
                placeholder="Nome"
                className="rounded-md border border-[#D4A94A]/40 bg-[#121110] px-2 py-1.5 text-sm text-foreground outline-none placeholder:text-[#8A8278]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={telCli}
                  onChange={(e) => setTelCli(e.target.value)}
                  placeholder="Telefone"
                  className="rounded-md border border-[#D4A94A]/40 bg-[#121110] px-2 py-1.5 text-sm text-foreground outline-none placeholder:text-[#8A8278]"
                />
                <input
                  value={tel2Cli}
                  onChange={(e) => setTel2Cli(e.target.value)}
                  placeholder="2º contato"
                  className="rounded-md border border-[#D4A94A]/40 bg-[#121110] px-2 py-1.5 text-sm text-foreground outline-none placeholder:text-[#8A8278]"
                />
              </div>
              <input
                value={endCli}
                onChange={(e) => setEndCli(e.target.value)}
                placeholder="Endereço"
                className="rounded-md border border-[#D4A94A]/40 bg-[#121110] px-2 py-1.5 text-sm text-foreground outline-none placeholder:text-[#8A8278]"
              />
            </div>
          </details>
          <details className="mt-2 rounded-xl border border-[#2A2721] bg-[#17150F] text-sm">
            <summary className="cursor-pointer px-3 py-2 font-semibold text-[#C9C2B8]">
              Agendar (opcional)
            </summary>
            <div className="p-2">
              <input
                type="datetime-local"
                value={agendadoPara}
                onChange={(e) => setAgendadoPara(e.target.value)}
                className="w-full rounded-md border border-[#D4A94A]/40 bg-[#121110] px-2 py-1.5 text-sm text-foreground outline-none"
                aria-label="Data e hora do agendamento"
              />
              {agendadoPara ? (
                <button
                  type="button"
                  onClick={() => setAgendadoPara("")}
                  className="mt-1 text-xs text-muted-foreground underline"
                >
                  Limpar (venda imediata)
                </button>
              ) : null}
            </div>
          </details>
              </>
            }
            conferencia={
              <>
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm">
            <span className="text-muted-foreground">
              Caixa {preview ? "em prévia" : sessaoCaixaPdv ? "aberto" : "fechado"}
            </span>
            {sessaoCaixaPdv && !preview ? (
              <span className="text-xs text-muted-foreground">
                desde {dataHora(sessaoCaixaPdv.aberta_em)}
              </span>
            ) : null}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Momento do pagamento">
            {(
              [
                { id: "agora" as const, label: "Receber agora" },
                { id: "retirada" as const, label: "Pagar na retirada" },
              ]
            ).map((opcao) => {
              const ativo = modoRecebimento === opcao.id;
              return (
                <button
                  key={opcao.id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => alternarModo(opcao.id)}
                  className={`min-h-[44px] rounded-xl border px-2 py-2 text-center transition-colors ${
                    ativo
                      ? "border-[#D4A94A] bg-[#F2CE6B] text-[#14120C]"
                      : "border-[#2A2721] bg-[#17150F] text-[#C9C2B8] hover:border-[#D4A94A]/60"
                  }`}
                >
                  <b className="block text-xs">{opcao.label}</b>
                </button>
              );
            })}
          </div>
          {modoRecebimento === "retirada" ? (
            <label className="mt-2 block rounded-lg border border-[#D4A94A]/40 bg-[#17150F] px-2 py-2 text-xs text-[#C9C2B8]">
              Forma prevista de pagamento na retirada
              <select
                value={formaPrevista}
                onChange={(e) => setFormaPrevista(e.target.value)}
                className="ml-2 rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground"
                aria-label="Forma prevista de pagamento na retirada"
              >
                <option value="dinheiro">Dinheiro</option>
                <option value="pix">Pix</option>
                <option value="credito">Crédito</option>
                <option value="debito">Débito</option>
              </select>
            </label>
          ) : null}
          {modoRecebimento === "retirada" && !adiantamentoAberto ? (
            <div className="mt-2 grid gap-2 rounded-lg border border-border bg-muted/20 p-3">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-muted-foreground">Saldo pendente</span>
                <strong>{brl(calc.total)}</strong>
              </div>
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px]"
                onClick={() => {
                  setAdiantamentoAberto(true);
                  // Sugestões automáticas não são adiantamentos: abrir o
                  // formulário começa vazio e não recupera valores antigos.
                  setPagtos((prev) => {
                    const preservados = prev.filter(
                      (p) => p.confirmado || (!p.valorAutomatico && (Number(p.valor) || 0) > 0),
                    );
                    return preservados.length
                      ? preservados
                      : [novoPagto(formaPrevista, "", false)];
                  });
                }}
              >
                Registrar adiantamento
              </Button>
            </div>
          ) : null}
          {camposPagamentoVisiveis ? (
            <>
          <div className="mt-2 space-y-2 text-sm">
            <p className="text-[13px] font-semibold text-[#C9C2B8]">Forma de pagamento</p>
            {pagtos.map((p) => (
              <div key={p.id} className="pdv-linha-pagamento grid gap-2 rounded-lg border border-border bg-muted/20 p-2">
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={p.meio}
                    onChange={(e) => {
                      const meio = e.target.value;
                      setPagtos((prev) =>
                        prev.map((x) =>
                          x.id === p.id
                            ? { ...x, meio, entregue: "", confirmado: false }
                            : x,
                        ),
                      );
                    }}
                    className="min-w-0 flex-1 rounded-md border border-input bg-background px-2 py-2 text-sm"
                    aria-label={`Forma de pagamento: ${PAGAMENTO_LABEL[p.meio] ?? p.meio}`}
                  >
                    <option value="pix">Pix</option>
                    <option value="credito">Crédito</option>
                    <option value="debito">Débito</option>
                    <option value="dinheiro">Dinheiro</option>
                  </select>
                  {pagtos.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPagtos((prev) =>
                          prev.length > 1 ? prev.filter((x) => x.id !== p.id) : prev,
                        )
                      }
                      className="grid size-9 shrink-0 place-items-center rounded-md border border-input text-sm"
                      aria-label={`Remover pagamento ${PAGAMENTO_LABEL[p.meio] ?? p.meio}`}
                    >
                      ✕
                    </button>
                  ) : null}
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="grid gap-1 text-xs text-muted-foreground">
                    Valor do pagamento
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={p.valor}
                      onChange={(e) =>
                        setPagtos((prev) =>
                          prev.map((x) =>
                            x.id === p.id
                              ? {
                                  ...x,
                                  valor: e.target.value,
                                  confirmado: false,
                                  valorAutomatico: false,
                                }
                              : x,
                          ),
                        )
                      }
                      placeholder="0,00"
                      className="min-w-0 rounded-md border border-input bg-background px-2 py-2 text-sm"
                      aria-label="Valor líquido do pagamento em reais"
                      title="Valor líquido do pagamento — não é o dinheiro entregue"
                    />
                  </label>
                  {BUILD_PDV_CONTRATO_0144 && p.meio === "dinheiro" ? (
                    <label className="grid gap-1 text-xs text-muted-foreground">
                      Dinheiro entregue
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={p.entregue}
                        onChange={(e) =>
                          setPagtos((prev) =>
                            prev.map((x) =>
                              x.id === p.id
                                ? {
                                    ...x,
                                    entregue: e.target.value,
                                    confirmado: false,
                                    valorAutomatico: false,
                                  }
                                : x,
                            ),
                          )
                        }
                        placeholder="0,00"
                        className="min-w-0 rounded-md border border-input bg-background px-2 py-2 text-sm"
                        aria-label="Valor entregue pelo cliente em reais"
                      />
                    </label>
                  ) : null}
                </div>
                {BUILD_PDV_CONTRATO_0144 && p.meio === "dinheiro" ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-[#ffd252]/50 bg-[#ffd252]/10 px-2 py-1.5 text-sm">
                    <span>Troco a devolver</span>
                    <b className="text-[#ffd252]">{brl(trocoLinha(p))}</b>
                  </div>
                ) : null}
                {BUILD_PDV_CONTRATO_0144 ? (
                  <label className="flex min-h-[40px] cursor-pointer items-center gap-2 text-sm text-[#f5f7fa]">
                    <input
                      type="checkbox"
                      checked={p.confirmado}
                      onChange={(e) =>
                        setPagtos((prev) =>
                          prev.map((x) =>
                            x.id === p.id
                              ? {
                                  ...x,
                                  confirmado: e.target.checked,
                                  valorAutomatico: false,
                                }
                              : x,
                          ),
                        )
                      }
                      className="size-4"
                      aria-label={
                        p.meio === "dinheiro" || modoRecebimento === "retirada"
                          ? "Recebi agora"
                          : "Pagamento confirmado"
                      }
                    />
                    {situacaoLinhaPagamento(p)}
                  </label>
                ) : null}
              </div>
            ))}
            {acimaDoTotal ? (
              <p role="alert" className="mt-2 rounded-lg border border-[#ff8790]/60 bg-[#ff8790]/10 px-2 py-1.5 text-sm font-semibold text-[#ff8790]">
                Valor informado acima do total da comanda. Ajuste antes de finalizar.
              </p>
            ) : null}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={dividirPagamento}
                disabled={itens.length === 0}
                className={`text-xs font-semibold underline ${itens.length === 0 ? "cursor-not-allowed text-[#A09A8E] opacity-60" : "text-[#ffd252]"}`}
              >
                + Dividir pagamento
              </button>
              <span
                className={`text-xs font-bold ${
                  rotuloPagamento === "Pagamento confirmado"
                    ? "text-[#21835D]"
                    : rotuloPagamento === "Comanda vazia"
                      ? "text-[#A09A8E]"
                      : "text-[#D4A94A]"
                }`}
              >
                {rotuloPagamento === "Aguardando pagamento" && faltaPagar < -0.005
                  ? `Passou ${brl(-faltaPagar)}`
                  : rotuloPagamento}
              </span>
            </div>
            {modoRecebimento === "retirada" && adiantamentoAberto && !temRecebimentoConfirmado ? (
              <button
                type="button"
                onClick={() => {
                  setAdiantamentoAberto(false);
                  setPagtos([]);
                }}
                className="text-xs font-semibold text-[#ff8790] underline"
              >
                Cancelar adiantamento
              </button>
            ) : null}
          </div>
            </>
          ) : null}
              </>
            }
          />
          <div className="pdv-acoes-fixas">
            <div className="pdv-total-fixo flex items-center justify-between rounded-xl border border-[#4e5861] bg-[#10171d] px-4 py-2.5">
              <b className="uppercase tracking-wide text-[#bac5cc]">Total do pedido</b>
              <b className="font-display text-xl text-[#ffd252]">{brl(calc.total)}</b>
            </div>
            {camposPagamentoVisiveis ? (
              <div className="pdv-resumo-financeiro mt-1 grid gap-1 rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm" aria-live="polite">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Recebido confirmado</span>
                  <strong className="text-[#63eb9e]">{brl(avaliacaoPagamento.valorRecebidoCentavos / 100)}</strong>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Saldo restante</span>
                  <strong className={
                    avaliacaoPagamento.saldoRestanteCentavos > 0
                      ? "text-[#ff8790]"
                      : "text-[#63eb9e]"
                  }>{brl(avaliacaoPagamento.saldoRestanteCentavos / 100)}</strong>
                </div>
                {avaliacaoPagamento.valorRecebidoCentavos > 0 && avaliacaoPagamento.saldoRestanteCentavos > 0 ? (
                  <p className="rounded-md border border-[#ff8790]/45 bg-[#ff8790]/10 px-2 py-1 text-xs font-semibold text-[#ff8790]">Pagamento parcial · falta {brl(avaliacaoPagamento.saldoRestanteCentavos / 100)}</p>
                ) : null}
                {trocoTotal > 0 ? (
                  <div className="flex items-center justify-between gap-2 border-t border-border pt-1">
                    <span className="text-muted-foreground">Troco a devolver</span>
                    <strong className="text-[#ffd252]">{brl(trocoTotal)}</strong>
                  </div>
                ) : null}
              </div>
            ) : null}
            <Button
              onClick={finalizar}
              disabled={enviando || itens.length === 0}
              className="erp-btn-gold mt-2 w-full min-h-[56px] rounded-xl border border-[#ffd252] bg-[#ffd252] text-base font-bold uppercase tracking-wide text-[#17110a] hover:brightness-105"
            >
              Registrar pedido
            </Button>
            {inconcluso ? (
              <Button
                type="button"
                variant="outline"
                onClick={consultarInconcluso}
                disabled={enviando}
                className="mt-2 w-full text-xs"
              >
                Consultar chaves sem registrar nova cobrança
              </Button>
            ) : null}
          </div>
        </aside>
      </div>
      </div>
    </AdminShell>
  );
}
