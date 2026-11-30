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
import { categoriasSaboresEstoque, saboresEstoque } from "@/lib/catalogo-sabores-estoque";
import { PASSO_COMBO } from "@/lib/totals";
import {
  CATEGORIAS_PDV,
  PRECOS_REFERENCIA_50,
  validarMonteCombo,
  validarQuantidadeModalidade,
  consumoFisicoPorChave,
  itensBloqueadosParaContratoAtual,
  reescalarComponentes,
  categoriasPDVParaProduto,
  itemDeCombo,
  itemDeSabor,
  itemParaCriacaoAtomica,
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
import type { ComboCadastro } from "@/lib/combo-cadastro";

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
}: {
  preview?: boolean;
  produtosInjetados?: any[];
  categoriasInjetadas?: any[];
} = {}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, loading } = useSession();
  const { data: roles, isError: erroAcesso, refetch: refetchAcesso, isFetching: verificandoAcesso } = useRoles(user?.id);
  const permitido = preview ? true : roles?.includes("admin") || roles?.includes("atendente");
  const { data: produtosHook, isPending: carregandoProdutos, isError: erroProdutos } = useProdutos(!preview && !!permitido);
  const { data: categoriasHook, isPending: carregandoCategorias, isError: erroCategorias } = useCategorias(!preview && !!permitido);
  const produtos = produtosInjetados ?? produtosHook;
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
  const [vinculos, setVinculos] = useState<VinculoManual[]>(() => carregarVinculos());
  const [combosLocais, setCombosLocais] = useState<ComboCadastro[]>(() => carregarCombosLocais());
  const [saborSelecionado, setSaborSelecionado] = useState("");
  const [monteCategoria, setMonteCategoria] = useState("fritos");
  const [selecoesMonte, setSelecoesMonte] = useState<Record<string, number>>({});
  const [digitacao, setDigitacao] = useState<Record<string, string>>({});
  const [errosQtd, setErrosQtd] = useState<Record<string, string | null>>({});
  const [precosCongelados, setPrecosCongelados] = useState<Record<string, string>>({});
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
  /** Estoque único por sabor: o saldo vem do produto comercial vinculado. */
  const saldosPorChave = useMemo(() => {
    const saldos = new Map<string, number>();
    for (const vinculo of vinculos) {
      const produto = produtoPorId.get(vinculo.produtoId) as any;
      if (!produto || produto.disponivel === false) continue;
      saldos.set(vinculo.chave, Math.max(0, Math.floor(Number(produto.estoque ?? 0) || 0)));
    }
    return saldos;
  }, [vinculos, produtoPorId]);

  const grade = useMemo(() => {
    const t = busca.trim().toLowerCase();
    const categoriaAtiva = CATEGORIAS_PDV.find((item) => item.id === cat);
    return (produtos ?? []).filter((p: any) => {
      if (p.disponivel === false) return false;
      if (soFavoritos && !p.destaque) return false;
      if (
        t &&
        !String(p.nome ?? "")
          .toLowerCase()
          .includes(t)
      )
        return false;
      if (categoriaAtiva && !categoriasDoProduto(p, slugPorCategoria.get(p.categoria_id) ?? "").includes(cat))
        return false;
      return true;
    });
  }, [produtos, slugPorCategoria, cat, busca, soFavoritos]);

  const saboresDaCategoria = useMemo(() => {
    const categoria = CATEGORIAS_PDV.find((item) => item.id === cat);
    if (!categoria?.categoriaSabor) return [];
    const termo = busca.trim().toLowerCase();
    return saboresEstoque
      .filter(([chave, categoriaSabor, nome]) =>
        categoriaSabor === categoria.categoriaSabor &&
        (!termo || nome.toLowerCase().includes(termo)),
      )
      .map(([chave, categoriaSabor, nome]) => ({
        chave,
        categoria: categoriaSabor,
        nome,
        produtoId: saborPorChave.get(chave) ?? null,
        disponivel: saldosPorChave.get(chave) ?? null,
      }));
  }, [cat, busca, saborPorChave, saldosPorChave]);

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
                nome: i.baseQuantidade
                  ? `${i.nome.replace(/ — [\d.]+ combo\(s\)(?: de \d+)?$/, "")} — ${Math.round((quantidade / (i.baseQuantidade || 1)) * 10) / 10} combo(s) de ${PASSO_COMBO}`
                  : i.nome,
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
    const regra = regraQuantidade(p, slug);
    const preco = Number(precoFinal(p));
    const chave = chavePorProduto.get(String(p.id)) ?? null;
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
    const validacao = validarQuantidadeModalidade(
      "sabor-50",
      texto,
      sabor.disponivel,
    );
    if (!validacao.ok) {
      setErrosQtd((prev) => ({ ...prev, [`sabor:${sabor.chave}`]: validacao.erro }));
      return;
    }
    if (!sabor.produtoId) {
      toast.error("Confirme o vínculo operacional do sabor antes de vender.");
      return;
    }
    const produto = produtoPorId.get(sabor.produtoId) as any;
    const slug = produto ? (slugPorCategoria.get(produto.categoria_id) ?? "") : "";
    inserirItem(
      itemDeSabor({
        id: `sabor:${sabor.chave}`,
        produtoId: sabor.produtoId,
        nome: sabor.nome,
        imagem: imagemProduto(produto?.imagem_url, slug),
        quantidade: validacao.valor,
        precoPorUnidade: Number(precoFinal(produto ?? { preco: 0 })),
        modalidade: "sabor-50",
        categoriaSabor: sabor.categoria,
        saborChave: sabor.chave,
      }),
    );
    setErrosQtd((prev) => ({ ...prev, [`sabor:${sabor.chave}`]: null }));
  }

  /** Modalidade C — congelados: unidades avulsas e preço próprio opcional. */
  function adicionarCongelado(p: any, texto: string) {
    const slug = slugPorCategoria.get(p.categoria_id) ?? "";
    const chave = chavePorProduto.get(String(p.id)) ?? "";
    const disponivel = chave
      ? (saldosPorChave.get(chave) ?? null)
      : Math.max(0, Math.floor(Number(p.estoque ?? 0) || 0));
    const validacao = validarQuantidadeModalidade("congelado", texto, disponivel);
    if (!validacao.ok) {
      setErrosQtd((prev) => ({ ...prev, [`congelado:${p.id}`]: validacao.erro }));
      return;
    }
    const precoConfigurado = Number(precosCongelados[String(p.id)]);
    const preco = Number.isFinite(precoConfigurado) && precoConfigurado > 0
      ? precoConfigurado
      : Number(precoFinal(p));
    inserirItem(
      itemDeSabor({
        id: `congelado:${p.id}`,
        produtoId: String(p.id),
        nome: String(p.nome ?? ""),
        imagem: imagemProduto(p.imagem_url, slug),
        quantidade: validacao.valor,
        precoPorUnidade: preco,
        modalidade: "congelado",
        categoriaSabor: null,
        saborChave: chave,
      }),
    );
    setErrosQtd((prev) => ({ ...prev, [`congelado:${p.id}`]: null }));
  }

  /** Modalidade E — refrigerantes por unidade, sem estoque de salgados. */
  function adicionarBebida(p: any, texto: string) {
    const slug = slugPorCategoria.get(p.categoria_id) ?? "";
    const disponivel = Math.max(0, Math.floor(Number(p.estoque ?? 0) || 0));
    const validacao = validarQuantidadeModalidade("bebida", texto, disponivel);
    if (!validacao.ok) {
      setErrosQtd((prev) => ({ ...prev, [`bebida:${p.id}`]: validacao.erro }));
      return;
    }
    inserirItem(
      itemDeSabor({
        id: `bebida:${p.id}`,
        produtoId: String(p.id),
        nome: String(p.nome ?? ""),
        imagem: imagemProduto(p.imagem_url, slug),
        quantidade: validacao.valor,
        precoPorUnidade: Number(precoFinal(p)),
        modalidade: "bebida",
        categoriaSabor: null,
        saborChave: "",
      }),
    );
    setErrosQtd((prev) => ({ ...prev, [`bebida:${p.id}`]: null }));
  }

  /** Modalidade D — combos prontos com composição cadastrada e confirmada. */
  function adicionarComboPronto(combo: ComboCadastro, texto: string) {
    const validacao = validarQuantidadeModalidade("combo-pronto", texto);
    if (!validacao.ok) {
      setErrosQtd((prev) => ({ ...prev, [`combo:${combo.id}`]: validacao.erro }));
      return;
    }
    const componentes = componentesDoCombo(combo, vinculos);
    if (!componentes.length) {
      toast.error("Combo sem composição confirmada por sabor e vínculo operacional.");
      return;
    }
    const totalFisico = componentes.reduce((soma, componente) => soma + componente.quantidade, 0);
    if (totalFisico <= 0 || totalFisico % PASSO_COMBO !== 0) {
      toast.error("A composição do combo deve fechar em múltiplos de 50 unidades físicas.");
      return;
    }
    // A RPC 0095 exige `quantidade` física (múltipla de 50) e componentes com
    // a mesma soma. O preço cadastrado é o preço do combo completo; aqui ele é
    // convertido em preço por unidade física para o cálculo da comanda.
    inserirItem(
      itemDeCombo({
        id: `combo:${combo.id}`,
        produtoId: "",
        nome: combo.nome,
        imagem: "",
        quantidade: validacao.valor * totalFisico,
        precoPorUnidade: Number(combo.preco) / totalFisico,
        modalidade: "combo-pronto",
        categoriaSabor: null,
        saborChave: null,
        componentes,
      }),
    );
    setErrosQtd((prev) => ({ ...prev, [`combo:${combo.id}`]: null }));
  }

  const selecoesMonteValidas = useMemo<SelecaoSaborCombo[]>(() => {
    const categoria = categoriasSaboresEstoque.find((item) => item.id === monteCategoria);
    return saboresEstoque
      .filter(([, categoriaSabor]) => categoriaSabor === monteCategoria)
      .map(([chave, categoriaSabor, nome]) => ({
        chave,
        nome,
        categoria: categoria?.nome ?? categoriaSabor,
        quantidade: Number(selecoesMonte[chave] ?? 0),
        produtoId: saborPorChave.get(chave) ?? null,
        disponivel: saldosPorChave.get(chave) ?? null,
      }));
  }, [monteCategoria, selecoesMonte, saborPorChave, saldosPorChave]);
  const validacaoMonte = useMemo(() => validarMonteCombo(selecoesMonteValidas), [selecoesMonteValidas]);

  /** Modalidade A — Monte seu Combo, sem misturar categorias. */
  function adicionarMonteCombo() {
    if (!validacaoMonte.ok) {
      toast.error(validacaoMonte.erros[0] ?? "Revise a composição do combo.");
      return;
    }
    const nomeCategoria = categoriasSaboresEstoque.find((item) => item.id === monteCategoria)?.nome ?? "Combo";
    const precoCategoria = (categorias as any[] | undefined)?.find(
      (categoria) => String(categoria.nome ?? "").toLowerCase() === nomeCategoria.toLowerCase(),
    )?.combo_preco_unit;
    const preco = Number(precoCategoria ?? PRECOS_REFERENCIA_50["fritos-50"]);
    inserirItem(
      itemDeCombo({
        id: `monte:${monteCategoria}:${validacaoMonte.componentes.map((c) => `${c.produtoId}:${c.quantidade}`).join("|")}`,
        produtoId: "",
        nome: `Monte seu Combo — ${nomeCategoria}`,
        imagem: "",
        quantidade: validacaoMonte.totalFisico,
        precoPorUnidade: preco / PASSO_COMBO,
        modalidade: "monte-combo",
        categoriaSabor: monteCategoria,
        saborChave: null,
        componentes: validacaoMonte.componentes,
      }),
    );
    setSelecoesMonte({});
    setDigitacao((prev) => {
      const proximo = { ...prev };
      for (const sabor of selecoesMonteValidas) delete proximo[`monte:${sabor.chave}`];
      return proximo;
    });
  }

  function mudarQtd(id: string, texto: string) {
    const item = itens.find((i) => i.id === id);
    if (!item) return;
    if (/^0+$/.test(texto)) {
      setItens((prev) => prev.filter((i) => i.id !== id));
      setDigitacao((prev) => ({ ...prev, [id]: "" }));
      setErrosQtd((prev) => ({ ...prev, [id]: null }));
      return;
    }
    // Itens com composição física (Monte seu Combo e combos prontos) são
    // editados como unidades físicas: mínimo 50, passo 50, sem arredondamento.
    const modalidadeValidacao: ModalidadePDV = item.componentes.length
      ? "monte-combo"
      : item.modalidade === "catalogo"
        ? item.passo === PASSO_COMBO
          ? "sabor-50"
          : "bebida"
        : item.modalidade;
    const validacao = validarQuantidadeModalidade(modalidadeValidacao, texto, item.disponivel);
    if (!validacao.ok) {
      setDigitacao((prev) => ({ ...prev, [id]: texto }));
      setErrosQtd((prev) => ({ ...prev, [id]: validacao.erro }));
      return;
    }
    const quantidade = validacao.valor;
    setItens((prev) =>
      prev.map((i) =>
        i.id === id
          ? {
              ...i,
              quantidade,
              componentes: reescalarComponentes(i, quantidade),
              nome: i.baseQuantidade
                ? `${i.nome.replace(/ — [\d.]+ combo\(s\)(?: de \d+)?$/, "")} — ${Math.round((quantidade / (i.baseQuantidade || 1)) * 10) / 10} combo(s) de ${PASSO_COMBO}`
                : i.nome,
            }
          : i,
      ),
    );
    setDigitacao((prev) => ({ ...prev, [id]: "" }));
    setErrosQtd((prev) => ({ ...prev, [id]: null }));
  }

  function alterarSelecaoMonte(chave: string, texto: string, disponivel: number | null) {
    setDigitacao((prev) => ({ ...prev, [`monte:${chave}`]: texto }));
    if (!/^\d+$/.test(texto)) {
      setErrosQtd((prev) => ({ ...prev, [`monte:${chave}`]: "Informe um inteiro válido." }));
      return;
    }
    const quantidade = Number(texto);
    if (!Number.isSafeInteger(quantidade) || (disponivel !== null && quantidade > disponivel)) {
      setErrosQtd((prev) => ({
        ...prev,
        [`monte:${chave}`]: disponivel !== null ? `Somente ${disponivel} unidade(s) disponíveis.` : "Quantidade inválida.",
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
      if (i.componentes.length && !i.componentes.every((c) => !!c.produtoId && c.quantidade > 0)) {
        toast.error(`"${i.nome}": composição física incompleta. Revise os vínculos.`);
        return;
      }
    }
    // Falha fechada: o contrato 0144 exige produtoId e não aceita componentes.
    // Itens montados só podem seguir pelo caminho atômico 0095 (flag OFF).
    if (BUILD_PDV_CONTRATO_0144 && itensBloqueadosParaContratoAtual(itens)) {
      toast.error(
        "Itens com composição por sabor não são suportados pelo contrato financeiro 0144 ativo. Finalize sem montagem ou aguarde o contrato autorizado.",
      );
      return;
    }
    // Estoque único por sabor: soma o consumo de todas as modalidades e bloqueia
    // quando a disponibilidade conhecida é insuficiente.
    if (!BUILD_PDV_CONTRATO_0144) {
      const consumo = consumoFisicoPorChave(itens, chavePorProduto);
      for (const [chave, quantidade] of consumo) {
        const disponivel = saldosPorChave.get(chave);
        if (disponivel !== undefined && quantidade > disponivel) {
          toast.error(`Estoque insuficiente para o sabor ${chave}: ${quantidade} > ${disponivel}.`);
          return;
        }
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
            itens: itens.map((i) => ({
              produtoId: i.produto_id,
              quantidade: i.quantidade,
              nome: i.nome,
              preco: i.preco,
            })),
            pagamentos,
            caixaSessaoId,
            modoRecebimento,
          },
          // Attestation explícita do bundle de corte: a flag sozinha nunca
          // habilita a RPC. Com a flag OFF esta attestation é toda `false` e
          // o bloco legado abaixo continua sendo o único caminho; com a flag
          // ON o bloco legado é eliminado do bundle e as dependências são as
          // verificadas nos ensaios locais documentados.
          { dependencias: ATTESTACAO_PDV_0144 },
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
      .map((i) => `${i.quantidade}x ${i.nome} — ${brl(i.preco * i.quantidade)}`)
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
        <main className="pdv-catalogo-coluna min-w-0 space-y-3">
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
          {painel === "venda" && (
            <>
              {/* Modalidade A — Monte seu Combo */}
              {cat === "monte-combo" && (
                <section className="space-y-3 rounded-2xl border border-[#D4A94A] bg-[#121110] p-3 shadow-card" aria-label="Monte seu Combo">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-bold uppercase text-[#F2CE6B]">Monte seu Combo</h2>
                      <p className="text-xs text-[#A09A8E]">Mínimo 50, múltiplos de 50, sem misturar categorias. Escolha sabor por sabor.</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {categoriasSaboresEstoque.map((categoria) => (
                        <button
                          key={categoria.id}
                          type="button"
                          onClick={() => { setMonteCategoria(categoria.id); setSelecoesMonte({}); }}
                          aria-pressed={monteCategoria === categoria.id}
                          className={`min-h-[36px] rounded-full border px-3 text-xs font-semibold ${monteCategoria === categoria.id ? "border-[#ffd252] bg-[#ffd252] text-[#17110a]" : "border-[#2A2721] bg-[#17150F] text-[#C9C2B8]"}`}
                        >{categoria.nome}</button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                    {selecoesMonteValidas.map((sabor) => (
                      <div key={sabor.chave} data-testid={`cartao-monte-${sabor.chave}`} className="space-y-2 rounded-xl border border-[#2A2721] bg-[#17150F] p-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-foreground">{sabor.nome}</p>
                          <p className={`text-[11px] ${sabor.produtoId ? "text-[#35C97C]" : "text-[#F5B301]"}`}>
                            {sabor.produtoId ? "Vínculo confirmado" : "Vínculo pendente"}
                          </p>
                        </div>
                        <SeletorQuantidade
                          id={`monte-${sabor.chave}`}
                          rotulo={`Quantidade de ${sabor.nome}`}
                          compacto
                          valor={digitacao[`monte:${sabor.chave}`] ?? sabor.quantidade}
                          onChange={(texto) => alterarSelecaoMonte(sabor.chave, texto, sabor.disponivel)}
                          passo={1}
                          minimo={0}
                          disponivel={sabor.disponivel}
                          erro={errosQtd[`monte:${sabor.chave}`]}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D4A94A]/45 bg-[#17150F] px-3 py-2 text-sm">
                    <div>
                      <b className="text-[#F2CE6B]">
                        Total: {validacaoMonte.totalFisico} salgados · {validacaoMonte.combos} combo(s) de {PASSO_COMBO}
                      </b>
                      <p className="text-xs text-[#A09A8E]">
                        {validacaoMonte.faltantes > 0
                          ? `Faltam ${validacaoMonte.faltantes} unidade(s) para fechar o múltiplo de ${PASSO_COMBO}.`
                          : "Múltiplo de 50 fechado."}
                      </p>
                      {validacaoMonte.avisos.map((aviso) => <p key={aviso} className="text-xs text-[#F5B301]">{aviso}</p>)}
                      {validacaoMonte.erros.map((erro) => <p key={erro} role="alert" className="text-xs text-[#F16A6A]">{erro}</p>)}
                    </div>
                    <button
                      type="button"
                      onClick={adicionarMonteCombo}
                      disabled={!validacaoMonte.ok}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#ffd252] bg-[#ffd252] px-4 text-sm font-bold text-[#17110a] disabled:opacity-40"
                    >
                      <Plus className="size-4" aria-hidden /> Adicionar combo
                    </button>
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
                    <p className="text-xs text-[#A09A8E]">Mínimo 50 unidades, passo 50. Vários sabores na mesma comanda, sem cadastro duplicado.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                    {saboresDaCategoria.map((sabor) => {
                      const chave = `sabor:${sabor.chave}`;
                      const produto = sabor.produtoId ? (produtoPorId.get(sabor.produtoId) as any) : null;
                      return (
                        <div key={sabor.chave} data-testid={`cartao-sabor-${sabor.chave}`} className="space-y-2 rounded-2xl border border-[#D4A94A]/45 bg-[#121110] p-2">
                          <button type="button" onClick={() => setSaborSelecionado(sabor.chave)} className="w-full text-left">
                            <p className="truncate text-xs font-semibold text-foreground">{sabor.nome}</p>
                            <p className="text-xs font-bold text-[#F2CE6B]">{brl(Number(precoFinal(produto ?? { preco: 0 })))}</p>
                            <p className={`text-[11px] ${sabor.produtoId ? "text-[#35C97C]" : "text-[#F5B301]"}`}>
                              {sabor.produtoId ? "Vínculo confirmado" : "Vínculo pendente"}
                            </p>
                          </button>
                          <SeletorQuantidade
                            id={sabor.chave}
                            rotulo={`Quantidade de ${sabor.nome}`}
                            compacto
                            valor={digitacao[chave] ?? PASSO_COMBO}
                            onChange={(texto) => setDigitacao((prev) => ({ ...prev, [chave]: texto }))}
                            passo={PASSO_COMBO}
                            minimo={PASSO_COMBO}
                            disponivel={sabor.disponivel}
                            erro={errosQtd[chave]}
                          />
                          <button
                            type="button"
                            onClick={() => adicionarSabor(sabor, digitacao[chave] ?? String(PASSO_COMBO))}
                            className="flex min-h-[40px] w-full items-center justify-center gap-1 rounded-xl border border-[#ffd252] bg-[#ffd252] text-xs font-bold text-[#17110a]"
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

              {/* Modalidade C — congelados */}
              {cat === "congelados" && (
                <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4" aria-label="Congelados">
                  {produtosUnitarios.map((p: any) => {
                    const slug = slugPorCategoria.get(p.categoria_id) ?? "";
                    const chave = `congelado:${p.id}`;
                    return (
                      <div key={p.id} data-testid={`cartao-congelado-${p.id}`} className="space-y-2 rounded-2xl border border-[#D4A94A]/45 bg-[#121110] p-2">
                        <img src={imagemProduto(p.imagem_url, slug)} alt={p.nome} className="h-20 w-full rounded-lg object-cover" loading="lazy" />
                        <p className="truncate text-xs font-semibold text-foreground">{p.nome}</p>
                        <label className="block text-[11px] text-[#A09A8E]">
                          Preço próprio (opcional)
                          <input
                            aria-label={`Preço de congelado ${p.nome}`}
                            inputMode="decimal"
                            value={precosCongelados[String(p.id)] ?? ""}
                            onChange={(event) => setPrecosCongelados((prev) => ({ ...prev, [String(p.id)]: event.target.value.replace(/[^\d.,]/g, "") }))}
                            placeholder={brl(Number(precoFinal(p)))}
                            className="mt-1 h-8 w-full rounded-lg border border-[#D4A94A]/45 bg-[#17150F] px-2 text-xs text-foreground outline-none"
                          />
                        </label>
                        <SeletorQuantidade
                          id={`cong-${p.id}`}
                          rotulo={`Quantidade de ${p.nome}`}
                          compacto
                          valor={digitacao[chave] ?? "1"}
                          onChange={(texto) => setDigitacao((prev) => ({ ...prev, [chave]: texto }))}
                          passo={1}
                          minimo={1}
                          erro={errosQtd[chave]}
                        />
                        <button type="button" onClick={() => adicionarCongelado(p, digitacao[chave] ?? "1")} className="flex min-h-[40px] w-full items-center justify-center gap-1 rounded-xl border border-[#ffd252] bg-[#ffd252] text-xs font-bold text-[#17110a]">
                          <Plus className="size-4" aria-hidden /> Adicionar
                        </button>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* Modalidade D — combos prontos cadastrados */}
              {cat === "combos-prontos" && (
                <section className="space-y-2" aria-label="Combos prontos">
                  {combosLocais.map((combo) => {
                    const componentes = componentesDoCombo(combo, vinculos);
                    const total = componentes.reduce((soma, componente) => soma + componente.quantidade, 0);
                    const chave = `combo:${combo.id}`;
                    return (
                      <div key={combo.id} data-testid={`cartao-combo-${combo.id}`} className="space-y-2 rounded-2xl border border-[#D4A94A]/45 bg-[#121110] p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-bold text-foreground">{combo.nome}</p>
                            <p className="text-xs text-[#A09A8E]">{total} salgados · {brl(Number(combo.preco))} · composição {componentes.length ? "confirmada" : "pendente"}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const proximo = confirmarComboLocal(combo.id, !combo.disponivel);
                              setCombosLocais(proximo);
                              toast.success(combo.disponivel ? "Combo desativado localmente." : "Combo confirmado para venda local.");
                            }}
                            className="min-h-[38px] rounded-lg border border-[#D4A94A]/55 px-3 text-xs font-semibold text-[#F2CE6B]"
                          >{combo.disponivel ? "Desativar" : "Confirmar para venda"}</button>
                        </div>
                        {combo.disponivel && (
                          <div className="flex flex-wrap items-end gap-3">
                            <SeletorQuantidade
                              id={combo.id}
                              rotulo={`Combos ${combo.nome}`}
                              compacto
                              valor={digitacao[chave] ?? "1"}
                              onChange={(texto) => setDigitacao((prev) => ({ ...prev, [chave]: texto }))}
                              passo={1}
                              minimo={1}
                              erro={errosQtd[chave]}
                            />
                            <button type="button" onClick={() => adicionarComboPronto(combo, digitacao[chave] ?? "1")} className="min-h-[44px] rounded-xl border border-[#ffd252] bg-[#ffd252] px-4 text-xs font-bold text-[#17110a]">
                              Adicionar combo completo
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {combosLocais.length === 0 && (
                    <p className="rounded-xl border border-[#D4A94A]/45 p-3 text-sm text-[#A09A8E]">
                      Nenhum combo cadastrado. Cadastre e confirme a composição em Administração → Cadastro de Produtos → Combos.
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
                    return (
                      <div key={p.id} data-testid={`cartao-bebida-${p.id}`} className="space-y-2 rounded-2xl border border-[#D4A94A]/45 bg-[#121110] p-2">
                        <img src={imagemProduto(p.imagem_url, slug)} alt={p.nome} className="h-20 w-full rounded-lg object-cover" loading="lazy" />
                        <p className="truncate text-xs font-semibold text-foreground">{p.nome}</p>
                        <p className="text-xs font-bold text-[#F2CE6B]">{brl(Number(precoFinal(p)))}</p>
                        <SeletorQuantidade
                          id={`beb-${p.id}`}
                          rotulo={`Quantidade de ${p.nome}`}
                          compacto
                          valor={digitacao[chave] ?? "1"}
                          onChange={(texto) => setDigitacao((prev) => ({ ...prev, [chave]: texto }))}
                          passo={1}
                          minimo={1}
                          erro={errosQtd[chave]}
                        />
                        <button type="button" onClick={() => adicionarBebida(p, digitacao[chave] ?? "1")} className="flex min-h-[40px] w-full items-center justify-center gap-1 rounded-xl border border-[#ffd252] bg-[#ffd252] text-xs font-bold text-[#17110a]">
                          <Plus className="size-4" aria-hidden /> Adicionar
                        </button>
                      </div>
                    );
                  })}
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
                      Nenhum produto nesta categoria.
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
          <ul data-testid="comanda-lista" className="mt-2 max-h-64 space-y-2 overflow-y-auto">
            {itens.map((i) => (
              <li
                key={i.id}
                className="space-y-2 rounded-xl border border-[#2A2721] bg-[#17150F] p-2"
              >
                <div className="flex items-center gap-2">
                  <img src={i.imagem || imagemProduto(null, i.categoriaSabor ?? "")} alt="" className="size-10 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">{i.nome}</p>
                    <p className="text-xs text-[#A09A8E]">{brl(i.preco)}</p>
                  </div>
                  <b className="text-xs text-[#F2CE6B]">{brl(i.preco * i.quantidade)}</b>
                </div>
                <SeletorQuantidade
                  id={`comanda-${i.id}`}
                  rotulo={`Quantidade de ${i.nome}`}
                  compacto
                  valor={digitacao[i.id] ?? i.quantidade}
                  onChange={(texto) => mudarQtd(i.id, texto)}
                  passo={i.passo}
                  minimo={i.modalidade === "catalogo" ? 0 : i.passo === PASSO_COMBO ? PASSO_COMBO : 1}
                  disponivel={i.disponivel}
                  erro={errosQtd[i.id]}
                />
              </li>
            ))}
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
                {
                  id: "agora" as const,
                  label: "Receber agora",
                  nota: "Pagamento confirmado no balcão",
                },
                {
                  id: "retirada" as const,
                  label: "Pagar na retirada",
                  nota: "Pedido pendente, sem evento",
                },
              ]
            ).map((opcao) => {
              const ativo = modoRecebimento === opcao.id;
              return (
                <button
                  key={opcao.id}
                  type="button"
                  aria-pressed={ativo}
                  onClick={() => alternarModo(opcao.id)}
                  className={`min-h-[58px] rounded-xl border px-2 py-2 text-left transition-colors ${
                    ativo
                      ? "border-[#D4A94A] bg-[#F2CE6B] text-[#14120C]"
                      : "border-[#2A2721] bg-[#17150F] text-[#C9C2B8] hover:border-[#D4A94A]/60"
                  }`}
                >
                  <b className="block text-xs">{opcao.label}</b>
                  <small className={`block text-[10px] ${ativo ? "text-[#3B3218]" : "text-[#A09A8E]"}`}>
                    {opcao.nota}
                  </small>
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
              <p className="text-sm text-muted-foreground">
                Nenhum pagamento será registrado agora. O recebimento ocorre na retirada.
              </p>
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
            <p className="text-xs text-muted-foreground">
              Valor informado não é recebimento: confirme cada linha.
            </p>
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
                className="text-xs font-semibold text-[#ffd252] underline"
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
                      ? "text-[#ffd252]"
                      : "text-[#63eb9e]"
                  }>{brl(avaliacaoPagamento.saldoRestanteCentavos / 100)}</strong>
                </div>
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
