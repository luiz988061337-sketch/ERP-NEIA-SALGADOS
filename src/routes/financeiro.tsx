import { lerPaginas } from "@/lib/paginar-consulta";
import { EstadoIndicadores } from "@/components/admin/estado-indicadores";
import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowDownCircle, ArrowUpCircle, CalendarDays, HeartPulse, PieChart as PieChartIcon, Shield, Target, Wallet } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { supabaseLoose as supabase } from "@/lib/supabase-loose";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { FinanceiroAbas, type AbaFinanceiroPremium } from "@/components/financeiro-premium/abas";
import { CustosOperacionais } from "@/components/financeiro-premium/custos-operacionais";
import { Panel } from "@/components/financeiro-premium/layout";
import { FinanceiroResumo } from "@/components/financeiro-premium/resumo";
import { SimuladorFinanceiro } from "@/components/financeiro-premium/simulador";
import { CabecalhoVisual, IndicadorVisual, PainelVisual } from "@/components/admin/visual-v01";
import { AcertosMotoboyFinanceiro } from "@/components/admin/acertos-motoboy";
import { PageHeader } from "@/components/admin/ui-admin";
import { ERP_COLORS, MetricCard, ChartCard } from "@/components/admin/erp-ui";
import { brl, dataHora } from "@/lib/format";
import { faixaCompetencia, hojeSP } from "@/lib/competencia";
import { downloadCSV } from "@/lib/export";
import {
  competenciaConta,
  competenciaSaoPaulo,
  diferencaCaixa,
  extratoCaixaSessao,
  montarFluxoCaixaMensal,
  montarDRE,
  calcularPontoEquilibrio,
  resumoCustosCompetencia,
  resumoCaixaSessao,
  resumoConciliacao,
  splitProdutosEntrega,
  statusConta,
  totalContas,
  type LinhaExtratoCaixaSessao,
} from "@/lib/financeiro";
import { apurarCmvPeriodo } from "@/lib/persistencia-e02-12-4";
import { parseCSVExtrato, parseOFX, sugerirVinculo, type LancamentoExtrato } from "@/lib/ofx";
import {
  analisarColisoesFITID,
  assinaturaArquivoExtrato,
  correspondeArquivoLegado,
  identificarArquivoExtrato,
  importarLancamentosExtrato,
  prefixoIdentidadeArquivoExtrato,
  type LinhaExtratoExistente,
} from "@/lib/extratos-importacao";
import { reaisParaCentavos } from "@/lib/financeiro-pagamentos";
import { pedidoDeTeste, semRegistrosTeste, usePedidosTeste } from "@/lib/registros-teste";
import { useRoles, useSession } from "@/lib/session";
import { ehModoDemo } from "@/lib/demo-preview";
import { FinanceiroPremium } from "@/routes/preview/financeiro-premium";

export const Route = createFileRoute("/financeiro")({
  head: () => ({
    meta: [
      { title: "Financeiro — Néia Salgados" },
      { name: "description", content: "Caixa, contas a pagar/receber e conciliação." },
    ],
  }),
  component: () => (ehModoDemo() ? <FinanceiroPremium /> : <Financeiro />),
});

const MEIOS = ["dinheiro", "pix", "credito", "debito", "transferencia", "outro"] as const;

function rpcAtomicaAusente(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "PGRST202";
}

const avisoRpcFinanceira = "Operação pausada: a migration financeira ainda não está instalada. Nenhuma alteração foi confirmada.";

