import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  CircleHelp,
  ClipboardList,
  ListOrdered,
  MinusCircle,
  Package,
  Plus,
  Snowflake,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { supabaseLoose } from "@/lib/supabase-loose";
import { ehModoDemo } from "@/lib/demo-preview";
import { usePerfil, useRoles, useSession } from "@/lib/session";
import {
  operacoesSalgados,
  validarMovimentoSalgados,
  type OperacaoSalgados,
} from "@/lib/operacoes-salgados";
import { DarkTable, DarkTableRow } from "@/components/admin/erp-ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  categoriasProdutosSalgados,
  categoriasSaboresEstoque,
  organizarSaboresEstoque,
  saboresEstoque,
} from "@/lib/catalogo-sabores-estoque";
import {
  diasDaValidade,
  lerSituacaoSalgado,
  loteVencidoComSaldo,
  situacoesSalgados,
} from "@/lib/situacao-salgados";
import { EstoqueCategorias, FotoSabor, formatarQuantidade } from "./salgados-categorias";
import { HistoricoSalgados } from "./salgados-historico";
import { EstoqueVisualV01, visoesEstoque, type VisaoEstoque } from "./salgados-visual-v01";
import { AbasE02, CabecalhoE02 } from "@/components/admin/e02-7-layout";
import type { VinculoManual } from "@/lib/vinculos-operacionais";
import { OrganizadorSabores } from "./salgados-organizador";
import "./salgados-admin.css";
import {
  codigoLoteFabricacao,
  consultarContratoFabricacaoMultipla,
  gerarBaseLoteFabricacao,
  lerContratoFabricacao,
  registrarFabricacaoMultipla,
  validarDadosFabricacao,
} from "@/lib/fabricacao-salgados";
import { ehRpcAusente, registrarFabricacaoComCusto } from "@/lib/persistencia-e02-12-4";

/**
 * A lista oficial organiza o painel. Saldos, lotes e movimentações dos
 * sabores vinculados vêm das mesmas fontes operacionais do estoque E01.
 */

const numero = new Intl.NumberFormat("pt-BR");
const diaLoja = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  dateStyle: "short",
});

function formatarData(iso: string | null | undefined) {
  return iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—";
}

/** Lote com saldo e validade em até 7 dias (data real do banco). */
function alertaValidade(validade: string | null, hoje: string) {
  if (!validade) return false;
  const dias = diasDaValidade(validade, hoje);
  return dias >= 0 && dias <= 7;
}

/**
 * O emulador de demonstração não entende `select` aninhado do PostgREST.
 * Este caminho existe SOMENTE para as capturas locais (VITE_DEMO_PREVIEW=1);
 * no build operacional a consulta aninhada real permanece intacta abaixo.
 */
async function consultarSalgadosDemo() {
  const [
    { data: produtosData, error: erroProdutos },
    { data: lotes },
    { data: reservas },
    { data: consumos },
    { data: pedidos },
    { data: movimentos },
  ] = await Promise.all([
    supabase
      .from("produtos")
      .select(
        "id, nome, imagem_url, disponivel, estoque, estoque_minimo, tipo_venda, unidade_medida, categoria_id",
      )
      .order("nome"),
    supabase
      .from("lotes")
      .select("id, codigo, produzido_em, validade, restante, status, produto_id"),
    supabase.from("reservas_estoque").select("id, pedido_id, produto_id, quantidade, status"),
    supabase.from("reserva_consumos").select("id, reserva_id, quantidade"),
    supabase
      .from("pedidos")
      .select("id, numero, created_at, agendado_para, prazo_prometido_em, status")
      .not("status", "in", "(cancelado,entregue)")
      .limit(500),
    supabase.from("estoque_movimentacoes").select("produto_id, lote_id"),
  ]);
  if (erroProdutos) throw erroProdutos;

  const categoriasDemo = new Map(
    (await supabase.from("categorias").select("id, nome, slug")).data?.map((c) => [c.id, c]) ?? [],
  );
  const produtos = (produtosData ?? [])
    .filter((p) =>
      categoriasProdutosSalgados.includes(categoriasDemo.get(p.categoria_id)?.slug ?? ""),
    )
    .map((p) => {
      const categoria = categoriasDemo.get(p.categoria_id);
      const lotesProduto = (lotes ?? []).filter((l) => l.produto_id === p.id);
      const reservasProduto = (reservas ?? [])
        .filter((r) => r.produto_id === p.id && r.status === "ativa")
        .map((r) => {
          const consumido = (consumos ?? [])
            .filter((c) => c.reserva_id === r.id)
            .reduce((s, c) => s + c.quantidade, 0);
          return {
            id: r.id,
            pedidoId: r.pedido_id,
            quantidade: r.quantidade,
            consumido,
            pendente: Math.max(0, r.quantidade - consumido),
          };
        });
      const lotesFefo = lotesProduto.filter((l) => l.status === "ativo" && l.restante > 0);
      const fisico = lotesFefo.reduce((total, l) => total + l.restante, 0);
      const reservado = reservasProduto.reduce((total, r) => total + r.pendente, 0);
      return {
        ...p,
        ativo: p.disponivel,
        imagem_url: null,
        categorias: { slug: categoria?.slug ?? "", nome: categoria?.nome ?? "—" },
        lotes: lotesProduto,
        lotesTodos: lotesProduto,
        lotesFefo,
        reservas: reservasProduto,
        estoque: p.estoque ?? 0,
        minimo: p.estoque_minimo ?? 0,
        temMovimento: movimentos?.some((m) => m.produto_id === p.id && m.lote_id != null) ?? false,
        fisico,
        reservado,
        disponivel: fisico - reservado,
      };
    });
  return { produtos, pedidos: pedidos ?? [], vinculos: null, ordens: [] };
}

/**
 * E02.8.B — exportada para a regra canônica de disponibilidade do catálogo:
 * o ProdutosAdmin usa a MESMA fonte de estoque dos salgados (mesma chave de
 * query), sem consulta paralela nem saldo bruto divergente.
 */
