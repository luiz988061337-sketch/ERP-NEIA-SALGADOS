import { useCatalogoComercialBanco } from "@/lib/catalogo-comercial-banco";
import { gravarComboComercial, gravarConfiguracaoProduto, gravarVinculoComercial } from "@/lib/catalogo-comercial-admin";
import { EstadoIndicadores } from "@/components/admin/estado-indicadores";
import { lerPaginas } from "@/lib/paginar-consulta";
import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BarChart3,
  Calculator,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Crown,
  ChefHat,
  DollarSign,
  Download,
  Link2,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Printer,
  Settings,
  Snowflake,
  Star,
  Target,
  Ticket,
  TriangleAlert,
  Trash2,
  Truck,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PagamentoStatusBadge, StatusBadge } from "@/components/status-steps";
import { geocodificarEndereco, MapView } from "@/components/map-view";
import { CentralOperacao } from "@/components/central-operacao";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";
import type { Database } from "@/integrations/supabase/types";
import {
  brl,
  dataHora,
  hora,
  PAGAMENTO_LABEL,
  STATUS_EXIBICAO,
  STATUS_LABEL,
} from "@/lib/format";
import { useClientesStats, normalizarTelefone, type CustomerStats } from "@/lib/crm";
import { useConsultaIndicadores, semRegistrosTeste } from "@/lib/registros-teste";
import { logAdmin } from "@/lib/operacao";
import { downloadCSV } from "@/lib/export";
import { montarDRE } from "@/lib/financeiro";
import { faixaCompetencia } from "@/lib/competencia";
import { resumirFicha } from "@/lib/fichas";
import type { TipoMov } from "@/lib/estoque";
import { agruparPorBairro } from "@/lib/inteligencia";
import { extensaoValida, redimensionarImagem, tamanhoLegivel } from "@/lib/upload-imagem";
import { SlideAdmin } from "@/components/hero-slide-admin";
import { AdminShell } from "@/components/admin/admin-shell";
import { BlocoVisual, CabecalhoVisual, IndicadorVisual, PainelVisual } from "@/components/admin/visual-v01";
import {
  AbasE02,
  AvisoE02,
  BarraFiltrosE02,
  BuscaE02,
  CabecalhoE02,
  CampoE02,
  DetalheCabecalhoE02,
  IndicadorE02,
  InterruptorE02,
  ListaInfoE02,
  MiniIndicadorE02,
  PaginacaoE02,
  PainelE02,
  SecaoDetalheE02,
  SeloE02,
  SelectE02,
  VazioE02,
  usePaginacao,
} from "@/components/admin/e02-7-layout";
import { abaAdministrativa, ehAbaAdministrativa } from "@/lib/paineis-staff";
import { LojaPanel, ResumoLojaV01 } from "@/components/admin/loja-panel";
import { EntregasConfigPanel } from "@/components/admin/entregas-config-panel";
import { InsumosAdmin } from "@/components/admin/estoque/insumos-admin";
import { SalgadosAdmin, consultarSalgados } from "@/components/admin/estoque/salgados-admin";
import { CadastroCombosAdmin } from "@/components/admin/cadastro-combos-admin";
import { ModalidadesComerciaisAdmin } from "@/components/admin/modalidades-comerciais-admin";
import { PromocoesComerciaisAdmin } from "@/components/admin/promocoes-comerciais-admin";
import type { ComboCadastro, SaborParaCombo } from "@/lib/combo-cadastro";
import {
  saboresEstoque as catalogoSabores,
  categoriasProdutosSalgados,
  categoriaSaborPorSlug,
  normalizarNomeSabor,
} from "@/lib/catalogo-sabores-estoque";
import {
  carregarConfiguracaoModalidades,
  carregarConfiguracoesProdutos,
  configuracaoProdutoPadrao,
  salvarConfiguracaoProduto,
  type ConfiguracaoComercialProduto,
} from "@/lib/configuracao-comercial";
import { PRECOS_REFERENCIA_POR_CATEGORIA_SABOR } from "@/lib/pdv-modalidades";
import type { VinculoManual } from "@/lib/vinculos-operacionais";
import {
  carregarCombosLocais,
  carregarVinculos,
  mapaChaveParaProduto,
  salvarComboLocal,
  salvarVinculo,
  SUGESTOES_CONFIRMADAS,
  situacaoVinculo,
  sugestaoParaProduto,
} from "@/lib/vinculos-operacionais";
import type { SituacaoVinculo } from "@/lib/vinculos-operacionais";
import { lerSituacaoSalgado } from "@/lib/situacao-salgados";
import { FichasAdmin } from "@/components/admin/estoque/fichas-admin";
import { FornecedoresAdmin } from "@/components/admin/estoque/fornecedores-admin";
import { ComprasAdmin } from "@/components/admin/estoque/compras-admin";
import { FornecedoresPremium } from "@/components/admin/fornecedores-premium";
import { ComprasPremium } from "@/components/admin/compras-premium";
import { PrecificacaoAdmin } from "@/components/admin/precificacao-admin";
import { CuponsPremium } from "@/components/admin/cupons-premium";
import { CalculadoraPremium } from "@/components/admin/calculadora-premium";
import { MetricCard, PremiumDemoBadge, PremiumPageHeader, PremiumSection } from "@/components/admin/erp-ui";
import { DonoPremium } from "@/components/admin/dono-premium";
import { MetasPremium } from "@/components/admin/metas-premium";
import { ContadorPremium } from "@/components/admin/contador-premium";
import { DashboardOperacional } from "@/components/admin/dashboard-a01";
import { NeiaInteligencia } from "@/components/admin/neia-inteligencia";
import { PainelEquipeTarefasA01 } from "@/components/admin/tarefas-a01";
import { PAPEIS_TAREFAS_A01 } from "@/lib/tarefas-a01";
import dashboardCss from "@/components/admin/dashboard-a01.css?url";
import inteligenciaCss from "@/components/admin/neia-inteligencia.css?url";
import { contem, faixaDashboard, pertenceAoGrupo, STATUS_DASHBOARD, type FaixaDashboard, type GrupoPedido } from "@/lib/dashboard-a01";
import { lerDashboard } from "@/lib/dashboard-a01-dados";
import { PainelDashboardL2 } from "@/components/admin/dashboard-l2";
import { CentralAtendenteL2 } from "@/components/admin/central-atendente-l2";
import { CentralPedidos } from "@/components/central-pedidos";
import { CAMPOS_PEDIDOS_H02, PedidosH02 } from "@/components/admin/pedidos-h02";
import type { PedidoH02 } from "@/lib/pedidos-h02";
import { ehModoDemo } from "@/lib/demo-preview";
import { EmptyState, PageHeader, StatusCard } from "@/components/admin/ui-admin";
import fritos from "@/assets/cat-fritos.jpg";
import { DEFAULT_LOJA_CONFIG, type LojaConfig } from "@/lib/loja";
import { buscarCep, cepValido, mascararCep } from "@/lib/cep";
import { useRoles, useSession } from "@/lib/session";
import type { Role } from "@/lib/session";
import type { PeriodoKey } from "@/lib/operacao";
import { noIntervalo } from "@/lib/operacao";
import { cn } from "@/lib/utils";
import estoqueCss from "@/components/estoque-preview/estoques.css?url";
type FiltroDashboard = { a01Inicio?: string; a01Fim?: string; a01Grupo?: GrupoPedido; a01Pedido?: string };

function filtroDashboard(search: Record<string, unknown>): FiltroDashboard {
  const { a01Pedido, a01Inicio, a01Fim, a01Grupo } = search;
  if (typeof a01Pedido === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(a01Pedido)) {
    return { a01Pedido };
  }
  const faixa = typeof a01Inicio === "string" && typeof a01Fim === "string"
    ? faixaDashboard(a01Inicio, a01Fim) : null;
  if (!faixa || faixa.dias > 366) return {};
  const grupo = STATUS_DASHBOARD.find(([id]) => id === a01Grupo)?.[0];
  return { a01Inicio: faixa.inicio, a01Fim: faixa.ultimoDia, ...(grupo ? { a01Grupo: grupo } : {}) };
}

/** Data da loja em AAAA-MM-DD, no mesmo fuso do Estoque de Salgados (E02.8.B). */
const diaLoja = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
});

export const Route = createFileRoute("/admin")({
  validateSearch: filtroDashboard,
  head: () => ({
    meta: [
      { title: "Administração — Néia Salgados" },
      {
        name: "description",
        content: "Dashboard, produtos, pedidos, clientes, motoboys e financeiro.",
      },
    ],
    // E01: mesmo CSS aprovado do Estoque de Salgados. Todos os seletores são
    // namespaced (`est-*`) ou escopados por `.estoques-preview`, sem afetar as
    // demais áreas da administração.
    links: [
      { rel: "stylesheet", href: estoqueCss },
      { rel: "stylesheet", href: dashboardCss },
      { rel: "stylesheet", href: inteligenciaCss },
    ],
  }),
  component: Admin,
});