function ultimasCompetencias(mes: string, quantidade = 6): string[] {
  const [ano, numeroMes] = mes.split("-").map(Number);
  return Array.from({ length: quantidade }, (_, indice) => {
    const data = new Date(Date.UTC(ano || 2000, (numeroMes || 1) - quantidade + indice, 1));
    return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

async function lerPaginado<T>(buscar: (inicio: number, fim: number) => Promise<{
  data: T[] | null;
  error: { code?: string } | null;
}>): Promise<{ rows: T[]; errorCode: string | null }> {
  const rows: T[] = [];
  const tamanhoPagina = 1000;
  const limite = 50000;
  for (let inicio = 0; inicio <= limite; inicio += tamanhoPagina) {
    const { data, error } = await buscar(inicio, inicio + tamanhoPagina - 1);
    if (error) return { rows: [], errorCode: error.code ?? "QUERY_ERROR" };
    const pagina = data ?? [];
    rows.push(...pagina);
    if (pagina.length < tamanhoPagina) return { rows, errorCode: null };
  }
  return { rows: [], errorCode: "LIMITE_PAGINACAO" };
}

const ABAS_OPERACIONAIS = ["lancamentos", "custos", "contas-financeiro", "caixa", "equilibrio", "simulacoes", "relatorios"] as const;
const visoesCaixa = ["Extrato", "Abertura", "Fechamento", "Suprimentos e sangrias"] as const;

function abaFinanceiro(hash: string): AbaFinanceiroPremium {
  const id = hash.replace(/^#/, "");
  if (id === "simulacoes-financeiro") return "simulacoes";
  return ABAS_OPERACIONAIS.find((aba) => aba === id) ?? "lancamentos";
}

function Financeiro() {
  const navigate = useNavigate();
  const { user, loading } = useSession();
  const { data: roles, isError: erroAcesso, refetch: refetchPermissao, isFetching: verificandoPermissao } = useRoles(user?.id);
  const queryClient = useQueryClient();
  const [mes, setMes] = useState(() => competenciaSaoPaulo(new Date().toISOString()) ?? new Date().toISOString().slice(0, 7));
  const [contagemVisual, setContagemVisual] = useState<{ id: string; valor: string }>();
  const [visaoCaixa, setVisaoCaixa] = useState<(typeof visoesCaixa)[number]>("Extrato");

  const { pathname, hash, href } = useLocation();
  const aba = abaFinanceiro(hash);

  function selecionarAba(valor: string) {
    const selecionada = abaFinanceiro(valor);
    if (selecionada === aba) return;
    void navigate({ to: "/financeiro", hash: selecionada, hashScrollIntoView: false });
  }

  const chavesOperacao = useRef(new Map<string, string>());

  function chaveOperacao(identidade: string): string {
    const existente = chavesOperacao.current.get(identidade);
    if (existente) return existente;
    const chave = globalThis.crypto?.randomUUID?.();
    if (!chave) throw new Error("Este navegador não oferece uma chave segura para a operação.");
    chavesOperacao.current.set(identidade, chave);
    return chave;
  }

  function invalidarFluxoFinanceiro() {
    queryClient.invalidateQueries({ queryKey: ["fin-eventos-pagamento-caixa"] });
    queryClient.invalidateQueries({ queryKey: ["fin-eventos-pedido-caixa"] });
    queryClient.invalidateQueries({ queryKey: ["fin-pedidos-recebidos-caixa"] });
    queryClient.invalidateQueries({ queryKey: ["fin-pedidos-pagos-sem-data"] });
  }

  useEffect(() => {
    if (pathname === "/financeiro" && !loading && !user) {
      void navigate({ to: "/auth", search: { redirect: href }, hash: "", replace: true });
    }
  }, [loading, user, navigate, pathname, href]);
  const autorizado = roles?.includes("admin") || roles?.includes("financeiro");
  const filtroIndicadores = usePedidosTeste();
  const { data: idsTeste } = filtroIndicadores;
  const competenciasFluxo = useMemo(() => ultimasCompetencias(mes), [mes]);
  const faixaFluxo = useMemo(() => ({
    ini: faixaCompetencia(competenciasFluxo[0] ?? mes).ini,
    fim: faixaCompetencia(competenciasFluxo[competenciasFluxo.length - 1] ?? mes).fim,
  }), [competenciasFluxo, mes]);

  const { data: pedidos, isError: erroPedidos } = useQuery({
    queryKey: ["fin-pedidos", mes],
    enabled: !!autorizado,
    refetchInterval: 30000,
    queryFn: ({ signal }) => {
      const fx = faixaCompetencia(mes);
      return lerPaginas<any>((inicio, fim) => supabase.from("pedidos")
        .select("id, numero, total, subtotal, taxa_entrega, desconto, pagamento_status, status, forma_pagamento, created_at")
        .gte("created_at", fx.ini).lt("created_at", fx.fim)
        .order("created_at", { ascending: false }).order("id").range(inicio, fim).abortSignal(signal));
    },
  });

  // E02.12.4.2 — CMV apurado no banco (ledger de eventos, 0159). O Financeiro
  // continua sendo o único ponto de DRE: o apurado entra em `cmvConsumo`, que
  // substitui o proxy de compras de insumos (nunca duplica custo).
  const { data: apuradoCmv, isError: erroCmv, isPending: pendenteCmv } = useQuery({
    queryKey: ["fin-cmv", mes],
    enabled: !!autorizado,
    queryFn: async () => {
      const fx = faixaCompetencia(mes);
      const resultado = await apurarCmvPeriodo(fx.ini.slice(0, 10), fx.fim.slice(0, 10));
      if (!resultado.ok) throw new Error(resultado.motivo);
      return resultado.valor;
    },
  });

  const { data: contas, isError: erroContas } = useQuery({
    queryKey: ["fin-contas"],
    enabled: !!autorizado,
    queryFn: async () => {
      const resultado = await lerPaginado<any>((inicio, fim) => supabase
        .from("contas")
        .select("*")
        .order("vencimento", { ascending: true, nullsFirst: false })
        .order("id", { ascending: true })
        .range(inicio, fim));
      if (resultado.errorCode) throw new Error(`Leitura de contas incompleta: ${resultado.errorCode}`);
      return resultado.rows;
    },
  });

  const { data: eventosPagamentoCaixa } = useQuery({
    queryKey: ["fin-eventos-pagamento-caixa", faixaFluxo.ini, faixaFluxo.fim],
    enabled: !!autorizado,
    queryFn: async () => {
      const resultado = await lerPaginado<any>((inicio, fim) => supabase
        .from("conta_pagamento_eventos")
        .select("id, conta_id, tipo, valor_centavos, created_at, actor")
        .gte("created_at", faixaFluxo.ini)
        .lt("created_at", faixaFluxo.fim)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(inicio, fim));
      return { available: !resultado.errorCode, errorCode: resultado.errorCode, rows: resultado.rows };
    },
  });

  const { data: eventosPedidoCaixa } = useQuery({
    queryKey: ["fin-eventos-pedido-caixa", faixaFluxo.ini, faixaFluxo.fim],
    enabled: !!autorizado,
    queryFn: async () => {
      const resultado = await lerPaginado<any>((inicio, fim) => supabase
        .from("pedido_pagamento_eventos")
        .select(
          "id, actor, pedido_id, tipo, valor_centavos, forma_pagamento, forma_pagamento_efetiva, valor_entregue_centavos, troco_centavos, caixa_sessao_id, pagamento_id, motivo, pedidos(numero), created_at",
        )
        .gte("created_at", faixaFluxo.ini)
        .lt("created_at", faixaFluxo.fim)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(inicio, fim));
      return { available: !resultado.errorCode, errorCode: resultado.errorCode, rows: resultado.rows };
    },
  });

  const { data: pedidosRecebidosCaixa } = useQuery({
    queryKey: ["fin-pedidos-recebidos-caixa", faixaFluxo.ini, faixaFluxo.fim],
    enabled: !!autorizado,
    queryFn: async () => {
      const resultado = await lerPaginado<any>((inicio, fim) => supabase
        .from("pedidos")
        .select("id, total, forma_pagamento, pagamento_status, status, pagamento_em")
        .eq("pagamento_status", "pago")
        .neq("status", "cancelado")
        .gte("pagamento_em", faixaFluxo.ini)
        .lt("pagamento_em", faixaFluxo.fim)
        .order("pagamento_em", { ascending: true })
        .order("id", { ascending: true })
        .range(inicio, fim));
      return { available: !resultado.errorCode, errorCode: resultado.errorCode, rows: resultado.rows };
    },
  });

  const { data: pedidosSemDataCaixa } = useQuery({
    queryKey: ["fin-pedidos-pagos-sem-data", faixaFluxo.ini, faixaFluxo.fim],
    enabled: !!autorizado,
    queryFn: async () => {
      const resultado = await lerPaginado<any>((inicio, fim) => supabase
        .from("pedidos")
        .select("id")
        .eq("pagamento_status", "pago")
        .is("pagamento_em", null)
        .range(inicio, fim));
      return {
        available: !resultado.errorCode,
        errorCode: resultado.errorCode,
        rows: resultado.rows,
        count: resultado.rows.length,
      };
    },
  });

  const { data: caixaAberto, isError: erroCaixaAberto, isPending: carregandoCaixaAberto } = useQuery({
    queryKey: ["fin-caixa-aberto"],
    enabled: !!autorizado,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("caixa_sessoes")
          .select("*")
          .eq("status", "aberta")
          .order("aberta_em", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        return (data ?? null) as any;
      } catch {
        return null;
      }
    },
  });

  const { data: responsavelCaixaNome } = useQuery({
    queryKey: ["fin-caixa-responsavel", caixaAberto?.responsavel],
    enabled: !!caixaAberto?.responsavel,
    queryFn: async ({ signal }) => {
      try {
        const { data } = await supabase
          .from("profiles")
          .select("nome")
          .eq("id", caixaAberto!.responsavel!)
          .maybeSingle()
          .abortSignal(signal);
        return data?.nome ?? null;
      } catch {
        return null;
      }
    },
  });

  const idsResponsaveisExtrato = useMemo(() => {
    const eventos = [
      ...(eventosPagamentoCaixa?.rows ?? []),
      ...(eventosPedidoCaixa?.rows ?? []),
    ];
    return [...new Set(eventos.map((evento: any) => String(evento.actor ?? "")).filter(Boolean))].sort();
  }, [eventosPagamentoCaixa?.rows, eventosPedidoCaixa?.rows]);

  const { data: nomesResponsaveisExtrato } = useQuery({
    queryKey: ["fin-nomes-responsaveis-extrato", idsResponsaveisExtrato.join(",")],
    enabled: !!autorizado && idsResponsaveisExtrato.length > 0,
    queryFn: async ({ signal }) => {
      try {
        const { data } = await supabase
          .from("profiles")
          .select("id, nome")
          .in("id", idsResponsaveisExtrato)
          .abortSignal(signal);
        return new Map((data ?? []).map((p: any) => [String(p.id), String(p.nome ?? "")]));
      } catch {
        return new Map<string, string>();
      }
    },
  });

  const { data: caixas } = useQuery({
    queryKey: ["fin-caixas"],
    enabled: !!autorizado,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("caixa_sessoes")
          .select("*")
          .eq("status", "fechada")
          .order("fechada_em", { ascending: false })
          .limit(30);
        if (error) throw error;
        return (data ?? []) as any[];
      } catch {
        return [];
      }
    },
  });

  const { data: bancos, isError: erroBancos } = useQuery({
    queryKey: ["fin-bancos"],
    enabled: !!autorizado,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("contas_bancarias")
          .select("*")
          .order("nome")
          .limit(100);
        if (error) throw error;
        return (data ?? []) as any[];
      } catch {
        return [];
      }
    },
  });

  const [previa, setPrevia] = useState<LancamentoExtrato[] | null>(null);
  const [nomeArq, setNomeArq] = useState("");
  const [conteudoArq, setConteudoArq] = useState("");
  const [gravandoExtrato, setGravandoExtrato] = useState(false);

  const { data: extratos, isError: erroExtratos } = useQuery({
    queryKey: ["fin-extratos"],
    enabled: !!autorizado,
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from("extratos")
          .select("*")
          .eq("status", "pendente")
          .order("data", { ascending: false })
          .limit(200);
        if (error) throw error;
        return (data ?? []) as any[];
      } catch {
        return [];
      }
    },
  });

  const pedidosDisponiveis = !erroPedidos && pedidos !== undefined;
  const contasDisponiveis = !erroContas && contas !== undefined;
  const extratosDisponiveis = !erroExtratos && extratos !== undefined;
  const bancosDisponiveis = !erroBancos && bancos !== undefined;
  const valorPedidos = (valor: number) => pedidosDisponiveis ? brl(valor) : "—";
  const valorContas = (valor: number) => contasDisponiveis ? brl(valor) : "—";
  // Linhas da DRE que só são confiáveis com receita E custos lidos.
  const valorDre = (valor: number) => pedidosDisponiveis && contasDisponiveis ? brl(valor) : "—";

  async function lerArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const arq = e.target.files?.[0];
    if (!arq) return;
    const texto = await arq.text();
    const parsed = /\.ofx$/i.test(arq.name) ? parseOFX(texto) : parseCSVExtrato(texto);
    if (parsed.length === 0) {
      toast.error("Nenhum lançamento válido (OFX ou CSV data;descricao;valor).");
      return;
    }
    setPrevia(parsed);
    setNomeArq(arq.name);
    setConteudoArq(texto);
    e.target.value = "";
  }

  function baixarModeloCSV() {
    const blob = new Blob(["data;descricao;valor\n10/10/2026;PIX recebido;46,00\n"], {
      type: "text/csv",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "modelo-extrato.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function gravarExtrato() {
    if (!previa?.length || gravandoExtrato) return;
    setGravandoExtrato(true);
    try {
      // Arquivos antigos da F1-A guardam apenas hash dos lançamentos parseados.
      // Ele serve para detectar legado ambíguo, nunca para descartar linhas.
      const assinaturaLegada = await assinaturaArquivoExtrato(previa);
      const assinatura = await assinaturaArquivoExtrato(previa, conteudoArq);
      const arquivoId = identificarArquivoExtrato(nomeArq, assinatura);
      const linhasDoArquivo: { linha: number }[] = [];
      for (let inicio = 0; ; inicio += 500) {
        const { data, error } = await supabase
          .from("extratos")
          .select("linha")
          .like("arquivo", `${prefixoIdentidadeArquivoExtrato(assinatura)}%`)
          .order("linha", { ascending: true })
          .range(inicio, inicio + 499);
        if (error) throw error;
        const pagina = data ?? [];
        linhasDoArquivo.push(...pagina);
        if (pagina.length < 500) break;
      }

      const { data: linhasAssinaturaLegada, error: erroAssinaturaLegada } = await supabase
        .from("extratos")
        .select("arquivo")
        .like("arquivo", `${prefixoIdentidadeArquivoExtrato(assinaturaLegada)}%`)
        .limit(1);
      if (erroAssinaturaLegada) throw erroAssinaturaLegada;

      // Compatibilidade: registros sem hash bruto não provam identidade do
      // arquivo; até uma coincidência completa exige revisão do operador.
      const linhasLegadas: LinhaExtratoExistente[] = [];
      for (let inicio = 0; ; inicio += 500) {
        const { data, error } = await supabase
          .from("extratos")
          .select("linha,referencia,data,descricao,valor")
          .eq("arquivo", nomeArq)
          .order("linha", { ascending: true })
          .range(inicio, inicio + 499);
        if (error) throw error;
        const pagina = (data ?? []) as LinhaExtratoExistente[];
        linhasLegadas.push(...pagina);
        if (pagina.length < 500) break;
      }
      const mesmoLegado = correspondeArquivoLegado(linhasLegadas, previa);
      if (linhasLegadas.length > 0 || linhasAssinaturaLegada?.length) {
        const continuar = window.confirm(
          `Há lançamentos antigos que podem corresponder a este arquivo “${nomeArq}”, mas os registros históricos não guardam o conteúdo original nem uma identidade bancária validada. ${mesmoLegado ? "Os lançamentos parseados parecem iguais, mas podem vir de outra conta." : "Os lançamentos não permitem confirmar se é uma repetição."} Confirme para importar sem descartar linhas; cancele para revisar o arquivo manualmente.`,
        );
        if (!continuar) return;
      }

      const referenciasEstaveis = [...new Set(
        previa.map((l) => l.idTransacao?.trim()).filter((id): id is string => !!id),
      )];
      let referenciasExistentes: { referencia: string; arquivo: string }[] = [];
      for (let inicio = 0; inicio < referenciasEstaveis.length; inicio += 200) {
        const loteReferencias = referenciasEstaveis.slice(inicio, inicio + 200);
        const { data, error } = await supabase
          .from("extratos")
          .select("referencia,arquivo")
          .in("referencia", loteReferencias);
        if (error) throw error;
        referenciasExistentes.push(...(data ?? []).map((r: any) => ({
          referencia: String(r.referencia ?? ""),
          arquivo: String(r.arquivo ?? ""),
        })));
      }

      const linhasParaPular = (linhasDoArquivo ?? []).map((r: any) => Number(r.linha));
      const colisoesFITID = analisarColisoesFITID(
        previa,
        referenciasExistentes,
        prefixoIdentidadeArquivoExtrato(assinatura),
      );
      const linhasJaImportadas = new Set(linhasParaPular);
      const arquivoJaImportado = previa.every((_, indice) => linhasJaImportadas.has(indice + 1));
      if (!arquivoJaImportado && (colisoesFITID.duplicadosNoArquivo > 0 || colisoesFITID.encontradosEmOutrosArquivos > 0)) {
        const continuar = window.confirm(
          `Foram encontrados ${colisoesFITID.duplicadosNoArquivo} FITID(s) repetido(s) neste arquivo e ${colisoesFITID.encontradosEmOutrosArquivos} já presentes em outros arquivos. Como a conta bancária de origem não está comprovada, FITID igual pode representar transações distintas. Nenhum lançamento será descartado por esse motivo. Revise e confirme para importar.`,
        );
        if (!continuar) return;
      }

      const resultado = await importarLancamentosExtrato({
        lancamentos: previa,
        linhasExistentes: linhasParaPular,
        inserir: async (l, linha) => {
          const { error } = await supabase.from("extratos").insert({
            arquivo: arquivoId,
            linha,
            data: l.data,
            descricao: l.descricao,
            valor: l.valor,
            referencia: l.referencia,
            created_by: user!.id,
          });
          if (error) throw error;
        },
      });

      queryClient.invalidateQueries({ queryKey: ["fin-extratos"] });
      if (resultado.falhas > 0) {
        toast.error(
          `${resultado.importados} lançamento(s) importado(s), ${resultado.ignorados} ignorado(s) e ${resultado.falhas} com falha. A prévia foi mantida; repita para tentar somente os pendentes.`,
        );
        return;
      }
      if (resultado.importados === 0) {
        toast.info(`${resultado.ignorados} lançamento(s) já constavam no sistema.`);
      } else {
        toast.success(
          `${resultado.importados} lançamento(s) importado(s)${resultado.ignorados > 0 ? `, ${resultado.ignorados} duplicado(s) ignorado(s)` : ""}.`,
        );
      }
      setPrevia(null);
      setNomeArq("");
      setConteudoArq("");
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível verificar o extrato.");
    } finally {
      setGravandoExtrato(false);
    }
  }

  async function conciliar(ex: any, cand: { tipo: string; id: string }) {
    const { data, error } = await supabase.rpc("conciliar_extrato_atomico", {
      p_extrato_id: ex.id,
      p_vinculo_tipo: cand.tipo,
      p_vinculo_id: cand.id,
    });
    if (error) {
      toast.error(rpcAtomicaAusente(error)
        ? avisoRpcFinanceira
        : "Não foi possível confirmar a conciliação. Atualize o extrato antes de repetir.");
      return;
    }
    const resultado = data as { status?: string } | null;
    if (resultado?.status !== "conciliado" && resultado?.status !== "repetido") {
      const motivos: Record<string, string> = {
        nao_autorizado: "Seu perfil não pode conciliar lançamentos.",
        conta_inexistente: "A conta selecionada não existe.",
        pedido_inexistente: "O pedido selecionado não existe.",
        pedido_nao_conciliavel: "O valor do extrato não corresponde ao saldo integral do pedido.",
        pedido_ja_pago: "O pedido já consta como pago.",
        valor_superior_ao_saldo: "O extrato excede o saldo restante da conta.",
        chave_idempotencia_conflitante: "Este extrato já foi aplicado em outra operação.",
        extrato_indisponivel: "Este lançamento já foi conciliado ou ignorado.",
        sinal_incompativel: "O sinal do extrato não corresponde a pagar/receber.",
        revisao_necessaria: "A conta possui um saldo histórico inconsistente e precisa de revisão.",
      };
      toast.error(motivos[resultado?.status ?? ""] ?? "O lançamento não pôde ser conciliado.");
      queryClient.invalidateQueries({ queryKey: ["fin-extratos"] });
      return;
    }
    toast.success(resultado.status === "repetido" ? "Este lançamento já estava conciliado." : "Conciliado.");
    queryClient.invalidateQueries({ queryKey: ["fin-extratos"] });
    queryClient.invalidateQueries({ queryKey: ["fin-contas"] });
    queryClient.invalidateQueries({ queryKey: ["fin-pedidos", mes] });
    invalidarFluxoFinanceiro();
  }

  async function ignorarExtrato(id: string) {
    // Proteção contra concorrência: "ignorar" só pode agir sobre lançamento
    // ainda pendente. Sem o filtro .eq("status","pendente") + verificação de
    // linhas, um operador mais lento sobrescrevia um extrato já conciliado
    // (via conciliar) ou já ignorado por outra pessoa. Ambos os estados
    // possíveis virariam "ignorado" sem trilha de quem os alterou.
    const { data: claim, error } = await supabase
      .from("extratos")
      .update({ status: "ignorado" })
      .eq("id", id)
      .eq("status", "pendente")
      .select("id");
    if (error) {
      toast.error("Falha ao ignorar o lançamento.");
      return;
    }
    if (!claim || claim.length === 0) {
      toast.error("Este lançamento já foi conciliado ou ignorado por outra pessoa.");
      queryClient.invalidateQueries({ queryKey: ["fin-extratos"] });
      return;
    }
    toast.success("Lançamento ignorado.");
    queryClient.invalidateQueries({ queryKey: ["fin-extratos"] });
  }


  const hoje = hojeSP();
  const contasComStatus = (contas ?? []).map((c: any) => ({ ...c, efetivo: statusConta(c, hoje) }));
  // Indicadores de negócio (faturamento, contas a receber, DRE e conciliação)
  // ignoram pedidos marcados como teste. O extrato e o fechamento de caixa
  // continuam usando a fonte íntegra, para preservar a auditoria.
  const pedidosNegocio = idsTeste ? semRegistrosTeste(pedidos ?? [], (p: any) => p.id, idsTeste) : [];
  const contasComStatusNegocio = contasComStatus.filter(
    (c: any) => idsTeste !== undefined && !pedidoDeTeste(c.pedido_id, idsTeste),
  );
  const contasNegocio = (contas ?? []).filter(
    (c: any) => idsTeste !== undefined && !pedidoDeTeste(c.pedido_id, idsTeste),
  );
  const contasTeste = new Set(
    (contas ?? [])
      .filter((c: any) => idsTeste !== undefined && pedidoDeTeste(c.pedido_id, idsTeste))
      .map((c: any) => c.id),
  );
  const eventosContaNegocio = (eventosPagamentoCaixa?.rows ?? []).filter(
    (evento: any) => !contasTeste.has(evento.conta_id),
  );
  const eventosPedidoNegocio = (eventosPedidoCaixa?.rows ?? []).filter(
    (e: any) => idsTeste !== undefined && !pedidoDeTeste(e.pedido_id, idsTeste),
  );
  const pedidosRecebidosNegocio = (pedidosRecebidosCaixa?.rows ?? []).filter(
    (p: any) => idsTeste !== undefined && !pedidoDeTeste(p.id, idsTeste),
  );
  const pedidosSemDataNegocio = idsTeste ? semRegistrosTeste(
    pedidosSemDataCaixa?.rows ?? [],
    (pedido: any) => pedido.id,
    idsTeste,
  ).length : 0;
  const argumentosFluxo = {
    competencias: competenciasFluxo,
    eventos: eventosPagamentoCaixa?.rows ?? [],
    eventosPedidos: eventosPedidoCaixa?.rows ?? [],
    contas: contas ?? [],
    pedidosPagos: pedidosRecebidosCaixa?.rows ?? [],
    pedidosPagosSemData: pedidosSemDataCaixa?.count ?? 0,
  };
  const argumentosFluxoNegocio = {
    ...argumentosFluxo,
    eventos: eventosContaNegocio,
    eventosPedidos: eventosPedidoNegocio,
    contas: contasNegocio,
    pedidosPagos: pedidosRecebidosNegocio,
    pedidosPagosSemData: pedidosSemDataNegocio,
  };
  const fluxoCaixaCalculado = montarFluxoCaixaMensal(argumentosFluxoNegocio);
  const fluxoMes = fluxoCaixaCalculado.find((item) => item.competencia === mes);
  const ledgerDisponivel = eventosPagamentoCaixa?.available === true && eventosPedidoCaixa?.available === true;
  // Sem fallback legado: se o ledger não pôde ser lido, o caixa fica
  // indisponível em vez de apurar um saldo parcial ou duplicado.
  const fluxoDisponivel = ledgerDisponivel &&
    pedidosRecebidosCaixa?.available === true && pedidosSemDataCaixa?.available === true &&
    !erroContas && contas !== undefined;
  const concBase = resumoConciliacao(pedidosNegocio);
  const conc = {
    ...concBase,
    recebido: (fluxoMes?.entradasOperacionaisCentavos ?? 0) / 100,
    qtdRecebido: fluxoMes?.pagamentos ?? 0,
    porMeio: Object.fromEntries(Object.entries(fluxoMes?.porMeioCentavos ?? {})
      .map(([meio, centavos]) => [meio, centavos / 100])),
  };
  const aPagar = totalContas(
    contasComStatusNegocio.filter((c: any) => c.tipo === "pagar" && c.efetivo !== "paga"),
    "pagar",
  );
  const aReceber = totalContas(
    contasComStatusNegocio.filter((c: any) => c.tipo === "receber" && c.efetivo !== "paga"),
    "receber",
  );
  const vencidas = contasComStatusNegocio.filter((c: any) => c.efetivo === "vencida");
  const vencidasSaldo = totalContas(vencidas.filter((c: any) => c.tipo === "pagar"), "pagar")
    + totalContas(vencidas.filter((c: any) => c.tipo === "receber"), "receber");

  // Caixa da sessão: mesma apuração canônica do Dashboard e do fechamento.
  // O ledger de pedidos (0142/0144) é a fonte dos recebimentos efetivos em
  // dinheiro; somas parciais de `entradasPedidosCentavos` o omitiam.
  const fluxoSessao = montarFluxoCaixaMensal({
    ...argumentosFluxo,
    aPartirDe: caixaAberto?.aberta_em ?? null,
    antesDe: new Date().toISOString(),
    meiosIncluidos: ["dinheiro"],
    caixaSessaoId: caixaAberto?.id ?? null,
  });
  const sessaoDentroDaJanela = !caixaAberto ||
    (Date.parse(String(caixaAberto.aberta_em ?? "")) >= Date.parse(faixaFluxo.ini));
  const pagamentosSemDataConfiavel = fluxoSessao.reduce((soma, item) => soma + item.eventosSemData, 0);
  const eventosContaSemMeioCaixa = fluxoSessao.reduce((soma, item) => soma + item.eventosContaMeioDesconhecido, 0);
  const fechamentoDisponivel = fluxoDisponivel && sessaoDentroDaJanela &&
    pagamentosSemDataConfiavel === 0 && eventosContaSemMeioCaixa === 0;
  const resumoSessao = resumoCaixaSessao(fluxoSessao, Number(caixaAberto?.saldo_inicial ?? 0));
  const entradasCaixa = resumoSessao.entradasCentavos / 100;
  const saidasCaixa = resumoSessao.saidasCentavos / 100;
  const entradasBrutasCaixa = resumoSessao.entradasBrutasCentavos / 100;
  const saidasBrutasCaixa = resumoSessao.saidasBrutasCentavos / 100;
  const trocoCaixa = resumoSessao.trocoCentavos / 100;
  const esperado = caixaAberto && fechamentoDisponivel ? resumoSessao.saldoCentavos / 100 : 0;
  // Vínculo pedido↔movimento: o número do pedido vem do próprio evento
  // (embed `pedidos(numero)`), então o extrato da sessão não depende da
  // competência exibida — sessões que cruzam o mês continuam com número.
  const pedidosExtratoSessao = useMemo(() => {
    const mapa = new Map<string, { id: string; numero?: number | string | null }>();
    for (const p of pedidos ?? []) {
      const id = String((p as any).id ?? "");
      if (id) mapa.set(id, { id, numero: (p as any).numero });
    }
    for (const e of eventosPedidoCaixa?.rows ?? []) {
      const id = String((e as any).pedido_id ?? "");
      const numero = (e as any).pedidos?.numero;
      if (id && numero != null && !mapa.has(id)) mapa.set(id, { id, numero });
    }
    return [...mapa.values()];
  }, [pedidos, eventosPedidoCaixa?.rows]);
  const linhasExtratoSessao = extratoCaixaSessao({
    eventosPedidos: eventosPedidoCaixa?.rows ?? [],
    eventosConta: eventosPagamentoCaixa?.rows ?? [],
    contas: contas ?? [],
    pedidos: pedidosExtratoSessao,
    aPartirDe: caixaAberto?.aberta_em ?? null,
    antesDe: new Date().toISOString(),
    caixaSessaoId: caixaAberto?.id ?? null,
  });
  const linhasExtratoPorId = useMemo(
    () => new Map(linhasExtratoSessao.map((linha) => [linha.id, linha])),
    [linhasExtratoSessao],
  );
  // Estorno sai como linha própria e aponta para o recebimento original;
  // o motivo obrigatório do ledger fica visível para auditoria.
  const rotuloMovimentoLinha = (linha: LinhaExtratoCaixaSessao): string => {
    if (linha.tipo === "recebimento") return "Recebimento em dinheiro";
    if (linha.tipo === "suprimento") return "Suprimento (entrada)";
    if (linha.tipo === "sangria") return "Sangria (saída)";
    const original = linha.estornoDeId ? linhasExtratoPorId.get(linha.estornoDeId) : undefined;
    const vinculo = original
      ? ` do recebimento de ${dataHora(original.horario)}`
      : linha.estornoDeId ? ` do evento ${linha.estornoDeId.slice(0, 8)}` : "";
    return `Estorno (reembolso)${vinculo}${linha.motivo ? ` — ${linha.motivo}` : ""}`;
  };
  // `profiles` é protegido por RLS: quando o nome do responsável não é visível
  // para este perfil, exibimos o identificador curto. Nunca burlar a permissão.
  const responsavelCaixaRotulo = !caixaAberto?.responsavel
    ? "não registrado"
    : responsavelCaixaNome
      ? responsavelCaixaNome
      : caixaAberto.responsavel === user?.id
        ? (String((user?.user_metadata as Record<string, unknown> | undefined)?.["nome"] ?? "") ||
           String((user?.user_metadata as Record<string, unknown> | undefined)?.["name"] ?? "") ||
           user?.email || String(caixaAberto.responsavel).slice(0, 8))
        : `identificador ${String(caixaAberto.responsavel).slice(0, 8)} (Nome não disponível para este perfil)`;

  const rotuloResponsavelLinha = (id: string | null) => {
    if (!id) return "não registrado";
    const nome = nomesResponsaveisExtrato?.get(id);
    if (nome) return nome;
    if (id === caixaAberto?.responsavel) return responsavelCaixaRotulo;
    if (id === user?.id) {
      return String((user?.user_metadata as Record<string, unknown> | undefined)?.["nome"] ?? "") ||
        user?.email || `identificador ${id.slice(0, 8)}`;
    }
    return `identificador ${id.slice(0, 8)} (Nome não disponível para este perfil)`;
  };

  // DRE do mês centralizada (montarDRE: bruta recomposta, sem dedução dupla).
  // Receita e custos usam a MESMA competência: pedidos pela data do pedido e
  // contas pelo vencimento (fallback pagamento/criação). Sem isso, trocar o
  // mês mudava a receita e mantinha todas as despesas históricas no resultado.
  const contasDre = useMemo(
    () => contasComStatusNegocio.filter((c: any) => competenciaConta(c) === mes),
    [contasComStatusNegocio, mes],
  );
  const contasPagasCompetencia = useMemo(
    () => contasDre.filter((c: any) =>
      c.tipo === "pagar" && c.efetivo !== "cancelada" &&
      (c.efetivo === "paga" || Number(c.valor_pago ?? 0) > 0)),
    [contasDre],
  );
  const dre = useMemo(
    () =>
      montarDRE(pedidosNegocio, contasPagasCompetencia, {
        // Entra na DRE só o CMV confirmado pelo banco. Apurado parcial ou
        // desconhecido fica fora do resultado (nada de lucro definitivo com
        // custos incompletos) e é apenas sinalizado no painel de apuração.
        cmvConsumo:
          apuradoCmv && apuradoCmv.status === "confirmado" ? apuradoCmv.cmv : null,
      }),
    [pedidosNegocio, contasPagasCompetencia, apuradoCmv],
  );
  // Ponto de equilíbrio: custos fixos classificados (+ sem classificação, que
  // não podem virar zero) ÷ margem de contribuição. As compras de insumos
  // entram uma única vez como custo variável, nunca como CMV real.
  const custosCompetencia = useMemo(
    () => resumoCustosCompetencia(contasPagasCompetencia),
    [contasPagasCompetencia],
  );
  const custoVariavel = dre.custoMercadorias + custosCompetencia.variaveis;
  const custoFixo = custosCompetencia.fixos + custosCompetencia.semClassificacao;
  const resumoPe = calcularPontoEquilibrio({
    custosFixos: custoFixo,
    custosVariaveis: custoVariavel,
    faturamento: dre.liquida,
    disponivel: pedidosDisponiveis && contasDisponiveis,
  });
  const mc = resumoPe.margemPct;
  const pe = resumoPe.faturamentoNecessario;
  const motivoPe = resumoPe.motivo === "ok" ? null
    : resumoPe.motivo === "sem_receita" ? "sem receita no período"
      : resumoPe.motivo === "margem_zero" ? "margem de contribuição zero"
        : resumoPe.motivo === "margem_negativa" ? "margem de contribuição negativa"
          : "dados indisponíveis";
  const pctEquilibrio = resumoPe.percentualAtingido == null
    ? "—"
    : `${(resumoPe.percentualAtingido * 100).toFixed(1)}%`;

  // Fluxo projetado 90 dias: pendentes/vencidas por vencimento.
  const fluxo90 = useMemo(() => {
    const limite = new Date();
    limite.setDate(limite.getDate() + 90);
    const lim = limite.toISOString().slice(0, 10);
    let rec = 0;
    let pag = 0;
    for (const c of contasComStatusNegocio) {
      if (c.efetivo === "paga" || c.efetivo === "cancelada") continue;
      if (!c.vencimento || c.vencimento > lim) continue;
      const falta = (Number(c.valor ?? 0) || 0) - (Number(c.valor_pago ?? 0) || 0);
      if (c.tipo === "receber") rec += falta;
      else pag += falta;
    }
    return { rec, pag, saldo: rec - pag };
  }, [contas]);

  // DRE permanece pela data do pedido; caixa usa data dos eventos/pagamento efetivo.
  const fluxoMensal = fluxoCaixaCalculado.map((periodo) => ({
    chave: periodo.competencia,
    rotulo: new Date(`${periodo.competencia}-01T12:00:00-03:00`)
      .toLocaleDateString("pt-BR", { month: "short", timeZone: "America/Sao_Paulo" }).replace(".", ""),
    // Fluxo financeiro consolidado: recebimentos efetivos e pagamentos externos.
    // Suprimento/sangria ficam apenas no caixa físico (extrato e saldo da sessão).
    entradas: periodo.entradasOperacionaisCentavos / 100,
    saidas: periodo.saidasOperacionaisCentavos / 100,
  }));

  const saldoContadoVisual = caixaAberto && contagemVisual && contagemVisual.id === caixaAberto.id ? contagemVisual.valor : "";
  const diferencaVisual = fechamentoDisponivel && saldoContadoVisual !== ""
    ? diferencaCaixa(Number(saldoContadoVisual), esperado) : null;
  const movimentosInternosCaixa = linhasExtratoSessao.filter((linha) => linha.tipo === "suprimento" || linha.tipo === "sangria");
  const totalSuprimentosCaixa = movimentosInternosCaixa
    .filter((linha) => linha.tipo === "suprimento" && linha.sinal > 0)
    .reduce((soma, linha) => soma + linha.valorCentavos, 0);
  const totalSangriasCaixa = movimentosInternosCaixa
    .filter((linha) => linha.tipo === "sangria" && linha.sinal < 0)
    .reduce((soma, linha) => soma + linha.valorCentavos, 0);
  const linhasCaixaVisiveis = visaoCaixa === "Suprimentos e sangrias" ? movimentosInternosCaixa : linhasExtratoSessao;

  async function abrirCaixa(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const { error } = await supabase.from("caixa_sessoes").insert({
      saldo_inicial: Number(f.get("saldo_inicial") ?? 0),
      responsavel: user!.id,
      observacao: String(f.get("observacao") ?? ""),
    });
    if (error) {
      // caixa_sessao_aberta_unica (0072) garante uma única sessão aberta no banco.
      toast.error(error.code === "23505"
        ? "Já existe uma sessão de caixa aberta. Feche a atual antes de abrir outra."
        : "Não foi possível abrir. Rode a migration 0072 no Supabase.");
      return;
    }
    toast.success("Caixa aberto.");
    queryClient.invalidateQueries({ queryKey: ["fin-caixa-aberto"] });
    invalidarFluxoFinanceiro();
  }

  async function fecharCaixa(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!caixaAberto) return;
    if (!fechamentoDisponivel) {
      toast.error(pagamentosSemDataConfiavel > 0
        ? "Fechamento bloqueado: há pagamentos históricos sem data confiável. Revise os eventos e a sessão antes de fechar."
        : eventosContaSemMeioCaixa > 0
          ? "Fechamento bloqueado: o meio efetivo de uma ou mais baixas de contas não está registrado. Revise o caixa antes de fechar."
          : "Fechamento bloqueado: recebimentos ou eventos financeiros não puderam ser lidos. Atualize os dados antes de fechar.");
      return;
    }
    const f = new FormData(e.currentTarget);
    const informado = Number(f.get("saldo_informado") ?? 0);
    const dif = diferencaCaixa(informado, esperado);
    // F1-03: diferença de caixa exige justificativa auditável. A coluna
    // `observacao` já existe na sessão (0072); a nota de abertura é preservada
    // e a justificativa é anexada com data, sem sobrescrever o histórico.
    const justificativa = String(f.get("justificativa") ?? "").trim();
    if (dif !== 0 && !justificativa) {
      toast.error("Informe a justificativa da falta ou sobra antes de fechar.");
      return;
    }
    const notaFechamento =
      dif !== 0
        ? [
            String(caixaAberto.observacao ?? "").trim(),
            `[Fechamento ${new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}] ${
              dif < 0 ? "Falta" : "Sobra"
            } de ${brl(Math.abs(dif))}: ${justificativa}`,
          ]
            .filter(Boolean)
            .join("\n")
        : null;
    // Claim atômico: só fecha quem pegou a linha ainda aberta. Sem o
    // .select("id") + verificação, um fechamento concorrente (outro turno)
    // atualizava zero linhas e ainda assim exibia sucesso.
    const { data: claim, error } = await supabase
      .from("caixa_sessoes")
      .update({
        status: "fechada",
        fechada_em: new Date().toISOString(),
        saldo_informado: informado,
        diferenca: dif,
        ...(notaFechamento ? { observacao: notaFechamento } : {}),
      })
      .eq("id", caixaAberto.id)
      .eq("status", "aberta")
      .select("id");
    if (error) {
      toast.error("Não foi possível fechar (sessão já fechada por outro turno?).");
      return;
    }
    if (!claim || claim.length === 0) {
      toast.error("Não foi possível fechar: a sessão já foi fechada por outro turno.");
      queryClient.invalidateQueries({ queryKey: ["fin-caixa-aberto"] });
      queryClient.invalidateQueries({ queryKey: ["fin-caixas"] });
      invalidarFluxoFinanceiro();
      return;
    }
    toast.success(dif === 0 ? "Caixa fechado exato." : `Fechado com diferença de ${brl(dif)}.`);
    queryClient.invalidateQueries({ queryKey: ["fin-caixa-aberto"] });
    queryClient.invalidateQueries({ queryKey: ["fin-caixas"] });
    invalidarFluxoFinanceiro();
  }

  async function salvarConta(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const { error } = await supabase.from("contas").insert({
      tipo: String(f.get("tipo") ?? "pagar"),
      descricao: String(f.get("descricao") ?? ""),
      categoria: String(f.get("categoria") ?? ""),
      centro_custo: String(f.get("centro_custo") ?? ""),
      conta_bancaria_id: String(f.get("conta_bancaria_id") ?? "") || null,
      anexo_url: String(f.get("anexo_url") ?? ""),
      fornecedor: String(f.get("fornecedor") ?? ""),
      valor: Number(f.get("valor") ?? 0),
      meio: String(f.get("meio") ?? "dinheiro"),
      vencimento: String(f.get("vencimento") ?? "") || null,
      parcela_atual: Number(f.get("parcela_atual") ?? 1),
      parcela_total: Number(f.get("parcela_total") ?? 1),
      recorrente: String(f.get("recorrente") ?? "") === "on",
      created_by: user!.id,
    });
    if (error) {
      toast.error("Não foi possível salvar. Rode a migration 0072 no Supabase.");
      return;
    }
    toast.success("Conta registrada.");
    (e.target as HTMLFormElement).reset();
    queryClient.invalidateQueries({ queryKey: ["fin-contas"] });
    invalidarFluxoFinanceiro();
  }

  async function mudarConta(c: any, status: string) {
    const identidade = `estado:${c.id}:${status}`;
    let error: unknown = null;
    let resultado: any = null;
    try {
      if (status === "paga") {
        const resposta = await supabase.rpc("registrar_pagamento_conta", {
          p_conta_id: c.id,
          p_valor_centavos: null,
          p_chave_idempotencia: chaveOperacao(identidade),
        });
        error = resposta.error;
        resultado = resposta.data;
      } else if (status === "cancelada") {
        const resposta = await supabase.rpc("cancelar_conta_financeira", { p_conta_id: c.id });
        error = resposta.error;
        resultado = resposta.data;
      } else {
        toast.error("Estado não suportado.");
        return;
      }
    } catch (e) {
      error = e;
    }
    if (error) {
      toast.error(rpcAtomicaAusente(error)
        ? avisoRpcFinanceira
        : "Não foi possível confirmar a atualização; consulte a conta antes de repetir.");
      return;
    }
    chavesOperacao.current.delete(identidade);
    if (resultado?.status !== "registrado" && resultado?.status !== "cancelada" && resultado?.status !== "repetido") {
      toast.error("A conta não foi alterada. Confira o saldo e o histórico antes de tentar novamente.");
      return;
    }
    toast.success(status === "paga" ? "Conta quitada." : `Conta ${status}.`);
    queryClient.invalidateQueries({ queryKey: ["fin-contas"] });
    invalidarFluxoFinanceiro();
  }

  /** Baixa parcial: acumula valor_pago; quita ao atingir o valor. */
  async function darBaixa(e: React.FormEvent<HTMLFormElement>, c: any) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const valorCentavos = reaisParaCentavos(String(f.get("baixa") ?? ""));
    if (valorCentavos == null || valorCentavos <= 0) {
      toast.error("Informe um valor maior que zero.");
      return;
    }
    const identidade = `baixa:${c.id}:${valorCentavos}`;
    let error: unknown = null;
    let resultado: any = null;
    try {
      const resposta = await supabase.rpc("registrar_pagamento_conta", {
        p_conta_id: c.id,
        p_valor_centavos: valorCentavos,
        p_chave_idempotencia: chaveOperacao(identidade),
      });
      error = resposta.error;
      resultado = resposta.data;
    } catch (e) {
      error = e;
    }
    if (error) {
      toast.error(rpcAtomicaAusente(error)
        ? avisoRpcFinanceira
        : "Falha ao confirmar a baixa; consulte a conta antes de repetir o valor.");
      return;
    }
    chavesOperacao.current.delete(identidade);
    if (resultado?.status !== "registrado" && resultado?.status !== "repetido") {
      const saldo = Number(resultado?.saldo_centavos);
      toast.error(resultado?.status === "valor_superior_ao_saldo" && Number.isFinite(saldo)
        ? `O pagamento excede o saldo restante de ${brl(saldo / 100)}.`
        : "A baixa não foi registrada. Confira o saldo da conta.");
      return;
    }
    const saldo = Number(resultado?.saldo_centavos);
    toast.success(Number.isFinite(saldo) && saldo === 0
      ? "Conta quitada."
      : `Baixa de ${brl(valorCentavos / 100)} registrada (falta ${brl((Number.isFinite(saldo) ? saldo : 0) / 100)}).`);
    (e.target as HTMLFormElement).reset();
    queryClient.invalidateQueries({ queryKey: ["fin-contas"] });
    invalidarFluxoFinanceiro();
  }

  /** Sangria/suprimento: movimento de caixa via conta em dinheiro paga na hora. */
  /** Confirmação explícita antes de qualquer entrada ou saída de caixa. */
  function confirmarMovimentoCaixa(kind: "sangria" | "suprimento", valor: number) {
    if (!Number.isFinite(valor) || valor <= 0) {
      toast.error("Informe um valor maior que zero.");
      return false;
    }
    const mensagem = kind === "sangria"
      ? `Confirmar sangria de ${brl(valor)}? O valor será retirado do caixa.`
      : `Confirmar suprimento de ${brl(valor)}? O valor será adicionado ao caixa.`;
    return window.confirm(mensagem);
  }

  async function movimentoCaixa(kind: "sangria" | "suprimento", valor: number) {
    const valorCentavos = reaisParaCentavos(valor);
    if (valorCentavos == null || valorCentavos <= 0) {
      toast.error("Informe um valor maior que zero.");
      return;
    }
    const identidade = `movimento:${kind}:${valorCentavos}`;
    let error: unknown = null;
    let resultado: any = null;
    try {
      const resposta = await supabase.rpc("registrar_movimento_caixa", {
        p_tipo: kind,
        p_valor_centavos: valorCentavos,
        p_chave_idempotencia: chaveOperacao(identidade),
      });
      error = resposta.error;
      resultado = resposta.data;
    } catch (e) {
      error = e;
    }
    if (error) {
      toast.error(rpcAtomicaAusente(error)
        ? avisoRpcFinanceira
        : "Falha ao confirmar o movimento; consulte o caixa antes de repetir.");
      return;
    }
    chavesOperacao.current.delete(identidade);
    if (resultado?.status !== "registrado" && resultado?.status !== "repetido") {
      const status = typeof resultado?.status === "string" ? resultado.status : "desconhecido";
      const mensagens: Record<string, string> = {
        nao_autorizado:
          "Movimento não registrado: permissão financeira insuficiente. Verifique a capacidade executar_financeiro da conta.",
        dados_invalidos: "Movimento não registrado: tipo, valor ou chave inválidos.",
        chave_idempotencia_conflitante:
          "Movimento não registrado: esta chave já foi usada com outro tipo ou valor.",
      };
      toast.error(mensagens[status] ?? `O movimento não foi registrado (${status}).`);
      return;
    }
    toast.success(`${kind === "sangria" ? "Sangria" : "Suprimento"} de ${brl(valor)} registrado.`);
    queryClient.invalidateQueries({ queryKey: ["fin-contas"] });
    invalidarFluxoFinanceiro();
  }

  async function salvarBanco(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const nome = String(f.get("nome") ?? "").trim();
    if (nome.length < 2) {
      toast.error("Informe o nome.");
      return;
    }
    const { error } = await supabase.from("contas_bancarias").insert({
      nome,
      tipo: String(f.get("tipo") ?? "banco"),
      saldo_inicial: Number(f.get("saldo_inicial") ?? 0) || 0,
    });
    if (error) {
      toast.error("Falha ao salvar. Rode a migration 0078.");
      return;
    }
    toast.success("Conta cadastrada.");
    (e.target as HTMLFormElement).reset();
    queryClient.invalidateQueries({ queryKey: ["fin-bancos"] });
  }

  function exportar(tipo: string) {
    if (tipo === "conciliacao") {
      downloadCSV(`conciliacao-${mes}.csv`, [
        { metrica: "recebido", valor: conc.recebido, qtd: conc.qtdRecebido },
        { metrica: "pendente", valor: conc.pendente, qtd: conc.qtdPendente },
        { metrica: "cancelado", valor: conc.cancelado, qtd: 0 },
        ...Object.entries(conc.porMeio).map(([meio, valor]) => ({
          metrica: `recebido_${meio}`,
          valor,
          qtd: 0,
        })),
      ]);
    } else {
      downloadCSV(
        `contas-${hoje}.csv`,
        contasComStatus.map((c: any) => ({
          tipo: c.tipo,
          descricao: c.descricao,
          categoria: c.categoria,
          fornecedor: c.fornecedor,
          valor: c.valor,
          meio: c.meio,
          vencimento: c.vencimento,
          status: c.efetivo,
          parcela: `${c.parcela_atual}/${c.parcela_total}`,
        })),
      );
    }
  }

  if (erroAcesso)
    return <div className="space-y-3 p-6">
      <p role="alert" className="text-destructive">Não foi possível verificar o acesso ao Financeiro.</p>
      <Button disabled={verificandoPermissao} onClick={() => void refetchPermissao()}>Tentar novamente</Button>
    </div>;
  if (loading || !user || !roles)
    return <p role="status" className="p-6 text-muted-foreground">Verificando acesso ao Financeiro…</p>;
  if (!autorizado)
    return <p className="p-6 text-muted-foreground">Acesso restrito à Administração e ao Financeiro.</p>;

  const custos = { fixos: [], variaveis: [], semClassificacao: [] } as Record<
    "fixos" | "variaveis" | "semClassificacao", { id: string; descricao: string; valor: number }[]
  >;
  // Custos e despesas dos painéis usam a fonte de negócio (sem pedidos de teste),
  // a mesma da DRE e dos indicadores.
  for (const conta of contasComStatusNegocio) {
    if (conta.tipo !== "pagar" || conta.efetivo === "cancelada" ||
        conta.categoria === "sangria" || conta.categoria === "suprimento" ||
        competenciaConta(conta) !== mes) continue;
    const categoria = String(conta.categoria ?? "").trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
    // Compras de insumos (0075) são custo variável de produção, não despesa fixa
    // nem "sem classificação".
    const grupo = ["fixo", "fixos", "custo fixo", "custos fixos"].includes(categoria)
      ? "fixos" : ["variavel", "variaveis", "custo variavel", "custos variaveis", "insumos"].includes(categoria)
        ? "variaveis" : "semClassificacao";
    custos[grupo].push({ id: conta.id, descricao: conta.descricao, valor: Number(conta.valor) });
  }
  const despesasPorCategoria = [
    { nome: "Custos fixos", contas: custos.fixos, cor: ERP_COLORS.gold },
    { nome: "Custos variáveis", contas: custos.variaveis, cor: ERP_COLORS.blue },
    { nome: "Sem classificação", contas: custos.semClassificacao, cor: ERP_COLORS.orange },
  ].map(({ nome, contas, cor }) => ({
    nome,
    cor,
    valor: contas.reduce((total, conta) => total + conta.valor, 0),
  }));
  const totalDespesasCategoria = despesasPorCategoria.reduce((total, item) => total + item.valor, 0);

  const pendentes = contasComStatusNegocio.filter((conta) =>
    conta.tipo === "pagar" && conta.efetivo !== "paga" && conta.efetivo !== "cancelada" &&
    typeof conta.vencimento === "string" && conta.vencimento >= hoje,
  ).sort((a, b) => a.vencimento.localeCompare(b.vencimento)).slice(0, 4);

  return (
    <>
      <div className="financeiro-operacional-premium financeiro-a01 fp-app mx-auto max-w-[1600px] space-y-5 px-3 py-4 sm:px-5">
        {idsTeste ? <>
        <div className="fp-resumo-operacional">
          <FinanceiroResumo
            subtitulo="Caixa, contas, conciliação e resultados"
            acoes={
              <label className="fp-period">
                <CalendarDays size={18} aria-hidden />
                <span className="sr-only">Competência</span>
                <Input type="month" value={mes} onChange={(event) => setMes(event.target.value)}
                  className="min-h-11 w-44 text-foreground" />
              </label>
            }
            indicadores={[
              {
                icon: ArrowUpCircle,
                label: "Recebimentos do mês",
                valor: fluxoDisponivel ? brl(conc.recebido) : "—",
                complemento: <small>Caixa · eventos efetivos</small>,
              },
              {
                icon: ArrowDownCircle,
                label: "Contas a pagar",
                valor: valorContas(aPagar),
                complemento: <small>Saldo em aberto (total)</small>,
              },
              {
                icon: Wallet,
                label: "Contas a receber (financeiras)",
                valor: valorContas(aReceber),
                complemento: <small>Saldo em aberto (total)</small>,
              },
              {
                icon: ArrowUpCircle,
                label: "Receita bruta",
                valor: valorPedidos(dre.bruta),
                complemento: <small>Competência · pedidos do mês</small>,
              },
              {
                icon: ArrowDownCircle,
                label: "Despesas contabilizadas",
                valor: contasDisponiveis ? brl(dre.despesas) : "—",
                complemento: <small>Pagas · sem insumos</small>,
              },
              {
                icon: Target,
                label: "Ponto de equilíbrio",
                valor: pedidosDisponiveis && contasDisponiveis && pe != null ? brl(pe) : "—",
                complemento: <small>Estimado · fixos ÷ margem</small>,
              },
            ]}
          />
        </div>
        <div className="fp-main">
          <div className="fp-top-row">
            <div className="min-w-0">
        {/* Linha 2 — gráfico de fluxo de caixa mensal */}
        <ChartCard titulo="Fluxo de Caixa (últimos 6 meses)" altura="h-64">
          {fluxoDisponivel ? <ResponsiveContainer width="100%" height="100%">
            <BarChart data={fluxoMensal} margin={{ left: -8, right: 8, top: 8 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(212,169,74,0.25)" />
              <XAxis
                dataKey="rotulo"
                tick={{ fontSize: 11, fill: "#A09A8E" }}
                axisLine={{ stroke: "#E5E7EB" }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) => {
                  const reais = Number(v);
                  return Math.abs(reais) >= 1000
                    ? `R$ ${(reais / 1000).toFixed(1)}k`
                    : `R$ ${reais.toFixed(0)}`;
                }}
                tick={{ fontSize: 10, fill: "#A09A8E" }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                contentStyle={{
                  background: "#151412",
                  border: "1px solid #D4A94A",
                  borderRadius: 8,
                  fontSize: 12,
                  color: "#F4F1EA",
                }}
                labelStyle={{ color: "#A09A8E" }}
                formatter={(v: number, name: string) => [brl(v), name]}
              />
              <Legend
                formatter={(value) => (
                  <span style={{ color: "#A09A8E", fontSize: 11, textTransform: "uppercase" }}>
                    {value}
                  </span>
                )}
              />
              <Bar
                dataKey="entradas"
                name="Entradas"
                fill={ERP_COLORS.green}
                radius={[4, 4, 0, 0]}
              />
              <Bar dataKey="saidas" name="Saídas" fill={ERP_COLORS.red} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer> : <p className="p-6 text-sm text-muted-foreground">
            {eventosPagamentoCaixa === undefined || eventosPedidoCaixa === undefined ||
            pedidosRecebidosCaixa === undefined || pedidosSemDataCaixa === undefined || contas === undefined
              ? "Carregando eventos financeiros…"
              : "Fluxo não calculado: não foi possível ler os eventos de pagamento e as contas. Nenhum total estimado é exibido."}
          </p>}
        </ChartCard>
        {fluxoDisponivel && (
          <p className="px-1 pb-3 text-[11px] text-[#A09A8E]">
            Fluxo financeiro geral: recebimentos efetivos de clientes e pagamentos externos.
            Sangrias para cofre/contas próprias e suprimentos de recursos internos ficam apenas
            no caixa físico; o troco compõe o líquido sem dupla dedução.
          </p>
        )}

        {fluxoDisponivel && (fluxoMes?.eventosSemData ?? 0) > 0 && (
          <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100">
            {fluxoMes?.eventosSemData} pagamento(s) ou saldo(s) histórico(s) não incluído(s) no fluxo por falta de eventos ou datas confiáveis.
          </p>
        )}
        {fluxoDisponivel && (fluxoMes?.eventosContaMeioDesconhecido ?? 0) > 0 && (
          <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-100">
            {fluxoMes?.eventosContaMeioDesconhecido} baixa(s) de conta sem meio de pagamento registrado; o valor permanece no fluxo total, mas não é atribuído a dinheiro, PIX ou cartão.
          </p>
        )}


            </div>
            <Panel title="Ponto de equilíbrio (resumo)" icon={Target}>
              <dl className="fp-metric-list">
                <div><dt>Mensal</dt><dd>{pedidosDisponiveis && contasDisponiveis && pe != null ? brl(pe) : "—"}</dd></div>
                <div><dt>Faturamento realizado (líquido)</dt><dd>{valorPedidos(dre.liquida)}</dd></div>
                <div><dt>Atingido</dt><dd>{pedidosDisponiveis && contasDisponiveis ? pctEquilibrio : "—"}</dd></div>
                <div><dt>Situação</dt><dd>{resumoPe.acimaDoEquilibrio == null ? "—" : resumoPe.acimaDoEquilibrio ? "Acima do equilíbrio" : "Abaixo do equilíbrio"}</dd></div>
              </dl>
            </Panel>
            <Panel title="Central de riscos e conformidade" icon={Shield} className="fp-risks">
              {contasDisponiveis ? (
                <>
                  <p className={`text-sm ${vencidas.length ? "text-destructive" : "text-muted-foreground"}`}>
                    {vencidas.length ? `${vencidas.length} conta(s) vencida(s) · ${brl(vencidasSaldo)}` : "Nenhuma conta vencida."}
                  </p>
                  <dl className="fp-metric-list">
                    <div><dt>Pagamentos sem data confiável</dt><dd>{fluxoDisponivel ? fluxoMes?.eventosSemData ?? 0 : "—"}</dd></div>
                    <div><dt>Baixas de conta sem meio registrado (não confundir com forma efetiva do pedido)</dt><dd>{fluxoDisponivel ? fluxoMes?.eventosContaMeioDesconhecido ?? 0 : "—"}</dd></div>
                  </dl>
                </>
              ) : <p className="text-sm text-muted-foreground">Contas indisponíveis no momento.</p>}
            </Panel>
          </div>
          <div className="fp-second-row">
            <Panel title="Despesas por categoria" icon={PieChartIcon}>
              <p className="mb-2 text-xs text-muted-foreground">Contas a pagar por vencimento na competência.</p>
              {contasDisponiveis && totalDespesasCategoria > 0 ? (
                <div className="fp-distribution">
                  <div className="fp-donut" aria-hidden="true">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={despesasPorCategoria} dataKey="valor" nameKey="nome" innerRadius="63%" outerRadius="92%" stroke="none">
                          {despesasPorCategoria.map(({ nome, cor }) => <Cell key={nome} fill={cor} />)}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="min-w-0 flex-1 space-y-1 text-sm">
                    {despesasPorCategoria.map(({ nome, valor, cor }) => (
                      <li key={nome} className="flex flex-wrap items-center gap-2">
                        <span className="size-2 shrink-0 rounded-full" style={{ background: cor }} aria-hidden />
                        <span>{nome}</span>
                        <strong className="ml-auto">{brl(valor)}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : <p className="text-sm text-muted-foreground">{contasDisponiveis ? "Nenhuma despesa na competência." : "Despesas indisponíveis."}</p>}
            </Panel>
            <Panel title="Saúde financeira" icon={HeartPulse}>
              <dl className="fp-metric-list">
                <div><dt>Resultado gerencial do mês (caixa p/ insumos)</dt><dd>{pedidosDisponiveis && contasDisponiveis ? brl(dre.resultado) : "—"}</dd></div>
                <div><dt>Contas a pagar (saldo em aberto)</dt><dd>{valorContas(aPagar)}</dd></div>
                <div><dt>Contas a receber (saldo em aberto)</dt><dd>{valorContas(aReceber)}</dd></div>
              </dl>
              <p className="fp-empty">
                O resultado usa a competência das contas (vencimento) e não inclui CMV por consumo
                enquanto as fichas técnicas não fornecerem o custo.
              </p>
            </Panel>
            <Panel title="Próximos compromissos" icon={CalendarDays} className="fp-next">
              {contasDisponiveis && pendentes.length > 0 ? (
                <ul className="space-y-1 text-sm">
                  {pendentes.map((conta) => (
                    <li key={conta.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border py-1">
                      <time dateTime={conta.vencimento} className="text-muted-foreground">{conta.vencimento.slice(8, 10)}/{conta.vencimento.slice(5, 7)}</time>
                      <span className="min-w-0 flex-1 break-words">{conta.descricao}</span>
                      <strong>{brl(totalContas([conta], "pagar"))}</strong>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">{contasDisponiveis ? "Nenhum pagamento com vencimento próximo." : "Compromissos indisponíveis."}</p>}
            </Panel>
          </div>
        </div>
        </> : <EstadoIndicadores erro={filtroIndicadores.isError} tentarNovamente={filtroIndicadores.refetch} />}
        <Tabs value={aba} onValueChange={selecionarAba}>
          <FinanceiroAbas abas={ABAS_OPERACIONAIS} ativa={aba} />
          <TabsContent forceMount hidden={aba !== "lancamentos"} className="fp-painel-op space-y-4" value="lancamentos">
          {idsTeste ? <>
        <section id="conciliacao-financeiro" className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl">Conciliação — {mes}</h2>
            <Button
              size="sm"
              variant="outline"
              className="ml-auto"
              onClick={() => exportar("conciliacao")}
            >
              Exportar CSV
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Recebido usa a data efetiva dos eventos de caixa; pedidos a receber e cancelados permanecem agrupados pela competência de criação. A DRE segue a data do pedido.
          </p>
          <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>Recebido ({conc.qtdRecebido})</span>
              <strong>{fluxoDisponivel ? brl(conc.recebido) : "—"}</strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>A receber ({conc.qtdPendente})</span>
              <strong>{valorPedidos(conc.pendente)}</strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>Cancelados</span>
              <strong>{valorPedidos(conc.cancelado)}</strong>
            </p>
          </div>
          <div className="mt-2 grid gap-2 text-sm sm:grid-cols-4">
            {(["pix", "dinheiro", "credito", "debito"] as const).map((m) => (
              <p key={m} className="flex justify-between rounded-lg border border-border p-2.5">
                <span>Recebido {m}</span>
              <strong>{fluxoDisponivel ? brl(conc.porMeio[m] ?? 0) : "—"}</strong>
              </p>
            ))}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Os meios acima usam a forma efetiva gravada no ledger. Lançamentos anteriores à 0142,
            sem forma efetiva, mantêm a preferência original apenas como fallback; nenhum troco é
            contabilizado como receita.
          </p>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl">Importar extrato (OFX/CSV)</h2>
            <Button size="sm" variant="outline" className="ml-auto" onClick={baixarModeloCSV}>
              Modelo CSV
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            O vínculo é só sugestão (valor ±2 dias) — confirmar é manual. Confirmar pedido pago
            imprime o cupom.
          </p>
          <div className="mt-2">
            <Input
              type="file"
              accept=".ofx,.csv,.txt"
              onChange={lerArquivo}
              aria-label="Arquivo de extrato"
            />
          </div>
          {previa ? (
            <div className="mt-2 rounded-lg border border-border p-2 text-sm">
              <p className="font-semibold">
                {nomeArq}: {previa.length} lançamento(s). Confira e grave.
              </p>
              <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto text-xs text-muted-foreground">
                {previa.slice(0, 20).map((l, i) => (
                  <li key={i}>
                    {l.data} • {l.descricao} • {brl(l.valor)}
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex gap-2">
                <Button size="sm" onClick={gravarExtrato} disabled={gravandoExtrato}>
                  {gravandoExtrato ? "Gravando…" : "Gravar lançamentos"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setPrevia(null)}>
                  Descartar
                </Button>
              </div>
            </div>
          ) : null}
          <ul className="mt-3 space-y-2 text-sm">
            {(extratos ?? []).map((ex: any) => {
              const cands = sugerirVinculo(
                {
                  referencia: ex.referencia,
                  data: ex.data,
                  valor: Number(ex.valor),
                  descricao: ex.descricao,
                },
                (pedidosNegocio ?? []).filter((p: any) => p.pagamento_status !== "pago"),
                (contas ?? []).filter((c: any) => c.status !== "paga" && c.status !== "cancelada"),
              );
              return (
                <li key={ex.id} className="rounded-lg border border-border p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">
                      {ex.data} • {ex.descricao}
                    </span>
                    <b className="ml-auto">{brl(ex.valor)}</b>
                    <Button size="sm" variant="ghost" onClick={() => ignorarExtrato(ex.id)}>
                      Ignorar
                    </Button>
                  </div>
                  {cands.length > 0 ? (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {cands.map((c) => (
                        <Button
                          key={`${c.tipo}-${c.id}`}
                          size="sm"
                          variant="outline"
                          onClick={() => conciliar(ex, c)}
                        >
                          Vincular: {c.rotulo}
                        </Button>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Sem sugestão — conferência manual.
                    </p>
                  )}
                </li>
              );
            })}
            {(extratos ?? []).length === 0 && !previa ? (
              <li className="text-muted-foreground">
                {extratosDisponiveis ? "Nenhum lançamento pendente." : "Não foi possível ler os lançamentos pendentes."}
              </li>
            ) : null}
          </ul>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-display text-xl">Contas e carteiras</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {(bancos ?? []).map((b: any) => (
              <li
                key={b.id}
                className="flex justify-between gap-2 rounded-lg border border-border p-2.5"
              >
                <span>
                  {b.nome} <span className="text-muted-foreground">• {b.tipo}</span>
                </span>
                <span className="text-muted-foreground">inicial {brl(b.saldo_inicial)}</span>
              </li>
            ))}
            {(bancos ?? []).length === 0 ? (
              <li className="text-muted-foreground">
                {bancosDisponiveis ? "Nenhuma conta cadastrada." : "Não foi possível ler as contas cadastradas."}
              </li>
            ) : null}
          </ul>
          <form onSubmit={salvarBanco} className="mt-3 grid gap-2 text-sm sm:grid-cols-4">
            <div className="space-y-1 sm:col-span-2">
              <Label>Nome *</Label>
              <Input name="nome" required maxLength={80} placeholder="Banco, PIX, maquininha…" />
            </div>
            <div className="space-y-1">
              <Label>Tipo</Label>
              <select
                name="tipo"
                className="w-full rounded-md border border-input bg-background px-3 py-2"
                defaultValue="banco"
              >
                <option value="banco">Banco</option>
                <option value="pix">PIX</option>
                <option value="maquininha">Maquininha</option>
                <option value="caixa">Caixa</option>
                <option value="outro">Outro</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Saldo inicial</Label>
              <Input name="saldo_inicial" type="number" min={0} step="0.01" defaultValue={0} />
            </div>
            <div className="sm:col-span-4">
              <Button type="submit" size="sm">
                Cadastrar conta
              </Button>
            </div>
          </form>
        </section>

          </> : <EstadoIndicadores erro={filtroIndicadores.isError} tentarNovamente={filtroIndicadores.refetch} />}
        </TabsContent>
          <TabsContent forceMount hidden={aba !== "custos"} className="fp-painel-op space-y-4" value="custos">
            <CustosOperacionais {...custos} estado={erroContas ? "erro" : contasDisponiveis ? "disponivel" : "carregando"} />
          </TabsContent>
          <TabsContent forceMount hidden={aba !== "contas-financeiro"} className="fp-painel-op space-y-4" value="contas-financeiro">
          {idsTeste ? <>
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl">Contas a pagar e receber</h2>
            <Button
              size="sm"
              variant="outline"
              className="ml-auto"
              onClick={() => exportar("contas")}
            >
              Exportar CSV
            </Button>
          </div>
          <div className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>A pagar</span>
              <strong>{valorContas(aPagar)}</strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>A receber</span>
              <strong>{valorContas(aReceber)}</strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>Vencidas ({vencidas.length})</span>
              <strong>{valorContas(vencidasSaldo)}</strong>
            </p>
          </div>
          <form onSubmit={salvarConta} className="mt-3 grid gap-2 text-sm sm:grid-cols-4">
            <div className="space-y-1">
              <Label>Tipo</Label>
              <select
                name="tipo"
                className="w-full rounded-md border border-input bg-background px-3 py-2"
                defaultValue="pagar"
              >
                <option value="pagar">A pagar</option>
                <option value="receber">A receber</option>
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Descrição *</Label>
              <Input name="descricao" required maxLength={200} />
            </div>
            <div className="space-y-1">
              <Label>Valor *</Label>
              <Input name="valor" type="number" min={0} step="0.01" required />
            </div>
            <div className="space-y-1">
              <Label>Categoria</Label>
              <Input name="categoria" maxLength={60} />
            </div>
            <div className="space-y-1">
              <Label>Centro de custo</Label>
              <Input name="centro_custo" maxLength={60} placeholder="cozinha, entrega…" />
            </div>
            <div className="space-y-1">
              <Label>Conta / carteira</Label>
              <select
                name="conta_bancaria_id"
                className="w-full rounded-md border border-input bg-background px-3 py-2"
                defaultValue=""
              >
                <option value="">—</option>
                {(bancos ?? []).map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.nome}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label>Anexo (URL do comprovante)</Label>
              <Input name="anexo_url" maxLength={500} placeholder="https://…" />
            </div>
            <div className="space-y-1">
              <Label>Fornecedor</Label>
              <Input name="fornecedor" maxLength={120} />
            </div>
            <div className="space-y-1">
              <Label>Meio</Label>
              <select
                name="meio"
                className="w-full rounded-md border border-input bg-background px-3 py-2"
                defaultValue="dinheiro"
              >
                {MEIOS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Vencimento</Label>
              <Input name="vencimento" type="date" />
            </div>
            <div className="space-y-1">
              <Label>Parcela atual</Label>
              <Input name="parcela_atual" type="number" min={1} defaultValue={1} />
            </div>
            <div className="space-y-1">
              <Label>Total de parcelas</Label>
              <Input name="parcela_total" type="number" min={1} defaultValue={1} />
            </div>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="recorrente" /> Conta recorrente
            </label>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm">
                Registrar conta
              </Button>
            </div>
          </form>
          <ul className="mt-3 space-y-2 text-sm">
            {(contasComStatus ?? []).map((c: any) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3"
              >
                <span className="font-semibold">
                  {c.tipo === "pagar" ? "A pagar" : "A receber"} • {brl(c.valor)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {c.descricao} {c.fornecedor ? `• ${c.fornecedor}` : ""}{" "}
                  {c.vencimento ? `• vence ${c.vencimento}` : ""} • parcela {c.parcela_atual}/
                  {c.parcela_total}
                  {c.recorrente ? " • recorrente" : ""} • {c.efetivo}
                  {Number(c.valor_pago ?? 0) > 0 && c.efetivo !== "paga"
                    ? ` • pago parcial ${brl(c.valor_pago)}`
                    : ""}
                  {c.centro_custo ? ` • ${c.centro_custo}` : ""}
                </span>
                <span className="ml-auto flex flex-wrap gap-1">
                  {c.efetivo !== "paga" ? (
                    <form onSubmit={(e) => darBaixa(e, c)} className="flex items-center gap-1">
                      <Input
                        name="baixa"
                        type="number"
                        min={0}
                        step="0.01"
                        placeholder="Baixa R$"
                        className="h-8 w-28"
                        aria-label={`Baixa parcial em ${c.descricao}`}
                      />
                      <Button size="sm" variant="outline" type="submit">
                        Baixar
                      </Button>
                    </form>
                  ) : null}
                  {c.efetivo !== "paga" ? (
                    <Button size="sm" variant="outline" onClick={() => mudarConta(c, "paga")}>
                      Marcar paga
                    </Button>
                  ) : null}
                  {c.efetivo !== "cancelada" ? (
                    <Button size="sm" variant="ghost" onClick={() => mudarConta(c, "cancelada")}>
                      Cancelar
                    </Button>
                  ) : null}
                </span>
              </li>
            ))}
            {(contasComStatus ?? []).length === 0 ? (
              <li className="text-muted-foreground">Nenhuma conta registrada.</li>
            ) : null}
          </ul>
        </section>
          </> : <EstadoIndicadores erro={filtroIndicadores.isError} tentarNovamente={filtroIndicadores.refetch} />}
        </TabsContent>
          <TabsContent forceMount hidden={aba !== "caixa"} className="fp-painel-op caixa-a01 visual-v01 space-y-4" value="caixa">
        <CabecalhoVisual titulo={visaoCaixa === "Extrato" ? "Extrato detalhado da sessão"
          : visaoCaixa === "Abertura" ? "Abertura da sessão"
          : visaoCaixa === "Fechamento" ? "Fechamento e conferência"
          : "Suprimentos e sangrias"}
          descricao={visaoCaixa === "Abertura" ? "Confira o estado do caixa e o valor inicial."
            : visaoCaixa === "Fechamento" ? "Compare o saldo esperado da sessão com o dinheiro contado."
            : visaoCaixa === "Suprimentos e sangrias" ? "Confira os movimentos internos da sessão."
            : "Conferência de dinheiro por pedido e por movimento da sessão."} />
        <nav className="visual-v01-abas" aria-label="Visões da sessão de caixa">
          {visoesCaixa.map((visao) => (
            <button type="button" key={visao} aria-current={visaoCaixa === visao ? "page" : undefined}
              onClick={() => setVisaoCaixa(visao)}>{visao}</button>
          ))}
        </nav>
        {visaoCaixa === "Abertura" ? (
          <div className="visual-v01-cards">
            <IndicadorVisual icone={Wallet} titulo="Situação" valor={carregandoCaixaAberto ? "Consultando" : erroCaixaAberto ? "Indisponível" : caixaAberto ? "Aberto" : "Fechado"} />
            <IndicadorVisual icone={Wallet} titulo="Saldo inicial da sessão" valor={caixaAberto ? brl(caixaAberto.saldo_inicial) : "—"} />
          </div>
        ) : visaoCaixa === "Suprimentos e sangrias" ? (
          <div className="visual-v01-cards">
            <IndicadorVisual icone={ArrowUpCircle} titulo="Suprimentos" valor={brl(totalSuprimentosCaixa / 100)} detalhe="Reforços registrados na sessão" />
            <IndicadorVisual icone={ArrowDownCircle} titulo="Sangrias" valor={brl(totalSangriasCaixa / 100)} detalhe="Retiradas registradas na sessão" />
            <IndicadorVisual icone={Wallet} titulo="Saldo esperado" valor={caixaAberto && fechamentoDisponivel ? brl(esperado) : "—"} />
          </div>
        ) : <div className="visual-v01-cards">
          <IndicadorVisual icone={Wallet} titulo="Saldo inicial" valor={caixaAberto ? brl(caixaAberto.saldo_inicial) : "—"} />
          <IndicadorVisual icone={ArrowUpCircle} titulo="Entradas brutas"
            valor={caixaAberto && fechamentoDisponivel ? brl(entradasBrutasCaixa) : "—"}
            detalhe={caixaAberto && fechamentoDisponivel ? "Líquidas " + brl(entradasCaixa) : undefined} />
          <IndicadorVisual icone={ArrowDownCircle} titulo="Saídas brutas"
            valor={caixaAberto && fechamentoDisponivel ? brl(saidasBrutasCaixa) : "—"}
            detalhe={caixaAberto && fechamentoDisponivel ? "Líquidas " + brl(saidasCaixa) + " · Troco " + brl(trocoCaixa) : undefined} />
          <IndicadorVisual icone={Wallet} titulo="Saldo esperado" valor={caixaAberto && fechamentoDisponivel ? brl(esperado) : "—"} />
        </div>}

        <div className="visual-v01-grade">
          <div className="space-y-3">
          {visaoCaixa === "Abertura" && (
            <PainelVisual icone={Wallet} titulo="Conferência de abertura">
              <dl className="visual-v01-detalhes">
                <div><dt>Responsável pela sessão</dt><dd>{caixaAberto ? responsavelCaixaRotulo : "—"}</dd></div>
                <div><dt>Horário da abertura</dt><dd>{caixaAberto ? dataHora(caixaAberto.aberta_em) : "—"}</dd></div>
                <div><dt>Saldo inicial</dt><dd>{caixaAberto ? brl(caixaAberto.saldo_inicial) : "—"}</dd></div>
              </dl>
              {caixaAberto ? (
                <p className="font-semibold text-[var(--visual-sucesso)]">
                  Caixa aberto — {responsavelCaixaRotulo}, às {dataHora(caixaAberto.aberta_em)}, com saldo inicial {brl(caixaAberto.saldo_inicial)}.
                </p>
              ) : (
                <p className="text-muted-foreground">Abra uma sessão antes de registrar recebimentos em dinheiro.</p>
              )}
            </PainelVisual>
          )}
          {visaoCaixa !== "Abertura" && caixaAberto && fechamentoDisponivel && (
            <PainelVisual icone={Wallet}
              titulo={visaoCaixa === "Suprimentos e sangrias" ? "Suprimentos e sangrias da sessão" : "Movimentos da sessão"}>
              <p className="text-sm text-muted-foreground">
                O troco não é deduzido duas vezes da apuração da sessão.
              </p>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="visual-v01-tabela min-w-[720px]">
                  <thead className="bg-muted/40 text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Horário</th>
                      <th className="px-3 py-2">Origem / pedido</th>
                      <th className="px-3 py-2">Movimento</th>
                      <th className="px-3 py-2 text-right">Entregue</th>
                      <th className="px-3 py-2 text-right">Troco</th>
                      <th className="px-3 py-2 text-right">Líquido</th>
                      <th className="px-3 py-2">Responsável</th>
                    </tr>
                  </thead>
                  <tbody>
                    {linhasCaixaVisiveis.map((linha) => (
                      <tr key={linha.id} className="border-t border-border/60">
                        <td className="px-3 py-2">{dataHora(linha.horario)}</td>
                        <td className="px-3 py-2">
                          {linha.origem === "pedido"
                            ? <>
                                {linha.pedidoNumero ? `Pedido #${linha.pedidoNumero}` : "Pedido"}
                                {linha.pedidoId && idsTeste && pedidoDeTeste(linha.pedidoId, idsTeste) ? (
                                  <span
                                    className="ml-2 rounded border border-[var(--visual-ouro)]/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--visual-ouro)]"
                                    title="Pedido marcado como teste de homologação: permanece no extrato para auditoria, mas não entra nos indicadores de negócio."
                                  >
                                    teste
                                  </span>
                                ) : null}
                              </>
                            : "Movimentação de caixa"}
                        </td>
                        <td className={`px-3 py-2 ${
                          linha.tipo === "suprimento"
                            ? "text-[var(--visual-sucesso)]"
                            : linha.tipo === "sangria" || linha.tipo === "estorno"
                              ? "text-[var(--visual-erro)]"
                              : ""
                        }`}>
                          {rotuloMovimentoLinha(linha)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {linha.valorEntregueCentavos == null
                            ? "—" : brl(linha.valorEntregueCentavos / 100)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          {linha.trocoCentavos == null ? "—" : brl(linha.trocoCentavos / 100)}
                        </td>
                        <td className={`px-3 py-2 text-right ${linha.sinal > 0 ? "text-[var(--visual-sucesso)]" : "text-[var(--visual-erro)]"}`}>
                          {linha.sinal > 0 ? "+" : "−"}{brl(linha.valorCentavos / 100)}
                        </td>
                        <td className="px-3 py-2">{rotuloResponsavelLinha(linha.responsavelId)}</td>
                      </tr>
                    ))}
                    {linhasCaixaVisiveis.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-3 text-muted-foreground">
                          Nenhum movimento deste tipo registrado nesta sessão.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </PainelVisual>
          )}
          {visaoCaixa === "Suprimentos e sangrias" && <PainelVisual icone={Wallet} titulo="Registrar movimento">
          {caixaAberto ? (
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const valor = Number(new FormData(e.currentTarget).get("valor") ?? 0);
                  if (!confirmarMovimentoCaixa("sangria", valor)) return;
                  void movimentoCaixa("sangria", valor);
                  (e.target as HTMLFormElement).reset();
                }}
                className="caixa-movimento caixa-movimento-sangria flex items-end gap-2 rounded-lg border border-border p-3"
              >
                <div className="space-y-1">
                  <Label className="text-[var(--visual-erro)]">Sangria (retirada)</Label>
                  <Input name="valor" type="number" min={0} step="0.01" required className="w-32" />
                </div>
                <Button type="submit" size="sm" variant="outline">
                  Registrar sangria
                </Button>
              </form>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const valor = Number(new FormData(e.currentTarget).get("valor") ?? 0);
                  if (!confirmarMovimentoCaixa("suprimento", valor)) return;
                  void movimentoCaixa("suprimento", valor);
                  (e.target as HTMLFormElement).reset();
                }}
                className="caixa-movimento caixa-movimento-suprimento flex items-end gap-2 rounded-lg border border-border p-3"
              >
                <div className="space-y-1">
                  <Label className="text-[var(--visual-sucesso)]">Suprimento (reforço)</Label>
                  <Input name="valor" type="number" min={0} step="0.01" required className="w-32" />
                </div>
                <Button type="submit" size="sm" variant="outline">
                  Registrar suprimento
                </Button>
              </form>
            </div>
          ) : null}
          {!caixaAberto && <p className="text-muted-foreground">Abra uma sessão para registrar movimentos.</p>}
          </PainelVisual>}
          {(caixas ?? []).length > 0 && <PainelVisual icone={Wallet} titulo="Histórico de sessões">
            <ul className="mt-3 space-y-1 text-sm">
              {(caixas ?? []).map((s: any) => (
                <li key={s.id} className="flex justify-between gap-2">
                  <span>{String(s.fechada_em ?? "").slice(0, 10)}</span>
                  <span>
                    Inicial {brl(s.saldo_inicial)} • Informado {brl(s.saldo_informado)} • Diferença{" "}
                    {brl(s.diferenca)}
                  </span>
                </li>
              ))}
            </ul>
          </PainelVisual>}
          </div>
          <PainelVisual icone={Wallet} titulo={visaoCaixa === "Extrato" || visaoCaixa === "Suprimentos e sangrias"
            ? "Resumo da sessão" : visaoCaixa === "Fechamento" ? "Conferência do fechamento" : caixaAberto ? "Caixa aberto" : "Abrir caixa"}>
          {carregandoCaixaAberto ? (
            <p className="text-sm text-muted-foreground" role="status">Consultando situação do caixa…</p>
          ) : erroCaixaAberto ? (
            <p className="mt-3 text-sm text-muted-foreground">
              Estado do caixa indisponível. Atualize a lista antes de abrir ou fechar uma sessão.
            </p>
          ) : caixaAberto && visaoCaixa === "Fechamento" ? (
            <form onSubmit={fecharCaixa} className="mt-3 space-y-2 text-sm">
              <p>
                Aberto em {dataHora(caixaAberto.aberta_em)} • Inicial{" "}
                <strong>{brl(caixaAberto.saldo_inicial)}</strong> • Responsável:{" "}
                {responsavelCaixaRotulo}
              </p>
              <p>
                {fechamentoDisponivel ? <>
                  Entradas (dinheiro) <strong>{brl(entradasCaixa)}</strong> • Saídas
                  (dinheiro) <strong>{brl(saidasCaixa)}</strong> • Esperado <strong>{brl(esperado)}</strong>
                </> : pagamentosSemDataConfiavel > 0
                  ? "Fechamento indisponível: existem pagamentos sem data confiável; revise o histórico antes de fechar."
                  : eventosContaSemMeioCaixa > 0
                    ? "Fechamento indisponível: o meio efetivo de baixas de contas não foi registrado."
                    : "Valores do caixa indisponíveis até a leitura completa dos eventos da sessão."}
              </p>
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <Label htmlFor="caixa-contado-v01">Dinheiro contado</Label>
                  <Input
                    id="caixa-contado-v01"
                    name="saldo_informado"
                    value={saldoContadoVisual}
                    onChange={(event) => setContagemVisual({ id: caixaAberto.id, valor: event.target.value })}
                    type="number"
                    min={0}
                    step="0.01"
                    required
                    className="w-56 text-lg font-bold"
                  />
                </div>
              </div>
              {diferencaVisual !== null && (
                <div
                  className={`rounded-lg border px-3 py-2 text-lg font-bold ${
                    diferencaVisual === 0
                      ? "border-[var(--visual-sucesso)]/50 bg-[var(--visual-sucesso)]/10 text-[var(--visual-sucesso)]"
                      : diferencaVisual < 0
                        ? "border-[var(--visual-erro)]/60 bg-[var(--visual-erro)]/12 text-[var(--visual-erro)]"
                        : "border-[var(--visual-ouro)]/60 bg-[var(--visual-ouro)]/12 text-[var(--visual-ouro)]"
                  }`}
                  aria-live="polite"
                >
                  {diferencaVisual === 0
                    ? "Conferência correta — valor contado confere com o saldo esperado."
                    : `${diferencaVisual < 0 ? "Falta de caixa" : "Sobra de caixa"} · ${brl(Math.abs(diferencaVisual))}`}
                </div>
              )}
              {diferencaVisual !== null && diferencaVisual !== 0 && (
                <div className="space-y-1">
                  <Label htmlFor="caixa-justificativa-v01">
                    Justificativa obrigatória da diferença <span className="text-[var(--visual-erro)]">*</span>
                  </Label>
                  <textarea
                    id="caixa-justificativa-v01"
                    name="justificativa"
                    rows={2}
                    required
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                    placeholder="Descreva a causa da falta ou sobra. Fica registrada na sessão de caixa."
                  />
                  <p className="text-xs text-muted-foreground">
                    A justificativa é anexada à observação da sessão, preservando a nota de abertura.
                  </p>
                </div>
              )}
              <Button type="submit" className="visual-v01-acao w-full" disabled={!fechamentoDisponivel}>
                Fechar caixa
              </Button>
            </form>
          ) : !caixaAberto && visaoCaixa === "Abertura" ? (
            <form onSubmit={abrirCaixa} className="mt-3 flex flex-wrap items-end gap-2 text-sm">
              <div className="space-y-1">
                <Label>Saldo inicial</Label>
                <Input
                  name="saldo_inicial"
                  type="number"
                  min={0}
                  step="0.01"
                  defaultValue={0}
                  className="w-44"
                />
              </div>
              <div className="space-y-1">
                <Label>Observação</Label>
                <Input name="observacao" maxLength={200} className="w-64" />
              </div>
              <Button type="submit" className="visual-v01-acao">Abrir caixa</Button>
            </form>
          ) : caixaAberto ? (
            <>
              <p className="text-muted-foreground">Sessão aberta em {dataHora(caixaAberto.aberta_em)}.</p>
              <dl className="visual-v01-detalhes">
                <div><dt>Responsável</dt><dd>{responsavelCaixaRotulo}</dd></div>
                <div><dt>Entradas líquidas</dt><dd>{fechamentoDisponivel ? brl(entradasCaixa) : "—"}</dd></div>
                <div><dt>Saídas líquidas</dt><dd>{fechamentoDisponivel ? brl(saidasCaixa) : "—"}</dd></div>
                <div><dt>Saldo esperado</dt><dd>{fechamentoDisponivel ? brl(esperado) : "—"}</dd></div>
              </dl>
              <Button type="button" className="visual-v01-acao" onClick={() => setVisaoCaixa("Fechamento")}>Conferir fechamento</Button>
            </>
          ) : (
            <>
              <p className="text-muted-foreground">Nenhuma sessão aberta.</p>
              <Button type="button" className="visual-v01-acao" onClick={() => setVisaoCaixa("Abertura")}>Conferir abertura</Button>
            </>
          )}
          </PainelVisual>
        </div>

        {autorizado && user && (
          <AcertosMotoboyFinanceiro usuario={user.id} admin={roles?.includes("admin") ?? false}
            financeiro={roles?.includes("financeiro") ?? false} />
        )}

          </TabsContent>
          <TabsContent forceMount hidden={aba !== "equilibrio"} className="fp-painel-op space-y-4" value="equilibrio">
          {idsTeste ? <>
            <Panel title="Ponto de equilíbrio — detalhes" icon={Target}>
              <p className="mb-2 text-xs text-muted-foreground">
                Estimativa gerencial com a receita líquida do mês, contas pagas na competência e CMV apurado
                no banco quando disponível (ledger de eventos); sem apurado, as compras de insumos seguem como
                proxy de custo variável, sempre rotulado.
              </p>
              <dl className="fp-metric-list">
                <div><dt>Despesas operacionais pagas (DRE)</dt><dd>{valorContas(dre.despesas)}</dd></div>
                <div><dt>Custos fixos classificados</dt><dd>{valorContas(custosCompetencia.fixos)}</dd></div>
                <div><dt>Custos variáveis classificados (contas)</dt><dd>{valorContas(custosCompetencia.variaveis)}</dd></div>
                <div><dt>Despesas sem classificação (tratadas como fixas)</dt><dd>{valorContas(custosCompetencia.semClassificacao)}</dd></div>
                <div>
                  <dt>CMV por competência (fichas técnicas)</dt>
                  <dd>{contasDisponiveis ? (dre.cmvApurado ? brl(dre.cmv as number) : "— não apurado") : "—"}</dd>
                </div>
                <div>
                  <dt>Situação do apurado de CMV</dt>
                  <dd>
                    {pendenteCmv
                      ? "carregando…"
                      : erroCmv
                        ? "indisponível neste banco"
                        : apuradoCmv
                          ? `${apuradoCmv.status}${apuradoCmv.pedidosTesteExcluidos.length ? ` · ${apuradoCmv.pedidosTesteExcluidos.length} pedido(s) de teste fora` : ""}`
                          : "—"}
                  </dd>
                </div>
                {apuradoCmv && apuradoCmv.status !== "confirmado" && (
                  <>
                    <div>
                      <dt>CMV parcial apurado (não usado no resultado)</dt>
                      <dd>{brl(apuradoCmv.cmvParcial)}</dd>
                    </div>
                    <div>
                      <dt>Pedidos com CMV no período</dt>
                      <dd>{String(apuradoCmv.pedidos)}</dd>
                    </div>
                    <p className="text-xs text-[#F5A623]">
                      CMV {apuradoCmv.status}: custos incompletos. O resultado do período não é definitivo até a
                      conferência das fichas e dos lotes.
                    </p>
                  </>
                )}
                <div><dt>Compras de insumos / proxy de custo variável</dt><dd>{valorContas(dre.comprasInsumos)}</dd></div>
                <div><dt>Custo fixo usado no cálculo</dt><dd>{valorContas(custoFixo)}</dd></div>
                <div><dt>Custo variável usado no cálculo</dt><dd>{valorContas(custoVariavel)}</dd></div>
                <div>
                  <dt>Margem de contribuição</dt>
                  <dd>{pedidosDisponiveis && contasDisponiveis ? `${brl(resumoPe.margemContribuicao)}${resumoPe.motivo === "sem_receita" ? "" : ` · ${(mc * 100).toFixed(1)}%`}` : "—"}</dd>
                </div>
                <div>
                  <dt>Faturamento necessário (equilíbrio)</dt>
                  <dd>{pe == null ? `—${motivoPe ? ` (${motivoPe})` : ""}` : brl(pe)}</dd>
                </div>
                <div><dt>Faturamento realizado (receita líquida)</dt><dd>{valorPedidos(dre.liquida)}</dd></div>
                <div><dt>Falta para o equilíbrio</dt><dd>{resumoPe.faltaParaEquilibrio == null ? "—" : brl(resumoPe.faltaParaEquilibrio)}</dd></div>
                <div><dt>Percentual do equilíbrio atingido</dt><dd>{pedidosDisponiveis && contasDisponiveis ? pctEquilibrio : "—"}</dd></div>
                <div>
                  <dt>Situação</dt>
                  <dd>{resumoPe.acimaDoEquilibrio == null ? "—" : resumoPe.acimaDoEquilibrio ? "Acima do ponto de equilíbrio" : "Abaixo do ponto de equilíbrio"}</dd>
                </div>
              </dl>
              <p className="fp-empty">
                O CMV por competência depende do consumo registrado por ficha técnica. Enquanto esse
                custo não estiver disponível, a margem usa as compras de insumos pagas como proxy
                explícito — nenhum consumo ou custo é estimado.
              </p>
            </Panel>
          </> : <EstadoIndicadores erro={filtroIndicadores.isError} tentarNovamente={filtroIndicadores.refetch} />}
        </TabsContent>
          <TabsContent forceMount hidden={aba !== "simulacoes"} className="fp-painel-op space-y-4" value="simulacoes">
        <SimuladorFinanceiro />

          </TabsContent>
          <TabsContent forceMount hidden={aba !== "relatorios"} className="fp-painel-op space-y-4" value="relatorios">
          {idsTeste ? <>
        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-display text-xl">DRE do mês — {mes}</h2>
          <p className="text-xs text-muted-foreground">
            Competência: receita de pedidos não cancelados e contas pagas pelo vencimento.
            Compras de insumos pagas são saída de caixa/estoque e aparecem separadas — não são CMV.
          </p>
          <div className="mt-3 space-y-1 text-sm">
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>Receita bruta (pedidos do mês)</span>
              <strong>{valorPedidos(dre.bruta)}</strong>
            </p>
            {/* 0103: split Produtos × Entrega (a taxa já está dentro da bruta). */}
            {pedidosDisponiveis && (() => {
              const sp = splitProdutosEntrega(pedidosNegocio ?? []);
              return sp.total > 0 ? (
                <p className="text-xs text-muted-foreground">
                  Produtos {brl(sp.produtos)} • Entrega {brl(sp.entrega)} • Total {brl(sp.total)}
                </p>
              ) : null;
            })()}
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>(−) Cancelamentos</span>
              <strong>{valorPedidos(dre.cancelamentos)}</strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>(−) Descontos</span>
              <strong>{valorPedidos(dre.descontos)}</strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>= Receita líquida</span>
              <strong>{valorPedidos(dre.liquida)}</strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>
                {dre.cmvApurado
                  ? `(−) CMV apurado (${apuradoCmv?.status ?? "confirmado"})`
                  : "(−) Compras de insumos pagas (caixa)"}
              </span>
              <strong>{valorDre(dre.cmvApurado ? (dre.cmv ?? 0) : dre.comprasInsumos)}</strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>
                {dre.cmvApurado
                  ? "= Margem após CMV apurado"
                  : "= Margem após compras de insumos (proxy de CMV)"}
              </span>
              <strong>{valorDre(dre.lucroBruto)}</strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>(−) Despesas operacionais pagas</span>
              <strong>{valorDre(dre.despesas)}</strong>
            </p>
            <p className="flex justify-between rounded-lg border border-primary/40 bg-primary/5 p-2.5">
              <span>
                {dre.cmvApurado
                  ? "= Resultado gerencial (CMV apurado por competência)"
                  : "= Resultado gerencial (caixa para insumos)"}
              </span>
              <strong>
                {pedidosDisponiveis && contasDisponiveis ? `${brl(dre.resultado)} (${dre.margemPct.toFixed(1)}%)` : "—"}
              </strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>CMV por competência (fichas técnicas)</span>
              <strong>{contasDisponiveis ? (dre.cmvApurado ? brl(dre.cmv as number) : "— não apurado") : "—"}</strong>
            </p>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {dre.cmvApurado
              ? "CMV por competência apurado no banco (ledger de eventos das fichas técnicas, 0159). As compras de insumos pagas não são abatidas de novo: o custo entra uma única vez, pelo consumo."
              : "Limitação registrada: o CMV por competência exige o consumo real por ficha técnica e o ledger de consumo (0075/0083) não grava custo unitário. Por isso nenhum CMV é estimado; a margem acima abate as compras de insumos pagas como proxy explícito (regime de caixa)."}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Ponto de equilíbrio:{" "}
            <strong className="text-foreground">
              {!pedidosDisponiveis || !contasDisponiveis
                ? "—"
                : pe != null
                  ? `${brl(pe)}/mês · ${pctEquilibrio} atingido · ${resumoPe.acimaDoEquilibrio ? "acima" : "abaixo"}`
                  : `— (${motivoPe ?? "sem base"})`}
            </strong>
          </p>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-display text-xl">Fluxo projetado (90 dias)</h2>
          <div className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>A receber</span>
              <strong>{valorContas(fluxo90.rec)}</strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>A pagar</span>
              <strong>{valorContas(fluxo90.pag)}</strong>
            </p>
            <p className="flex justify-between rounded-lg bg-muted p-2.5">
              <span>Saldo projetado</span>
              <strong>{valorContas(fluxo90.saldo)}</strong>
            </p>
          </div>
        </section>

          </> : <EstadoIndicadores erro={filtroIndicadores.isError} tentarNovamente={filtroIndicadores.refetch} />}
        </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