export async function consultarSalgados(signal: AbortSignal) {
  if (ehModoDemo()) return consultarSalgadosDemo();
  const [{ data, error }, { data: pedidos }, cadastro] = await Promise.all([
    supabase
      .from("produtos")
      .select(
        `
        id, nome, imagem_url, disponivel, estoque, estoque_minimo, tipo_venda, unidade_medida,
        categorias!inner(slug, nome),
        lotes(id, codigo, produzido_em, validade, restante, status),
        movimentos:estoque_movimentacoes(id, lote_id),
        reservas_estoque(id, pedido_id, quantidade, status, reserva_consumos(quantidade))
      `,
      )
      .in("categorias.slug", categoriasProdutosSalgados)
      .order("nome")
      .order("validade", { referencedTable: "lotes", ascending: true, nullsFirst: false })
      .limit(1, { referencedTable: "movimentos" })
      .abortSignal(signal),
    supabase
      .from("pedidos")
      .select("id, numero, created_at, agendado_para, prazo_prometido_em, status")
      .not("status", "in", "(cancelado,entregue)")
      .order("created_at", { ascending: false })
      .limit(500)
      .abortSignal(signal),
    supabase.from("sabores_estoque").select("chave, ordem, produto_id").abortSignal(signal),
  ]);
  if (error) throw error;
  // A versão anterior do banco ainda pode atender à tela antes do cadastro oficial.
  if (cadastro.error && !["42P01", "PGRST205"].includes(cadastro.error.code)) throw cadastro.error;

  const produtos = data.map((produto) => {
    const reservas = produto.reservas_estoque
      .filter((reserva) => reserva.status === "ativa")
      .map((reserva) => {
        const consumido = reserva.reserva_consumos.reduce(
          (total, retirada) => total + retirada.quantidade,
          0,
        );
        return {
          id: reserva.id,
          pedidoId: reserva.pedido_id,
          quantidade: reserva.quantidade,
          consumido,
          pendente: Math.max(0, reserva.quantidade - consumido),
        };
      });
    const lotesFefo = produto.lotes.filter((lote) => lote.status === "ativo" && lote.restante > 0);
    // Regra aprovada: um único físico por sabor e disponível = físico − reservado.
    // Reservado soma TODAS as modalidades (avulsas, combos fixos e personalizados)
    // uma única vez, sem dupla contagem por origem.
    const fisico = lotesFefo.reduce((total, lote) => total + lote.restante, 0);
    const reservado = reservas.reduce((total, reserva) => total + reserva.pendente, 0);
    return {
      ...produto,
      ativo: produto.disponivel,
      estoque: produto.estoque ?? 0,
      minimo: produto.estoque_minimo ?? 0,
      temMovimento: produto.movimentos.some((movimento) => movimento.lote_id != null),
      lotesTodos: produto.lotes,
      lotesFefo,
      reservas,
      fisico,
      reservado,
      disponivel: fisico - reservado,
    };
  });

  return {
    produtos,
    pedidos: pedidos ?? [],
    vinculos: cadastro.data,
    ordens: cadastro.data?.map((sabor) => ({ chave: sabor.chave, ordem: sabor.ordem })) ?? [],
  };
}

function JanelaEstoque({
  titulo,
  descricao,
  fechar,
  children,
  classe,
}: {
  titulo: string;
  descricao: string;
  fechar: () => void;
  children: ReactNode;
  classe?: string;
}) {
  return (
    <Dialog
      open
      onOpenChange={(aberto) => {
        if (!aberto) fechar();
      }}
    >
      <DialogContent
        className={`neia-a01-dialogo est-salgados-dialogo${classe ? ` ${classe}` : ""}`}
      >
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  );
}

const horaLoja = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
type Janela =
  | OperacaoSalgados
  | "detalhes"
  | "historico"
  | "movimentos"
  | "alertas"
  | "ajuda"
  | "conferencia"
  | "foto"
  | "fabricacao";