function Admin() {
  const navigate = useNavigate();
  const modoDemo = ehModoDemo();
  const { user, loading } = useSession();
  const { data: roles, isError: erroConsultaRoles, refetch: refetchPermissao, isFetching: verificandoPermissao } = useRoles(user?.id);
  const queryClient = useQueryClient();
  const { pathname, hash, href } = useLocation();
  const aba = !modoDemo && hash === "minhas-tarefas" ? "minhas-tarefas" : abaAdministrativa(hash);
  const filtroA01 = Route.useSearch();
  const [periodo, setPeriodo] = useState<PeriodoKey>("hoje");
  const [buscaGlobal, setBuscaGlobal] = useState("");
  const [pedidoFoco, setPedidoFoco] = useState("");
  const [produtoFoco, setProdutoFoco] = useState("");
  const [clienteFoco, setClienteFoco] = useState("");
  const [notLidas, setNotLidas] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("neia-nots-lidas") ?? "[]");
    } catch {
      return [];
    }
  });

  function marcarLida(id: string) {
    setNotLidas((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      try {
        localStorage.setItem("neia-nots-lidas", JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  const { data: clientesStats } = useClientesStats(roles?.includes("admin") === true);

  useEffect(() => {
    if (pathname === "/admin" && !loading && !user) {
      void navigate({ to: "/auth", search: { redirect: href }, hash: "", replace: true });
    }
  }, [loading, user, navigate, pathname, href]);

  const isAdmin = roles?.includes("admin");

  const { data: pedidos } = useQuery({
    queryKey: ["admin-pedidos"],
    enabled: !!isAdmin,
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pedidos")
        .select("*, pedido_itens(*)")
        .order("created_at", { ascending: false })
        .limit(400);
      if (error) throw error;
      return data ?? [];
    },
  });

  // Indicadores de negócio ignoram pedidos marcados como teste; listas e
  // históricos continuam exibindo tudo para consulta e auditoria.
  const consultaPedidosNegocio = useConsultaIndicadores({
    queryKey: ["admin-pedidos-negocio"],
    enabled: !!isAdmin,
    refetchInterval: 30_000,
    queryFn: async ({ signal }, ids) => {
      const dados = await lerPaginas<any>((inicio, fim) => supabase.from("pedidos")
        .select("*, pedido_itens(*)").order("created_at", { ascending: false }).order("id")
        .range(inicio, fim).abortSignal(signal));
      return semRegistrosTeste(dados, (pedido) => pedido.id, ids);
    },
  });
  const pedidosNegocio = consultaPedidosNegocio.data;

  const pedidosRecentesH02 = useQuery({
    queryKey: ["h02-pedidos-recentes", user?.id],
    enabled: !!isAdmin && aba === "pedidos",
    refetchInterval: 15_000,
    queryFn: async ({ signal }): Promise<PedidoH02[]> => {
      const { data, error } = await supabase.from("pedidos").select(CAMPOS_PEDIDOS_H02)
        .order("created_at", { ascending: false }).order("id").limit(400).abortSignal(signal);
      if (error) throw error;
      return data ?? [];
    },
  });
  const temFiltroA01 = aba === "pedidos" && Boolean(filtroA01.a01Inicio || filtroA01.a01Pedido);
  const pedidosA01 = useQuery({
    queryKey: ["dashboard-a01", user?.id, "detalhe-pedidos", filtroA01],
    enabled: !!isAdmin && temFiltroA01,
    refetchInterval: 15000,
    queryFn: async ({ signal }) => {
      const faixa = filtroA01.a01Inicio && filtroA01.a01Fim ? faixaDashboard(filtroA01.a01Inicio, filtroA01.a01Fim) : null;
      const grupo = filtroA01.a01Grupo;
      const campo = grupo === "agendados" ? "agendado_para" : "created_at";
      const linhas = await lerDashboard<PedidoH02>((inicio, fim) => {
        let consulta = supabase.from("pedidos").select(CAMPOS_PEDIDOS_H02).order("created_at", { ascending: false }).order("id");
        if (filtroA01.a01Pedido) consulta = consulta.eq("id", filtroA01.a01Pedido);
        else if (faixa) consulta = consulta.gte(campo, faixa.ini).lt(campo, faixa.fim);
        return consulta.range(inicio, fim).abortSignal(signal);
      });
      return linhas.filter((pedido) => filtroA01.a01Pedido ||
        (faixa && contem(faixa, pedido[campo]) && (grupo ? pertenceAoGrupo(pedido, grupo) : pedido.status !== "cancelado")));
    },
  });

  const { data: produtos, isPending: produtosPendentes, isError: produtosComErro } = useQuery({
    queryKey: ["admin-produtos"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("produtos")
        .select("*, categorias(nome,slug)")
        .order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: categorias } = useQuery({
    queryKey: ["admin-categorias"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("categorias").select("*").order("ordem");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: saboresEstoque } = useQuery({
    queryKey: ["admin-sabores-estoque"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("sabores_estoque")
        .select("chave, categoria, nome, ordem, produto_id")
        .order("ordem");
      if (error) throw error;
      return (data ?? []) as SaborParaCombo[];
    },
  });

  /** Vínculos confirmados manualmente no navegador, por chave canônica. */
  const [vinculosPreview,setVinculosLocais] = useState(() => carregarVinculos());
  const vinculosLocais = modoDemo ? vinculosPreview : [];
  async function confirmarVinculo(vinculo: Omit<VinculoManual, "confirmadoEm">) {
    if (modoDemo) {
      salvarVinculo(vinculo);
      setVinculosLocais(carregarVinculos());
      return;
    }
    try {
      await gravarVinculoComercial(vinculo.chave, vinculo.produtoId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["catalogo-comercial-banco"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-sabores-estoque"] }),
        queryClient.invalidateQueries({ queryKey: ["admin-estoque-salgados"] }),
      ]);
      toast.success("Vínculo salvo no cadastro.");
    } catch {
      toast.error("O cadastro recusou o vínculo. Confira o sabor e o produto.");
    }
  }
  const saboresComVinculo = useMemo(() => {
    const porChave = mapaChaveParaProduto(vinculosLocais);
    const base = (saboresEstoque ?? []) as SaborParaCombo[];
    const canonicos: SaborParaCombo[] = catalogoSabores.map(([chave, categoria, nome]) => ({
      chave,
      categoria,
      nome,
      produto_id: porChave.get(chave) ?? null,
    }));
    const porIdRemoto = new Map(base.map((sabor) => [sabor.chave, sabor]));
    return canonicos.map((sabor) => ({
      ...sabor,
      produto_id: porIdRemoto.get(sabor.chave)?.produto_id ?? sabor.produto_id,
    }));
  }, [saboresEstoque, vinculosLocais]);
  /**
   * E02.7.3 — fonte única de classificação de vínculo: persistido no banco
   * (com produto efetivo válido) × confirmado localmente × pendente.
   */
  const saboresVinculosPersistidosMap = new Map<string, string>();
  for (const sabor of saboresEstoque ?? []) {
    const produtoId = String(sabor.produto_id ?? "").trim();
    if (sabor.chave && produtoId) saboresVinculosPersistidosMap.set(sabor.chave, produtoId);
  }
  const saboresVinculosLocaisMap = new Map<string, string>();
  for (const vinculo of vinculosLocais) saboresVinculosLocaisMap.set(vinculo.chave, vinculo.produtoId);
  const situacaoSabores = (chave: string): SituacaoVinculo =>
    situacaoVinculo({
      produtoIdPersistido: saboresVinculosPersistidosMap.get(chave) ?? null,
      produtoIdLocal: saboresVinculosLocaisMap.get(chave) ?? null,
    });

  const { data: cupons } = useQuery({
    queryKey: ["admin-cupons"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("cupons").select("*").order("codigo");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: profiles } = useQuery({
    queryKey: ["admin-profiles"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: avaliacoes } = useQuery({
    queryKey: ["admin-avaliacoes"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("avaliacoes")
        .select("*, produtos(nome)")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: motoboysRoles } = useQuery({
    queryKey: ["admin-motoboys"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "motoboy");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: todasRoles, refetch: refetchRoles } = useQuery({
    queryKey: ["admin-all-roles"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("user_id, role");
      if (error) throw error;
      return (data ?? []) as { user_id: string; role: string }[];
    },
  });

  const { data: motoboysList, refetch: refetchMotoboys } = useQuery({
    queryKey: ["admin-motoboys-lista"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("motoboys").select("*").order("nome");
      if (error) throw error;
      return data ?? [];
    },
  });
  const [editandoMotoboy, setEditandoMotoboy] = useState<{
    id?: string;
    nome: string;
    telefone: string;
    observacao: string;
  } | null>(null);
  const [salvandoMotoboy, setSalvandoMotoboy] = useState(false);

  async function salvarMotoboy(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editandoMotoboy) return;
    setSalvandoMotoboy(true);
    const payload = {
      nome: editandoMotoboy.nome,
      telefone: editandoMotoboy.telefone,
      observacao: editandoMotoboy.observacao,
    };
    const { error } = editandoMotoboy.id
      ? await supabase.from("motoboys").update(payload).eq("id", editandoMotoboy.id)
      : await supabase.from("motoboys").insert(payload);
    setSalvandoMotoboy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(editandoMotoboy.id ? "Motoboy atualizado." : "Motoboy cadastrado.");
    setEditandoMotoboy(null);
    void refetchMotoboys();
  }

  async function excluirMotoboy(id: string, nome: string) {
    if (!window.confirm(`Excluir motoboy "${nome}"?`)) return;
    const { error } = await supabase.from("motoboys").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Motoboy excluído.");
    void refetchMotoboys();
  }

  const { data: heroSlides, refetch: refetchHero } = useQuery({
    queryKey: ["admin-hero"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("hero_carousel").select("*").order("ordem");
      if (error) throw error;
      return data ?? [];
    },
  });
  const [novoSlide, setNovoSlide] = useState({ imagem_url: "", legenda: "", ordem: 0 });
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [fotoInfo, setFotoInfo] = useState("");

  function limparNovoSlide() {
    setNovoSlide({ imagem_url: "", legenda: "", ordem: 0 });
    setFotoInfo("");
  }

  const BUCKET_HERO = "hero";

  async function enviarFotoHero(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!extensaoValida(file)) {
      toast.error("Use JPG, PNG, WebP ou AVIF.");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      toast.error("Arquivo acima de 12 MB. Escolha uma foto menor.");
      return;
    }
    setEnviandoFoto(true);
    try {
      // Reduz sem cortar: a proporção original é preservada, então a foto
      // aparece inteira na capa mesmo sendo alta ou quadrada.
      const { blob, type, largura, altura } = await redimensionarImagem(file);
      const ext = type === "image/png" ? "png" : "jpg";
      const caminho = `hero/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from(BUCKET_HERO).upload(caminho, blob, {
        upsert: true,
        contentType: type,
      });
      if (error) {
        toast.error(
          /bucket|not found|schema/i.test(error.message)
            ? "Bucket de imagens ausente — rode a migration 0020 no Supabase."
            : error.message,
        );
        return;
      }
      const { data } = supabase.storage.from(BUCKET_HERO).getPublicUrl(caminho);
      setNovoSlide((s) => ({ ...s, imagem_url: data.publicUrl }));
      setFotoInfo(`${largura}x${altura} • ${tamanhoLegivel(blob.size)}`);
      toast.success(
        `Foto pronta (${largura}x${altura}, ${tamanhoLegivel(blob.size)}). Agora clique em Adicionar slide.`,
      );
    } catch (err) {
      console.error(err);
      toast.error("Não consegui preparar a imagem. Tente outra foto.");
    } finally {
      setEnviandoFoto(false);
    }
  }

  async function adicionarSlide(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { error } = await supabase.from("hero_carousel").insert({ ...novoSlide, ativo: true });
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Slide adicionado.");
    limparNovoSlide();
    void refetchHero();
  }

  async function alternarSlideAtivo(id: string, ativo: boolean) {
    const { error } = await supabase.from("hero_carousel").update({ ativo: !ativo }).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    void refetchHero();
  }

  async function salvarSlide(id: string, campos: { legenda?: string; ordem?: number }) {
    const { error } = await supabase.from("hero_carousel").update(campos).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Slide atualizado.");
    void refetchHero();
  }

  /** Troca a foto de um slide existente, mantendo legenda e ordem. */
  async function trocarFotoSlide(id: string, file: File) {
    setEnviandoFoto(true);
    try {
      const { blob, type, largura, altura } = await redimensionarImagem(file);
      const ext = type === "image/png" ? "png" : "jpg";
      const caminho = `hero/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage
        .from(BUCKET_HERO)
        .upload(caminho, blob, { upsert: true, contentType: type });
      if (error) {
        toast.error(error.message);
        return;
      }
      const { data } = supabase.storage.from(BUCKET_HERO).getPublicUrl(caminho);
      const upd = await supabase
        .from("hero_carousel")
        .update({ imagem_url: data.publicUrl })
        .eq("id", id);
      if (upd.error) {
        toast.error(upd.error.message);
        return;
      }
      toast.success(`Foto trocada (${largura}x${altura}, ${tamanhoLegivel(blob.size)}).`);
      void refetchHero();
    } catch (err) {
      console.error(err);
      toast.error("Não consegui preparar a imagem. Tente outra foto.");
    } finally {
      setEnviandoFoto(false);
    }
  }

  /** Extrai o caminho do storage de uma URL pública (ou null se for URL externa). */
  function caminhoNoStorage(url: string): string | null {
    const m = url.match(/\/storage\/v1\/object\/public\/hero\/(.+)$/);
    return m && m[1] ? decodeURIComponent(m[1]) : null;
  }

  async function excluirSlide(id: string, imagemUrl: string) {
    if (!window.confirm("Excluir este slide?")) return;
    const { error } = await supabase.from("hero_carousel").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    // Apaga o arquivo do storage para não deixar lixo acumulado.
    const caminho = caminhoNoStorage(imagemUrl);
    if (caminho) {
      const { error: errStorage } = await supabase.storage.from(BUCKET_HERO).remove([caminho]);
      if (errStorage)
        console.warn("Slide removido, mas a imagem ficou no storage:", errStorage.message);
    }
    toast.success("Slide excluído.");
    void refetchHero();
  }

  const { data: calcConfig, refetch: refetchCalc } = useQuery({
    queryKey: ["admin-calc-config"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("calculadora_config")
        .select("*")
        .eq("id", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const { data: lojaConfig, refetch: refetchLoja } = useQuery({
    queryKey: ["loja-config"],
    enabled: !!isAdmin,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("loja_config")
        .select("*")
        .eq("id", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  // Formulário controlado: o CEP precisa escrever nos campos.
  const [lojaForm, setLojaForm] = useState<LojaConfig | null>(null);
  const [cepLoja, setCepLoja] = useState("");
  const [buscandoCep, setBuscandoCep] = useState(false);
  const [localizando, setLocalizando] = useState(false);

  useEffect(() => {
    if (lojaForm || !lojaConfig) return;
    setLojaForm({ ...DEFAULT_LOJA_CONFIG, ...(lojaConfig as Partial<LojaConfig>) });
  }, [lojaConfig, lojaForm]);

  const lojaAtual = lojaForm ?? { ...DEFAULT_LOJA_CONFIG, ...(lojaConfig ?? {}) };
  function setLoja(campo: keyof LojaConfig, valor: string) {
    setLojaForm((f) => ({ ...(f ?? lojaAtual), [campo]: valor }));
  }

  async function aplicarCep() {
    if (!cepValido(cepLoja)) {
      toast.error("Digite um CEP com 8 dígitos.");
      return;
    }
    setBuscandoCep(true);
    try {
      const r = await buscarCep(cepLoja);
      setLojaForm((f) => ({
        ...(f ?? lojaAtual),
        endereco:
          [r.logradouro, r.complemento].filter(Boolean).join(", ") || (f ?? lojaAtual).endereco,
        bairro: r.bairro || (f ?? lojaAtual).bairro,
        cidade: r.localidade || (f ?? lojaAtual).cidade,
      }));
      toast.success(
        `CEP ${mascararCep(r.cep)}: ${r.localidade}${r.uf ? `/${r.uf}` : ""}. Confira o número.`,
      );
      document.getElementById("loja-endereco")?.focus();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não consegui buscar o CEP.");
    } finally {
      setBuscandoCep(false);
    }
  }

  async function localizarNoMapa() {
    const endereco = [lojaAtual.endereco, lojaAtual.complemento, lojaAtual.bairro, lojaAtual.cidade]
      .filter(Boolean)
      .join(", ");
    if (!endereco) {
      toast.error("Preencha o endereço (use o CEP) antes de achar no mapa.");
      return;
    }
    setLocalizando(true);
    const loc = await geocodificarEndereco(endereco);
    setLocalizando(false);
    if (!loc) {
      toast.error(
        "Não localizei esse endereço. Confira o texto ou digite latitude/longitude ao lado.",
      );
      return;
    }
    setLojaForm((f) => ({ ...(f ?? lojaAtual), mapa_lat: loc.lat, mapa_lng: loc.lng }));
    toast.success(`Loja marcada: ${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}.`);
  }

  async function salvarLoja(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!lojaForm) return;
    const num = (v: unknown): number | null => {
      const n = Number(v);
      return v === "" || v == null || Number.isNaN(n) ? null : n;
    };
    // Prazos comerciais (migration 0066): inteiros > 0 com min <= max.
    const prazo = (v: unknown, padrao: number): number => {
      const n = Number(v);
      return v === "" || v == null || !Number.isFinite(n) || n <= 0 ? padrao : Math.floor(n);
    };
    const retiradaMin = prazo(lojaForm.retirada_prazo_min, 40);
    const retiradaMax = prazo(lojaForm.retirada_prazo_max, 60);
    const entregaMin = prazo(lojaForm.entrega_prazo_min, 60);
    const entregaMax = prazo(lojaForm.entrega_prazo_max, 90);
    if (retiradaMin > retiradaMax) {
      toast.error("Retirada: o prazo mínimo não pode ser maior que o máximo.");
      return;
    }
    if (entregaMin > entregaMax) {
      toast.error("Entrega: o prazo mínimo não pode ser maior que o máximo.");
      return;
    }
    const payload = {
      ...lojaForm,
      mapa_lat: num(lojaForm.mapa_lat),
      mapa_lng: num(lojaForm.mapa_lng),
      retirada_prazo_min: retiradaMin,
      retirada_prazo_max: retiradaMax,
      entrega_prazo_min: entregaMin,
      entrega_prazo_max: entregaMax,
      atualizado_em: new Date().toISOString(),
    };
    const { error } = await supabase.from("loja_config").update(payload).eq("id", true);
    if (error) {
      toast.error(
        /retirada_prazo|entrega_prazo/.test(error.message)
          ? "Rode a migration 0066 no Supabase para salvar os prazos."
          : /does not exist|schema/i.test(error.message)
            ? "Rode a migration 0021 no Supabase."
            : error.message,
      );
      return;
    }
    toast.success("Dados da loja salvos.");
    void refetchLoja();
    queryClient.invalidateQueries({ queryKey: ["loja-config"] });
  }

  const [calcEdit, setCalcEdit] = useState<{
    permitir_personalizado: boolean;
    por_pessoa_padrao: number;
    minimo_por_pessoa: number;
    maximo_por_pessoa: number;
  } | null>(null);

  async function salvarCalcConfig(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!calcEdit) return;
    const { error } = await supabase.from("calculadora_config").update(calcEdit).eq("id", true);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Configuração salva.");
    setCalcEdit(null);
    void refetchCalc();
  }

  async function moderarAvaliacao(id: string, aprovada: boolean) {
    const { error } = await supabase.from("avaliacoes").update({ aprovada }).eq("id", id);
    if (error) toast.error("Não foi possível moderar.");
    else {
      toast.success(aprovada ? "Avaliação publicada." : "Avaliação despublicada.");
      queryClient.invalidateQueries({ queryKey: ["admin-avaliacoes"] });
    }
  }

  function navegarAba(destino: string) {
    if ((ehAbaAdministrativa(destino) || (!modoDemo && destino === "minhas-tarefas")) && destino !== aba) {
      void navigate({ to: "/admin", hash: destino, hashScrollIntoView: false });
    }
  }

  function abrirPedidosDashboard(faixa?: FaixaDashboard, grupo?: GrupoPedido, pedidoId?: string) {
    setPedidoFoco("");
    const search: FiltroDashboard = pedidoId ? { a01Pedido: pedidoId } : faixa
      ? { a01Inicio: faixa.inicio, a01Fim: faixa.ultimoDia, ...(grupo ? { a01Grupo: grupo } : {}) } : {};
    void navigate({ to: "/admin", search, hash: "pedidos", hashScrollIntoView: false });
  }

  function refreshAll() {
    for (const k of [
      "admin-pedidos",
      "h02-pedidos-recentes",
      "central-pedidos",
      "central-pedidos-avisos",
      "admin-produtos",
      "admin-categorias",
      "admin-cupons",
      "admin-profiles",
      "admin-avaliacoes",
      "admin-all-roles",
      "admin-metas",
      "dashboard-a01",
    ])
      queryClient.invalidateQueries({ queryKey: [k] });
    void refetchRoles();
  }

  const rankingMotoboys = useMemo(() => {
    const lista = pedidosNegocio ?? [];
    const map = new Map<
      string,
      { id: string; entregas: number; canceladas: number; ganhos: number; tempos: number[] }
    >();
    for (const p of lista) {
      const mid = (p as any).motoboy_id;
      if (!mid) continue;
      const cur = map.get(mid) ?? {
        id: mid as string,
        entregas: 0,
        canceladas: 0,
        ganhos: 0,
        tempos: [] as number[],
      };
      if ((p as any).status === "entregue") {
        cur.entregas += 1;
        cur.ganhos += Number((p as any).taxa_motoboy ?? 0);
        if ((p as any).aceito_em && (p as any).entregue_em) {
          cur.tempos.push(
            (new Date((p as any).entregue_em).getTime() -
              new Date((p as any).aceito_em).getTime()) /
              60000,
          );
        }
      }
      if ((p as any).status === "cancelado") cur.canceladas += 1;
      map.set(mid, cur);
    }
    return [...map.values()]
      .map((m) => ({
        ...m,
        tempoMedio: m.tempos.length ? m.tempos.reduce((a, b) => a + b, 0) / m.tempos.length : 0,
      }))
      .sort((a, b) => b.entregas - a.entregas);
  }, [pedidosNegocio]);

  // O Dashboard nunca deve aparecer antes da verificação de acesso.
  if (loading || !user || (!erroConsultaRoles && roles === undefined)) {
    return (
      <div className="flex min-h-[65vh] items-center justify-center px-6" role="status" aria-live="polite">
        <p className="text-base font-medium text-foreground">
          {loading ? "Verificando sessão…" : !user ? "Sessão não encontrada. Abrindo login…" : "Verificando permissão de administrador…"}
        </p>
      </div>
    );
  }

  if (erroConsultaRoles) {
    return (
      <div className="mx-auto max-w-lg px-6 py-12 text-center">
        <h1 className="text-lg font-semibold">Não foi possível verificar a permissão</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Há uma sessão, mas a consulta de permissões falhou.
        </p>
        <Button className="mt-4" disabled={verificandoPermissao}
          onClick={() => void refetchPermissao()}>Tentar novamente</Button>
      </div>
    );
  }

  const podeAcessarTarefas = !modoDemo && PAPEIS_TAREFAS_A01.some((papel) => roles?.includes(papel));
  async function sairDoAdmin() {
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  const podeAcessarCentral = !modoDemo && roles?.includes("atendente") && aba === "central-atendente";
  if (!isAdmin && ((podeAcessarTarefas && aba === "minhas-tarefas") || podeAcessarCentral)) {
    return (
      <AdminShell aba={aba} menuTarefas="equipe"
        usuario={user.email ?? null} onAba={navegarAba} onRefresh={refreshAll} onSair={sairDoAdmin}>
        {podeAcessarCentral ? (
          <CentralPedidos key={user.id} usuarioId={user.id} papeis={roles} />
        ) : (
          <PainelEquipeTarefasA01 key={user.id} usuarioId={user.id} admin={false} />
        )}
      </AdminShell>
    );
  }
  if (!isAdmin) {
    return (
      <div className="space-y-3 p-10 text-center">
        <p className="text-muted-foreground">Acesso restrito ao administrador.</p>
        {podeAcessarTarefas && <Link className="inline-flex min-h-11 items-center font-semibold underline" to="/admin" hash="minhas-tarefas">Abrir minhas tarefas</Link>}
      </div>
    );
  }

  return (
    <AdminShell
      aba={aba}
      menuDemonstrativo={modoDemo}
      onAba={navegarAba}
      onRefresh={refreshAll}
      usuario={user?.email ?? null}
      menuTarefas={modoDemo ? undefined : "admin"}
      onSair={sairDoAdmin}
    >
      <Tabs value={aba} onValueChange={navegarAba}>
        {podeAcessarTarefas && (
          <TabsContent value="minhas-tarefas" className="mt-0">
            <PainelEquipeTarefasA01 key={user.id} usuarioId={user.id} admin />
          </TabsContent>
        )}
        <TabsContent value="dashboard" className="mt-0">
          {modoDemo ? (
            <PainelDashboardL2
              periodo={periodo}
              setPeriodo={setPeriodo}
              setAba={navegarAba}
              notLidas={notLidas}
              marcarLida={marcarLida}
              busca={buscaGlobal}
              setBusca={setBuscaGlobal}
              setPedidoFoco={setPedidoFoco}
              setProdutoFoco={setProdutoFoco}
              setClienteFoco={setClienteFoco}
            />
          ) : user ? (
            <DashboardOperacional
              key={user.id}
              usuarioId={user.id}
              email={user.email ?? null}
              abrirPedidos={abrirPedidosDashboard}
              abrirCadastro={(tipo, termo) => {
                if (tipo === "produtos") setProdutoFoco(termo);
                else setClienteFoco(termo);
                navegarAba(tipo);
              }}
            />
          ) : null}
        </TabsContent>

        <TabsContent value="neia-inteligencia" className="mt-0">
          {user ? <NeiaInteligencia key={user.id} usuarioId={user.id} /> : null}
        </TabsContent>

        <TabsContent value="pedidos" className="mt-0">
          <PedidosH02
            key={JSON.stringify([filtroA01, pedidoFoco])}
            recentes={(temFiltroA01 ? pedidosA01.data : pedidosRecentesH02.data) ?? []}
            consultando={temFiltroA01 ? pedidosA01.isPending : pedidosRecentesH02.isPending}
            erro={temFiltroA01 ? pedidosA01.isError : pedidosRecentesH02.isError}
            recarregar={() => void (temFiltroA01 ? pedidosA01.refetch() : pedidosRecentesH02.refetch())}
            catalogo={produtos ?? []}
            usuarioId={user.id}
            papeis={roles}
            somenteLeitura={modoDemo}
            pedidoInicial={filtroA01.a01Pedido}
            buscaInicial={pedidoFoco}
            etiquetaA01={temFiltroA01 ? "Dashboard · " + (filtroA01.a01Pedido ? "Pedido selecionado" :
              (STATUS_DASHBOARD.find(([id]) => id === filtroA01.a01Grupo)?.[1] ?? "Pedidos válidos") +
              (filtroA01.a01Inicio ? " · " + filtroA01.a01Inicio + " a " + filtroA01.a01Fim : "")) : undefined}
            limparA01={() => abrirPedidosDashboard()}
          />
        </TabsContent>

        <TabsContent value="central-atendente" className="mt-0">
          {modoDemo ? <CentralAtendenteL2 usuario={user.email ?? null} /> : (
            <CentralPedidos key={user.id} usuarioId={user.id} papeis={roles} />
          )}
        </TabsContent>

        <TabsContent value="produtos" className="mt-0">
          <ProdutosAdmin
            produtos={produtos ?? []}
            categorias={categorias ?? []}
            onChange={refreshAll}
            carregando={produtosPendentes}
            erro={produtosComErro}
            foco={produtoFoco}
            onLimparFoco={() => setProdutoFoco("")}
            onEstoque={() => navegarAba("estoque-salgados")}
            onEmbalagens={() => navegarAba("embalagens")}
            sabores={saboresComVinculo}
            onConfirmarVinculo={confirmarVinculo}
            onSalvarCombo={async (combo) => {
              if (modoDemo) {
                salvarComboLocal(combo);
              } else {
                await gravarComboComercial(combo);
                await queryClient.invalidateQueries({ queryKey: ["catalogo-comercial-banco"] });
              }
            }}
            painelCategorias={<CategoriasAdmin categorias={categorias ?? []} onChange={refreshAll} />}
            situacaoSabores={situacaoSabores}
          />
        </TabsContent>

        <TabsContent value="clientes" className="mt-4">
          <ClientesAdmin
            profiles={profiles ?? []}
            pedidos={pedidos ?? []}
            foco={clienteFoco}
            onLimparFoco={() => setClienteFoco("")}
          />
        </TabsContent>

        <TabsContent value="motoboys" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          {(modoDemo || pedidosNegocio) ? <>
          <CabecalhoVisual titulo="Motoboys, Turnos e Acertos" descricao="Cadastro de entregadores e conferência de valores no Financeiro."
            acoes={<Button asChild variant="outline"><Link to="/financeiro" hash="caixa">Consultar acertos no Financeiro</Link></Button>} />
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-xl">Motoboys cadastrados</h2>
              <Button
                size="sm"
                onClick={() => setEditandoMotoboy({ nome: "", telefone: "", observacao: "" })}
              >
                <Plus className="mr-1 size-4" /> Novo motoboy
              </Button>
            </div>
            {editandoMotoboy && (
              <form
                onSubmit={salvarMotoboy}
                className="mb-4 grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2"
              >
                <div className="space-y-1">
                  <Label>Nome</Label>
                  <Input
                    value={editandoMotoboy.nome}
                    onChange={(e) =>
                      setEditandoMotoboy({ ...editandoMotoboy, nome: e.target.value })
                    }
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Telefone (WhatsApp)</Label>
                  <Input
                    value={editandoMotoboy.telefone}
                    onChange={(e) =>
                      setEditandoMotoboy({ ...editandoMotoboy, telefone: e.target.value })
                    }
                    placeholder="(11) 90000-0000"
                    required
                    inputMode="tel"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label>Observação</Label>
                  <Textarea
                    value={editandoMotoboy.observacao}
                    onChange={(e) =>
                      setEditandoMotoboy({ ...editandoMotoboy, observacao: e.target.value })
                    }
                  />
                </div>
                <div className="flex gap-2 sm:col-span-2">
                  <Button type="submit" disabled={salvandoMotoboy}>
                    {salvandoMotoboy ? "Salvando…" : "Salvar"}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setEditandoMotoboy(null)}>
                    Cancelar
                  </Button>
                </div>
              </form>
            )}
            <div className="space-y-2">
              {(motoboysList ?? []).map((m: any) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-sm"
                >
                  <div className="flex-1">
                    <p className="font-semibold">
                      {m.nome || "Sem nome"}{" "}
                      <span className="ml-1 text-xs font-normal text-muted-foreground">
                        {m.telefone || "—"}
                      </span>
                    </p>
                    {m.observacao ? (
                      <p className="text-xs text-muted-foreground">{m.observacao}</p>
                    ) : null}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setEditandoMotoboy({
                        id: m.id,
                        nome: m.nome,
                        telefone: m.telefone,
                        observacao: m.observacao,
                      })
                    }
                  >
                    <Pencil className="size-4" />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => excluirMotoboy(m.id, m.nome)}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}
              {(motoboysList ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhum motoboy cadastrado.</p>
              )}
            </div>
          </section>
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-display text-xl">Ranking de motoboys</h2>
            <p className="text-xs text-muted-foreground">
              Entregas realizadas, tempo médio, ganhos e canceladas. Motoboys cadastrados:{" "}
              {motoboysRoles?.length ?? 0}
            </p>
            <div className="mt-3 space-y-2">
              {rankingMotoboys.map((m, i) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3 text-sm"
                >
                  <Badge>#{i + 1}</Badge>
                  <span className="font-mono text-xs">{m.id.slice(0, 8)}…</span>
                  <span>{m.entregas} entregas</span>
                  <span className="text-muted-foreground">
                    Tempo médio: {m.tempoMedio ? `${m.tempoMedio.toFixed(0)} min` : "—"}
                  </span>
                  <span className="text-muted-foreground">Canceladas: {m.canceladas}</span>
                  <span className="ml-auto font-display text-primary">{brl(m.ganhos)}</span>
                </div>
              ))}
              {rankingMotoboys.length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhuma entrega com motoboy ainda.</p>
              )}
            </div>
          </section>
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-display text-xl">Entregas em rota agora</h2>
            <EmRotaAdmin pedidos={(pedidos ?? []).filter((p: any) => p.status === "em_rota")} />
          </section>
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-display text-xl">Rotas por bairro</h2>
            <RotasBairro
              pedidos={(pedidos ?? []).filter((p: any) =>
                ["em_rota", "aguardando_motoboy"].includes(p.status),
              )}
            />
          </section>
        </> : <EstadoIndicadores erro={consultaPedidosNegocio.isError} tentarNovamente={consultaPedidosNegocio.refetch} />}
        </TabsContent>

        <TabsContent value="cupons" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          <CuponsPremium cupons={cupons ?? []} produtos={produtos ?? []} onChange={refreshAll} />
        </TabsContent>

        <TabsContent value="dono" className="mt-4">
          {modoDemo ? <DonoPremium /> : <DonoAdmin />}
        </TabsContent>

        <TabsContent value="metas" className="mt-4">
          {(modoDemo || pedidosNegocio) ? <>
          {modoDemo ? <MetasPremium /> : <MetasAdmin pedidos={pedidosNegocio ?? []} onChange={refreshAll} />}
        </> : <EstadoIndicadores erro={consultaPedidosNegocio.isError} tentarNovamente={consultaPedidosNegocio.refetch} />}
        </TabsContent>

        <TabsContent value="financeiro" className="mt-4">
          {(modoDemo || pedidosNegocio) ? <>
          <FinanceiroAdmin pedidos={pedidosNegocio ?? []} />
        </> : <EstadoIndicadores erro={consultaPedidosNegocio.isError} tentarNovamente={consultaPedidosNegocio.refetch} />}
        </TabsContent>

        <TabsContent value="impressao" className="mt-4">
          <ImpressaoAdmin />
        </TabsContent>

        <TabsContent value="comercial" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          {(modoDemo || pedidosNegocio) ? <>
          <ComercialAdmin pedidos={pedidosNegocio ?? []} clientes={clientesStats ?? []} />
        </> : <EstadoIndicadores erro={consultaPedidosNegocio.isError} tentarNovamente={consultaPedidosNegocio.refetch} />}
        </TabsContent>

        <TabsContent value="estoque-salgados" className="mt-4">
          <SalgadosAdmin
            vinculos={vinculosLocais}
            onConfirmarVinculo={confirmarVinculo}
            onProdutos={(nome) => {
              setProdutoFoco(nome ?? "");
              navegarAba("produtos");
            }}
          />
        </TabsContent>

        <TabsContent value="insumos" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          <InsumosAdmin />
        </TabsContent>

        <TabsContent value="embalagens" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          <InsumosAdmin embalagens />
        </TabsContent>

        <TabsContent value="fichas" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          <FichasAdmin />
        </TabsContent>

        <TabsContent value="fornecedores" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          {modoDemo ? <FornecedoresPremium /> : <FornecedoresAdmin />}
        </TabsContent>

        <TabsContent value="compras" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          {!modoDemo && (
            <nav className="visual-v01-abas" aria-label="Gestão de compras">
              <button type="button" aria-current="page">Compras</button>
              <button type="button" onClick={() => navegarAba("fornecedores")}>Fornecedores</button>
              <button type="button" onClick={() => navegarAba("insumos")}>Insumos</button>
            </nav>
          )}
          {modoDemo ? <ComprasPremium /> : <ComprasAdmin />}
        </TabsContent>

        <TabsContent value="precificacao" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          {!modoDemo && (
            <nav className="visual-v01-abas" aria-label="Preço e orçamento">
              <button type="button" aria-current="page">Precificação</button>
              <button type="button" onClick={() => navegarAba("fichas")}>Fichas técnicas</button>
              <button type="button" onClick={() => navegarAba("cupons")}>Cupons</button>
              <Button asChild variant="ghost"><Link to="/orcamentos">Orçamentos</Link></Button>
            </nav>
          )}
          <PrecificacaoAdmin abrirCupons={() => navegarAba("cupons")} />
        </TabsContent>

        <TabsContent value="usuarios" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          <UsuariosAdmin
            profiles={profiles ?? []}
            roles={todasRoles ?? []}
            meuId={user?.id}
            onChange={refreshAll}
          />
        </TabsContent>

        <TabsContent value="logs" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          <LogsAdmin profiles={profiles ?? []} />
        </TabsContent>

        <TabsContent value="hero" className="mt-4">
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-display text-xl">Carrossel da capa</h2>
            <p className="text-xs text-muted-foreground">
              Slides aparecem na home. Sem slides, a capa padrão é usada.
            </p>
            <form
              onSubmit={adicionarSlide}
              className="mt-4 grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-2"
            >
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="hero-foto">Foto do slide *</Label>
                <input
                  id="hero-foto"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  disabled={enviandoFoto}
                  onChange={enviarFotoHero}
                  className="block w-full cursor-pointer rounded-md border border-input bg-background px-3 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-semibold"
                />
                <p className="text-xs text-muted-foreground">
                  JPG, PNG, WebP ou AVIF. A foto é redimensionada sem corte e aparece inteira na
                  capa — proporção horizontal (ex.: 1600x900) ocupa mais espaço, mas qualquer
                  formato funciona.
                </p>
                {enviandoFoto ? (
                  <p className="text-xs text-muted-foreground">Preparando e enviando foto…</p>
                ) : null}
                {novoSlide.imagem_url ? (
                  <div className="mt-2 rounded-lg border border-border p-2">
                    <img
                      src={novoSlide.imagem_url}
                      alt="Prévia"
                      className="h-28 w-full rounded object-contain"
                    />
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        Foto anexada{fotoInfo ? ` — ${fotoInfo}` : ""} (sem corte)
                      </span>
                      <Button type="button" size="sm" variant="ghost" onClick={limparNovoSlide}>
                        Trocar
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label>Legenda</Label>
                <Input
                  value={novoSlide.legenda}
                  onChange={(e) => setNovoSlide({ ...novoSlide, legenda: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Ordem</Label>
                <Input
                  type="number"
                  value={novoSlide.ordem}
                  onChange={(e) =>
                    setNovoSlide({ ...novoSlide, ordem: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={!novoSlide.imagem_url}>
                  <Plus className="mr-1 size-4" />
                  Adicionar slide
                </Button>
              </div>
            </form>
            <div className="mt-4 space-y-2">
              {(heroSlides ?? []).map((s: any) => (
                <SlideAdmin
                  key={s.id}
                  slide={s}
                  enviando={enviandoFoto}
                  onAlternar={() => alternarSlideAtivo(s.id, s.ativo)}
                  onSalvar={(campos) => salvarSlide(s.id, campos)}
                  onTrocarFoto={(file) => trocarFotoSlide(s.id, file)}
                  onExcluir={() => excluirSlide(s.id, s.imagem_url)}
                />
              ))}
              {(heroSlides ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhum slide cadastrado.</p>
              )}
            </div>
          </section>
        </TabsContent>

        <TabsContent value="calculadora" className="mt-4 space-y-5">
          <PremiumPageHeader
            icone={Calculator}
            titulo="Calculadora de salgados"
            subtitulo="Configurações da página /calculadora · definições de simulação, limites e envio de orçamentos."
            demo={modoDemo}
            status={<PremiumDemoBadge>{modoDemo ? "Demonstração isolada" : "Operacional"}</PremiumDemoBadge>}
          />
          <PremiumSection
            icone={Settings}
            titulo="Configurações da calculadora"
            subtitulo="Padrões, limites e envio usados pela página pública."
          >
            <form onSubmit={salvarCalcConfig} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <div className="space-y-1">
                <Label>Por pessoa (padrão)</Label>
                <Input
                  type="number"
                  defaultValue={calcConfig?.por_pessoa_padrao ?? 20}
                  onChange={(e) =>
                    setCalcEdit((p) => ({
                      ...(p ?? {
                        permitir_personalizado: calcConfig?.permitir_personalizado ?? true,
                        por_pessoa_padrao: calcConfig?.por_pessoa_padrao ?? 20,
                        minimo_por_pessoa: calcConfig?.minimo_por_pessoa ?? 15,
                        maximo_por_pessoa: calcConfig?.maximo_por_pessoa ?? 40,
                        zap_contato: calcConfig?.zap_contato ?? "",
                        orcamento_validade_dias: calcConfig?.orcamento_validade_dias ?? 3,
                      }),
                      por_pessoa_padrao: Number(e.target.value) || 20,
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Mínimo por pessoa</Label>
                <Input
                  type="number"
                  defaultValue={calcConfig?.minimo_por_pessoa ?? 15}
                  onChange={(e) =>
                    setCalcEdit((p) => ({
                      ...(p ?? {
                        permitir_personalizado: calcConfig?.permitir_personalizado ?? true,
                        por_pessoa_padrao: calcConfig?.por_pessoa_padrao ?? 20,
                        minimo_por_pessoa: calcConfig?.minimo_por_pessoa ?? 15,
                        maximo_por_pessoa: calcConfig?.maximo_por_pessoa ?? 40,
                        zap_contato: calcConfig?.zap_contato ?? "",
                        orcamento_validade_dias: calcConfig?.orcamento_validade_dias ?? 3,
                      }),
                      minimo_por_pessoa: Number(e.target.value) || 15,
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Máximo por pessoa</Label>
                <Input
                  type="number"
                  defaultValue={calcConfig?.maximo_por_pessoa ?? 40}
                  onChange={(e) =>
                    setCalcEdit((p) => ({
                      ...(p ?? {
                        permitir_personalizado: calcConfig?.permitir_personalizado ?? true,
                        por_pessoa_padrao: calcConfig?.por_pessoa_padrao ?? 20,
                        minimo_por_pessoa: calcConfig?.minimo_por_pessoa ?? 15,
                        maximo_por_pessoa: calcConfig?.maximo_por_pessoa ?? 40,
                        zap_contato: calcConfig?.zap_contato ?? "",
                        orcamento_validade_dias: calcConfig?.orcamento_validade_dias ?? 3,
                      }),
                      maximo_por_pessoa: Number(e.target.value) || 40,
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>WhatsApp que recebe o orçamento</Label>
                <Input
                  placeholder="11999999999"
                  defaultValue={calcConfig?.zap_contato ?? ""}
                  onChange={(e) =>
                    setCalcEdit((p) => ({
                      ...(p ?? {
                        permitir_personalizado: calcConfig?.permitir_personalizado ?? true,
                        por_pessoa_padrao: calcConfig?.por_pessoa_padrao ?? 20,
                        minimo_por_pessoa: calcConfig?.minimo_por_pessoa ?? 15,
                        maximo_por_pessoa: calcConfig?.maximo_por_pessoa ?? 40,
                        zap_contato: calcConfig?.zap_contato ?? "",
                        orcamento_validade_dias: calcConfig?.orcamento_validade_dias ?? 3,
                      }),
                      zap_contato: e.target.value,
                    }))
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Com DDD. Vazio = o botão de WhatsApp avisa que falta configurar.
                </p>
              </div>
              <div className="space-y-1">
                <Label>Validade da estimativa (dias)</Label>
                <Input
                  type="number"
                  defaultValue={calcConfig?.orcamento_validade_dias ?? 3}
                  onChange={(e) =>
                    setCalcEdit((p) => ({
                      ...(p ?? {
                        permitir_personalizado: calcConfig?.permitir_personalizado ?? true,
                        por_pessoa_padrao: calcConfig?.por_pessoa_padrao ?? 20,
                        minimo_por_pessoa: calcConfig?.minimo_por_pessoa ?? 15,
                        maximo_por_pessoa: calcConfig?.maximo_por_pessoa ?? 40,
                        zap_contato: calcConfig?.zap_contato ?? "",
                        orcamento_validade_dias: calcConfig?.orcamento_validade_dias ?? 3,
                      }),
                      orcamento_validade_dias: Number(e.target.value) || 3,
                    }))
                  }
                />
              </div>
              <label className="flex items-center gap-2 text-sm xl:mt-5">
                <Switch
                  checked={
                    calcEdit?.permitir_personalizado ?? calcConfig?.permitir_personalizado ?? true
                  }
                  onCheckedChange={(v) =>
                    setCalcEdit((p) => ({
                      ...(p ?? {
                        permitir_personalizado: calcConfig?.permitir_personalizado ?? true,
                        por_pessoa_padrao: calcConfig?.por_pessoa_padrao ?? 20,
                        minimo_por_pessoa: calcConfig?.minimo_por_pessoa ?? 15,
                        maximo_por_pessoa: calcConfig?.maximo_por_pessoa ?? 40,
                        zap_contato: calcConfig?.zap_contato ?? "",
                        orcamento_validade_dias: calcConfig?.orcamento_validade_dias ?? 3,
                      }),
                      permitir_personalizado: v,
                    }))
                  }
                />{" "}
                Permitir quantidade personalizada
              </label>
              <div className="sm:col-span-2 xl:col-span-3">
                <Button type="submit" className="erp-btn-gold min-h-10 gap-2 font-semibold text-[#14120C]">
                  <Settings className="size-4" aria-hidden /> Salvar configuração
                </Button>
              </div>
            </form>
          </PremiumSection>
          <CalculadoraPremium config={calcConfig} />
        </TabsContent>

        <TabsContent value="loja" className={modoDemo ? undefined : "mt-0 visual-v01 space-y-4"}>
          <CabecalhoVisual titulo="Configurações, Impressão e Loja" descricao="Dados da loja, entrega e fila de impressão" />
          <nav className="visual-v01-abas" aria-label="Configurações">
            <button type="button" aria-current="page">Loja</button>
            <button type="button" onClick={() => navegarAba("entregas")}>Prazos e taxas</button>
            <Button asChild variant="ghost"><Link to="/impressao">Impressão</Link></Button>
          </nav>
          {!modoDemo && <ResumoLojaV01 loja={lojaAtual} abrirPrazos={() => navegarAba("entregas")} />}
          <LojaPanel
            lojaAtual={lojaAtual}
            podeSalvar={!!lojaForm}
            cepLoja={cepLoja}
            setCepLoja={setCepLoja}
            buscandoCep={buscandoCep}
            localizando={localizando}
            setLoja={setLoja}
            aplicarCep={aplicarCep}
            localizarNoMapa={localizarNoMapa}
            salvarLoja={salvarLoja}
          />
        </TabsContent>
        <TabsContent value="entregas" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          <EntregasConfigPanel />
        </TabsContent>
        <TabsContent value="avaliacoes" className={modoDemo ? "mt-4" : "mt-0 visual-v01 space-y-4"}>
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="font-display text-xl">Avaliações (qualidade • prazo • atendimento)</h2>
            <AvaliacoesResumo avaliacoes={avaliacoes ?? []} />
            <ul className="mt-3 space-y-2 text-sm">
              {(avaliacoes ?? []).map((a: any) => (
                <li key={a.id} className="rounded-lg border border-border p-3">
                  <p className="flex items-center gap-2">
                    <Star className="size-4 fill-secondary text-secondary" /> {a.nota}/5 —{" "}
                    {a.produtos?.nome ?? a.produto_id}
                    {a.prazo ? (
                      <span className="text-xs text-muted-foreground">• prazo {a.prazo}/5</span>
                    ) : null}
                    {a.atendimento ? (
                      <span className="text-xs text-muted-foreground">
                        • atend. {a.atendimento}/5
                      </span>
                    ) : null}
                    {a.nota <= 2 ? (
                      <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-xs text-destructive">
                        ⚠ acompanhar
                      </span>
                    ) : null}
                    <span className="ml-auto text-xs text-muted-foreground">
                      {dataHora(a.created_at)}
                    </span>
                  </p>
                  {a.comentario && <p className="mt-1 text-muted-foreground">“{a.comentario}”</p>}
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                    {a.autoriza_publicar ? (
                      <span className="text-muted-foreground">✔ autorizou publicar</span>
                    ) : (
                      <span className="text-muted-foreground">não autorizou publicar</span>
                    )}
                    {a.aprovada ? (
                      <span className="text-success">● publicada</span>
                    ) : (
                      <span className="text-muted-foreground">○ pendente</span>
                    )}
                    {!a.aprovada ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => moderarAvaliacao(a.id, true)}
                      >
                        Aprovar e publicar
                      </Button>
                    ) : null}
                    {a.aprovada ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => moderarAvaliacao(a.id, false)}
                      >
                        Despublicar
                      </Button>
                    ) : null}
                  </p>
                </li>
              ))}
              {(avaliacoes ?? []).length === 0 && (
                <li className="text-muted-foreground">Sem avaliações.</li>
              )}
            </ul>
          </section>
        </TabsContent>
      </Tabs>
    </AdminShell>
  );
}

function ProdutosAdmin({
  produtos,
  categorias,
  onChange,
  carregando,
  erro,
  foco,
  onLimparFoco,
  onEstoque,
  onEmbalagens,
  sabores,
  onConfirmarVinculo,
  onSalvarCombo,
  painelCategorias,
  situacaoSabores,
}: {
  produtos: any[];
  categorias: any[];
  onChange: () => void;
  carregando: boolean;
  erro: boolean;
  foco?: string;
  onLimparFoco?: () => void;
  onEstoque: () => void;
  onEmbalagens: () => void;
  sabores: readonly SaborParaCombo[];
  onConfirmarVinculo: (vinculo: Omit<VinculoManual, "confirmadoEm">) => void;
  onSalvarCombo: (combo: ComboCadastro) => Promise<void>;
  painelCategorias: React.ReactNode;
  situacaoSabores: (chave: string) => SituacaoVinculo;
}) {
  const [editando, setEditando] = useState<any | null>(null);
  const [novo, setNovo] = useState(false);
  const [movDe, setMovDe] = useState<string | null>(null);
  const chavesAjusteEstoque = useRef(new Map<string, string>());
  const [busca, setBusca] = useState("");
  const [situacao, setSituacao] = useState("todas");
  const [categoria, setCategoria] = useState("todas");
  const [abaCatalogo, setAbaCatalogo] = useState("Produtos");
  const [modalidade, setModalidade] = useState("todas");
  const [produtoSelecionado, setProdutoSelecionado] = useState<string>();
  const [fotosIndisponiveis, setFotosIndisponiveis] = useState<string[]>([]);
  const modoDemo = ehModoDemo();
  const catalogo = useCatalogoComercialBanco("cadastro", !modoDemo);
  const [combosPreview, setCombosLocais] = useState<ComboCadastro[]>(() => carregarCombosLocais());
  const combosLocais = modoDemo ? combosPreview : catalogo.combos;
  const [saborFormChave, setSaborFormChave] = useState("");
  const [categoriaFormId, setCategoriaFormId] = useState("");
  const [configComercialForm, setConfigComercialForm] =
    useState<ConfiguracaoComercialProduto>(() => configuracaoProdutoPadrao(""));
  const [imagemFormUrl, setImagemFormUrl] = useState("");
  const [enviandoImagemProduto, setEnviandoImagemProduto] = useState(false);
  const [disponivelForm, setDisponivelForm] = useState(true);
  const [destaqueForm, setDestaqueForm] = useState(false);
  const termo = (foco || busca).trim().toLowerCase();
  const configuracoesProdutos = modoDemo ? carregarConfiguracoesProdutos() : catalogo.configuracoesProdutos;
  // E02.8.B — estoque real dos salgados na regra canônica de disponibilidade:
  // mesma fonte (e mesma chave de query) da tela de Estoque de Salgados.
  // Saldo desconhecido (sem lotes/movimento) não é zero e não bloqueia venda.
  const { data: estoqueSalgados } = useQuery({
    queryKey: ["admin-estoque-salgados"],
    queryFn: ({ signal }) => consultarSalgados(signal),
  });
  /** Padroniza a exibição sem alterar o nome persistido. */
  const nomeExibicao = (nome: unknown) => {
    const texto = String(nome ?? "").trim();
    if (!texto) return "—";
    return texto
      .split(/\s+/)
      .map((palavra, indice) =>
        indice > 0 && /^(de|da|do|das|dos|com|e)$/.test(palavra)
          ? palavra
          : palavra.charAt(0).toLocaleUpperCase("pt-BR") + palavra.slice(1),
      )
      .join(" ");
  };
  const referenciasModalidades = modoDemo ? carregarConfiguracaoModalidades() : catalogo.configuracaoModalidades;
  const categoriaSaborProduto = (produto: { categorias?: { slug?: string | null } | null }) =>
    categoriaSaborPorSlug(String(produto.categorias?.slug ?? ""));
  const ehSalgadoCategoria = (produto: { categorias?: { slug?: string | null } | null }) =>
    categoriaSaborProduto(produto) !== null;
  /**
   * E02.7.2 — a modalidade exibida vem das modalidades efetivamente configuradas.
   * `tipo_venda` permanece apenas como fallback legado de produto não configurado.
   */
  const emMultiplos = (produto: {
    id?: string;
    tipo_venda?: string | null;
    categorias?: { slug?: string | null } | null;
  }) => {
    const config = produto.id ? configuracoesProdutos[produto.id] : undefined;
    if (config) return config.monteCombo || config.vendaSabor50;
    return (produto.tipo_venda ?? "combo_50") === "combo_50";
  };
  /** Ativo no cadastro e liberado em ao menos um canal de venda. */
  const disponivelEfetivo = (produto: { id?: string; disponivel?: boolean | null }) => {
    if (!produto.disponivel) return false;
    const config = produto.id ? configuracoesProdutos[produto.id] : undefined;
    return config ? config.disponivelPdv || config.disponivelCardapio : modoDemo;
  };
  /**
   * E02.8.B — somente o vínculo PERSISTIDO no banco (0129) entra na regra de
   * venda. A confirmação local é estado de conferência e não libera venda.
   */
  const vinculadoPersistido = (produto: { id?: string }) =>
    sabores.some(
      (sabor) => sabor.produto_id === produto.id && situacaoSabores(sabor.chave) === "persistido",
    );
  /**
   * E02.7.3/E02.8.B — disponibilidade para venda composta: ativo × canal × preço
   * comercial válido × vínculo persistido × estoque conhecido. Produto ativo não
   * é disponível para venda; nenhum fallback legado libera venda sem condição
   * válida e estoque desconhecido não é zero.
   */
  const disponivelVendaEfetivo = (produto: {
    id?: string;
    disponivel?: boolean | null;
    preco?: unknown;
    preco_promocional?: unknown;
    categorias?: { slug?: string | null } | null;
    estoque?: number | string | null;
  }) => {
    if (!disponivelEfetivo(produto)) return false;
    if (!modoDemo && (!produto.id || (catalogo.saldos[produto.id]?.disponivel ?? 0) <= 0)) return false;
    if (precoComercial(produto) === null) return false;
    if (ehSalgadoCategoria(produto)) {
      if (!vinculadoPersistido(produto)) return false;
      const linha = estoqueSalgados?.produtos.find((item) => item.id === produto.id);
      if (linha) {
        const disponivel = lerSituacaoSalgado(linha, diaLoja.format(new Date())).disponivel;
        if (disponivel !== null && disponivel <= 0) return false;
      }
      return true;
    }
    if (Number(produto.estoque ?? 0) <= 0) return false;
    return true;
  };
  /** E02.8.B — primeiro impedimento da regra canônica, para exibir sem ambiguidade. */
  const motivoVenda = (produto: Parameters<typeof disponivelVendaEfetivo>[0]) => {
    if (disponivelVendaEfetivo(produto)) return "Disponível para venda";
    if (!produto.disponivel) return "Fora de venda nos dois canais";
    if (!disponivelEfetivo(produto)) return "Ativo, mas fora dos canais";
    if (precoComercial(produto) === null) return "Ativo, sem preço comercial";
    if (ehSalgadoCategoria(produto)) {
      return vinculadoPersistido(produto)
        ? "Ativo, sem estoque disponível"
        : "Ativo, sem vínculo persistido";
    }
    return "Ativo, sem estoque próprio";
  };
  const preco50Sabor = (produto: { id?: string; categorias?: { slug?: string | null } | null }) => {
    const config = produto.id ? configuracoesProdutos[produto.id] : undefined;
    const categoria = categoriaSaborProduto(produto);
    const referencia = categoria
      ? (referenciasModalidades.vendaSabor50[categoria] ??
        referenciasModalidades.monteCombo[categoria])
      : null;
    return config?.precoSabor50 ?? config?.precoMonte50 ?? referencia ?? null;
  };
  /** Preço da porção de 50 no Monte seu Combo, com herança da categoria. */
  const preco50Monte = (produto: { id?: string; categorias?: { slug?: string | null } | null }) => {
    const config = produto.id ? configuracoesProdutos[produto.id] : undefined;
    const categoria = categoriaSaborProduto(produto);
    const referencia = categoria
      ? (referenciasModalidades.monteCombo[categoria] ??
        referenciasModalidades.vendaSabor50[categoria])
      : null;
    return config?.precoMonte50 ?? referencia ?? null;
  };
  /**
   * Salgado preparado não tem preço unitário comercial: o valor legado de
   * R$ 0,85 é custo/registro antigo e não pode aparecer como preço de venda.
   */
  const precoComercial = (produto: {
    id?: string;
    preco?: unknown;
    preco_promocional?: unknown;
    categorias?: { slug?: string | null } | null;
  }) => {
    if (ehSalgadoCategoria(produto)) return preco50Sabor(produto);
    const valor = Number(produto.preco_promocional ?? produto.preco);
    return Number.isFinite(valor) && valor > 0 ? valor : null;
  };
  /**
   * E02.7.3 — preço cheio de referência das promoções: mesma fonte do preço
   * comercial, porém sempre sem o promocional, para comparar o desconto contra
   * o preço normal do canal (salgado usa a porção de 50; R$ 0,85 segue legado).
   */
  const precoCheioComercial = (produto: Parameters<typeof precoComercial>[0]) =>
    precoComercial({ ...produto, preco_promocional: null });
  const nomeModalidade = (produto: { id: string; tipo_venda?: string | null; nome?: string }) => {
    const config = configuracoesProdutos[produto.id];
    const legado = emMultiplos(produto) ? "Múltiplos de 50" : "Unidade";
    if (!config) return legado;
    const rotulos: string[] = [];
    if (config.monteCombo) rotulos.push("Monte seu Combo");
    if (config.vendaSabor50) rotulos.push("Venda por sabor (50)");
    if (config.vendaCongelada) rotulos.push("Congelado");
    if (!rotulos.length) return legado;
    return rotulos.join(" · ");
  };
  const visiveis = produtos.filter((p) =>
    String(p.nome ?? "").toLowerCase().includes(termo) &&
    (situacao === "todas" ||
      (situacao === "ativo" ? disponivelVendaEfetivo(p) : !disponivelVendaEfetivo(p))) &&
    (categoria === "todas" || p.categoria_id === categoria) &&
    (modalidade === "todas" || (emMultiplos(p) ? "combo_50" : "unidade") === modalidade),
  );
  /** Sugestões nominalmente conferidas; exigem clique explícito do operador. */
  const sugestoesPendentes = useMemo(
    () =>
      SUGESTOES_CONFIRMADAS.flatMap((sugestao) => {
        const produto = produtos.find(
          (item) =>
            normalizarNomeSabor(String(item.nome ?? "")) === normalizarNomeSabor(sugestao.nome),
        );
        if (!produto) return [];
        if (sabores.some((sabor) => sabor.chave === sugestao.chave && sabor.produto_id === produto.id))
          return [];
        return [
          {
            ...sugestao,
            produtoId: String(produto.id),
            nomeProduto: String(produto.nome),
          },
        ];
      }),
    [produtos, sabores],
  );
  const detalhe = editando ?? visiveis.find((p) => p.id === produtoSelecionado) ?? visiveis[0];
  const categoriaSaborDetalhe = detalhe ? categoriaSaborProduto(detalhe) : null;
  const vinculadoDetalhe = !!detalhe && sabores.some((sabor) => sabor.produto_id === detalhe.id);
  // E02.8.B — classificação do vínculo do produto aberto: persistido no banco,
  // somente confirmado localmente ou ausente.
  const saborVinculoDetalhe = detalhe
    ? sabores.find((sabor) => sabor.produto_id === detalhe.id)
    : undefined;
  const situacaoDetalhe: SituacaoVinculo = saborVinculoDetalhe
    ? situacaoSabores(saborVinculoDetalhe.chave)
    : "pendente";
  const precoDetalhe = detalhe ? precoComercial(detalhe) : null;
  const precoMonteDetalhe = detalhe ? preco50Monte(detalhe) : null;
  const precoSaborDetalhe = detalhe
    ? (configuracoesProdutos[detalhe.id]?.precoSabor50 ?? precoDetalhe)
    : null;
  const configDetalhe = detalhe ? configuracoesProdutos[detalhe.id] : undefined;
  const categoriaForm = categorias.find((item) => item.id === (categoriaFormId || editando?.categoria_id || categorias[0]?.id));
  const slugCategoriaForm = String(categoriaForm?.slug ?? "").toLowerCase();
  const ehSalgadoForm = !!saborFormChave || (
    categoriasProdutosSalgados.includes(slugCategoriaForm) &&
    !slugCategoriaForm.includes("bebida") &&
    !slugCategoriaForm.includes("refrigerante")
  );
  const categoriaSaborForm = categoriaSaborPorSlug(slugCategoriaForm);
  const referenciaPrecoForm = categoriaSaborForm
    ? {
        monte: referenciasModalidades.monteCombo[categoriaSaborForm],
        sabor50: referenciasModalidades.vendaSabor50[categoriaSaborForm],
        congelado: referenciasModalidades.congelados[categoriaSaborForm],
      }
    : { monte: null, sabor50: null, congelado: null };
  /** Rótulo coerente com o processo real da categoria/modalidade. */
  const rotuloTempo = !ehSalgadoForm
    ? "Tempo de preparo (seg)"
    : slugCategoriaForm.includes("congel") ||
        (configComercialForm.vendaCongelada &&
          !configComercialForm.monteCombo &&
          !configComercialForm.vendaSabor50)
      ? "Tempo de finalização do congelado (seg)"
      : slugCategoriaForm.includes("assa") ||
          slugCategoriaForm.includes("empada") ||
          slugCategoriaForm.includes("pizza")
        ? "Tempo de forno 50 un (seg)"
        : "Fritura 50 un (seg)";

  useEffect(() => {
    if (!novo && !editando) return;
    const produtoId = String(editando?.id ?? "");
    const configuracoes = modoDemo ? carregarConfiguracoesProdutos() : catalogo.configuracoesProdutos;
    setConfigComercialForm(configuracoes[produtoId] ?? {
      ...configuracaoProdutoPadrao(produtoId),
      disponivelPdv: modoDemo,
      disponivelCardapio: modoDemo,
    });
    setSaborFormChave(sabores.find((sabor) => sabor.produto_id === produtoId)?.chave ?? "");
    setCategoriaFormId(String(editando?.categoria_id ?? categorias[0]?.id ?? ""));
    setImagemFormUrl(String(editando?.imagem_url ?? ""));
    setDisponivelForm(editando?.disponivel ?? true);
    setDestaqueForm(editando?.destaque ?? false);
  }, [editando, novo, categorias, sabores, modoDemo, catalogo.configuracoesProdutos]);

  const ativos = produtos.filter(disponivelVendaEfetivo).length;
  const semVinculo = produtos.filter(
    (p) => ehSalgadoCategoria(p) && !sabores.some((sabor) => sabor.produto_id === p.id),
  ).length;
  const semPreco = produtos.filter((p) => precoComercial(p) === null).length;
  const semEstoque = produtos.filter(
    (p) => !ehSalgadoCategoria(p) && (p.estoque === null || p.estoque === undefined),
  ).length;
  const metricas = [
    { icone: Package, label: "Produtos cadastrados", valor: produtos.length, tom: "ouro" as const, detalhe: "Catálogo comercial completo" },
    { icone: ClipboardList, label: "Em múltiplos de 50", valor: produtos.filter(emMultiplos).length, tom: "azul" as const, detalhe: "Modalidades configuradas" },
    { icone: CheckCircle2, label: "Disponíveis", valor: ativos, tom: "verde" as const, detalhe: "Ativo, com preço comercial e vínculo válidos" },
    { icone: TriangleAlert, label: "Indisponíveis", valor: produtos.length - ativos, tom: "vermelho" as const, detalhe: "Inativo, sem preço, sem vínculo ou sem estoque" },
  ];
  const paginacaoProdutos = usePaginacao(visiveis, 10);
  const [buscaSabor, setBuscaSabor] = useState("");
  const [categoriaSabor, setCategoriaSabor] = useState("todas");
  const saboresFiltrados = useMemo(() => {
    const termo = buscaSabor.trim().toLocaleLowerCase("pt-BR");
    return sabores.filter(
      (sabor) =>
        (categoriaSabor === "todas" || sabor.categoria === categoriaSabor) &&
        (!termo ||
          sabor.nome.toLocaleLowerCase("pt-BR").includes(termo) ||
          sabor.chave.toLocaleLowerCase("pt-BR").includes(termo)),
    );
  }, [sabores, buscaSabor, categoriaSabor]);
  const paginacaoSabores = usePaginacao(saboresFiltrados, 8);
  const categoriasDosSabores = useMemo(
    () => [...new Set(sabores.map((sabor) => sabor.categoria))],
    [sabores],
  );
  const saboresVinculados = sabores.filter(
    (sabor) => situacaoSabores(sabor.chave) !== "pendente",
  ).length;
  const saboresPendentes = sabores.length - saboresVinculados;

  async function selecionarFotoProduto(evento: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;
    if (!extensaoValida(arquivo) || arquivo.size > 12 * 1024 * 1024) {
      toast.error("Escolha JPG, PNG, WebP ou AVIF de até 12 MB.");
      return;
    }
    setEnviandoImagemProduto(true);
    try {
      const { blob, type } = await redimensionarImagem(arquivo);
      const extensao = type === "image/png" ? "png" : "jpg";
      const caminho = `produtos/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extensao}`;
      const { error } = await supabase.storage.from("produtos").upload(caminho, blob, { contentType: type });
      if (error) {
        toast.error("Não foi possível enviar a fotografia. A imagem atual foi preservada.");
        return;
      }
      const { data } = supabase.storage.from("produtos").getPublicUrl(caminho);
      setImagemFormUrl(data.publicUrl);
      toast.success("Fotografia preparada. Salve o produto para confirmar.");
    } catch {
      toast.error("Não foi possível preparar a fotografia. A imagem atual foi preservada.");
    } finally {
      setEnviandoImagemProduto(false);
    }
  }

  async function salvar(e: React.FormEvent<HTMLFormElement>, id?: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const saborChave = String(f.get("sabor_chave") ?? "");
    const fullPayload: Record<string, any> = {
      nome: String(f.get("nome")),
      descricao: String(f.get("descricao") ?? ""),
      preco: Number(f.get("preco")),
      categoria_id: String(f.get("categoria_id")),
      custo: f.get("custo") ? Number(f.get("custo")) : null,
      tempo_fritura_s: f.get("tempo_fritura_s") ? Number(f.get("tempo_fritura_s")) : null,
      disponivel: f.get("disponivel") === "on",
      imagem_url: String(f.get("imagem_url") ?? "") || null,
      tipo_venda: String(f.get("tipo_venda") ?? "combo_50"),
      destaque: f.get("destaque") === "on",
      descricao_fiscal: String(f.get("descricao_fiscal") ?? "") || null,
      ncm: String(f.get("ncm") ?? "").replace(/\D/g, "") || null,
      cest: String(f.get("cest") ?? "").replace(/\D/g, "") || null,
      cfop_padrao: String(f.get("cfop_padrao") ?? "").replace(/\D/g, "") || null,
      cst: String(f.get("cst") ?? "") || null,
      csosn: String(f.get("csosn") ?? "") || null,
      origem_mercadoria: String(f.get("origem_mercadoria") ?? "") || null,
      gtin: String(f.get("gtin") ?? "").replace(/\D/g, "") || null,
    };
    if (!ehSalgadoForm) {
      fullPayload["estoque"] = Number(f.get("estoque") ?? 0);
      fullPayload["estoque_minimo"] = Number(f.get("estoque_minimo") ?? 0);
    }
    const payloadProduto = { ...fullPayload };
    if (id) delete payloadProduto["estoque"];
    let produtoInserido: { id?: string }[] | null = null;
    let { data, error } = id
      ? await supabase.from("produtos").update(payloadProduto).eq("id", id)
      : await supabase.from("produtos").insert(fullPayload).select("id");
    produtoInserido = (data ?? null) as { id?: string }[] | null;
    if (error && String(error.message ?? "").includes("column")) {
      // Banco ainda sem migrações 0001/0003/0004/0033 — salva campos legados
      const {
        tipo_venda: _tv,
        destaque: _d,
        estoque_minimo: _em,
        custo: _cu,
        tempo_fritura_s: _tf,
        descricao_fiscal: _df,
        ncm: _ncm,
        cest: _ce,
        cfop_padrao: _cf,
        cst: _cs,
        csosn: _so,
        origem_mercadoria: _om,
        gtin: _gt,
        ...legacy
      } = fullPayload;
      if (id) delete legacy["estoque"];
      const retry = id
        ? await supabase.from("produtos").update(legacy).eq("id", id)
        : await supabase.from("produtos").insert(legacy).select("id");
      error = retry.error;
      produtoInserido = (retry.data ?? null) as { id?: string }[] | null;
      if (!error) toast.error("Salvo sem campos novos — rode as migrações no Supabase.");
    }
    if (error) toast.error("Erro ao salvar produto.");
    else {
      if (id && !ehSalgadoForm) {
        const estoqueAnterior = Number(editando?.["estoque"]);
        const estoqueDesejado = Number(fullPayload["estoque"]);
        if (!Number.isSafeInteger(estoqueAnterior) || estoqueAnterior < 0 ||
            !Number.isSafeInteger(estoqueDesejado) || estoqueDesejado < 0 || estoqueDesejado > 2147483647) {
          toast.error("Produto salvo, mas o ajuste de estoque é inválido; revise o saldo pelo controle de movimentações.");
          onChange();
          return;
        }
        if (estoqueDesejado !== estoqueAnterior) {
          const identidade = `cadastro:${id}:${estoqueAnterior}:${estoqueDesejado}`;
          let chave = chavesAjusteEstoque.current.get(identidade);
          if (!chave) {
            chave = globalThis.crypto?.randomUUID?.();
            if (!chave) {
              toast.error("Produto salvo, mas este navegador não permite gerar uma chave segura para o ajuste de estoque.");
              onChange();
              return;
            }
            chavesAjusteEstoque.current.set(identidade, chave);
          }
          const delta = estoqueDesejado - estoqueAnterior;
          const { data: movimento, error: erroEstoque } = await supabase.rpc("movimentar_estoque_manual_atomico", {
            p_produto_id: id,
            p_tipo: delta > 0 ? "entrada" : "saida",
            p_quantidade: Math.abs(delta),
            p_motivo: "Ajuste de saldo pelo cadastro de produto",
            p_chave_idempotencia: chave,
            p_estoque_esperado: estoqueAnterior,
          });
          if (erroEstoque) {
            toast.error(erroEstoque.code === "PGRST202"
              ? "Produto salvo; ajuste de estoque pausado porque a migration 0107 ainda não está instalada. O saldo não foi alterado."
              : "Produto salvo, mas o estoque não foi confirmado. Atualize o saldo antes de repetir o ajuste.");
            onChange();
            return;
          }
          chavesAjusteEstoque.current.delete(identidade);
          if (movimento?.status !== "registrado" && movimento?.status !== "ja_registrado") {
            toast.error(movimento?.status === "conflito_saldo"
              ? "Produto salvo, mas o saldo mudou em outra operação. Atualize o produto e refaça o ajuste."
              : movimento?.status === "estoque_insuficiente"
                ? "Produto salvo, mas não há saldo disponível para reduzir o estoque."
                : "Produto salvo, mas o ajuste de estoque foi recusado.");
            onChange();
            return;
          }
        }
      }
      toast.success("Produto salvo!");
      void logAdmin(id ? "produto_alterado" : "produto_criado", String(fullPayload["nome"]));
      const produtoId = id ?? produtoInserido?.[0]?.id ?? "";
      if (produtoId && saborChave) {
        onConfirmarVinculo({
          chave: saborChave,
          produtoId,
          nomeProduto: String(fullPayload["nome"]),
          origem: "manual",
        });
      } else if (!produtoId && saborChave) {
        toast.info("Produto criado. Confirme o vínculo na listagem após o salvamento.");
      }
      if (produtoId) {
        try {
          if (modoDemo) salvarConfiguracaoProduto({ ...configComercialForm, produtoId });
          else {
            await gravarConfiguracaoProduto({ ...configComercialForm, produtoId });
            await catalogo.consulta.refetch();
          }
        } catch {
          toast.error("Dados gerais salvos. As modalidades comerciais foram recusadas pelo cadastro.");
          return;
        }
      }
      setEditando(null);
      setNovo(false);
      onChange();
    }
  }

  async function excluir(id: string, nome: string) {
    if (!confirm("Excluir este produto?")) return;
    const { error } = await supabase.from("produtos").delete().eq("id", id);
    if (error) toast.error("Não foi possível excluir.");
    else {
      toast.success("Produto excluído.");
      void logAdmin("produto_excluido", nome);
      onChange();
    }
  }

  return (
    <BlocoVisual className="space-y-4 e02-7-paleta">
      <CabecalhoE02
        icone={Package}
        titulo="Cadastro de Produtos e Combos"
        descricao="Catálogo comercial, composição e vínculo com o estoque por sabor"
        acoes={
          abaCatalogo === "Produtos" ? (
            <Button type="button" className="e02-7-btn e02-7-btn-ouro" onClick={() => {
              setNovo(true); setEditando(null);
            }}><Plus size={16} aria-hidden />Cadastrar produto</Button>
          ) : abaCatalogo === "Combos Prontos" ? (
            <Button type="button" variant="outline" onClick={() => {
              setAbaCatalogo("Produtos");
              setNovo(false);
              setEditando(null);
            }}><ClipboardList size={16} aria-hidden />Abrir catálogo</Button>
          ) : undefined
        }
      />
      <AbasE02
        abas={["Produtos", "Montar Combo", "Combos Prontos", "Promoções", "Sabores e Categorias", "Modalidades", "Embalagens"]}
        ativa={abaCatalogo}
        ariaLabel="Seções do catálogo"
        onSelecionar={(aba) => {
          if (aba === "Embalagens") {
            onEmbalagens();
            return;
          }
          setAbaCatalogo(aba);
          setModalidade("todas");
          setNovo(false);
          setEditando(null);
          setMovDe(null);
        }}
      />
      {abaCatalogo === "Produtos" && (
        <div className="e02-7-kpis">
          {metricas.map((m) => (
            <IndicadorE02
              key={m.label}
              icone={m.icone}
              rotulo={m.label}
              valor={carregando || erro ? "—" : m.valor}
              detalhe={m.detalhe}
              tom={m.tom}
            />
          ))}
        </div>
      )}
      {abaCatalogo === "Produtos" && !carregando && !erro && (
        <PainelE02
          icone={TriangleAlert}
          titulo="Conferência do catálogo"
          className="e02-7-painel-compacto"
          acoes={
            <span className="e02-7-nota-conferencia">
              Cada situação é contada separadamente; não são a mesma pendência.
            </span>
          }
        >
          <div className="e02-7-minis" data-testid="produtos-pendencias">
            <MiniIndicadorE02
              rotulo="Ativos no cadastro"
              valor={produtos.filter((p) => p.disponivel).length}
              tom="verde"
            />
            <MiniIndicadorE02
              rotulo="Fora de venda"
              valor={produtos.length - ativos}
              tom="vermelho"
            />
            <MiniIndicadorE02 rotulo="Sem preço comercial" valor={semPreco} tom="ouro" />
            <MiniIndicadorE02 rotulo="Sem vínculo de estoque" valor={semVinculo} tom="azul" />
            <MiniIndicadorE02
              rotulo="Sem estoque cadastrado"
              valor={semEstoque}
              tom="cinza"
            />
          </div>
        </PainelE02>
      )}
      {(abaCatalogo === "Montar Combo" || abaCatalogo === "Combos Prontos") && (
        <CadastroCombosAdmin
          key={abaCatalogo}
          modo={abaCatalogo === "Montar Combo" ? "monte" : "prontos"}
          sabores={sabores}
          combos={combosLocais}
          precosMonteCombo={referenciasModalidades.monteCombo}
          onSalvar={async (combo) => {
            await onSalvarCombo(combo);
            if (modoDemo) setCombosLocais((atual) => {
              const indice = atual.findIndex((item) => item.id === combo.id);
              if (indice < 0) return [...atual, combo];
              const proximo = [...atual];
              proximo[indice] = combo;
              return proximo;
            });
          }}
        />
      )}
      {abaCatalogo === "Modalidades" && <ModalidadesComerciaisAdmin demo={modoDemo} />}
      {abaCatalogo === "Promoções" && (
        <PromocoesComerciaisAdmin
          produtos={
            (produtos ?? []).map((produto) => ({
              id: produto.id,
              nome: produto.nome,
              preco_promocional: produto.preco_promocional == null ? null : Number(produto.preco_promocional),
              precoComercial: precoCheioComercial(produto),
              precoUnidade: ehSalgadoCategoria(produto) ? "50 un." : null,
              promo_inicio: produto.promo_inicio ?? null,
              promo_fim: produto.promo_fim ?? null,
              promo_ativo: produto.promo_ativo ?? null,
              // E02.8.B — promoções usam a mesma regra canônica de venda do catálogo.
              disponivel: disponivelVendaEfetivo(produto),
            }))
          }
          onChange={onChange}
        />
      )}
      {abaCatalogo === "Sabores e Categorias" ? (
        <div className="e02-7-empilhado">
          <div className="e02-7-kpis">
            <IndicadorE02
              icone={ClipboardList}
              rotulo="Sabores oficiais"
              valor={sabores.length}
              detalhe="Catálogo canônico de estoque"
              tom="ouro"
            />
            <IndicadorE02
              icone={CheckCircle2}
              rotulo="Vínculos confirmados"
              valor={saboresVinculados}
              detalhe="Produto oficial associado"
              tom="verde"
            />
            <IndicadorE02
              icone={TriangleAlert}
              rotulo="Vínculos pendentes"
              valor={saboresPendentes}
              detalhe="Sem associação automática"
              tom="vermelho"
            />
            <IndicadorE02
              icone={Link2}
              rotulo="Sugestões conferidas"
              valor={sugestoesPendentes.length}
              detalhe="Aguardando confirmação manual"
              tom="azul"
            />
          </div>
          <div className="e02-7-grade">
            <PainelE02
              icone={ClipboardList}
              titulo={`Sabores oficiais do estoque (${saboresFiltrados.length})`}
              descricao="Identidade canônica usada pelo Estoque de Salgados e pelo catálogo comercial."
              acoes={
                <Button variant="outline" onClick={onEstoque}><Snowflake size={17} aria-hidden /> Estoque de Salgados</Button>
              }
            >
              <div className="e02-7-empilhado">
                <BarraFiltrosE02>
                  <BuscaE02
                    valor={buscaSabor}
                    onChange={setBuscaSabor}
                    placeholder="Buscar sabor oficial…"
                    ariaLabel="Buscar sabor oficial"
                  />
                  <CampoE02 rotulo="Categoria">
                    <SelectE02
                      aria-label="Categoria dos sabores oficiais"
                      value={categoriaSabor}
                      onChange={(evento) => setCategoriaSabor(evento.target.value)}
                    >
                      <option value="todas">Todas as categorias</option>
                      {categoriasDosSabores.map((categoriaSaborItem) => (
                        <option key={categoriaSaborItem} value={categoriaSaborItem}>
                          {categoriaSaborItem}
                        </option>
                      ))}
                    </SelectE02>
                  </CampoE02>
                </BarraFiltrosE02>
                <div data-testid="sabores-oficiais-lista">
                  <div className="e02-7-tabela-rolagem">
                    <table className="e02-7-tabela">
                      <thead>
                        <tr>
                          <th scope="col">Sabor</th>
                          <th scope="col">Chave canônica</th>
                          <th scope="col">Categoria</th>
                          <th scope="col">Vínculo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paginacaoSabores.visiveis.map((sabor) => (
                          <tr key={sabor.chave}>
                            <td>
                              <div className="e02-7-nome">
                                <span className="e02-7-avatar">
                                  <Package size={16} aria-hidden />
                                </span>
                                <strong>{sabor.nome}</strong>
                              </div>
                            </td>
                            <td><code className="e02-7-suave">{sabor.chave}</code></td>
                            <td>{sabor.categoria}</td>
                            <td>
                              <SeloE02
                                tom={sabor.produto_id ? "verde" : "ouro"}
                                icone={sabor.produto_id ? CheckCircle2 : TriangleAlert}
                              >
                                {sabor.produto_id ? "Vinculado" : "Pendente"}
                              </SeloE02>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {saboresFiltrados.length === 0 && (
                    <VazioE02>Nenhum sabor corresponde aos filtros.</VazioE02>
                  )}
                </div>
                <PaginacaoE02
                  total={paginacaoSabores.total}
                  inicio={paginacaoSabores.inicio}
                  quantidade={paginacaoSabores.visiveis.length}
                  porPagina={paginacaoSabores.porPagina}
                  setPorPagina={paginacaoSabores.setPorPagina}
                  pagina={paginacaoSabores.pagina}
                  paginas={paginacaoSabores.paginas}
                  setPagina={paginacaoSabores.setPagina}
                  rotulo="sabores encontrados"
                />
              </div>
            </PainelE02>
            <aside className="e02-7-detalhe">
              <PainelE02
                icone={Link2}
                titulo={`Sugestões de vínculo (${sugestoesPendentes.length})`}
                descricao="As sugestões nominais foram conferidas uma a uma. Nenhuma é aplicada automaticamente: confirme apenas se o produto cadastrado corresponder ao sabor oficial."
              >
                {sugestoesPendentes.length ? (
                  <div data-testid="sugestoes-vinculo" className="e02-7-opcoes">
                    {sugestoesPendentes.map((sugestao) => (
                      <div key={sugestao.chave} className="e02-7-opcao">
                        <span>
                          <span>
                            <b style={{ display: "block" }}>{sugestao.nomeProduto} → {sugestao.rotulo}</b>
                            <small className="e02-7-suave">chave <code>{sugestao.chave}</code></small>
                          </span>
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          className="e02-7-btn e02-7-btn-mini"
                          onClick={() =>
                            onConfirmarVinculo({
                              chave: sugestao.chave,
                              produtoId: sugestao.produtoId,
                              nomeProduto: sugestao.nomeProduto,
                              origem: "sugestao-confirmada",
                            })
                          }
                        >
                          Confirmar sugestão
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p role="status" className="e02-7-verde" style={{ margin: 0 }}>
                    Nenhuma sugestão pendente nesta conferência.
                  </p>
                )}
              </PainelE02>
              <PainelE02 icone={Package} titulo="Categorias comerciais" descricao="Agrupamento usado no catálogo e na vitrine.">
                {painelCategorias}
              </PainelE02>
            </aside>
          </div>
        </div>
      ) : abaCatalogo === "Produtos" ? (
        <div className="e02-7-grade">
      <PainelE02 icone={Package} titulo={`Produtos do catálogo (${visiveis.length})`} descricao="Selecione um produto para ver os detalhes ao lado.">
      <div className="e02-7-empilhado">
        <BarraFiltrosE02>
        <BuscaE02 valor={busca} onChange={(valor) => { onLimparFoco?.(); setBusca(valor); }} placeholder="Buscar produto por nome…" ariaLabel="Pesquisar produtos" />
        <CampoE02 rotulo="Categoria">
        <SelectE02 aria-label="Categoria dos produtos" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          <option value="todas">Todas as categorias</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </SelectE02>
        </CampoE02>
        {abaCatalogo === "Produtos" && (
          <CampoE02 rotulo="Modalidade">
          <SelectE02 aria-label="Modalidade dos produtos" value={modalidade} onChange={(e) => setModalidade(e.target.value)}>
            <option value="todas">Todas as modalidades</option>
            <option value="unidade">Unidade</option>
            <option value="combo_50">Múltiplos de 50</option>
          </SelectE02>
          </CampoE02>
        )}
        <CampoE02 rotulo="Situação">
        <SelectE02 aria-label="Situação dos produtos" value={situacao} onChange={(e) => setSituacao(e.target.value)}>
          <option value="todas">Todas as situações</option><option value="ativo">Ativos</option><option value="inativo">Inativos</option>
        </SelectE02>
        </CampoE02>
        {foco ? (
          <Button type="button" variant="outline" onClick={onLimparFoco}>
            Foco: “{foco}” ✕
          </Button>
        ) : null}
        <div className="e02-7-filtros-acoes">
        <Button
          type="button"
          variant="outline"
          className="e02-7-btn e02-7-btn-mini"
          onClick={() =>
            downloadCSV(
              `produtos-${new Date().toISOString().slice(0, 10)}.csv`,
              visiveis.map((p: any) => ({
                nome: p.nome,
                categoria: p.categorias?.nome,
                preco: p.preco,
                promo: p.preco_promocional,
                tipo: p.tipo_venda,
                estoque: p.estoque,
                minimo: p.estoque_minimo,
                disponivel: p.disponivel,
              })),
            )
          }
        >
          Exportar CSV
        </Button>
        </div>
        </BarraFiltrosE02>
      </div>

      {(novo || editando) && abaCatalogo === "Produtos" && (
        <Dialog open onOpenChange={(aberto) => {
          if (!aberto) {
            setNovo(false);
            setEditando(null);
          }
        }}>
          <DialogContent className="e02-7-paleta max-h-[88vh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>{editando ? `Editar ${editando.nome}` : "Cadastrar produto"}</DialogTitle>
              <DialogDescription>
                Campos essenciais na frente; informações técnicas, fiscais e operacionais permanecem recolhidas.
              </DialogDescription>
            </DialogHeader>
        <form
          key={editando?.id ?? "novo"}
          onSubmit={(e) => salvar(e, editando?.id)}
          className="e02-7-form"
        >
          {/* Identificação: fotografia, nome, categoria e vínculo oficial. */}
          <div className="e02-7-form-grade">
            <div className="space-y-2">
              <Label>Fotografia</Label>
              <input type="hidden" name="imagem_url" value={imagemFormUrl} />
              <div className="flex flex-wrap items-start gap-3">
                {imagemFormUrl ? (
                  <img
                    src={imagemFormUrl}
                    alt="Fotografia atual do produto"
                    className="h-24 w-28 rounded-md border border-border object-cover"
                  />
                ) : (
                  <span
                    className="e02-7-avatar"
                    style={{ width: 96, height: 96 }}
                    aria-label="Sem fotografia"
                  >
                    <Package size={30} aria-hidden />
                  </span>
                )}
                <div className="grid min-w-[220px] flex-1 gap-2">
                  <Input
                    aria-label="Selecionar fotografia do computador"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/avif"
                    disabled={enviandoImagemProduto}
                    onChange={selecionarFotoProduto}
                  />
                  <Input
                    aria-label="URL da fotografia"
                    value={imagemFormUrl}
                    onChange={(e) => setImagemFormUrl(e.target.value)}
                    placeholder="URL existente (opcional)"
                  />
                  <small className="text-xs text-muted-foreground">
                    {enviandoImagemProduto
                      ? "Preparando a imagem…"
                      : "JPG, PNG, WebP ou AVIF de até 12 MB."}
                  </small>
                </div>
              </div>
            </div>
            <div className="space-y-3">
              <div className="space-y-1">
                <Label>Nome</Label>
                <Input name="nome" defaultValue={editando?.nome ?? ""} required />
              </div>
              <div className="space-y-1">
                <Label>Categoria</Label>
                <select
                  name="categoria_id"
                  value={categoriaFormId || editando?.categoria_id || categorias[0]?.id || ""}
                  onChange={(e) => setCategoriaFormId(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {categorias.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Vínculo com sabor oficial (manual)</Label>
                <select
                  name="sabor_chave"
                  aria-label="Vínculo com sabor oficial"
                  value={saborFormChave}
                  onChange={(e) => setSaborFormChave(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">Sem vínculo</option>
                  {sabores.map((sabor) => (
                    <option key={sabor.chave} value={sabor.chave}>
                      {sabor.nome} · {sabor.categoria}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">
                  Identidade por chave canônica. Nenhum vínculo é criado automaticamente.
                </p>
              </div>
            </div>
          </div>

          <fieldset
            className="space-y-3 rounded-lg border border-border p-3"
            data-testid="configuracao-comercial-produto"
          >
            <legend className="px-1 text-sm font-semibold">Modalidades</legend>
            <div className="e02-7-form-grade">
              <InterruptorE02
                rotulo="Participa do Monte seu Combo"
                descricao="Porção de 50 montada pelo cliente"
                checked={configComercialForm.monteCombo}
                onChange={(valor) =>
                  setConfigComercialForm((atual) => ({ ...atual, monteCombo: valor }))
                }
              />
              <InterruptorE02
                rotulo="Venda por sabor (50)"
                descricao="Porção fechada de 50 unidades"
                checked={configComercialForm.vendaSabor50}
                onChange={(valor) =>
                  setConfigComercialForm((atual) => ({ ...atual, vendaSabor50: valor }))
                }
              />
              <InterruptorE02
                rotulo="Venda congelada por unidade"
                descricao="Unidade avulsa, sem preparo"
                checked={configComercialForm.vendaCongelada}
                onChange={(valor) =>
                  setConfigComercialForm((atual) => ({ ...atual, vendaCongelada: valor }))
                }
              />
            </div>
          </fieldset>

          <fieldset className="space-y-3 rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-semibold">Preços por modalidade</legend>
            <p className="text-xs text-muted-foreground">
              Exceção vazia herda o padrão da categoria. Nenhum valor é gravado automaticamente.
            </p>
            <div className="e02-7-form-grade">
              <div className="space-y-1">
                <Label>Por 50 · Monte seu Combo</Label>
                <Input
                  aria-label="Preço por 50 no Monte seu Combo"
                  type="number"
                  min={0}
                  step="0.01"
                  value={configComercialForm.precoMonte50 ?? ""}
                  onChange={(e) =>
                    setConfigComercialForm((atual) => ({
                      ...atual,
                      precoMonte50: e.target.value === "" ? null : Number(e.target.value),
                    }))
                  }
                  placeholder={
                    referenciaPrecoForm.monte === null
                      ? "Sem padrão de categoria"
                      : `Herda ${brl(referenciaPrecoForm.monte)}`
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Por 50 · venda por sabor</Label>
                <Input
                  aria-label="Preço por 50 na venda por sabor"
                  type="number"
                  min={0}
                  step="0.01"
                  value={configComercialForm.precoSabor50 ?? ""}
                  onChange={(e) =>
                    setConfigComercialForm((atual) => ({
                      ...atual,
                      precoSabor50: e.target.value === "" ? null : Number(e.target.value),
                    }))
                  }
                  placeholder={
                    referenciaPrecoForm.sabor50 === null
                      ? "Sem padrão de categoria"
                      : `Herda ${brl(referenciaPrecoForm.sabor50)}`
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Unitário congelado</Label>
                <Input
                  aria-label="Preço por unidade congelada"
                  type="number"
                  min={0}
                  step="0.01"
                  value={configComercialForm.precoCongelado ?? ""}
                  onChange={(e) =>
                    setConfigComercialForm((atual) => ({
                      ...atual,
                      precoCongelado: e.target.value === "" ? null : Number(e.target.value),
                    }))
                  }
                  placeholder={
                    referenciaPrecoForm.congelado === null
                      ? "Sem preço congelado configurado"
                      : `Herda ${brl(referenciaPrecoForm.congelado)}`
                  }
                />
              </div>
            </div>
          </fieldset>

          <fieldset className="space-y-3 rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-semibold">Canais e situação</legend>
            <div className="e02-7-form-grade">
              <InterruptorE02
                rotulo="Disponível no PDV"
                checked={configComercialForm.disponivelPdv}
                onChange={(valor) =>
                  setConfigComercialForm((atual) => ({ ...atual, disponivelPdv: valor }))
                }
              />
              <InterruptorE02
                rotulo="Disponível no cardápio digital"
                checked={configComercialForm.disponivelCardapio}
                onChange={(valor) =>
                  setConfigComercialForm((atual) => ({ ...atual, disponivelCardapio: valor }))
                }
              />
              <InterruptorE02
                rotulo="Produto ativo"
                descricao="Desligue para retirar de todos os canais"
                checked={disponivelForm}
                onChange={setDisponivelForm}
              />
              <InterruptorE02
                rotulo="Destaque (Mais pedidos)"
                checked={destaqueForm}
                onChange={setDestaqueForm}
              />
            </div>
            <input type="hidden" name="disponivel" value={disponivelForm ? "on" : ""} />
            <input type="hidden" name="destaque" value={destaqueForm ? "on" : ""} />
          </fieldset>

          {ehSalgadoForm ? (
            <>
              <input type="hidden" name="preco" value={Number(editando?.preco ?? 0)} />
              <input type="hidden" name="tipo_venda" value={editando?.tipo_venda ?? "combo_50"} />
            </>
          ) : (
            <div className="e02-7-form-grade">
              <div className="space-y-1">
                <Label>Preço por unidade</Label>
                <Input
                  name="preco"
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={editando?.preco ?? ""}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Tipo de venda</Label>
                <select
                  name="tipo_venda"
                  defaultValue={editando?.tipo_venda ?? "unidade"}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="unidade">Venda por unidade</option>
                  <option value="combo_50">Porção de 50</option>
                </select>
              </div>
            </div>
          )}

          <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-semibold">Descrição</summary>
            <div className="mt-3">
              <Textarea name="descricao" defaultValue={editando?.descricao ?? ""} />
            </div>
          </details>

          <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-semibold">Estoque e embalagens</summary>
            {ehSalgadoForm ? (
              <div className="mt-3 rounded-lg border border-border bg-muted/20 p-3 text-sm">
                <b>Estoque físico por sabor</b>
                <p className="mt-1 text-xs text-muted-foreground">
                  O saldo deste salgado é controlado somente no Estoque de Salgados. Não há segundo
                  estoque comercial neste formulário.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-2"
                  onClick={onEstoque}
                >
                  <Snowflake size={16} aria-hidden /> Abrir Estoque de Salgados
                </Button>
              </div>
            ) : (
              <div className="mt-3 e02-7-form-grade">
                <div className="space-y-1">
                  <Label>Estoque próprio (não salgados)</Label>
                  <Input name="estoque" type="number" defaultValue={editando?.estoque ?? 100} />
                </div>
                <div className="space-y-1">
                  <Label>Estoque mínimo (alerta)</Label>
                  <Input
                    name="estoque_minimo"
                    type="number"
                    defaultValue={editando?.estoque_minimo ?? 0}
                  />
                </div>
              </div>
            )}
          </details>

          <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-semibold">Custos e produção</summary>
            <div className="mt-3 e02-7-form-grade">
              <div className="space-y-1">
                <Label>Custo (margem estimada, opcional)</Label>
                <Input name="custo" type="number" step="0.01" defaultValue={editando?.custo ?? ""} />
              </div>
              <div className="space-y-1">
                <Label>{rotuloTempo}</Label>
                <Input
                  name="tempo_fritura_s"
                  type="number"
                  min={0}
                  placeholder={ehSalgadoForm ? "210" : "Opcional"}
                  defaultValue={editando?.tempo_fritura_s ?? ""}
                />
                <small className="text-xs text-muted-foreground">
                  {slugCategoriaForm.includes("assa") ||
                  slugCategoriaForm.includes("empada") ||
                  slugCategoriaForm.includes("pizza")
                    ? "Assados e empadas usam forno; não há fritura."
                    : configComercialForm.vendaCongelada &&
                        !configComercialForm.monteCombo &&
                        !configComercialForm.vendaSabor50
                      ? "Congelado não passa por fritura no cadastro."
                      : "Tempo usado no planejamento da produção."}
                </small>
              </div>
            </div>
          </details>

          <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-semibold">Dados fiscais (contador)</summary>
            <p className="mt-2 text-xs text-muted-foreground">
              Sem NCM a NF-e bloqueia. Os códigos não são preenchidos automaticamente.
            </p>
            <div className="mt-3 e02-7-form-grade">
              <div className="space-y-1" style={{ gridColumn: "1 / -1" }}>
                <Label>Descrição fiscal (opcional)</Label>
                <Input name="descricao_fiscal" defaultValue={editando?.descricao_fiscal ?? ""} />
              </div>
              <div className="space-y-1">
                <Label>NCM *</Label>
                <Input
                  name="ncm"
                  inputMode="numeric"
                  maxLength={8}
                  defaultValue={editando?.ncm ?? ""}
                  placeholder="Ex: 19059090"
                />
              </div>
              <div className="space-y-1">
                <Label>CEST (opcional)</Label>
                <Input name="cest" inputMode="numeric" defaultValue={editando?.cest ?? ""} />
              </div>
              <div className="space-y-1">
                <Label>CFOP padrão *</Label>
                <Input
                  name="cfop_padrao"
                  inputMode="numeric"
                  maxLength={4}
                  defaultValue={editando?.cfop_padrao ?? ""}
                  placeholder="Ex: 5102"
                />
              </div>
              <div className="space-y-1">
                <Label>Origem *</Label>
                <select
                  name="origem_mercadoria"
                  defaultValue={editando?.origem_mercadoria ?? ""}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="">—</option>
                  <option value="0">0 - Nacional</option>
                  <option value="1">1 - Importada direta</option>
                  <option value="2">2 - Importada no mercado interno</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>CST (lucro real/presumido)</Label>
                <Input
                  name="cst"
                  inputMode="numeric"
                  maxLength={2}
                  defaultValue={editando?.cst ?? ""}
                  placeholder="Ex: 00"
                />
              </div>
              <div className="space-y-1">
                <Label>CSOSN (Simples Nacional)</Label>
                <Input
                  name="csosn"
                  inputMode="numeric"
                  maxLength={3}
                  defaultValue={editando?.csosn ?? ""}
                  placeholder="Ex: 102"
                />
              </div>
              <div className="space-y-1" style={{ gridColumn: "1 / -1" }}>
                <Label>GTIN/EAN (opcional)</Label>
                <Input name="gtin" inputMode="numeric" defaultValue={editando?.gtin ?? ""} />
              </div>
            </div>
          </details>

          <div className="e02-7-form-acoes e02-7-form-rodape">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setNovo(false);
                setEditando(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit" className="e02-7-btn e02-7-btn-ouro">
              Salvar
            </Button>
          </div>
        </form>
          </DialogContent>
        </Dialog>
      )}

      {erro ? <p role="alert" className="mt-4">Falha ao consultar os produtos. <Button type="button" size="sm" variant="outline" onClick={onChange}>Tentar novamente</Button></p>
        : carregando ? <p role="status" className="mt-4">Carregando produtos…</p>
        : <div className="e02-7-tabela-rolagem">
          <table className="e02-7-tabela" style={{ minWidth: 780 }}>
            <thead><tr>
              {["Nome", "Categoria", "Modalidade", "Preço", "Disponibilidade", "Ações"].map((h) => <th key={h} scope="col" className={h === "Preço" ? "num" : undefined}>{h}</th>)}
            </tr></thead>
            <tbody>{paginacaoProdutos.visiveis.map((p) => {
              const ehSalgadoVinculado = sabores.some((sabor) => sabor.produto_id === p.id);
              const categoriaSaborItem = categoriaSaborProduto(p);
              const config = configuracoesProdutos[p.id];
              const preco = precoComercial(p);
              const precoMonte = preco50Monte(p);
              const precoSabor = config?.precoSabor50 ?? preco;
              const baixo = !ehSalgadoVinculado && Number(p.estoque_minimo ?? 0) > 0 && Number(p.estoque ?? 0) < Number(p.estoque_minimo);
              // E02.8.B — regra canônica de venda e classificação do vínculo.
              const saborVinculo = sabores.find((sabor) => sabor.produto_id === p.id);
              const situacaoItem: SituacaoVinculo = saborVinculo
                ? situacaoSabores(saborVinculo.chave)
                : "pendente";
              const venda = disponivelVendaEfetivo(p);
              const motivo = motivoVenda(p);
              return <Fragment key={p.id}>
                <tr data-selecionado={detalhe?.id === p.id ? "true" : undefined}>
                  <td>
                    <button type="button" className="e02-7-nome text-left" aria-pressed={detalhe?.id === p.id} onClick={() => setProdutoSelecionado(p.id)}>
                      <span className="e02-7-avatar">
                      {p.imagem_url && !fotosIndisponiveis.includes(p.imagem_url) ? (
                        <img src={p.imagem_url} alt="" loading="lazy"
                          onError={() => setFotosIndisponiveis((atuais) => [...atuais, p.imagem_url])} />
                      ) : (
                        <Package size={18} aria-hidden />
                      )}
                      </span>
                      <span>
                        <strong>{nomeExibicao(p.nome)}</strong>
                        <small>
                          {categoriaSaborItem
                            ? !ehSalgadoVinculado
                              ? "Sem vínculo de estoque"
                              : situacaoItem === "persistido"
                                ? "Estoque no Estoque de Salgados"
                                : "Vínculo local, não persistido"
                            : baixo
                              ? `Estoque ${p.estoque} · abaixo do mínimo`
                              : `Estoque próprio ${p.estoque ?? 0}`}
                        </small>
                        {!p.ncm && <small className="e02-7-ouro">Sem NCM</small>}
                      </span>
                    </button>
                  </td>
                  <td>{p.categorias?.nome ?? "—"}</td>
                  <td>{nomeModalidade(p)}</td>
                  <td className="num">
                    {categoriaSaborItem ? (
                      <>
                        {config?.monteCombo && (
                          <small className="e02-7-suave" style={{ display: "block" }}>
                            Monte 50:{" "}
                            <b>
                              {precoMonte === null
                                ? "sem preço"
                                : `${brl(precoMonte)} / 50 un.`}
                            </b>
                          </small>
                        )}
                        {config?.vendaSabor50 && (
                          <small className="e02-7-suave" style={{ display: "block" }}>
                            Sabor 50:{" "}
                            <b>
                              {precoSabor === null
                                ? "sem preço"
                                : `${brl(precoSabor)} / 50 un.`}
                            </b>
                          </small>
                        )}
                        {!config?.monteCombo && !config?.vendaSabor50 && (
                          <b className={config ? undefined : "e02-7-ouro"}>
                            {config ? "50 un. não configurado" : "Modalidade não configurada"}
                          </b>
                        )}
                        {config?.vendaCongelada && (
                          <small className="e02-7-suave" style={{ display: "block" }}>
                            Congelado{" "}
                            {config.precoCongelado === null
                              ? "sem preço"
                              : `${brl(config.precoCongelado)} / un.`}
                          </small>
                        )}
                        {preco === null && (
                          <small className="e02-7-ouro" style={{ display: "block" }}>
                            Sem preço comercial
                          </small>
                        )}
                      </>
                    ) : (
                      <>
                        <b>{preco === null ? "Sem preço" : `${brl(preco)} / un.`}</b>
                        {p.preco_promocional && <small className="e02-7-suave" style={{ display: "block" }}>Promoção</small>}
                      </>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <Switch aria-label={p.nome + " disponível"} checked={p.disponivel} onCheckedChange={async (v) => {
                        const { error } = await supabase.from("produtos").update({ disponivel: v }).eq("id", p.id);
                        if (error) toast.error("Não foi possível atualizar a disponibilidade.");
                        else onChange();
                      }} />
                      <span className={p.disponivel ? "e02-7-verde" : "e02-7-suave"}>{p.disponivel ? "Ativo" : "Inativo"}</span>
                    </div>
                    {/* E02.8.B: regra canônica composta (ativo × canal × preço × vínculo persistido × estoque). */}
                    <small className={venda ? "e02-7-verde" : "e02-7-ouro"} style={{ display: "block" }}>
                      {motivo}
                    </small>
                    <small className="e02-7-suave" style={{ display: "block" }}>
                      {p.disponivel
                        ? `PDV ${config?.disponivelPdv === false ? "não" : "sim"} · Cardápio ${config?.disponivelCardapio === false ? "não" : "sim"}`
                        : "—"}
                    </small>
                  </td>
                  <td><div className="e02-7-acoes">
                    <Button type="button" size="sm" variant="outline" aria-expanded={movDe === p.id} onClick={() => setMovDe(movDe === p.id ? null : p.id)}>Estoque</Button>
                    <button type="button" className="e02-7-icone-acao" aria-label={"Editar " + p.nome} onClick={() => { setProdutoSelecionado(p.id); setEditando(p); setNovo(false); }}><Pencil size={16} aria-hidden /></button>
                    <button type="button" className="e02-7-icone-acao" aria-label={"Excluir " + p.nome} onClick={() => excluir(p.id, p.nome)}><Trash2 size={16} aria-hidden /></button>
                  </div></td>
                </tr>
                {movDe === p.id && <tr><td colSpan={6} className="px-3"><MovEstoque produto={p} onChange={() => { setMovDe(null); onChange(); }} /></td></tr>}
              </Fragment>;
            })}</tbody>
          </table>
          {visiveis.length === 0 && <VazioE02>Nenhum produto encontrado com os filtros atuais.</VazioE02>}
        </div>}
        <PaginacaoE02
          total={paginacaoProdutos.total}
          inicio={paginacaoProdutos.inicio}
          quantidade={paginacaoProdutos.visiveis.length}
          porPagina={paginacaoProdutos.porPagina}
          setPorPagina={paginacaoProdutos.setPorPagina}
          pagina={paginacaoProdutos.pagina}
          paginas={paginacaoProdutos.paginas}
          setPagina={paginacaoProdutos.setPagina}
          rotulo="produtos encontrados"
        />
      </PainelE02>
          {!carregando && !erro && detalhe && (
            <aside className="e02-7-detalhe">
              <PainelE02 icone={ClipboardList} titulo="Detalhes do produto" descricao="Informações comerciais e operacionais do item selecionado.">
                <DetalheCabecalhoE02
                  titulo={detalhe.nome}
                  subtitulo={detalhe.categorias?.nome ?? "Sem categoria"}
                  avatar={
                    detalhe.imagem_url && !fotosIndisponiveis.includes(detalhe.imagem_url) ? (
                      <img src={detalhe.imagem_url} alt="" onError={() => setFotosIndisponiveis((atuais) => [...atuais, detalhe.imagem_url])} />
                    ) : (
                      <Package size={30} aria-hidden />
                    )
                  }
                  selos={
                    <>
                      <SeloE02
                        tom={detalhe.disponivel ? (disponivelVendaEfetivo(detalhe) ? "verde" : "ouro") : "vermelho"}
                        icone={detalhe.disponivel ? CheckCircle2 : TriangleAlert}
                      >
                        {detalhe.disponivel
                          ? disponivelVendaEfetivo(detalhe)
                            ? "Disponível"
                            : motivoVenda(detalhe)
                          : "Inativo"}
                      </SeloE02>
                      {emMultiplos(detalhe) && <SeloE02 tom="azul">Múltiplos de 50</SeloE02>}
                      {categoriaSaborDetalhe && !vinculadoDetalhe && (
                        <SeloE02 tom="ouro" icone={TriangleAlert}>Sem vínculo</SeloE02>
                      )}
                      {categoriaSaborDetalhe && situacaoDetalhe === "local" && (
                        <SeloE02 tom="ouro" icone={TriangleAlert}>Vínculo local</SeloE02>
                      )}
                    </>
                  }
                  acoes={
                    <Button type="button" className="e02-7-btn e02-7-btn-ouro e02-7-btn-mini" onClick={() => { setEditando(detalhe); setNovo(false); }}>
                      <Pencil size={14} aria-hidden /> Revisar cadastro
                    </Button>
                  }
                />
                <ListaInfoE02
                  itens={[
                    ["Categoria", detalhe.categorias?.nome ?? "—"],
                    ["Modalidade", nomeModalidade(detalhe)],
                    ...(categoriaSaborDetalhe
                      ? ([
                          [
                            "Monte seu Combo (50 un.)",
                            !configDetalhe
                              ? "Modalidade não configurada"
                              : configDetalhe.monteCombo === false
                                ? "Modalidade desativada"
                                : precoMonteDetalhe === null
                                  ? "Sem preço por 50 configurado"
                                  : `${brl(precoMonteDetalhe)} / 50 un.`,
                          ],
                          [
                            "Venda por sabor (50 un.)",
                            !configDetalhe
                              ? "Modalidade não configurada"
                              : configDetalhe.vendaSabor50 === false
                                ? "Modalidade desativada"
                                : precoSaborDetalhe === null
                                  ? "Sem preço por 50 configurado"
                                  : `${brl(precoSaborDetalhe)} / 50 un.`,
                          ],
                          [
                            "Congelado (unidade)",
                            !configDetalhe
                              ? "Modalidade não configurada"
                              : configDetalhe.vendaCongelada
                                ? configDetalhe.precoCongelado === null
                                  ? "Sem preço unitário configurado"
                                  : `${brl(configDetalhe.precoCongelado)} / un.`
                                : "Modalidade desativada",
                          ],
                        ] satisfies Array<[string, string]>)
                      : ([
                          [
                            "Preço comercial",
                            precoDetalhe === null
                              ? "Sem preço cadastrado"
                              : `${brl(precoDetalhe)} / un.`,
                          ],
                        ] satisfies Array<[string, string]>)),
                    [
                      "Canais",
                      detalhe.disponivel
                        ? `PDV ${configDetalhe?.disponivelPdv === false ? "não" : "sim"} · Cardápio ${configDetalhe?.disponivelCardapio === false ? "não" : "sim"}`
                        : "Fora de venda",
                    ],
                    ["Custo cadastrado", detalhe.custo == null ? "—" : brl(detalhe.custo)],
                    [
                      "Estoque",
                      categoriaSaborDetalhe
                        ? !vinculadoDetalhe
                          ? "Sem vínculo confirmado"
                          : situacaoDetalhe === "persistido"
                            ? "Compartilhado no Estoque de Salgados"
                            : "Vínculo confirmado localmente, sem persistir"
                        : `${detalhe.estoque ?? 0} un. próprio`,
                    ],
                    [
                      "Embalagem",
                      categoriaSaborDetalhe
                        ? "Controlada pelo Estoque de Salgados"
                        : "Embalagem não cadastrada",
                    ],
                  ]}
                />
                <SecaoDetalheE02 icone={Link2} titulo="Estoque e composição">
                  <p className="e02-7-texto-apoio">
                    {categoriaSaborDetalhe
                      ? vinculadoDetalhe
                        ? "Este salgado usa o estoque físico único do Estoque de Salgados; não existe estoque próprio paralelo."
                        : "Este salgado ainda não tem vínculo confirmado. O saldo continua no Estoque de Salgados e só é associado após confirmação manual."
                      : "Este item possui estoque próprio, independente do Estoque de Salgados."}
                  </p>
                  <Button type="button" variant="outline" className="e02-7-btn e02-7-btn-mini" onClick={onEstoque}>
                    <Snowflake size={15} aria-hidden /> Consultar estoque por sabor
                  </Button>
                </SecaoDetalheE02>
              </PainelE02>
            </aside>
          )}
        </div>
      ) : null}
    </BlocoVisual>
  );
}

function MovEstoque({ produto, onChange }: { produto: any; onChange: () => void }) {
  const [tipo, setTipo] = useState<TipoMov>("entrada");
  const [qtd, setQtd] = useState(1);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const chavePendente = useRef<string | null>(null);
  const { data: movs } = useQuery({
    queryKey: ["estoque-mov", produto.id],
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("estoque_mov")
          .select("*")
          .eq("produto_id", produto.id)
          .order("created_at", { ascending: false })
          .limit(10);
        if (error) throw error;
        return (data ?? []) as any[];
      } catch {
        return [];
      }
    },
  });

  async function salvar() {
    if (!Number.isSafeInteger(qtd) || qtd <= 0 || qtd > 2147483647) {
      toast.error("Quantidade deve ser um número inteiro positivo.");
      return;
    }
    setEnviando(true);
    try {
      if (!chavePendente.current) chavePendente.current = globalThis.crypto?.randomUUID?.() ?? null;
      if (!chavePendente.current) throw new Error("chave_idempotencia_indisponivel");
      const { data, error } = await supabase.rpc("movimentar_estoque_manual_atomico", {
        p_produto_id: produto.id,
        p_tipo: tipo,
        p_quantidade: qtd,
        p_motivo: motivo.slice(0, 200),
        p_chave_idempotencia: chavePendente.current,
        p_estoque_esperado: null,
      });
      if (error) throw error;
      if (data?.status !== "registrado" && data?.status !== "ja_registrado") {
        chavePendente.current = null;
        const mensagem = data?.status === "estoque_insuficiente"
          ? `Estoque insuficiente (atual ${data.estoque_atual ?? "indisponível"}).`
          : data?.status === "conflito_saldo"
            ? "O saldo foi alterado por outra pessoa. Atualize a tela e tente novamente."
            : "A movimentação foi recusada; confira os dados e o saldo.";
        toast.error(mensagem);
        onChange();
        return;
      }
      chavePendente.current = null;
      const saldo = Number(data.estoque_atual);
      toast.success(Number.isSafeInteger(saldo) ? `Estoque atualizado: ${saldo}.` : "Movimentação registrada.");
      void logAdmin("estoque_mov", `${produto.nome} ${tipo} ${qtd}`);
      onChange();
    } catch (erro) {
      const rpcAusente = typeof erro === "object" && erro !== null && "code" in erro && erro.code === "PGRST202";
      toast.error(rpcAusente
        ? "Movimentação pausada: a migration 0107 ainda não está instalada. Nenhuma baixa foi confirmada."
        : "Não foi possível confirmar a movimentação. Atualize o saldo antes de repetir.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="rounded-lg border border-dashed border-border p-3 text-sm">
      <p className="font-semibold">Movimentar estoque (atual: {produto.estoque})</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-4">
        <select
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoMov)}
          className="rounded-md border border-input bg-background px-2 py-1.5 text-sm"
        >
          <option value="entrada">Entrada</option>
          <option value="saida">Saída</option>
          <option value="ajuste">Ajuste (+)</option>
          <option value="perda">Perda</option>
          <option value="producao">Produção</option>
        </select>
        <Input
          type="number"
          min={1}
          value={qtd}
          onChange={(e) => setQtd(Number(e.target.value))}
          aria-label="Quantidade"
        />
        <Input
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder="Motivo"
          maxLength={200}
          className="sm:col-span-2"
        />
      </div>
      <Button size="sm" className="mt-2" disabled={enviando} onClick={salvar}>
        Registrar
      </Button>
      {(movs ?? []).length > 0 ? (
        <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
          {(movs ?? []).map((m: any) => (
            <li key={m.id}>
              {new Date(m.created_at).toLocaleString("pt-BR", {
                day: "2-digit",
                month: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              • {m.tipo} • {m.quantidade}
              {m.motivo ? ` • ${m.motivo}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function CategoriasAdmin({ categorias, onChange }: { categorias: any[]; onChange: () => void }) {
  const [nome, setNome] = useState("");
  async function criar() {
    if (!nome.trim()) return;
    const slug = nome
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-");
    const { error } = await supabase
      .from("categorias")
      .insert({ nome: nome.trim(), slug, ordem: categorias.length + 1 });
    if (error) toast.error("Erro ao criar categoria.");
    else {
      toast.success("Categoria criada!");
      setNome("");
      onChange();
    }
  }
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-display text-xl">Categorias</h2>
      <div className="mt-3 flex gap-2">
        <Input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Nova categoria (ex: Porções)"
        />
        <Button onClick={criar}>Adicionar</Button>
      </div>
      <ul className="mt-3 space-y-1.5 text-sm">
        {categorias.map((c) => (
          <li key={c.id} className="flex items-center gap-2 rounded-lg border border-border p-2.5">
            <span className="flex-1">
              {c.nome} <span className="text-xs text-muted-foreground">/{c.slug}</span>
            </span>
            <Switch
              checked={c.ativo}
              onCheckedChange={async (v) => {
                await supabase.from("categorias").update({ ativo: v }).eq("id", c.id);
                onChange();
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ClientesAdmin({
  profiles,
  pedidos,
  foco,
  onLimparFoco,
}: {
  profiles: any[];
  pedidos: any[];
  foco?: string;
  onLimparFoco?: () => void;
}) {
  const [busca, setBusca] = useState(foco ?? "");
  const agreg = useMemo(() => {
    const map = new Map<string, { pedidos: any[]; total: number }>();
    for (const p of pedidos) {
      const key = (p as any).user_id ?? (p as any).telefone;
      const cur = map.get(key) ?? { pedidos: [], total: 0 };
      cur.pedidos.push(p);
      if ((p as any).status !== "cancelado") cur.total += Number((p as any).total);
      map.set(key, cur);
    }
    return map;
  }, [pedidos]);

  const lista = profiles.filter((pr) =>
    busca
      ? (pr.nome ?? "").toLowerCase().includes(busca.toLowerCase()) ||
        (pr.telefone ?? "").includes(busca)
      : true,
  );

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-xl">Clientes ({profiles.length})</h2>
        {foco ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setBusca("");
              onLimparFoco?.();
            }}
          >
            Foco: “{foco}” ✕
          </Button>
        ) : null}
      </div>
      <Input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar por nome ou telefone..."
        className="mt-3 max-w-sm"
      />
      <div className="mt-3 space-y-2">
        {lista.slice(0, 50).map((pr) => {
          const ag = agreg.get(pr.id);
          return (
            <details key={pr.id} className="rounded-lg border border-border p-3 text-sm">
              <summary className="cursor-pointer font-semibold">
                {pr.nome || "Sem nome"} • {pr.telefone || "—"}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {ag?.pedidos.length ?? 0} pedidos • {brl(ag?.total ?? 0)} • {pr.pontos ?? 0} pts
                  fidelidade
                </span>
              </summary>
              <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                {(ag?.pedidos ?? []).slice(0, 5).map((p: any) => (
                  <p key={p.id}>
                    Nº {p.numero} — {dataHora(p.created_at)} — {STATUS_LABEL[p.status]} —{" "}
                    {brl(p.total)} — {p.endereco}, {p.bairro}
                  </p>
                ))}
                {!ag?.pedidos?.length && <p>Sem pedidos ainda.</p>}
              </div>
            </details>
          );
        })}
      </div>
    </section>
  );
}

function MetasAdmin({ pedidos, onChange }: { pedidos: any[]; onChange: () => void }) {
  const { data: metas } = useQuery({
    queryKey: ["admin-metas"],
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("metas")
          .select("*")
          .order("periodo_ref", { ascending: false })
          .limit(24);
        if (error) throw error;
        return data ?? [];
      } catch {
        return [];
      }
    },
  });

  function intervaloMeta(m: any): { ini: Date; fim: Date; diasTotais: number } {
    const hoje = new Date();
    if (m.tipo === "diaria") {
      const ini = new Date(`${m.periodo_ref}T00:00:00`);
      const fim = new Date(`${m.periodo_ref}T23:59:59`);
      return { ini, fim, diasTotais: 1 };
    }
    if (m.tipo === "semanal") {
      const ini = new Date(`${m.periodo_ref}T00:00:00`);
      const fim = new Date(ini.getTime() + 6 * 86400000);
      fim.setHours(23, 59, 59, 999);
      return { ini, fim, diasTotais: 7 };
    }
    const [y, mo] = String(m.periodo_ref).split("-").map(Number);
    const ini = new Date(y || hoje.getFullYear(), (mo || hoje.getMonth() + 1) - 1, 1);
    const fim = new Date(ini.getFullYear(), ini.getMonth() + 1, 0, 23, 59, 59, 999);
    return { ini, fim, diasTotais: fim.getDate() };
  }

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const tipo = String(f.get("tipo"));
    const periodo_ref = String(f.get("periodo_ref") ?? "").trim();
    if (tipo === "mensal" && /^\d{4}-\d{2}$/.test(periodo_ref) === false) {
      toast.error("Para meta mensal use o formato AAAA-MM.");
      return;
    }
    if (
      (tipo === "diaria" || tipo === "semanal") &&
      /^\d{4}-\d{2}-\d{2}$/.test(periodo_ref) === false
    ) {
      toast.error("Use o formato AAAA-MM-DD (semanal = dia inicial).");
      return;
    }
    const { error } = await supabase
      .from("metas")
      .upsert(
        { tipo, periodo_ref, valor: Number(f.get("valor") ?? 0) },
        { onConflict: "tipo,periodo_ref" },
      );
    if (error) {
      toast.error("Não foi possível salvar. Rode a migração 0006 no Supabase.");
      return;
    }
    toast.success("Meta salva!");
    void logAdmin("meta_salva", `${tipo} ${periodo_ref}`);
    (e.target as HTMLFormElement).reset();
    onChange();
  }

  const agora = new Date();
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-display text-xl">Metas de vendas</h2>
      <form onSubmit={salvar} className="mt-3 grid gap-2 sm:grid-cols-4">
        <select
          name="tipo"
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
          defaultValue="mensal"
        >
          <option value="diaria">Diária</option>
          <option value="semanal">Semanal</option>
          <option value="mensal">Mensal</option>
        </select>
        <Input name="periodo_ref" placeholder="AAAA-MM ou AAAA-MM-DD" required maxLength={10} />
        <Input name="valor" type="number" step="0.01" min={0} placeholder="Valor R$" required />
        <Button type="submit">Salvar meta</Button>
      </form>
      <ul className="mt-3 space-y-2 text-sm">
        {(metas ?? []).map((m: any) => {
          const { ini, fim, diasTotais } = intervaloMeta(m);
          const validos = pedidos.filter(
            (p: any) => p.status !== "cancelado" && noIntervalo(p.created_at, ini, fim),
          );
          const vendido = validos.reduce((a: number, p: any) => a + Number(p.total ?? 0), 0);
          const meta = Number(m.valor ?? 0);
          const pct = meta > 0 ? Math.min(100, (vendido / meta) * 100) : 0;
          const fimEfetivo = fim > agora ? agora : fim;
          const diasPassados = Math.max(
            1,
            Math.ceil((fimEfetivo.getTime() - ini.getTime()) / 86400000),
          );
          const diasRestantes = Math.max(0, diasTotais - diasPassados);
          const restante = Math.max(0, meta - vendido);
          const mediaNecessaria = diasRestantes > 0 && restante > 0 ? restante / diasRestantes : 0;
          return (
            <li key={m.id} className="rounded-lg border border-border p-3">
              <div className="flex justify-between gap-2">
                <span className="font-semibold capitalize">
                  {m.tipo} • {m.periodo_ref}
                </span>
                <span>
                  {brl(vendido)} de {brl(meta)} ({pct.toFixed(1)}%)
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Restam {brl(restante)}
                {diasRestantes > 0
                  ? ` • média diária necessária: ${brl(mediaNecessaria)}`
                  : " • período encerrado"}
              </p>
            </li>
          );
        })}
        {(metas ?? []).length === 0 ? (
          <li className="text-muted-foreground">
            Nenhuma meta cadastrada. Sem previsões — só dados reais após cadastrar.
          </li>
        ) : null}
      </ul>
    </section>
  );
}

function DonoAdmin() {
  const { user } = useSession();
  const { data: roles } = useRoles(user?.id);
  const isAdmin = roles?.includes("admin");
  const [mes, setMes] = useState(() => new Date().toISOString().slice(0, 7));

  function faixa(desloc: number): { ini: string; fim: string; ref: string } {
    const partes = mes.split("-").map(Number);
    const y = partes[0] ?? new Date().getFullYear();
    const m = partes[1] ?? 1;
    const d = new Date(y, m - 1 + desloc, 1);
    const ref = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const fx = faixaCompetencia(ref);
    return { ini: fx.ini, fim: fx.fim, ref };
  }

  const fAtual = faixa(0);
  const fAnt = faixa(-1);
  const fAno = faixa(-12);

  async function buscaPedidos(ini: string, fim: string, signal: AbortSignal, idsTeste: ReadonlySet<string>) {
    const pedidos = await lerPaginas<any>((inicio, ultimo) =>
      supabase.from("pedidos")
        .select("id, numero, total, desconto, forma_pagamento, pagamento_status, status, bairro, created_at, cliente_nome, telefone, user_id")
        .gte("created_at", ini)
        .lt("created_at", fim)
        .order("created_at", { ascending: false }).order("id")
        .range(inicio, ultimo).abortSignal(signal),
    );
    return semRegistrosTeste(pedidos, (pedido) => pedido.id, idsTeste);
  }

  const atual = useConsultaIndicadores({
    queryKey: ["dono-ped", fAtual.ref],
    enabled: !!isAdmin,
    queryFn: ({ signal }, idsTeste) => buscaPedidos(fAtual.ini, fAtual.fim, signal, idsTeste),
  });
  const anterior = useConsultaIndicadores({
    queryKey: ["dono-ped", fAnt.ref],
    enabled: !!isAdmin,
    queryFn: ({ signal }, idsTeste) => buscaPedidos(fAnt.ini, fAnt.fim, signal, idsTeste),
  });
  const anoPassado = useConsultaIndicadores({
    queryKey: ["dono-ped", fAno.ref],
    enabled: !!isAdmin,
    queryFn: ({ signal }, idsTeste) => buscaPedidos(fAno.ini, fAno.fim, signal, idsTeste),
  });

  const { data: contas } = useQuery({
    queryKey: ["dono-contas", mes],
    enabled: !!isAdmin,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("contas")
          .select("tipo, categoria, valor, valor_pago, status, vencimento")
          .limit(2000);
        if (error) throw error;
        return (data ?? []) as any[];
      } catch {
        return [];
      }
    },
  });

  const { data: metas } = useQuery({
    queryKey: ["dono-metas", mes],
    enabled: !!isAdmin,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("metas")
          .select("*")
          .eq("tipo", "mensal")
          .eq("periodo_ref", mes)
          .limit(10);
        if (error) throw error;
        return (data ?? []) as any[];
      } catch {
        return [];
      }
    },
  });

  const consultaItensMes = useConsultaIndicadores({
    queryKey: ["dono-itens", fAtual.ref],
    enabled: !!isAdmin,
    queryFn: async ({ signal }, idsTeste) => {
      const itens = await lerPaginas<any>((inicio, fim) =>
        supabase.from("pedido_itens")
          .select("id, pedido_id, nome, quantidade, preco_unitario, pedidos!inner(created_at)")
          .gte("pedidos.created_at", fAtual.ini)
          .lt("pedidos.created_at", fAtual.fim)
          .order("id").range(inicio, fim).abortSignal(signal),
      );
      return semRegistrosTeste(itens, (item) => item.pedido_id, idsTeste);
    },
  });
  const { data: itensMes } = consultaItensMes;
  const { data: fichas } = useQuery({
    queryKey: ["dono-fichas"],
    enabled: !!isAdmin,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("produtos")
          .select(
            "id, nome, preco, preco_promocional, embalagem_custo, fichas_tecnicas(perda_pct, por_cento, ficha_itens(quantidade, unidade, insumos(custo_medio, unidade_base)))",
          );
        if (error) throw error;
        return (data ?? []) as any[];
      } catch {
        return [];
      }
    },
  });

  const { data: docs } = useQuery({
    queryKey: ["dono-docs", mes],
    enabled: !!isAdmin,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("documentos_fiscais")
          .select("status")
          .gte("created_at", fAtual.ini)
          .lt("created_at", fAtual.fim)
          .limit(2000);
        if (error) throw error;
        return (data ?? []) as any[];
      } catch {
        return [];
      }
    },
  });

  const { data: caixaUlt } = useQuery({
    queryKey: ["dono-caixa"],
    enabled: !!isAdmin,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("caixa_sessoes")
          .select("diferenca, fechada_em")
          .eq("status", "fechada")
          .order("fechada_em", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        return (data ?? null) as any;
      } catch {
        return null;
      }
    },
  });

  const { data: datasFortes } = useQuery({
    queryKey: ["dono-datas"],
    enabled: !!isAdmin,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("datas_demanda")
          .select("ocasiao, data, nivel")
          .eq("ativo", true)
          .gte("data", new Date().toISOString().slice(0, 10))
          .order("data")
          .limit(10);
        if (error) throw error;
        return (data ?? []) as any[];
      } catch {
        return [];
      }
    },
  });

  const calc = useMemo(() => {
    const soma = (arr: any[]) =>
      arr.reduce((s: number, p: any) => s + (Number(p.total ?? 0) || 0), 0);
    const ok = (arr: any[]) => arr.filter((p: any) => p.status !== "cancelado");
    const a = ok(atual.data ?? []);
    const b = ok(anterior.data ?? []);
    const c = ok(anoPassado.data ?? []);
    const fat = soma(a);
    const diasDec = Math.max(1, new Date().getDate());
    const diasMes = new Date(Number(mes.split("-")[0]), Number(mes.split("-")[1]), 0).getDate();
    const divisao = (x: number, y: number) => (y > 0 ? ((x - y) / y) * 100 : null);
    const pagos = a.filter((p: any) => p.pagamento_status === "pago");
    const d = montarDRE(
      atual.data ?? [],
      (contas ?? []).filter((x: any) =>
        x.tipo === "pagar" && x.status !== "cancelada" &&
        (x.status === "paga" || Number(x.valor_pago ?? 0) > 0),
      ),
    );
    const porBairro = new Map<string, number>();
    const porCanal = new Map<string, number>();
    const porHora = new Map<number, number>();
    const vistos = new Set<string>();
    let recompras = 0;
    for (const p of a) {
      porBairro.set(
        p.bairro || "\u2014",
        (porBairro.get(p.bairro || "\u2014") ?? 0) + (Number(p.total) || 0),
      );
      porCanal.set(
        p.forma_pagamento || "outro",
        (porCanal.get(p.forma_pagamento || "outro") ?? 0) + (Number(p.total) || 0),
      );
      const h = new Date(p.created_at).getHours();
      porHora.set(h, (porHora.get(h) ?? 0) + (Number(p.total) || 0));
      const k = p.user_id ?? p.telefone ?? "";
      if (k) {
        if (vistos.has(k)) recompras += 1;
        else vistos.add(k);
      }
    }
    const top = (m: Map<string, number>, n = 5) =>
      [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, n);
    return {
      fat,
      pagos: soma(pagos),
      qtd: a.length,
      ticket: a.length ? fat / a.length : 0,
      porDia: a.length / Math.max(1, diasDec),
      dFatAnt: divisao(fat, soma(b)),
      dFatAno: divisao(fat, soma(c)),
      previsao: (fat / diasDec) * diasMes,
      dre: d,
      porBairro: top(porBairro),
      porCanal: top(porCanal),
      porHora: [...porHora.entries()].sort((x, y) => x[0] - y[0]),
      recompraPct: a.length ? (recompras / a.length) * 100 : 0,
      diasDec,
    };
  }, [atual.data, anterior.data, anoPassado.data, contas, mes]);

  const lucratividade = useMemo(() => {
    const rec = new Map<string, number>();
    for (const i of itensMes ?? [])
      rec.set(
        i.nome,
        (rec.get(i.nome) ?? 0) + (Number(i.preco_unitario) || 0) * (Number(i.quantidade) || 0),
      );
    const out: { nome: string; receita: number; margem: number | null; pendente?: boolean }[] = [];
    for (const p of fichas ?? []) {
      const ficha = (p.fichas_tecnicas ?? [])[0];
      const preco = Number(p.preco_promocional ?? p.preco ?? 0) || 0;
      if (!ficha) {
        out.push({ nome: p.nome, receita: rec.get(p.nome) ?? 0, margem: null });
        continue;
      }
      // Custo desconhecido nunca vira margem: fica pendente até haver custo real.
      const resumo = resumirFicha(ficha);
      if (!resumo.custoConhecido) {
        out.push({ nome: p.nome, receita: rec.get(p.nome) ?? 0, margem: null, pendente: true });
        continue;
      }
      const custo = (Number(p.embalagem_custo ?? 0) || 0) + resumo.custoInsumos;
      out.push({
        nome: p.nome,
        receita: rec.get(p.nome) ?? 0,
        margem: preco > 0 ? (preco - custo) / preco : null,
      });
    }
    const comMargem = out.filter((o) => o.margem != null);
    return {
      top: [...comMargem].sort((a, b) => (b.margem ?? 0) - (a.margem ?? 0)).slice(0, 5),
      piores: [...comMargem].sort((a, b) => (a.margem ?? 0) - (b.margem ?? 0)).slice(0, 5),
      semFicha: out.filter((o) => o.margem == null && !o.pendente && o.receita > 0).length,
      custoPendente: out.filter((o) => o.pendente && o.receita > 0).length,
      negativas: comMargem.filter((o) => (o.margem ?? 0) < 0),
    };
  }, [itensMes, fichas]);

  const alertas = useMemo(() => {
    const out: { texto: string; tom: string }[] = [];
    const amanha = new Date();
    amanha.setDate(amanha.getDate() + 1);
    const amStr = amanha.toISOString().slice(0, 10);
    const venceAmanha = (contas ?? []).filter(
      (c: any) =>
        c.tipo === "pagar" &&
        c.status !== "paga" &&
        c.status !== "cancelada" &&
        c.vencimento === amStr,
    ).length;
    if (venceAmanha > 0)
      out.push({ texto: `${venceAmanha} conta(s) vencendo amanh\u00e3`, tom: "atencao" });
    for (const n of lucratividade.negativas.slice(0, 5))
      out.push({ texto: `Margem negativa: ${n.nome}`, tom: "perigo" });
    if (caixaUlt && Number(caixaUlt.diferenca ?? 0) !== 0)
      out.push({
        texto: `\u00daltimo caixa com diferen\u00e7a de ${brl(caixaUlt.diferenca)}`,
        tom: "atencao",
      });
    const rej = (docs ?? []).filter((d: any) => d.status === "rejeitada").length;
    if (rej > 0) out.push({ texto: `${rej} nota(s) rejeitada(s) no m\u00eas`, tom: "perigo" });
    for (const m of metas ?? []) {
      const alvo = Number(m.valor ?? 0) || 0;
      if (alvo > 0 && calc.fat < alvo)
        out.push({
          texto: `Meta mensal abaixo do ritmo (${brl(calc.fat)} de ${brl(alvo)})`,
          tom: "atencao",
        });
    }
    return out;
  }, [contas, lucratividade, caixaUlt, docs, metas, calc.fat]);

  if (!isAdmin) {
    const indisponivel = [atual, anterior, anoPassado, consultaItensMes].find((q) => q.isError || q.isPending);
  if (indisponivel) return <EstadoIndicadores erro={indisponivel.isError} tentarNovamente={indisponivel.refetch} />;

  return (
      <EmptyState
        titulo="Painel do dono (acesso restrito)."
        descricao="Somente o papel admin pode ver este relat\u00f3rio."
      />
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        titulo="Relat\u00f3rio do dono"
        descricao={`Faturamento, DRE, lucratividade e alertas do m\u00eas ${mes}.`}
        acoes={
          <Input
            type="month"
            value={mes}
            onChange={(e) => setMes(e.target.value)}
            aria-label="M\u00eas"
            className="w-40"
          />
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatusCard icone={DollarSign} titulo="Faturamento" valor={brl(calc.fat)} detalhe={`${calc.qtd} pedidos \u2022 ${calc.porDia.toFixed(1)}/dia`} />
        <StatusCard icone={CheckCircle2} titulo="Pagos" valor={brl(calc.pagos)} detalhe="pagamento confirmado" />
        <StatusCard icone={Target} titulo="Resultado (DRE)" valor={brl(calc.dre.resultado)} detalhe={`${calc.dre.margemPct.toFixed(1)}% margem`} />
        <StatusCard icone={Ticket} titulo="Ticket m\u00e9dio" valor={brl(calc.ticket)} detalhe={`recompra ${calc.recompraPct.toFixed(0)}%`} />
        <StatusCard icone={TrendingUp} titulo="Vs. m\u00eas anterior" valor={calc.dFatAnt == null ? "\u2014" : `${calc.dFatAnt >= 0 ? "+" : ""}${calc.dFatAnt.toFixed(1)}%`} />
        <StatusCard icone={TrendingUp} titulo="Vs. ano passado" valor={calc.dFatAno == null ? "\u2014" : `${calc.dFatAno >= 0 ? "+" : ""}${calc.dFatAno.toFixed(1)}%`} />
        <StatusCard icone={CalendarDays} titulo="Previs\u00e3o" valor={brl(calc.previsao)} detalhe={`ritmo de ${calc.diasDec}d`} />
      </div>

      {alertas.length > 0 ? (
        <section className="rounded-xl border border-border bg-card p-5" aria-label="Alertas">
          <h3 className="font-display text-lg">Alertas</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {alertas.map((a, i) => (
              <li key={i} className="flex items-center gap-2">
                <TriangleAlert
                  className={
                    a.tom === "perigo"
                      ? "size-4 shrink-0 text-red-500"
                      : "size-4 shrink-0 text-yellow-500"
                  }
                />
                {a.texto}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {(metas ?? []).length > 0 ? (
        <section className="rounded-xl border border-border bg-card p-5">
          <h3 className="font-display text-lg">Metas do m\u00eas</h3>
          <ul className="mt-2 space-y-2">
            {(metas ?? []).map((m: any) => {
              const alvo = Number(m.valor ?? 0) || 0;
              const pct = alvo > 0 ? Math.min(100, (calc.fat / alvo) * 100) : 0;
              return (
                <li key={m.id} className="text-sm">
                  <div className="flex justify-between">
                    <span>Meta {brl(alvo)}</span>
                    <b>{pct.toFixed(0)}%</b>
                  </div>
                  <div className="mt-1 h-2 rounded bg-muted">
                    <div
                      className="h-2 rounded bg-primary"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5">
          <h3 className="font-display text-lg">Lucratividade (fichas t\u00e9cnicas)</h3>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">Mais lucrativos</p>
              <ul className="mt-1 space-y-1 text-sm">
                {lucratividade.top.map((o) => (
                  <li key={o.nome} className="flex justify-between gap-2">
                    <span>{o.nome}</span>
                    <b className="text-green-700">{((o.margem ?? 0) * 100).toFixed(0)}%</b>
                  </li>
                ))}
                {lucratividade.top.length === 0 ? (
                  <li className="text-muted-foreground">Sem fichas para calcular.</li>
                ) : null}
              </ul>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Menos lucrativos</p>
              <ul className="mt-1 space-y-1 text-sm">
                {lucratividade.piores.map((o) => (
                  <li key={o.nome} className="flex justify-between gap-2">
                    <span>{o.nome}</span>
                    <b className="text-red-600">{((o.margem ?? 0) * 100).toFixed(0)}%</b>
                  </li>
                ))}
                {lucratividade.piores.length === 0 ? (
                  <li className="text-muted-foreground">Sem fichas para calcular.</li>
                ) : null}
              </ul>
            </div>
          </div>
          {lucratividade.semFicha > 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {lucratividade.semFicha} produto(s) vendido(s) sem ficha.
            </p>
          ) : null}
          {lucratividade.custoPendente > 0 ? (
            <p className="mt-1 text-xs text-[#F5A623]">
              {lucratividade.custoPendente} produto(s) com custo de insumo não informado — margem não calculada.
            </p>
          ) : null}
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <h3 className="font-display text-lg">Por bairro e canal</h3>
          <Button
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={() =>
              downloadCSV(`dono-${mes}.csv`, [
                ...calc.porBairro.map(([bairro, total]) => ({
                  grupo: "bairro",
                  nome: bairro,
                  total,
                })),
                ...calc.porCanal.map(([canal, total]) => ({
                  grupo: "canal",
                  nome: canal,
                  total,
                })),
              ])
            }
          >
            Exportar CSV
          </Button>
          <div className="mt-2 grid gap-4 sm:grid-cols-3">
            <div>
              <p className="text-xs text-muted-foreground">Bairros</p>
              <ul className="mt-1 space-y-1 text-sm">
                {calc.porBairro.map(([b, t]) => (
                  <li key={b} className="flex justify-between gap-2">
                    <span>{b}</span>
                    <b>{brl(t)}</b>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Canais (pagamento)</p>
              <ul className="mt-1 space-y-1 text-sm">
                {calc.porCanal.map(([c, t]) => (
                  <li key={c} className="flex justify-between gap-2">
                    <span>{c}</span>
                    <b>{brl(t)}</b>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Por hor\u00e1rio</p>
              <ul className="mt-1 space-y-1 text-sm">
                {calc.porHora.map(([h, t]) => (
                  <li key={h} className="flex justify-between gap-2">
                    <span>{h}h</span>
                    <b>{brl(t)}</b>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>

      {(datasFortes ?? []).length > 0 ? (
        <section className="rounded-xl border border-border bg-card p-5">
          <h3 className="font-display text-lg">Datas fortes \u00e0 frente</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {(datasFortes ?? []).map((d: any) => (
              <li
                key={`${d.data}-${d.ocasiao}`}
                className="flex justify-between gap-2"
              >
                <span>
                  {d.ocasiao} \u2022 {d.data}
                </span>
                <span className="text-muted-foreground">{d.nivel}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {(!atual.data || atual.data.length === 0) && !atual.isPending ? (
        <EmptyState
          titulo="Sem movimento no m\u00eas"
          descricao="Escolha outra compet\u00eancia."
        />
      ) : null}
    </div>
  );
}

function FinanceiroAdmin({ pedidos }: { pedidos: any[] }) {
  const [mes, setMes] = useState(() => new Date().toISOString().slice(0, 7));
  const queryClient = useQueryClient();
  const { data: despesas, refetch } = useQuery({
    queryKey: ["admin-despesas", mes],
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("despesas")
          .select("*")
          .gte("data", `${mes}-01`)
          .lt("data", `${mes}-31`)
          .order("data", { ascending: false });
        if (error) throw error;
        return data ?? [];
      } catch {
        return [];
      }
    },
  });

  const validos = pedidos.filter(
    (p: any) => p.status !== "cancelado" && String(p.created_at ?? "").slice(0, 7) === mes,
  );
  const fat = validos.reduce((a: number, p: any) => a + Number(p.total ?? 0), 0);
  const porPag: Record<string, number> = {};
  let taxas = 0;
  let descontos = 0;
  for (const p of validos) {
    porPag[p.forma_pagamento] = (porPag[p.forma_pagamento] ?? 0) + Number(p.total ?? 0);
    taxas += Number(p.taxa_entrega ?? 0);
    descontos += Number(p.desconto ?? 0);
  }
  const despTotal = ((despesas ?? []) as any[]).reduce(
    (a: number, d: any) => a + Number(d.valor ?? 0),
    0,
  );
  const resultado = fat - despTotal;

  async function salvarDespesa(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const { data: u } = await supabase.auth.getUser();
    const { error } = await supabase.from("despesas").insert({
      data: String(f.get("data") ?? mes + "-01"),
      descricao: String(f.get("descricao") ?? ""),
      valor: Number(f.get("valor") ?? 0),
      created_by: u.user?.id ?? null,
    });
    if (error) {
      toast.error("Não foi possível salvar. Rode a migração 0003 no Supabase.");
      return;
    }
    toast.success("Despesa registrada!");
    void logAdmin("despesa_criada", `${f.get("descricao")} ${f.get("valor")}`);
    (e.target as HTMLFormElement).reset();
    refetch();
  }

  async function excluirDespesa(id: string) {
    if (!confirm("Excluir esta despesa?")) return;
    const { error } = await supabase.from("despesas").delete().eq("id", id);
    if (error) toast.error("Não foi possível excluir.");
    else {
      toast.success("Despesa excluída.");
      refetch();
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-xl">Fechamento — {mes}</h2>
          <Input
            type="month"
            value={mes}
            onChange={(e) => setMes(e.target.value)}
            className="ml-auto w-44"
            aria-label="Mês"
          />
          <Link to="/financeiro" className="text-sm text-primary underline">
            Financeiro completo (caixa, contas, conciliação) →
          </Link>
        </div>
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <p className="flex justify-between rounded-lg bg-muted p-2.5">
            <span>Faturamento ({validos.length} pedidos)</span>
            <strong>{brl(fat)}</strong>
          </p>
          <p className="flex justify-between rounded-lg bg-muted p-2.5">
            <span>Taxas de entrega</span>
            <strong>{brl(taxas)}</strong>
          </p>
          <p className="flex justify-between rounded-lg bg-muted p-2.5">
            <span>Descontos</span>
            <strong>-{brl(descontos)}</strong>
          </p>
          <p className="flex justify-between rounded-lg bg-muted p-2.5">
            <span>Despesas</span>
            <strong>-{brl(despTotal)}</strong>
          </p>
        </div>
        <div className="mt-2 grid gap-2 text-sm sm:grid-cols-4">
          {(["pix", "dinheiro", "credito", "debito"] as const).map((pg) => (
            <p key={pg} className="flex justify-between rounded-lg border border-border p-2.5">
              <span>{PAGAMENTO_LABEL[pg]}</span>
              <strong>{brl(porPag[pg] ?? 0)}</strong>
            </p>
          ))}
        </div>
        <p className="mt-3 rounded-xl border border-primary/40 p-3 font-display text-lg">
          Resultado operacional estimado: <span className="text-primary">{brl(resultado)}</span>
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Faturamento menos despesas registradas. Não é lucro líquido (não inclui todos os custos).
        </p>
      </section>
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-display text-xl">Despesas</h2>
        <form onSubmit={salvarDespesa} className="mt-3 grid gap-2 sm:grid-cols-4">
          <Input name="data" type="date" defaultValue={`${mes}-01`} required />
          <Input
            name="descricao"
            placeholder="Descrição"
            required
            maxLength={120}
            className="sm:col-span-2"
          />
          <div className="flex gap-2">
            <Input name="valor" type="number" step="0.01" min={0} placeholder="Valor" required />
            <Button type="submit">Add</Button>
          </div>
        </form>
        <ul className="mt-3 space-y-1.5 text-sm">
          {((despesas ?? []) as any[]).map((d) => (
            <li
              key={d.id}
              className="flex items-center gap-2 rounded-lg border border-border p-2.5"
            >
              <span className="text-muted-foreground">
                {new Date(`${d.data}T12:00:00`).toLocaleDateString("pt-BR")}
              </span>
              <span className="flex-1">{d.descricao}</span>
              <span className="font-semibold">{brl(d.valor)}</span>
              <Button size="icon" variant="ghost" onClick={() => excluirDespesa(d.id)}>
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
          {(despesas ?? []).length === 0 ? (
            <li className="text-muted-foreground">Nenhuma despesa no mês.</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}

function ImpressaoAdmin() {
  const { user } = useSession();
  const { data: roles } = useRoles(user?.id);
  const queryClient = useQueryClient();
  const isAdmin = roles?.includes("admin");
  const { data: fila } = useQuery({
    queryKey: ["fila-impressao"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("fila_impressao")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: pedidos } = useQuery({
    queryKey: ["admin-pedidos-impressao"],
    enabled: !!isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pedidos")
        .select("id, numero, status, impresso, created_at")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  async function testar() {
    const uuid = `teste:${Date.now()}`;
    const { error } = await supabase.from("fila_impressao").insert({
      trabalho_uuid: uuid,
      tipo: "teste",
      payload: `NÉIA SALGADOS\nTESTE DE IMPRESSÃO\nTANCA TP-550\n${new Date().toLocaleString("pt-BR")}\n\nSistema OK ✅`,
      impressora: "Tanca TP-550",
    });
    if (error) {
      toast.error("Erro ao enviar teste. Rode o PASSO-11 no Supabase.");
    } else {
      toast.success("Teste enviado. O agente imprime em segundos.");
      queryClient.invalidateQueries({ queryKey: ["fila-impressao"] });
    }
  }

  async function reimprimir(job: {
    id: string;
    payload: string;
    pedido_id: string | null;
    reimpressoes: number;
  }) {
    try {
      const { error: erroInsert } = await supabase.from("fila_impressao").insert({
        trabalho_uuid: `reimp:${job.id}:${Date.now()}`,
        pedido_id: job.pedido_id,
        tipo: "pedido",
        payload: job.payload,
        impressora: "Tanca TP-550",
        motivo_reimpressao: "manual",
      });
      if (erroInsert) throw new Error("Falha ao reimprimir. Rode o PASSO-11 no Supabase.");
      const { error: erroUpdate } = await supabase
        .from("fila_impressao")
        .update({ reimpressoes: (job.reimpressoes ?? 0) + 1 })
        .eq("id", job.id);
      if (erroUpdate) throw new Error("Reimpressão na fila, mas falha ao atualizar a origem.");
      toast.success("Reimpressão na fila.");
      queryClient.invalidateQueries({ queryKey: ["fila-impressao"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha ao reimprimir");
    }
  }

  async function cancelarJob(job: { id: string }) {
    if (!window.confirm("Cancelar este trabalho de impressão?")) return;
    try {
      const { error } = await supabase
        .from("fila_impressao")
        .update({ status: "cancelado", updated_at: new Date().toISOString() })
        .eq("id", job.id);
      if (error) throw new Error("Falha ao cancelar o trabalho.");
      toast.success("Trabalho cancelado.");
      queryClient.invalidateQueries({ queryKey: ["fila-impressao"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Falha");
    }
  }

  if (!isAdmin)
    return (
      <p className="p-10 text-center text-muted-foreground">Acesso restrito ao administrador.</p>
    );

  const trabalhos = (fila ?? []) as any[];
  const pendentes = trabalhos.filter((j) => j.status === "pendente" || j.status === "enviando");
  const maisAntigo = pendentes.reduce<number | null>((acc, j) => {
    const t = +new Date(j.created_at);
    return acc == null || t < acc ? t : acc;
  }, null);
  const idadeMin = maisAntigo == null ? 0 : Math.round((Date.now() - maisAntigo) / 60000);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <PageHeader
        titulo="Fila de Impressão"
        descricao="Tanca TP-550 via agente Windows. Anti-duplicidade por uuid."
      />
      {pendentes.length > 0 && idadeMin >= 3 ? (
        <p className="mt-2 rounded-lg bg-destructive/10 p-2.5 text-sm text-destructive">
          ⚠️ {pendentes.length} trabalho(s) parado(s) há {idadeMin} min. O agente pode estar offline
          (notebook desligado?). A fila é mantida — nada será perdido nem duplicado.
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2 mt-4">
        <Button onClick={testar} className="mt-4">
          🖨️ Testar Impressora
        </Button>
      </div>
      <div className="mt-6 space-y-2">
        {trabalhos.map(
          (j: {
            id: string;
            trabalho_uuid: string;
            status: string;
            tentativa: number;
            payload: string;
            pedido_id: string | null;
            reimpressoes: number;
            ultimo_erro?: string | null;
          }) => (
            <div
              key={j.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 text-sm"
            >
              <div className="min-w-0">
                <div className="truncate font-mono text-xs" title={j.trabalho_uuid}>
                  {j.trabalho_uuid}
                </div>
                <div className="text-muted-foreground">
                  {j.status} • tentativas {j.tentativa} • reimp {j.reimpressoes}
                </div>
                {j.status === "erro" && j.ultimo_erro ? (
                  <div className="mt-1 break-all text-xs text-destructive">{j.ultimo_erro}</div>
                ) : null}
              </div>
              <div className="flex shrink-0 gap-1">
                {j.status === "erro" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      /* tentar novamente - implementar se necessário */
                    }}
                  >
                    ↻ Tentar
                  </Button>
                ) : null}
                {j.status === "pendente" || j.status === "erro" ? (
                  <Button variant="ghost" size="sm" onClick={() => cancelarJob(j)}>
                    ✕
                  </Button>
                ) : null}
                <Button variant="outline" size="sm" onClick={() => reimprimir(j)}>
                  🔁 Reimprimir
                </Button>
              </div>
            </div>
          ),
        )}
        {trabalhos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Fila vazia.</p>
        ) : null}
      </div>
    </div>
  );
}

const PAPEIS: Role[] = [
  "admin",
  "atendente",
  "producao",
  "motoboy",
  "financeiro",
  "contador",
  "cliente",
];

function UsuariosAdmin({
  profiles,
  roles,
  meuId,
  onChange,
}: {
  profiles: any[];
  roles: { user_id: string; role: string }[];
  meuId: string | undefined;
  onChange: () => void;
}) {
  const [busca, setBusca] = useState("");
  const porUsuario = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const r of roles) {
      const arr = m.get(r.user_id) ?? [];
      arr.push(r.role);
      m.set(r.user_id, arr);
    }
    return m;
  }, [roles]);
  const admins = roles.filter((r) => r.role === "admin").map((r) => r.user_id);

  async function alternar(userId: string, role: Role, tem: boolean) {
    if (tem && role === "admin" && userId === meuId) {
      toast.error("Você não pode remover seu próprio papel de admin.");
      return;
    }
    if (tem && role === "admin" && admins.length <= 1) {
      toast.error("Não é possível remover o último admin.");
      return;
    }
    if (!tem && role === "admin" && !confirm("Tornar este usuário administrador?")) return;
    const { error } = tem
      ? await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role)
      : await supabase.from("user_roles").insert({ user_id: userId, role });
    if (error) {
      toast.error("Sem permissão. Rode a migração 0011 no Supabase.");
      return;
    }
    toast.success(tem ? `Papel ${role} removido.` : `Papel ${role} atribuído.`);
    void logAdmin(tem ? "papel_removido" : "papel_atribuido", `${role} → ${userId.slice(0, 8)}`);
    onChange();
  }

  const lista = profiles.filter((p) => {
    const t = busca.trim().toLowerCase();
    if (!t) return true;
    return (p.nome ?? "").toLowerCase().includes(t) || (p.telefone ?? "").includes(t);
  });

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-display text-xl">Usuários e papéis ({profiles.length})</h2>
      <p className="text-xs text-muted-foreground">
        Somente admin. Papéis controlam RLS no backend, não só menus.
      </p>
      <Input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar nome ou telefone…"
        className="mt-3 max-w-sm"
      />
      <ul className="mt-3 space-y-2">
        {lista.slice(0, 60).map((p) => {
          const meus = porUsuario.get(p.id) ?? [];
          return (
            <li key={p.id} className="rounded-lg border border-border p-3 text-sm">
              <p className="font-semibold">
                {p.nome || "Sem nome"}{" "}
                <span className="font-normal text-muted-foreground">• {p.telefone || "—"}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PAPEIS.map((r) => {
                  const tem = meus.includes(r);
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => alternar(p.id, r, tem)}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${tem ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground"}`}
                      aria-pressed={tem}
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function LogsAdmin({ profiles }: { profiles: any[] }) {
  const { data: logs } = useQuery({
    queryKey: ["admin-logs"],
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("admin_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(200);
        if (error) throw error;
        return data ?? [];
      } catch {
        return [];
      }
    },
  });
  const nomes = useMemo(
    () => new Map(profiles.map((p: any) => [p.id, p.nome || p.telefone || p.id.slice(0, 8)])),
    [profiles],
  );
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-display text-xl">Logs de auditoria</h2>
      <p className="text-xs text-muted-foreground">
        Quem fez o quê e quando (status, produtos, cupons, metas, despesas, notas, papéis).
      </p>
      <ul className="mt-3 space-y-1.5 text-sm">
        {((logs ?? []) as any[]).map((l) => (
          <li key={l.id} className="flex flex-wrap gap-2 rounded-lg border border-border p-2.5">
            <span className="font-semibold">{l.acao}</span>
            <span className="text-muted-foreground">{l.detalhe}</span>
            <span className="ml-auto text-xs text-muted-foreground">
              {l.actor ? (nomes.get(l.actor) ?? l.actor.slice(0, 8)) : "sistema"} •{" "}
              {dataHora(l.created_at)}
            </span>
          </li>
        ))}
        {(logs ?? []).length === 0 ? (
          <li className="text-muted-foreground">Sem logs. Rode a migração 0003 no Supabase.</li>
        ) : null}
      </ul>
    </section>
  );
}

function ComercialAdmin({ pedidos, clientes }: { pedidos: any[]; clientes: CustomerStats[] }) {
  const validos = useMemo(
    () => (pedidos ?? []).filter((p: any) => p.status !== "cancelado"),
    [pedidos],
  );
  const ticket = validos.length
    ? validos.reduce((a: number, p: any) => a + Number(p.total ?? 0), 0) / validos.length
    : 0;

  // Agrupa por telefone p/ novos / recorrentes / reativados (base: pedidos carregados)
  const grupos = useMemo(() => {
    type Grupo = { datas: number[]; total: number; nome: string };
    const m = new Map<string, Grupo>();
    for (const p of validos) {
      const tel = normalizarTelefone(p.telefone);
      if (!tel) continue;
      const cur: Grupo = m.get(tel) ?? { datas: [], total: 0, nome: p.cliente_nome };
      cur.datas.push(+new Date(p.created_at));
      cur.total += Number(p.total ?? 0);
      m.set(tel, cur);
    }
    const agora = Date.now();
    let novos = 0;
    let recorrentes = 0;
    let reativados = 0;
    for (const g of m.values()) {
      g.datas.sort((a, b) => a - b);
      const primeiro = g.datas[0]!;
      const ultimo = g.datas[g.datas.length - 1]!;
      if (agora - primeiro < 30 * 86400000 && g.datas.length === 1) novos++;
      if (g.datas.length >= 2) recorrentes++;
      if (g.datas.length >= 2 && agora - ultimo < 30 * 86400000) {
        const anterior = g.datas[g.datas.length - 2]!;
        if (ultimo - anterior > 60 * 86400000) reativados++;
      }
    }
    return { novos, recorrentes, reativados };
  }, [validos]);

  const empresas = clientes.filter((c) => c.tipo_cliente === "PJ").length;
  const fatEmpresas = clientes
    .filter((c) => c.tipo_cliente === "PJ")
    .reduce((a, c) => a + c.total_gasto, 0);

  const { data: orcamentos } = useQuery({
    queryKey: ["comercial-orcamentos"],
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("orcamentos")
          .select("status, total")
          .limit(500);
        if (error) throw error;
        return (data ?? []) as any[];
      } catch {
        return [];
      }
    },
  });
  const orcPorStatus = useMemo(() => {
    const m = new Map<string, { qtd: number; total: number }>();
    for (const o of orcamentos ?? []) {
      const cur = m.get(o.status) ?? { qtd: 0, total: 0 };
      cur.qtd += 1;
      cur.total += Number(o.total ?? 0);
      m.set(o.status, cur);
    }
    return [...m.entries()];
  }, [orcamentos]);

  const { data: campanhasInfo } = useConsultaIndicadores({
    queryKey: ["comercial-campanhas"],
    queryFn: async ({ signal }, idsTeste) => {
      const { data: camps } = await supabase.from("crm_campaigns").select("id").limit(100);
      const { data: recs } = await supabase
        .from("crm_recipients")
        .select("campaign_id, sent_at")
        .limit(5000);
      const peds = await lerPaginas<any>((inicio, fim) => supabase
          .from("pedidos")
          .select("id, campanha_origem, total")
          .neq("campanha_origem", "")
          .neq("status", "cancelado")
          .order("id").range(inicio, fim).abortSignal(signal));
      const pedsNegocio = semRegistrosTeste(
        (peds ?? []) as any[],
        (pedido) => pedido.id,
        idsTeste,
      );
      return {
        qtd: (camps ?? []).length,
        enviados: ((recs ?? []) as any[]).filter((r) => r.sent_at).length,
        pedidos: pedsNegocio.length,
        valor: pedsNegocio.reduce((a: number, p: any) => a + Number(p.total ?? 0), 0),
      };
    },
  });

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-display text-xl">Comercial (base: dados carregados)</h2>
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <p className="rounded-lg bg-muted p-2.5">
            Novos clientes <strong className="float-right">{grupos.novos}</strong>
          </p>
          <p className="rounded-lg bg-muted p-2.5">
            Recorrentes (2+ pedidos) <strong className="float-right">{grupos.recorrentes}</strong>
          </p>
          <p className="rounded-lg bg-muted p-2.5">
            Reativados (gap 60d+, comprou 30d){" "}
            <strong className="float-right">{grupos.reativados}</strong>
          </p>
          <p className="rounded-lg bg-muted p-2.5">
            Ticket médio <strong className="float-right">{brl(ticket)}</strong>
          </p>
          <p className="rounded-lg bg-muted p-2.5">
            Empresas <strong className="float-right">{empresas}</strong>
          </p>
          <p className="rounded-lg bg-muted p-2.5">
            Faturamento B2B <strong className="float-right">{brl(fatEmpresas)}</strong>
          </p>
          <p className="rounded-lg bg-muted p-2.5">
            Campanhas <strong className="float-right">{campanhasInfo?.qtd ?? 0}</strong>
          </p>
          <p className="rounded-lg bg-muted p-2.5">
            Vendas de campanha{" "}
            <strong className="float-right">
              {campanhasInfo?.pedidos ?? 0} • {brl(campanhasInfo?.valor ?? 0)}
            </strong>
          </p>
        </div>
      </section>
      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-display text-xl">Orçamentos por status</h2>
        <ul className="mt-2 space-y-1.5 text-sm">
          {(orcPorStatus ?? []).map(([s, v]) => (
            <li
              key={s}
              className="flex justify-between gap-2 rounded-lg border border-border p-2.5"
            >
              <span className="capitalize">
                {s} ({v.qtd})
              </span>
              <span className="font-semibold">{brl(v.total)}</span>
            </li>
          ))}
          {(orcPorStatus ?? []).length === 0 ? (
            <li className="text-muted-foreground">Nenhum orçamento.</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}

function RotasBairro({ pedidos }: { pedidos: any[] }) {
  const grupos = agruparPorBairro(pedidos.map((p: any) => ({ bairro: p.bairro, id: p.id })));
  const porId = useMemo(() => new Map(pedidos.map((p: any) => [p.id, p])), [pedidos]);
  if (grupos.length === 0)
    return <p className="mt-2 text-sm text-muted-foreground">Nenhuma entrega pendente.</p>;
  return (
    <div className="mt-3 space-y-2">
      {grupos.map((g) => (
        <details
          key={g.bairro}
          className="rounded-lg border border-border p-3 text-sm"
          open={grupos.length <= 3}
        >
          <summary className="cursor-pointer font-semibold">
            ROTA — {g.bairro} ({g.qtd} pedido(s))
          </summary>
          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
            {g.ids.map((id) => {
              const p = porId.get(id);
              if (!p) return null;
              return (
                <li key={id}>
                  #{p.numero} — {p.cliente_nome} — {p.endereco}
                  {p.complemento ? `, ${p.complemento}` : ""} • {p.telefone} •{" "}
                  {STATUS_EXIBICAO[p.status] ?? p.status}
                </li>
              );
            })}
          </ul>
        </details>
      ))}
    </div>
  );
}

function AvaliacoesResumo({ avaliacoes }: { avaliacoes: any[] }) {
  const media = (k: string) => {
    const vals = avaliacoes
      .map((a: any) => Number(a[k] ?? NaN))
      .filter((n) => Number.isFinite(n) && n > 0);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
  const mq = media("nota");
  const mp = media("prazo");
  const ma = media("atendimento");
  const ruins = avaliacoes.filter((a: any) => Number(a.nota) <= 2).length;
  return (
    <div className="mt-3 grid gap-2 text-sm sm:grid-cols-4">
      <p className="rounded-lg bg-muted p-2.5">
        Qualidade <strong className="float-right">{mq != null ? `${mq.toFixed(1)}★` : "—"}</strong>
      </p>
      <p className="rounded-lg bg-muted p-2.5">
        Prazo <strong className="float-right">{mp != null ? `${mp.toFixed(1)}★` : "—"}</strong>
      </p>
      <p className="rounded-lg bg-muted p-2.5">
        Atendimento{" "}
        <strong className="float-right">{ma != null ? `${ma.toFixed(1)}★` : "—"}</strong>
      </p>
      <p className="rounded-lg bg-muted p-2.5">
        ⚠ p/ acompanhar <strong className="float-right">{ruins}</strong>
      </p>
    </div>
  );
}

function EmRotaAdmin({ pedidos }: { pedidos: any[] }) {
  if (pedidos.length === 0)
    return <p className="mt-2 text-sm text-muted-foreground">Nenhum pedido em rota.</p>;
  const pontos = pedidos.flatMap((p: any) =>
    [
      p.destino_lat && p.destino_lng
        ? { lat: p.destino_lat, lng: p.destino_lng, label: `Entrega ${p.numero}` }
        : null,
      p.motoboy_lat && p.motoboy_lng
        ? { lat: p.motoboy_lat, lng: p.motoboy_lng, label: `Motoboy ${p.numero}` }
        : null,
    ].filter(Boolean),
  );
  return (
    <div className="mt-3 space-y-2">
      <MapView pontos={pontos as any} />
      {pedidos.map((p: any) => (
        <p key={p.id} className="text-sm">
          Nº {p.numero} — {p.cliente_nome} — atual.{" "}
          {p.motoboy_atualizado_em ? hora(p.motoboy_atualizado_em) : "—"}
        </p>
      ))}
    </div>
  );
}