export function SalgadosAdmin({
  vinculos = [],
  onConfirmarVinculo,
  onProdutos,
}: {
  vinculos?: readonly VinculoManual[];
  onConfirmarVinculo?: (vinculo: Omit<VinculoManual, "confirmadoEm">) => void;
  onProdutos: (nome?: string) => void;
}) {
  const [visao, setVisao] = useState<VisaoEstoque>("Visão geral");
  const [janela, setJanela] = useState<Janela>();
  const [organizando, setOrganizando] = useState(false);
  const [chave, setChave] = useState("");
  const [loteId, setLoteId] = useState("");
  const [contado, setContado] = useState("");
  const [historicoId, setHistoricoId] = useState<string>();
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [qtds, setQtds] = useState<Record<string, string>>({});
  const [fabCodigo, setFabCodigo] = useState("");
  const [fabFabricacao, setFabFabricacao] = useState("");
  const [fabValidade, setFabValidade] = useState("");
  const [fabValidades, setFabValidades] = useState<Record<string, string>>({});
  const [fabLotesExtras, setFabLotesExtras] = useState<Record<string, number[]>>({});
  const [fabCategoria, setFabCategoria] = useState("fritos");
  const [fabObservacao, setFabObservacao] = useState("");
  const operacaoEmCurso = useRef(false);
  const envio = useRef<{ assinatura: string; id: string } | null>(null);
  const { user } = useSession();
  const { data: perfil } = usePerfil(user?.id);
  const { data: funcoes } = useRoles(user?.id);
  const admin = funcoes?.includes("admin") ?? false;
  const podeMovimentar = admin || !!funcoes?.includes("producao");
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["admin-estoque-salgados"],
    queryFn: ({ signal }) => consultarSalgados(signal),
  });
  const contratoFabricacao = useQuery({
    queryKey: ["contrato-fabricacao-multipla", user?.id],
    enabled: janela === "fabricacao" && !!user && podeMovimentar && !ehModoDemo(),
    staleTime: 0,
    refetchOnMount: "always",
    retry: false,
    queryFn: async () => {
      const resposta = await consultarContratoFabricacaoMultipla();
      if (resposta.error) throw resposta.error;
      const contrato = lerContratoFabricacao(resposta.data);
      if (!contrato)
        throw new Error("O contrato operacional instalado não oferece os recursos aprovados.");
      return contrato;
    },
  });
  const produtos = data?.produtos;
  const hoje = diaLoja.format(new Date());
  const { sabores, legados } = organizarSaboresEstoque<NonNullable<typeof produtos>[number]>(
    produtos ?? [],
    data?.vinculos ?? null,
    data?.ordens ?? [],
  );
  // E02.7.3 — fonte única: somente vínculos persistidos com produto efetivo entram
  // como confirmados no banco; linhas sem vínculo efetivo seguem para a conferência local.
  const vinculosPersistidos = new Map<string, string>();
  for (const sabor of data?.vinculos ?? []) {
    const produtoId = String(sabor.produto_id ?? "").trim();
    if (sabor.chave && produtoId) vinculosPersistidos.set(sabor.chave, produtoId);
  }
  // Conferências locais aparecem na aba de vínculos. A operação usa o banco.
  const idsConfirmados = vinculosPersistidos;
  const produtosPorId = new Map((produtos ?? []).map((produto) => [produto.id, produto]));
  const linhas = sabores.map((sabor) => {
    const id = idsConfirmados.get(sabor.chave);
    const produto = id ? produtosPorId.get(id) : undefined;
    return { ...sabor, produto, situacao: lerSituacaoSalgado(produto, hoje) };
  });
  const selecionado = linhas.find((s) => s.chave === chave);
  const produto = selecionado?.produto;
  // Custo histórico do lote fabricado (0158). Ausente em bancos sem a etapa:
  // a tela segue funcionando, apenas sem a coluna de custo.
  const { data: custosLote } = useQuery({
    queryKey: ["estoque-custo-lote", produto?.id],
    enabled: !!produto?.id,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => {
      const { data: custos, error } = await supabaseLoose
        .from("lote_fabricado_custo")
        .select("lote_id, custo_unitario, custo_total, status");
      if (error)
        return [] as { lote_id: string; custo_unitario: number | null; custo_total: number | null; status: string }[];
      return (custos ?? []) as {
        lote_id: string;
        custo_unitario: number | null;
        custo_total: number | null;
        status: string;
      }[];
    },
  });
  const custoPorLote = new Map((custosLote ?? []).map((custo) => [custo.lote_id, custo]));
  const situacao = selecionado?.situacao;
  const vinculado = !!produto && idsConfirmados.get(chave) === produto.id && !ehModoDemo();
  const lotes = produto?.lotesTodos ?? [];
  const lote = lotes.find((l) => l.id === loteId);
  const tipo = janela && janela in operacoesSalgados ? (janela as OperacaoSalgados) : undefined;
  const historicoProdutos = [
    ...linhas.flatMap((s) =>
      s.produto ? [{ id: s.produto.id, nome: s.nome, categoria: s.categoria }] : [],
    ),
    ...(admin ? legados.map((p) => ({ id: p.id, nome: p.nome, categoria: undefined })) : []),
  ];
  const pedidos = data?.pedidos ?? [];
  const numerosPedidos = new Map(pedidos.map((p) => [p.id, p.numero]));
  const pedidoLabel = (id: string) =>
    numerosPedidos.has(id) ? "#" + numerosPedidos.get(id) : "Pedido vinculado";
  const reservas = produto?.reservas.filter((r) => r.pendente > 0) ?? [];
  const saldoUtil =
    produto?.lotesFefo
      .filter((l) => !l.validade || l.validade >= hoje)
      .reduce((n, l) => n + l.restante, 0) ?? 0;
  const disponivelUtil = saldoUtil - (produto?.reservado ?? 0);
  const responsavel = perfil?.nome || user?.email || "Sessão indisponível";
  // E02.8.C.1 — o catálogo oficial controla a exibição. Vínculo comercial local
  // nunca oculta sabor; somente a identidade canônica retornada pela RPC habilita.
  const saboresFabricacao = saboresEstoque.map(([sabor, categoria, nome]) => ({
    chave: sabor,
    categoria,
    nome,
  }));
  const itensFabricacao = saboresFabricacao.flatMap((sabor) =>
    [1, ...(fabLotesExtras[sabor.chave] ?? [])].flatMap((sequencia) => {
      const campo = sequencia === 1 ? sabor.chave : `${sabor.chave}:${sequencia}`;
      return qtds[campo]?.trim()
        ? [
            {
              sabor: sabor.chave,
              categoria: sabor.categoria,
              quantidade: Number(qtds[campo]),
              validade: fabValidades[campo] || undefined,
              sequencia,
            },
          ]
        : [];
    }),
  );
  const itensValidosFabricacao = itensFabricacao.filter(
    (item) => Number.isSafeInteger(item.quantidade) && item.quantidade > 0,
  );
  const totalFabricacao = itensValidosFabricacao.reduce(
    (total, item) => total + item.quantidade,
    0,
  );
  const totalCategoriaFabricacao = (categoria: string) =>
    itensValidosFabricacao
      .filter((item) => item.categoria === categoria)
      .reduce((total, item) => total + item.quantidade, 0);
  const contarSaboresFabricacao = (categoria?: string) =>
    new Set(
      itensValidosFabricacao
        .filter((item) => !categoria || item.categoria === categoria)
        .map((item) => item.sabor),
    ).size;
  const contratoDisponivel =
    !!contratoFabricacao.data && !contratoFabricacao.isError && !contratoFabricacao.isFetching;
  const identidadesCanonicas = new Map(
    contratoFabricacao.data?.sabores.map((sabor) => [sabor.chave, sabor.produto_id]) ?? [],
  );
  const permiteLotesExtras = contratoDisponivel && contratoFabricacao.data.recursos.lotes_repetidos;
  const erroDadosFabricacao = validarDadosFabricacao({
    lancamento: itensFabricacao,
    fabricacao: fabFabricacao,
    validade: fabValidade,
    codigoBase: fabCodigo,
    hoje,
  });
  const saborSemIdentidade = contratoDisponivel
    ? itensValidosFabricacao.find((item) => !identidadesCanonicas.get(item.sabor))
    : undefined;
  const erroFabricacao = !user
    ? "Autentique-se para registrar a fabricação."
    : !podeMovimentar
      ? "Seu perfil não tem autorização para registrar fabricação."
      : ehModoDemo()
        ? "A gravação fica bloqueada no modo demonstração."
        : contratoFabricacao.isPending || contratoFabricacao.isFetching
          ? "A validação do contrato operacional ainda está em andamento."
          : !contratoDisponivel
            ? "O contrato operacional de fabricação múltipla não está disponível neste banco."
            : ((!permiteLotesExtras && itensFabricacao.some((item) => item.sequencia > 1)
                ? "O contrato instalado não permite mais de um lote por sabor."
                : erroDadosFabricacao) ??
              (saborSemIdentidade
                ? `O sabor ${saborSemIdentidade.sabor} não possui identidade canônica vinculada no banco.`
                : null));

  function abrir(nova: Janela, sabor = chave) {
    setChave(sabor);
    setJanela(nova);
    setErro("");
    setLoteId("");
    setContado("");
    setHistoricoId(undefined);
    setQtds({});
    const dataInicial = diaLoja.format(new Date());
    setFabCodigo(gerarBaseLoteFabricacao(dataInicial));
    setFabFabricacao(dataInicial);
    setFabValidade("");
    setFabValidades({});
    setFabLotesExtras({});
    setFabCategoria("fritos");
    setFabObservacao("");
  }
  function abrirHistorico(id?: string) {
    abrir("historico");
    setHistoricoId(id);
  }
  function fechar() {
    if (!operacaoEmCurso.current) setJanela(undefined);
  }
  function identificarEnvio(assinatura: string) {
    if (envio.current?.assinatura !== assinatura)
      envio.current = { assinatura, id: crypto.randomUUID() };
    return envio.current.id;
  }
  function erroGravacao(falha: unknown) {
    if (
      typeof falha === "object" &&
      falha !== null &&
      "code" in falha &&
      falha.code === "PGRST202"
    ) {
      return "A operação depende da instalação da rotina de lotes no banco.";
    }
    if (
      typeof falha === "object" &&
      falha !== null &&
      "code" in falha &&
      falha.code === "P0001" &&
      "message" in falha &&
      typeof falha.message === "string"
    )
      return falha.message;
    return falha instanceof Error
      ? falha.message
      : "O banco recusou a operação. Atualize os dados e confira o saldo.";
  }
  async function confirmarFabricacao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (erroFabricacao) {
      setErro(erroFabricacao);
      return;
    }
    const fingerprint = JSON.stringify({
      versao: 2,
      usuario: user?.id,
      lancamento: itensFabricacao,
      fabricacao: fabFabricacao,
      validade: fabValidade,
      codigoBase: fabCodigo,
      observacao: fabObservacao.trim(),
    });
    // A mesma tentativa mantém chave e fingerprint após timeout/erro de rede;
    // alterar qualquer dado cria uma nova intenção de lançamento.
    const chaveIdempotencia = identificarEnvio(fingerprint);
    await gravar(async () => {
      // E02.12.4.2: fabricação com custo histórico (0158) — mesma transação da
      // 0148, consumindo insumos por FEFO e gravando o custo do lote.
      const comCusto = await registrarFabricacaoComCusto({
        lancamento: itensFabricacao,
        fabricacao: fabFabricacao,
        validade: fabValidade,
        codigoBase: fabCodigo,
        chaveIdempotencia,
        fingerprint,
        observacao: fabObservacao.trim(),
      });
      if (comCusto.ok) {
        const lotes = comCusto.valor.lotes;
        if (lotes.length !== itensFabricacao.length)
          throw new Error("O banco não confirmou todos os lotes da fabricação múltipla.");
        const custoTotal = comCusto.valor.custos.reduce((soma, custo) => soma + (custo.custoTotal ?? 0), 0);
        const statusCusto = comCusto.valor.custos.some((custo) => custo.status !== "confirmado")
          ? "com custo incompleto"
          : "custo confirmado";
        toast.success(`Fabricação registrada: ${lotes.length} lotes, custo total ${custoTotal.toFixed(2)} (${statusCusto}).`);
        return;
      }
      if (!ehRpcAusente(comCusto.detalhe)) {
        throw new Error(comCusto.motivo === "rpc_falhou" ? "O banco recusou a fabricação com custo." : comCusto.motivo);
      }
      // Banco publicado sem a 0158: mantém a fabricação legada, sem custo.
      const resposta = await registrarFabricacaoMultipla({
        lancamento: itensFabricacao,
        fabricacao: fabFabricacao,
        validade: fabValidade,
        codigoBase: fabCodigo,
        chaveIdempotencia,
        fingerprint,
        observacao: fabObservacao.trim(),
      });
      if (resposta.error) throw resposta.error;
      const dado = resposta.data as { status?: unknown; total_lotes?: unknown } | null;
      if (dado?.status !== "registrado" || dado.total_lotes !== itensFabricacao.length)
        throw new Error("O banco não confirmou todos os lotes da fabricação múltipla.");
    }, `Fabricação registrada (${itensFabricacao.length} lotes).`);
  }

  async function gravar(executar: () => Promise<void>, mensagem: string) {
    if (operacaoEmCurso.current) return;
    operacaoEmCurso.current = true;
    setSalvando(true);
    setErro("");
    try {
      await executar();
      toast.success(mensagem);
      envio.current = null;
      setJanela(undefined);
      await refetch();
    } catch (falha) {
      setErro(erroGravacao(falha));
    } finally {
      operacaoEmCurso.current = false;
      setSalvando(false);
    }
  }
  async function registrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !tipo ||
      !produto ||
      !vinculado ||
      !user ||
      !podeMovimentar ||
      (tipo === "ajuste" && !admin)
    )
      return;
    const dados = new FormData(event.currentTarget);
    const ler = (nome: string) => String(dados.get(nome) ?? "").trim();
    const quantidade = ler("quantidade"),
      codigo = ler("codigo"),
      fabricacao = ler("fabricacao"),
      validade = ler("validade");
    const motivo = ler("motivo"),
      notas = ler("observacoes"),
      pedido = ler("pedido");
    const reserva = reservas.find((r) => r.id === ler("reserva"));
    const erroCampo = validarMovimentoSalgados({
      tipo,
      quantidade,
      codigo,
      fabricacao,
      validade,
      motivo,
      hoje,
      disponivel: disponivelUtil,
      lote: lote ? { ...lote, inutilizavel: loteVencidoComSaldo(lote, hoje) } : undefined,
      reserva,
      pedido,
    });
    if (erroCampo) {
      setErro(erroCampo);
      return;
    }
    if (tipo === "entrada" && lotes.some((l) => l.codigo.toLowerCase() === codigo.toLowerCase())) {
      setErro("Já existe um lote com este código para o sabor.");
      return;
    }
    const observacao = [motivo, notas].filter(Boolean).join(" · ");
    const id = identificarEnvio(
      JSON.stringify([
        chave,
        tipo,
        produto.id,
        quantidade,
        codigo,
        fabricacao,
        validade,
        loteId,
        pedido,
        reserva?.id,
        observacao,
      ]),
    );
    await gravar(async () => {
      if (tipo === "reserva") {
        if (!pedidos.some((p) => p.id === pedido))
          throw new Error("Selecione um pedido em produção.");
        const r = await supabase.rpc("reservar_estoque_atomica", {
          p_pedido_id: pedido,
          p_produto_id: produto.id,
          p_qtd: Number(quantidade),
        });
        if (r.error) throw r.error;
        if (r.data !== true) throw new Error("O pedido ou o saldo disponível mudou.");
        return;
      }
      if (tipo === "liberar") {
        if (!reservas.some((r) => r.pedidoId === pedido))
          throw new Error("Selecione um pedido com reserva pendente.");
        const r = await supabase.rpc("cancelar_pedido_atomico", {
          p_pedido_id: pedido,
          p_motivo: observacao || "Cancelamento pelo estoque",
        });
        if (r.error) throw r.error;
        if (
          !r.data ||
          typeof r.data !== "object" ||
          !("status" in r.data) ||
          !["cancelado", "ja_cancelado"].includes(String(r.data["status"]))
        )
          throw new Error("O pedido não pôde ser cancelado.");
        return;
      }
      const r = await supabase.rpc("movimentar_lote_salgado", {
        p_sabor: chave,
        p_produto: produto.id,
        p_tipo: tipo,
        p_quantidade: Number(quantidade),
        p_chave: id,
        ...(lote && (tipo === "perda" || tipo === "ajuste")
          ? { p_lote: lote.id, p_saldo_esperado: lote.restante }
          : {}),
        ...(tipo === "entrada"
          ? { p_codigo: codigo, p_fabricacao: fabricacao, p_validade: validade }
          : {}),
        ...(tipo === "retirada" && reserva ? { p_reserva: reserva.id } : {}),
        p_observacao: observacao,
      });
      if (r.error) throw r.error;
      if (r.data !== "registrado" && r.data !== "ja_registrado")
        throw new Error("A movimentação não foi confirmada.");
    }, "Movimentação confirmada no estoque.");
  }

  async function persistirOrdem(chaves: string[], acao: "salvar" | "restaurar") {
    if (!user || !admin) return;
    const resposta = await supabase.rpc("reordenar_sabores_estoque", {
      p_chaves: chaves,
      p_acao: acao,
    });
    if (resposta.error) {
      if (resposta.error.code === "PGRST202")
        throw new Error("A rotina de organização ainda não está instalada no banco.");
      throw resposta.error;
    }
    const dado: unknown = resposta.data;
    const status =
      typeof dado === "object" && dado !== null && "status" in dado ? String(dado.status) : "";
    if (!["ok", "sem_alteracao"].includes(status))
      throw new Error("O banco não confirmou a nova sequência.");
    toast.success(
      acao === "salvar" ? "Sequência dos sabores salva." : "Sequência anterior restaurada.",
    );
    setOrganizando(false);
    await refetch();
  }

  return (
    <div
      data-testid="estoque-salgados"
      className={
        visao === "Visão geral"
          ? "neia-a01 est-salgados-painel e02-7-paleta"
          : "neia-a01 est-salgados-painel visual-v01 e02-7-paleta"
      }
    >
      <CabecalhoE02
        icone={Snowflake}
        titulo={visao === "Visão geral" ? "Estoque de Salgados" : "Estoque de Salgados — " + visao}
        descricao="Controle por sabor, lotes, reservas e movimentações."
        acoes={
          <div className="est-salgados-cabecalho-acoes">
            <button className="e02-7-btn e02-7-btn-ouro" onClick={() => abrir("entrada")}>
              <Plus size={19} /> Entrada de estoque
            </button>
            <button className="e02-7-btn e02-7-btn-ouro" onClick={() => abrir("perda")}>
              <MinusCircle size={17} /> Registrar perda
            </button>
            <button className="e02-7-btn" onClick={() => abrir("ajuste")}>
              <ClipboardList size={17} /> Inventário
            </button>
            <button className="e02-7-btn" onClick={() => abrir("fabricacao")}>
              <Package size={17} /> Fabricação múltipla
            </button>
            {admin && (
              <button className="e02-7-btn" onClick={() => setOrganizando(true)}>
                <ListOrdered size={17} /> Organizar sabores
              </button>
            )}
          </div>
        }
      />
      {!ehModoDemo() && (
        <AbasE02
          abas={visoesEstoque}
          ativa={visao}
          ariaLabel="Visões do estoque"
          onSelecionar={(item) => setVisao(item as VisaoEstoque)}
        />
      )}
      {isPending && <p role="status">Carregando estoque e reservas…</p>}
      {isError && (
        <p role="alert">
          Não foi possível consultar o estoque.{" "}
          <button onClick={() => void refetch()}>Tentar novamente</button>
        </p>
      )}
      {!isPending && !isError && visao !== "Visão geral" && (
        <EstoqueVisualV01
          key={visao}
          visao={visao}
          linhas={linhas}
          hoje={hoje}
          confirmado={(sabor) =>
            !!sabor.produto && idsConfirmados.get(sabor.chave) === sabor.produto.id
          }
          produtosParaVinculo={(produtos ?? []).map((produto) => ({
            id: produto.id,
            nome: String(produto.nome ?? ""),
          }))}
          onConfirmarVinculo={onConfirmarVinculo}
          vinculos={vinculos}
          persistidos={[...vinculosPersistidos.keys()]}
          podeMovimentar={podeMovimentar}
          abrirCadastroVinculos={(nome) => onProdutos(nome)}
          abrirPerda={() => abrir("perda")}
          abrirInventario={() => abrir("ajuste")}
          abrirMovimentos={() => setVisao("Movimentações e Histórico")}
          abrirProduto={(sabor) => abrir("detalhes", sabor)}
          pedidoLabel={pedidoLabel}
          historicoProdutos={historicoProdutos}
          formatoData={formatarData}
          pedidosParaPeriodo={(data?.pedidos ?? []).map((pedido) => ({
            id: pedido.id,
            data: pedido.agendado_para ?? pedido.prazo_prometido_em ?? pedido.created_at,
          }))}
        />
      )}
      {!isPending && !isError && visao === "Visão geral" && (
        <>
          <EstoqueCategorias
            sabores={linhas}
            cadastrados={
              linhas.filter((s) => !!s.produto && idsConfirmados.get(s.chave) === s.produto.id)
                .length
            }
            acoes={{
              onVer: (sabor) => abrir("detalhes", sabor),
              onHistorico: abrirHistorico,
              onInventario: (id) =>
                abrir("ajuste", linhas.find((s) => s.produto?.id === id)?.chave),
            }}
          />
          <div className="est-salgados-cabecalho-acoes est-salgados-secundarias">
            <button onClick={() => abrir("movimentos")}>
              <ArrowLeftRight size={17} /> Movimentações
            </button>
            <button onClick={() => abrir("alertas")}>
              <Bell size={17} /> Alertas
            </button>
            <button onClick={() => abrir("ajuda")}>
              <CircleHelp size={17} /> Ajuda
            </button>
            {admin && (
              <button onClick={() => abrir("conferencia")}>
                <ClipboardList size={17} /> Conferência de cadastros
              </button>
            )}
          </div>
        </>
      )}

      {tipo && (
        <JanelaEstoque
          key={tipo}
          titulo={operacoesSalgados[tipo]}
          descricao="Controle por unidade e lote."
          fechar={fechar}
        >
          <form className="neia-a01-form" onSubmit={(event) => void registrar(event)}>
            <div className="est-dialog-grid">
              <label>
                Categoria
                <select
                  value={selecionado?.categoria ?? ""}
                  onChange={(e) => {
                    setChave(linhas.find((s) => s.categoria === e.target.value)?.chave ?? "");
                    setLoteId("");
                    setContado("");
                    setErro("");
                  }}
                >
                  <option value="">Selecione</option>
                  {categoriasSaboresEstoque.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Sabor oficial
                <select
                  required
                  value={chave}
                  onChange={(e) => {
                    setChave(e.target.value);
                    setLoteId("");
                    setContado("");
                    setErro("");
                  }}
                >
                  <option value="">Selecione</option>
                  {linhas
                    .filter((s) => !selecionado || s.categoria === selecionado.categoria)
                    .map((s) => (
                      <option key={s.chave} value={s.chave}>
                        {s.nome}
                      </option>
                    ))}
                </select>
              </label>
              {(tipo === "perda" || tipo === "ajuste") && (
                <label>
                  Lote
                  <select required value={loteId} onChange={(e) => setLoteId(e.target.value)}>
                    <option value="">Selecione um lote</option>
                    {lotes
                      .filter((l) =>
                        tipo === "ajuste"
                          ? !loteVencidoComSaldo(l, hoje) &&
                            l.status !== "vencido" &&
                            (!l.validade || l.validade >= hoje)
                          : l.restante > 0,
                      )
                      .map((l) => (
                        <option value={l.id} key={l.id}>
                          {l.codigo} · {l.restante} un.
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {tipo !== "liberar" && (
                <label>
                  {tipo === "ajuste" ? "Quantidade contada (un.)" : "Quantidade (un.)"}
                  <input
                    name="quantidade"
                    type="number"
                    required
                    step={1}
                    min={tipo === "ajuste" ? 0 : 1}
                    max={2147483647}
                    value={contado}
                    onChange={(e) => setContado(e.target.value)}
                  />
                </label>
              )}
              {tipo === "entrada" && (
                <>
                  <label>
                    Código do lote
                    <input name="codigo" required maxLength={80} />
                  </label>
                  <label>
                    Data de fabricação
                    <input name="fabricacao" type="date" required max={hoje} />
                  </label>
                  <label>
                    Data de validade
                    <input name="validade" type="date" required min={hoje} />
                  </label>
                </>
              )}
              {tipo === "retirada" && (
                <label>
                  Vínculo da retirada
                  <select name="reserva">
                    <option value="">Retirada avulsa (saldo disponível, FEFO)</option>
                    {reservas.map((r) => (
                      <option value={r.id} key={r.id}>
                        {pedidoLabel(r.pedidoId)} · {r.pendente} un.
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(tipo === "reserva" || tipo === "liberar") && (
                <label>
                  Pedido
                  <select name="pedido" required>
                    <option value="">Selecione</option>
                    {(tipo === "reserva"
                      ? pedidos.map((p) => p.id)
                      : [...new Set(reservas.map((r) => r.pedidoId))]
                    ).map((id) => (
                      <option key={id} value={id}>
                        {pedidoLabel(id)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Responsável autenticado
                <input readOnly value={responsavel} />
              </label>
              {tipo === "perda" && (
                <label>
                  Data e horário
                  <input readOnly value={horaLoja.format(new Date())} />
                </label>
              )}
            </div>
            {tipo === "perda" && lote && (
              <p className="est-dialog-saldo">
                Físico no lote <strong>{lote.restante}</strong> · Reservado do sabor{" "}
                <strong>{produto?.reservado ?? 0}</strong> · Disponível protegido{" "}
                <strong>{Math.max(0, disponivelUtil)}</strong>
              </p>
            )}
            {tipo === "perda" &&
              lote &&
              contado !== "" &&
              Number(contado) > Math.max(0, disponivelUtil) && (
                <p role="alert" className="est-dialog-alerta">
                  Esta perda compromete reservas ativas. O registro só é permitido após regularizar
                  os compromissos; as reservas não são liberadas silenciosamente.
                </p>
              )}
            {tipo === "ajuste" && (
              <p className="est-dialog-saldo">
                Saldo registrado <strong>{lote?.restante ?? "—"}</strong> · Contado{" "}
                <strong>{contado === "" ? "—" : contado}</strong> · Diferença{" "}
                <strong>{lote && contado !== "" ? Number(contado) - lote.restante : "—"}</strong> ·
                Reservado <strong>{produto?.reservado ?? 0}</strong> · Disponível{" "}
                <strong>{Math.max(0, disponivelUtil)}</strong> →{" "}
                <strong>
                  {lote && contado !== ""
                    ? Math.max(0, Number(contado) - (produto?.reservado ?? 0))
                    : "—"}
                </strong>{" "}
                · Autorização {admin ? "Administrador" : "Necessário perfil administrador"}
              </p>
            )}
            {tipo === "liberar" && (
              <p>
                Esta ação cancela o pedido e libera somente as reservas que ainda não foram
                consumidas.
              </p>
            )}
            {(tipo === "perda" || tipo === "ajuste") && (
              <label>
                {tipo === "perda" ? "Motivo da perda" : "Justificativa"}
                <input name="motivo" required maxLength={200} />
              </label>
            )}
            <label>
              Observações
              <textarea name="observacoes" maxLength={300} rows={2} />
            </label>
            {!vinculado && (
              <p role="status">
                {selecionado
                  ? "A confirmação fica disponível quando o cadastro oficial do sabor estiver vinculado."
                  : "Selecione um sabor oficial para conferir o vínculo de estoque."}
              </p>
            )}
            {vinculado && (!podeMovimentar || (tipo === "ajuste" && !admin)) && (
              <p role="status">Seu perfil não tem autorização para confirmar esta operação.</p>
            )}
            {erro && <p role="alert">{erro}</p>}
            <div className="est-dialog-acoes">
              <button type="button" onClick={fechar}>
                Fechar
              </button>
              <button
                className="neia-a01-dourado"
                disabled={
                  salvando || !vinculado || !podeMovimentar || (tipo === "ajuste" && !admin)
                }
              >
                {salvando
                  ? "Confirmando…"
                  : tipo === "perda"
                    ? "Confirmar perda"
                    : tipo === "ajuste"
                      ? "Confirmar ajuste"
                      : "Confirmar operação"}
              </button>
            </div>
          </form>
        </JanelaEstoque>
      )}
      {janela === "fabricacao" && (
        <JanelaEstoque
          titulo="Fabricação múltipla"
          descricao="Os 26 sabores oficiais permanecem disponíveis; uma confirmação registra somente os lotes preenchidos."
          fechar={fechar}
          classe="est-fabricacao-dialogo"
        >
          <form
            className="neia-a01-form est-fabricacao-form"
            onSubmit={(event) => void confirmarFabricacao(event)}
          >
            <div className="est-fabricacao-topo">
              <div className="est-dialog-grid">
                <label>
                  Responsável autenticado
                  <input readOnly value={responsavel} />
                </label>
                <label>
                  Data de fabricação
                  <input
                    required
                    name="fab_fabricacao"
                    type="date"
                    max={hoje}
                    value={fabFabricacao}
                    onChange={(event) => {
                      setFabFabricacao(event.target.value);
                      setFabCodigo(gerarBaseLoteFabricacao(event.target.value));
                      setErro("");
                    }}
                  />
                </label>
                <label>
                  Validade padrão dos lotes
                  <input
                    required
                    name="fab_validade"
                    type="date"
                    min={fabFabricacao > hoje ? fabFabricacao : hoje}
                    value={fabValidade}
                    onChange={(event) => {
                      setFabValidade(event.target.value);
                      setErro("");
                    }}
                  />
                </label>
                <label>
                  Base única gerada automaticamente
                  <input readOnly name="fab_codigo" value={fabCodigo} maxLength={48} />
                </label>
              </div>

              <div
                className="est-fabricacao-categorias"
                role="tablist"
                aria-label="Categorias da fabricação"
              >
                {categoriasSaboresEstoque.map((categoria) => {
                  const preenchidos = contarSaboresFabricacao(categoria.id);
                  return (
                    <button
                      key={categoria.id}
                      type="button"
                      role="tab"
                      aria-selected={fabCategoria === categoria.id}
                      data-ativo={fabCategoria === categoria.id ? "true" : undefined}
                      onClick={() => setFabCategoria(categoria.id)}
                    >
                      <strong>{categoria.nome}</strong>
                      <span>
                        {numero.format(totalCategoriaFabricacao(categoria.id))} un. · {preenchidos}{" "}
                        {preenchidos === 1 ? "sabor" : "sabores"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="est-fabricacao-conteudo">
              <section
                className="est-fabricacao-sabores"
                aria-label="Sabores da categoria selecionada"
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  const origem = event.target as HTMLInputElement;
                  if (!origem.dataset["fabricacaoQuantidade"]) return;
                  event.preventDefault();
                  const campos = Array.from(
                    event.currentTarget.querySelectorAll<HTMLInputElement>(
                      "input[data-fabricacao-quantidade]",
                    ),
                  );
                  const proximo = campos[campos.indexOf(origem) + 1];
                  if (proximo) proximo.focus();
                  else
                    origem.form
                      ?.querySelector<HTMLTextAreaElement>('[name="fab_observacao"]')
                      ?.focus();
                }}
              >
                <div className="est-fabricacao-linhas-cabecalho" aria-hidden>
                  <span>Sabor</span>
                  <span>Quantidade (un.)</span>
                  <span>Validade individual · vazia = padrão</span>
                </div>
                {saboresFabricacao
                  .filter((sabor) => sabor.categoria === fabCategoria)
                  .flatMap((sabor) =>
                    [1, ...(fabLotesExtras[sabor.chave] ?? [])].map((sequencia) => {
                      const identidadeConfirmada = !!identidadesCanonicas.get(sabor.chave);
                      const extras = fabLotesExtras[sabor.chave] ?? [];
                      const campo = sequencia === 1 ? sabor.chave : `${sabor.chave}:${sequencia}`;
                      const rotulo =
                        sequencia === 1 ? sabor.nome : `${sabor.nome}, lote ${sequencia}`;
                      return (
                        <article className="est-fabricacao-sabor" key={campo}>
                          <div className="est-fabricacao-sabor-identidade">
                            <strong>{rotulo}</strong>
                            {contratoDisponivel && !identidadeConfirmada && (
                              <small>Vínculo pendente</small>
                            )}
                          </div>
                          <label>
                            <span>Quantidade</span>
                            <input
                              name={`qtd_${campo}`}
                              data-fabricacao-quantidade="true"
                              aria-label={`Quantidade de ${rotulo}`}
                              type="number"
                              min={1}
                              max={2147483647}
                              step={1}
                              inputMode="numeric"
                              value={qtds[campo] ?? ""}
                              onChange={(event) => {
                                setQtds((atual) => ({ ...atual, [campo]: event.target.value }));
                                setErro("");
                              }}
                            />
                          </label>
                          <label>
                            <span>Validade individual</span>
                            <input
                              aria-label={`Validade individual de ${rotulo}`}
                              title="Vazia = validade padrão"
                              type="date"
                              min={fabFabricacao > hoje ? fabFabricacao : hoje}
                              value={fabValidades[campo] ?? ""}
                              onChange={(event) => {
                                setFabValidades((atual) => ({
                                  ...atual,
                                  [campo]: event.target.value,
                                }));
                                setErro("");
                              }}
                            />
                          </label>
                          {sequencia === 1 ? (
                            permiteLotesExtras &&
                            identidadeConfirmada &&
                            (extras.at(-1) ?? 1) < 64 && (
                              <button
                                type="button"
                                className="e02-7-btn"
                                aria-label={`Adicionar lote de ${sabor.nome}`}
                                onClick={() =>
                                  setFabLotesExtras({
                                    ...fabLotesExtras,
                                    [sabor.chave]: [...extras, (extras.at(-1) ?? 1) + 1],
                                  })
                                }
                              >
                                + Lote
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              className="e02-7-btn"
                              aria-label={`Remover ${rotulo}`}
                              onClick={() => {
                                setFabLotesExtras({
                                  ...fabLotesExtras,
                                  [sabor.chave]: extras.filter((id) => id !== sequencia),
                                });
                                setQtds({ ...qtds, [campo]: "" });
                                setFabValidades({ ...fabValidades, [campo]: "" });
                                setErro("");
                              }}
                            >
                              Remover
                            </button>
                          )}
                        </article>
                      );
                    }),
                  )}
              </section>

              <label>
                Observações
                <textarea
                  name="fab_observacao"
                  value={fabObservacao}
                  onChange={(event) => setFabObservacao(event.target.value)}
                  maxLength={300}
                  rows={2}
                />
              </label>

              <section className="est-fabricacao-resumo" aria-label="Resumo antes da confirmação">
                <h3>Resumo antes da confirmação</h3>
                {itensValidosFabricacao.length ? (
                  <ul>
                    {itensValidosFabricacao.map((item) => {
                      const sabor = saboresFabricacao.find(
                        (oficial) => oficial.chave === item.sabor,
                      )!;
                      return (
                        <li key={`${item.sabor}:${item.sequencia}`}>
                          <strong>{sabor.nome}</strong> · {numero.format(item.quantidade)} un. ·
                          validade {formatarData(item.validade || fabValidade)}
                          <br />
                          <code>{codigoLoteFabricacao(fabCodigo, item.sabor, item.sequencia)}</code>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p>Nenhum lote preenchido. Quantidades em branco não geram estoque.</p>
                )}
                <p>
                  Confirmação única e transacional de {itensValidosFabricacao.length}{" "}
                  {itensValidosFabricacao.length === 1 ? "lote" : "lotes"}, totalizando{" "}
                  {numero.format(totalFabricacao)} unidades.
                </p>
              </section>
            </div>

            <footer className="est-fabricacao-rodape">
              <div className="est-dialog-saldos">
                <div>
                  <span>Total desta categoria</span>
                  <strong>{numero.format(totalCategoriaFabricacao(fabCategoria))} un.</strong>
                </div>
                <div>
                  <span>Sabores preenchidos</span>
                  <strong>{contarSaboresFabricacao()} de 26</strong>
                </div>
                <div>
                  <span>Total geral</span>
                  <strong>{numero.format(totalFabricacao)} un.</strong>
                </div>
              </div>
              {erroFabricacao && <p role="status">{erroFabricacao}</p>}
              {erro && <p role="alert">{erro}</p>}
              <div className="est-dialog-acoes">
                <button type="button" onClick={fechar}>
                  Fechar
                </button>
                <button
                  className="neia-a01-dourado"
                  disabled={salvando || !!erroFabricacao}
                  title={erroFabricacao ?? "Confirmar o lançamento múltiplo"}
                >
                  {salvando ? "Confirmando…" : "Confirmar fabricação"}
                </button>
              </div>
            </footer>
          </form>
        </JanelaEstoque>
      )}
      {janela === "detalhes" && selecionado && situacao && (
        <JanelaEstoque
          titulo={selecionado.nome}
          descricao="Saldos por unidade, validade e movimentações."
          fechar={fechar}
        >
          <div className="est-dialog-saldos">
            <FotoSabor imagem={selecionado.imagem} />
            {[
              ["Físico", situacao.fisico],
              ["Reservado", situacao.reservado],
              ["Disponível", situacao.disponivel],
              ["Estoque mínimo", situacao.minimo],
            ].map(([label, saldo]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{formatarQuantidade(saldo as number | null)}</strong>
              </div>
            ))}
          </div>
          <DarkTable
            className="est-dialog-tabela"
            colunas={["Lote", "Saldo", "Validade", "Custo unitário", "Situação"]}
            vazio={!lotes.length ? "Nenhum lote cadastrado para este sabor." : undefined}
          >
            {lotes.map((l) => {
              const custo = custoPorLote.get(l.id);
              return (
                <DarkTableRow key={l.id}>
                  <td>{l.codigo}</td>
                  <td>{l.restante}</td>
                  <td>{formatarData(l.validade)}</td>
                  <td>
                    {custo
                      ? `${custo.custo_unitario != null ? custo.custo_unitario.toFixed(4) : "—"} (${custo.status})`
                      : "—"}
                  </td>
                  <td>
                    {loteVencidoComSaldo(l, hoje)
                      ? "Vencido"
                      : alertaValidade(l.validade, hoje) && l.restante > 0
                        ? "Próximo do vencimento"
                        : l.restante === 0
                          ? "Esgotado"
                          : "Em estoque"}
                  </td>
                </DarkTableRow>
              );
            })}
          </DarkTable>
          {reservas.length > 0 && (
            <details>
              <summary>Reservas pendentes</summary>
              <ul className="est-dialog-lista">
                {reservas.map((r) => (
                  <li key={r.id}>
                    {pedidoLabel(r.pedidoId)} · {r.quantidade} reservadas · {r.consumido} retiradas
                    · {r.pendente} pendentes
                  </li>
                ))}
              </ul>
            </details>
          )}
          <div className="est-dialog-acoes">
            <button onClick={() => abrirHistorico(produto?.id)}>Histórico e movimentações</button>
            {podeMovimentar && (
              <button onClick={() => abrir("movimentos")}>Operações de estoque</button>
            )}
            {admin && <button onClick={() => abrir("foto")}>Editar produto e foto</button>}
          </div>
        </JanelaEstoque>
      )}
      {janela === "historico" && (
        <JanelaEstoque
          titulo="Histórico de estoque"
          descricao="Consulte o registro de movimentações por sabor e lote."
          fechar={fechar}
        >
          <HistoricoSalgados produtos={historicoProdutos} inicial={historicoId} />
        </JanelaEstoque>
      )}
      {janela === "movimentos" && (
        <JanelaEstoque
          titulo="Movimentações de estoque"
          descricao="Escolha a ação que deseja conferir."
          fechar={fechar}
        >
          <div className="est-dialog-acoes">
            {Object.entries(operacoesSalgados).map(([id, nome]) => (
              <button key={id} onClick={() => abrir(id as OperacaoSalgados)}>
                {nome}
              </button>
            ))}
            <button onClick={() => abrirHistorico(produto?.id)}>Consultar histórico</button>
          </div>
        </JanelaEstoque>
      )}
      {janela === "alertas" && (
        <JanelaEstoque
          titulo="Alertas do estoque de salgados"
          descricao="A análise usa somente os saldos, lotes e reservas disponíveis."
          fechar={fechar}
        >
          <p>
            {linhas.filter((s) => s.situacao.fisico === null).length} sabores sem dados operacionais
            de estoque.
          </p>
          <ul className="est-dialog-lista">
            {linhas
              .filter(
                (s) => s.situacao.fisico !== null && s.situacao.alertas.some((a) => a !== "normal"),
              )
              .map((s) => (
                <li key={s.chave}>
                  <strong>{s.nome}</strong> ·{" "}
                  {s.situacao.alertas.map((a) => situacoesSalgados[a].texto).join(" · ")}
                  {s.situacao.abaixo &&
                    s.situacao.minimo !== null &&
                    s.situacao.disponivel !== null && (
                      <span>
                        {" "}
                        · Reposição sugerida{" "}
                        {numero.format(s.situacao.minimo - s.situacao.disponivel)} un.
                      </span>
                    )}
                </li>
              ))}
          </ul>
        </JanelaEstoque>
      )}
      {janela === "ajuda" && (
        <JanelaEstoque
          titulo="Como funciona o estoque"
          descricao="Reservas, retirada e validade."
          fechar={fechar}
        >
          <ul className="est-dialog-lista">
            <li>O disponível é o físico menos o reservado.</li>
            <li>
              A confirmação do pedido reserva as unidades. A retirada do freezer dá baixa no físico.
            </li>
            <li>O cancelamento libera apenas a parte da reserva ainda não consumida.</li>
            <li>Use primeiro os lotes aptos que vencem mais cedo (FEFO).</li>
            <li>Um sabor precisa de vínculo oficial para registrar movimentações.</li>
          </ul>
        </JanelaEstoque>
      )}
      {janela === "conferencia" && admin && (
        <JanelaEstoque
          titulo="Conferência de cadastros"
          descricao="Produtos comerciais e antigos, fora da movimentação diária de sabores."
          fechar={fechar}
        >
          <ul className="est-dialog-lista">
            {legados.map((p) => (
              <li key={p.id}>
                <span>
                  <strong>{p.nome}</strong> · {p.categorias.nome}
                </span>{" "}
                <button onClick={() => abrirHistorico(p.id)}>Histórico</button>
              </li>
            ))}
          </ul>
          {!legados.length && <p>Nenhum produto para conferência.</p>}
          <div className="est-dialog-acoes">
            <button onClick={() => onProdutos()}>Abrir Cadastro de Produtos</button>
          </div>
        </JanelaEstoque>
      )}
      {janela === "foto" && selecionado && admin && (
        <JanelaEstoque titulo="Editar produto e foto" descricao={selecionado.nome} fechar={fechar}>
          <form
            className="neia-a01-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!vinculado || !produto) return;
              const url = String(new FormData(event.currentTarget).get("foto") ?? "").trim();
              if (url && !/^https:\/\//i.test(url)) {
                setErro("Informe um endereço de imagem HTTPS.");
                return;
              }
              void gravar(async () => {
                const r = await supabase
                  .from("produtos")
                  .update({ imagem_url: url || null })
                  .eq("id", produto.id)
                  .select("id")
                  .single();
                if (r.error || r.data?.id !== produto.id)
                  throw r.error ?? new Error("A atualização não foi confirmada.");
              }, "Foto do produto atualizada.");
            }}
          >
            <FotoSabor imagem={selecionado.imagem} />
            <label>
              Endereço HTTPS da foto
              <input
                name="foto"
                type="url"
                defaultValue={produto?.imagem_url ?? ""}
                disabled={!vinculado}
              />
            </label>
            {!vinculado && <p>Vincule o sabor oficial para editar o produto e a foto.</p>}
            {erro && <p role="alert">{erro}</p>}
            <div className="est-dialog-acoes">
              {vinculado && produto && (
                <button type="button" onClick={() => onProdutos(produto.nome)}>
                  Editar cadastro completo
                </button>
              )}
              <button className="neia-a01-dourado" disabled={!vinculado || salvando}>
                Salvar foto
              </button>
            </div>
          </form>
        </JanelaEstoque>
      )}

      {organizando && admin && (
        <OrganizadorSabores
          sabores={linhas}
          fechar={() => setOrganizando(false)}
          persistir={persistirOrdem}
        />
      )}
    </div>
  );
}
