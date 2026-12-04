import { useState, type ReactNode } from "react";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  History,
  Package,
  TriangleAlert,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  BarraFiltrosE02,
  CampoE02,
  DetalheCabecalhoE02,
  IndicadorE02,
  ListaInfoE02,
  PainelE02,
  SecaoDetalheE02,
  SeloE02,
  VazioE02,
} from "@/components/admin/e02-7-layout";
import { categoriasSaboresEstoque } from "@/lib/catalogo-sabores-estoque";
import {
  agruparMovimentacoesSalgados,
  calcularIndicadoresMovimentacoes,
  naturezaMovimentacao,
  operacoesMovimentacao,
  tiposDoFiltroOperacao,
  type MovimentoSalgado,
  type TipoMovimentacao,
} from "@/lib/movimentacoes-salgados";

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const numero = new Intl.NumberFormat("pt-BR");
const tomOperacao: Record<string, "verde" | "vermelho" | "ouro" | "azul" | "cinza"> = {
  entrada_manual: "verde",
  entrada_producao: "verde",
  perda: "vermelho",
  vencimento: "vermelho",
  ajuste: "ouro",
  venda: "azul",
  reserva: "azul",
  liberacao: "cinza",
  cancelamento: "cinza",
  devolucao: "cinza",
  degustacao: "cinza",
};

/** Data de Brasília no formato aaaa-mm-dd, sem depender do fuso do navegador. */
function dataBrasilia(offsetDias = 0) {
  const agora = new Date();
  agora.setDate(agora.getDate() + offsetDias);
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function HistoricoSalgados({
  produtos,
  inicial,
  tipoInicial,
  painel,
  acoes,
}: {
  produtos: { id: string; nome: string; categoria?: string | undefined }[];
  inicial?: string | undefined;
  tipoInicial?: TipoMovimentacao | undefined;
  painel?: "Movimentações e Histórico" | "Movimentações" | "Histórico" | "Perdas" | "Inventário";
  acoes?: ReactNode;
}) {
  const [sabor, setSabor] = useState(inicial ?? "");
  const [categoria, setCategoria] = useState("");
  const [operacao, setOperacao] = useState<string>(tipoInicial ?? "");
  const [lote, setLote] = useState("");
  const [pedido, setPedido] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [atalho, setAtalho] = useState<"hoje" | "7" | "30" | "personalizado" | "">("");
  const [pagina, setPagina] = useState(0);
  const [selecaoId, setSelecaoId] = useState<string>();
  const [expandidos, setExpandidos] = useState<Record<string, boolean>>({});
  const ids = produtos
    .filter((produto) => !sabor || produto.id === sabor)
    .filter((produto) => !categoria || produto.categoria === categoria)
    .map((produto) => produto.id);
  const invalido = !!inicio && !!fim && inicio > fim;
  const resultado = useQuery({
    queryKey: ["historico-salgados-unificado", ids, lote, pedido, responsavel, inicio, fim],
    enabled: !!ids.length && !invalido,
    queryFn: async ({ signal }) => {
      const vazio = () => ({
        movimentos: [] as MovimentoSalgado[],
        nomes: new Map<string, string>(),
        pedidos: new Map<string, string>(),
      });
      let loteIds: string[] | undefined;
      let responsavelIds: string[] | undefined;
      let referenciaIds: string[] | undefined;
      if (lote.trim()) {
        const codigos = await supabase
          .from("lotes")
          .select("id")
          .in("produto_id", ids)
          .eq("codigo", lote.trim())
          .abortSignal(signal);
        if (codigos.error) throw codigos.error;
        if (!codigos.data.length) return vazio();
        loteIds = codigos.data.map((item) => item.id);
      }
      if (responsavel.trim()) {
        const perfis = await supabase
          .from("profiles")
          .select("id")
          .ilike(
            "nome",
            "%" + responsavel.trim().replaceAll("%", "\\%").replaceAll("_", "\\_") + "%",
          )
          .abortSignal(signal);
        if (perfis.error) throw perfis.error;
        if (!perfis.data.length) return vazio();
        responsavelIds = perfis.data.map((perfil) => perfil.id);
      }
      if (pedido.trim()) {
        const termo = pedido.trim().replace(/^#/, "");
        const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (!/^\d+$/.test(termo) && !uuid.test(termo)) return vazio();
        let consultaPedido = supabase.from("pedidos").select("id, numero");
        consultaPedido = /^\d+$/.test(termo)
          ? consultaPedido.eq("numero", Number(termo))
          : consultaPedido.eq("id", termo);
        const pedidosEncontrados = await consultaPedido.abortSignal(signal);
        if (pedidosEncontrados.error) throw pedidosEncontrados.error;
        if (!pedidosEncontrados.data.length) return vazio();
        const pedidoIds = pedidosEncontrados.data.map((item) => item.id);
        const reservas = await supabase
          .from("reservas_estoque")
          .select("id")
          .in("pedido_id", pedidoIds)
          .abortSignal(signal);
        if (reservas.error) throw reservas.error;
        referenciaIds = [...pedidoIds, ...reservas.data.map((reserva) => reserva.id)];
      }

      const consultarPagina = (deslocamento: number) => {
        let consulta = supabase
          .from("estoque_movimentacoes")
          .select(
            "id, produto_id, usuario_id, tipo, quantidade, saldo_anterior, saldo_posterior, observacao, created_at, referencia_id, referencia_tipo, lote_id, lotes(codigo, validade, produzido_em)",
          )
          .in("produto_id", ids);
        if (inicio) consulta = consulta.gte("created_at", inicio + "T00:00:00-03:00");
        if (fim) consulta = consulta.lte("created_at", fim + "T23:59:59.999999-03:00");
        if (loteIds) consulta = consulta.in("lote_id", loteIds);
        if (responsavelIds) consulta = consulta.in("usuario_id", responsavelIds);
        if (referenciaIds) consulta = consulta.in("referencia_id", referenciaIds);
        return consulta
          .order("created_at", { ascending: false })
          .order("id")
          .range(deslocamento, deslocamento + 999)
          .abortSignal(signal);
      };

      // O indicador e a paginação visual usam o MESMO conjunto completo do
      // período. O limite de 1.000 é apenas transporte; todas as páginas são lidas.
      const movimentos: MovimentoSalgado[] = [];
      for (let deslocamento = 0; ; deslocamento += 1000) {
        const { data, error } = await consultarPagina(deslocamento);
        if (error) throw error;
        movimentos.push(...(data as MovimentoSalgado[]));
        if (data.length < 1000) break;
      }

      const autores = [...new Set(movimentos.flatMap((m) => (m.usuario_id ? [m.usuario_id] : [])))];
      const nomes = new Map<string, string>();
      for (let indice = 0; indice < autores.length; indice += 100) {
        const perfis = await supabase
          .from("profiles")
          .select("id, nome")
          .in("id", autores.slice(indice, indice + 100))
          .abortSignal(signal);
        if (perfis.error) throw perfis.error;
        for (const perfil of perfis.data) nomes.set(perfil.id, perfil.nome);
      }

      const referencias = [
        ...new Set(movimentos.flatMap((m) => (m.referencia_id ? [m.referencia_id] : []))),
      ];
      const reservasPorId = new Map<string, string>();
      for (let indice = 0; indice < referencias.length; indice += 100) {
        const reservas = await supabase
          .from("reservas_estoque")
          .select("id, pedido_id")
          .in("id", referencias.slice(indice, indice + 100))
          .abortSignal(signal);
        if (reservas.error) throw reservas.error;
        for (const reserva of reservas.data) reservasPorId.set(reserva.id, reserva.pedido_id);
      }
      const pedidoIds = [
        ...new Set([
          ...referencias.filter((id) => !reservasPorId.has(id)),
          ...reservasPorId.values(),
        ]),
      ];
      const numerosPedidos = new Map<string, string>();
      for (let indice = 0; indice < pedidoIds.length; indice += 100) {
        const pedidos = await supabase
          .from("pedidos")
          .select("id, numero")
          .in("id", pedidoIds.slice(indice, indice + 100))
          .abortSignal(signal);
        if (pedidos.error) throw pedidos.error;
        for (const item of pedidos.data) numerosPedidos.set(item.id, `#${item.numero}`);
      }
      const pedidosPorReferencia = new Map<string, string>();
      for (const [reservaId, pedidoId] of reservasPorId) {
        const rotulo = numerosPedidos.get(pedidoId);
        if (rotulo) pedidosPorReferencia.set(reservaId, rotulo);
      }
      for (const [pedidoId, rotulo] of numerosPedidos) pedidosPorReferencia.set(pedidoId, rotulo);
      return { movimentos, nomes, pedidos: pedidosPorReferencia };
    },
  });
  const movimentos = resultado.data?.movimentos ?? [];
  const tiposFiltro = tiposDoFiltroOperacao(operacao);
  const movimentosFiltrados = tiposFiltro
    ? movimentos.filter((movimento) => tiposFiltro.includes(movimento.tipo))
    : movimentos;
  const lancamentos = agruparMovimentacoesSalgados(movimentosFiltrados);
  const totalPaginas = Math.max(1, Math.ceil(lancamentos.length / 25));
  const paginaSegura = Math.min(pagina, totalPaginas - 1);
  const registrosPagina = lancamentos.slice(paginaSegura * 25, paginaSegura * 25 + 25);
  const primeiro = registrosPagina[0];
  const grupoSelecionado = registrosPagina.find(
    (grupo) => grupo.fabricacao && grupo.id === selecaoId,
  );
  const fabricacaoDetalhe =
    grupoSelecionado ?? (!selecaoId && primeiro?.fabricacao ? primeiro : undefined);
  const selecionado = fabricacaoDetalhe
    ? undefined
    : (movimentosFiltrados.find((movimento) => movimento.id === selecaoId) ??
      primeiro?.movimentos[0]);
  const indicadores = calcularIndicadoresMovimentacoes(movimentos);
  const alterar =
    (setter: (valor: string) => void) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setPagina(0);
      setSelecaoId(undefined);
      setter(event.target.value);
    };
  const aplicarAtalho = (tipo: "hoje" | "7" | "30" | "personalizado") => {
    setPagina(0);
    setSelecaoId(undefined);
    setAtalho(tipo);
    if (tipo === "personalizado") return;
    const dias = tipo === "hoje" ? 0 : tipo === "7" ? -6 : -29;
    setInicio(dataBrasilia(dias));
    setFim(dataBrasilia(0));
  };
  const nomeSabor = (produtoId: string) =>
    produtos.find((produto) => produto.id === produtoId)?.nome ?? "Sabor indisponível";
  const nomeResponsavel = (usuarioId: string | null) =>
    (usuarioId && resultado.data?.nomes.get(usuarioId)) || "—";
  const nomePedido = (movimento: MovimentoSalgado) =>
    (movimento.referencia_id && resultado.data?.pedidos.get(movimento.referencia_id)) || "—";
  const identificacaoLote = (movimento: MovimentoSalgado) => {
    if (movimento.lotes?.codigo) return movimento.lotes.codigo;
    return movimento.referencia_tipo === "manual" ? (
      <SeloE02 tom="ouro">Legado sem lote</SeloE02>
    ) : (
      <span className="e02-7-suave">Sem lote confirmado</span>
    );
  };
  const colunas = painel
    ? ["Data e hora", "Sabor", "Lote", "Operação", "Quantidade", "Saldo"]
    : [
        "Data e hora",
        "Sabor",
        "Lote",
        "Operação",
        "Natureza",
        "Quantidade",
        "Saldo anterior → posterior",
        "Responsável",
        "Pedido",
        "Motivo e observações",
      ];

  const linhaMovimento = (movimento: MovimentoSalgado, individual = false) => (
    <tr
      key={movimento.id}
      data-selecionado={movimento.id === selecionado?.id ? "true" : undefined}
      data-item-fabricacao={individual ? "true" : undefined}
    >
      <td>
        <button
          type="button"
          className="e02-7-azul"
          style={{
            background: "none",
            border: 0,
            cursor: "pointer",
            fontWeight: 700,
            textAlign: "left",
          }}
          aria-pressed={movimento.id === selecionado?.id}
          onClick={() => setSelecaoId(movimento.id)}
        >
          {individual ? "↳ " : ""}
          {dataHora.format(new Date(movimento.created_at))}
        </button>
      </td>
      <td>{nomeSabor(movimento.produto_id)}</td>
      <td>{identificacaoLote(movimento)}</td>
      <td>
        <SeloE02 tom={tomOperacao[movimento.tipo] ?? "cinza"}>
          {operacoesMovimentacao[movimento.tipo] ?? movimento.tipo}
        </SeloE02>
        {painel && naturezaMovimentacao(movimento) === "Reserva comercial" && (
          <small className="est-historico-natureza">Reserva comercial</small>
        )}
      </td>
      {!painel && <td>{naturezaMovimentacao(movimento)}</td>}
      <td>{numero.format(movimento.quantidade)}</td>
      <td>
        {numero.format(movimento.saldo_anterior)} → {numero.format(movimento.saldo_posterior)}
      </td>
      {!painel && (
        <>
          <td>{nomeResponsavel(movimento.usuario_id)}</td>
          <td>{nomePedido(movimento)}</td>
          <td className="e02-7-suave">{movimento.observacao || "—"}</td>
        </>
      )}
    </tr>
  );

  const listagem = (
    <div className="e02-7-empilhado">
      <BarraFiltrosE02>
        <CampoE02 rotulo="Operação">
          <select
            aria-label="Filtrar histórico por operação"
            value={operacao}
            onChange={alterar(setOperacao)}
          >
            <option value="">Todas as operações</option>
            <optgroup label="Grupos">
              <option value="entradas">Entradas</option>
              <option value="saidas">Saídas</option>
              <option value="reservas">Reservas e liberações</option>
              <option value="perdas">Perdas</option>
              <option value="ajustes">Ajustes de inventário</option>
            </optgroup>
            <optgroup label="Operações individuais">
              {Object.entries(operacoesMovimentacao).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </optgroup>
          </select>
        </CampoE02>
        <CampoE02 rotulo="Sabor">
          <select
            aria-label="Filtrar histórico por sabor"
            value={sabor}
            onChange={alterar(setSabor)}
          >
            <option value="">Todos os sabores disponíveis</option>
            {produtos.map((produto) => (
              <option key={produto.id} value={produto.id}>
                {produto.nome}
              </option>
            ))}
          </select>
        </CampoE02>
        <CampoE02 rotulo="Categoria">
          <select
            aria-label="Filtrar histórico por categoria"
            value={categoria}
            onChange={alterar(setCategoria)}
          >
            <option value="">Todas as categorias</option>
            {categoriasSaboresEstoque.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nome}
              </option>
            ))}
          </select>
        </CampoE02>
        <CampoE02 rotulo="Código exato do lote">
          <input value={lote} onChange={alterar(setLote)} />
        </CampoE02>
        <CampoE02 rotulo="Número ou ID do pedido">
          <input value={pedido} onChange={alterar(setPedido)} />
        </CampoE02>
        <CampoE02 rotulo="Nome do responsável">
          <input value={responsavel} onChange={alterar(setResponsavel)} />
        </CampoE02>
        <CampoE02 rotulo="De">
          <input
            type="date"
            value={inicio}
            onChange={(event) => {
              alterar(setInicio)(event);
              setAtalho("personalizado");
            }}
          />
        </CampoE02>
        <CampoE02 rotulo="Até">
          <input
            type="date"
            value={fim}
            onChange={(event) => {
              alterar(setFim)(event);
              setAtalho("personalizado");
            }}
          />
        </CampoE02>
        <CampoE02 rotulo="Período rápido">
          <div className="e02-7-atalhos-periodo">
            {(
              [
                ["hoje", "Hoje"],
                ["7", "7 dias"],
                ["30", "30 dias"],
                ["personalizado", "Personalizado"],
              ] as const
            ).map(([id, rotulo]) => (
              <button
                key={id}
                type="button"
                className="e02-7-btn e02-7-btn-mini"
                data-ativo={atalho === id ? "true" : undefined}
                aria-pressed={atalho === id}
                onClick={() => aplicarAtalho(id)}
              >
                {rotulo}
              </button>
            ))}
          </div>
        </CampoE02>
      </BarraFiltrosE02>
      {invalido && (
        <p role="alert" className="e02-7-vermelho">
          A data inicial deve preceder a data final.
        </p>
      )}
      {resultado.isFetching && (
        <p role="status" className="e02-7-suave">
          Carregando todos os registros do período…
        </p>
      )}
      {resultado.isError && (
        <p role="alert" className="e02-7-vermelho">
          Não foi possível consultar o histórico.{" "}
          <button onClick={() => void resultado.refetch()}>Tentar novamente</button>
        </p>
      )}
      {!invalido && (!ids.length || resultado.isSuccess) && (
        <div className="est-dialog-tabela e02-7-tabela-rolagem">
          {registrosPagina.length ? (
            <table
              className={painel ? "e02-7-tabela est-historico-compacto" : "e02-7-tabela"}
              style={painel ? undefined : { minWidth: 1450 }}
            >
              <thead>
                <tr>
                  {colunas.map((coluna) => (
                    <th key={coluna} scope="col">
                      {coluna}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {registrosPagina.map((grupo) => {
                  if (!grupo.fabricacao) return linhaMovimento(grupo.movimentos[0]!);
                  const primeiroMovimento = grupo.movimentos[0]!;
                  const aberto = !!expandidos[grupo.id];
                  const total = grupo.movimentos.reduce((soma, item) => soma + item.quantidade, 0);
                  return [
                    <tr
                      key={grupo.id}
                      data-selecionado={fabricacaoDetalhe?.id === grupo.id ? "true" : undefined}
                    >
                      <td>
                        <button
                          type="button"
                          className="e02-7-azul"
                          style={{
                            background: "none",
                            border: 0,
                            cursor: "pointer",
                            fontWeight: 700,
                            textAlign: "left",
                          }}
                          aria-expanded={aberto}
                          onClick={() => {
                            setExpandidos((atual) => ({ ...atual, [grupo.id]: !aberto }));
                            setSelecaoId(grupo.id);
                          }}
                        >
                          {aberto ? (
                            <ChevronDown size={14} aria-hidden />
                          ) : (
                            <ChevronRight size={14} aria-hidden />
                          )}{" "}
                          {dataHora.format(new Date(primeiroMovimento.created_at))}
                        </button>
                      </td>
                      <td>
                        <strong>Fabricação múltipla</strong>
                        <br />
                        <small>{grupo.movimentos.length} sabores</small>
                      </td>
                      <td>{grupo.movimentos.length} lotes individualizados</td>
                      <td>
                        <SeloE02 tom="verde">Lançamento de fabricação</SeloE02>
                      </td>
                      {!painel && <td>Movimentação física</td>}
                      <td>{numero.format(total)}</td>
                      <td>Expandir para conferir</td>
                      {!painel && (
                        <>
                          <td>{nomeResponsavel(primeiroMovimento.usuario_id)}</td>
                          <td>—</td>
                          <td className="e02-7-suave">{primeiroMovimento.observacao || "—"}</td>
                        </>
                      )}
                    </tr>,
                    ...(aberto
                      ? grupo.movimentos.map((movimento) => linhaMovimento(movimento, true))
                      : []),
                  ];
                })}
              </tbody>
            </table>
          ) : (
            <VazioE02>Nenhuma movimentação encontrada.</VazioE02>
          )}
        </div>
      )}
      {(paginaSegura > 0 || lancamentos.length > 25) && (
        <div className="e02-7-rodape-tabela">
          <span>
            Página {paginaSegura + 1} de {totalPaginas} · {lancamentos.length} lançamentos/eventos ·
            até 25 por página
          </span>
          <div className="e02-7-rodape-controles">
            <button
              type="button"
              className="e02-7-btn e02-7-btn-mini"
              disabled={!paginaSegura}
              onClick={() => setPagina(paginaSegura - 1)}
            >
              Anterior
            </button>
            <button
              type="button"
              className="e02-7-btn e02-7-btn-mini"
              disabled={paginaSegura + 1 >= totalPaginas}
              onClick={() => setPagina(paginaSegura + 1)}
            >
              Próxima
            </button>
          </div>
        </div>
      )}
    </div>
  );
  if (!painel) return listagem;

  const titulo =
    painel === "Perdas"
      ? "Registros de perda"
      : painel === "Inventário"
        ? "Ajustes de contagem"
        : "Movimentações e Histórico";
  const pronto = (!ids.length || resultado.isSuccess) && !invalido;
  return (
    <div className="e02-7-empilhado">
      <div className="visual-v01-cards e02-7-kpis">
        <IndicadorE02
          icone={ArrowDownToLine}
          rotulo="Entradas físicas por lote"
          valor={pronto ? `${numero.format(indicadores.entradas)} un.` : "—"}
          detalhe={pronto ? `Históricas sem lote: ${numero.format(indicadores.entradasLegadas)} un.` : "Período filtrado"}
          tom="verde"
        />
        <IndicadorE02
          icone={ArrowUpFromLine}
          rotulo="Saídas de estoque"
          valor={pronto ? `${numero.format(indicadores.saidas)} un.` : "—"}
          detalhe="Retiradas e degustações · sem reservas"
          tom="azul"
        />
        <IndicadorE02
          icone={TriangleAlert}
          rotulo="Perdas registradas"
          valor={pronto ? `${numero.format(indicadores.perdas)} un.` : "—"}
          detalhe="Perdas e vencimentos · todas as páginas"
          tom="vermelho"
        />
        <IndicadorE02
          icone={ArrowLeftRight}
          rotulo="Ajustes de inventário"
          valor={pronto ? `${numero.format(indicadores.ajustes)} un.` : "—"}
          detalhe="Somatório absoluto · sem reservas"
          tom="ouro"
        />
      </div>
      <div className="e02-7-grade">
        <PainelE02
          icone={History}
          titulo={titulo}
          descricao="Filtros combinam operação, sabor, categoria, lote, pedido, responsável e período."
        >
          {listagem}
        </PainelE02>
        <aside className="e02-7-detalhe">
          <PainelE02
            icone={ClipboardList}
            titulo={
              fabricacaoDetalhe
                ? "Detalhe do lançamento"
                : painel === "Perdas"
                  ? "Conferência de perda"
                  : painel === "Inventário"
                    ? "Conferência de inventário"
                    : "Detalhe do evento"
            }
            descricao={
              fabricacaoDetalhe
                ? "Fabricação múltipla e seus lotes individualizados."
                : "Registro selecionado na tabela."
            }
          >
            {fabricacaoDetalhe ? (
              <div className="e02-7-empilhado">
                <DetalheCabecalhoE02
                  titulo="Fabricação múltipla"
                  subtitulo={`${fabricacaoDetalhe.movimentos.length} sabores · ${numero.format(fabricacaoDetalhe.movimentos.reduce((total, item) => total + item.quantidade, 0))} unidades`}
                  avatar={<Package size={28} aria-hidden />}
                  selos={<SeloE02 tom="verde">Lançamento único</SeloE02>}
                />
                <ListaInfoE02
                  itens={[
                    [
                      "Data e hora",
                      dataHora.format(new Date(fabricacaoDetalhe.movimentos[0]!.created_at)),
                    ],
                    [
                      "Referência de idempotência",
                      fabricacaoDetalhe.movimentos[0]!.referencia_id ?? "—",
                    ],
                    ["Responsável", nomeResponsavel(fabricacaoDetalhe.movimentos[0]!.usuario_id)],
                  ]}
                />
                <SecaoDetalheE02 icone={Package} titulo="Sabores e lotes">
                  <ul className="est-dialog-lista">
                    {fabricacaoDetalhe.movimentos.map((movimento) => (
                      <li key={movimento.id}>
                        <strong>{nomeSabor(movimento.produto_id)}</strong>
                        <br />
                        {movimento.lotes?.codigo ?? "Sem lote"} ·{" "}
                        {numero.format(movimento.quantidade)} un. · saldo{" "}
                        {numero.format(movimento.saldo_anterior)} →{" "}
                        {numero.format(movimento.saldo_posterior)}
                      </li>
                    ))}
                  </ul>
                </SecaoDetalheE02>
                <SecaoDetalheE02 icone={ClipboardList} titulo="Motivo e observações">
                  <p className="e02-7-texto-apoio">
                    {fabricacaoDetalhe.movimentos[0]!.observacao || "Sem observações registradas."}
                  </p>
                </SecaoDetalheE02>
              </div>
            ) : selecionado ? (
              <div className="e02-7-empilhado">
                <DetalheCabecalhoE02
                  titulo={operacoesMovimentacao[selecionado.tipo] ?? selecionado.tipo}
                  subtitulo={nomeSabor(selecionado.produto_id)}
                  avatar={<History size={28} aria-hidden />}
                  selos={
                    <SeloE02
                      tom={
                        selecionado.tipo === "perda" || selecionado.tipo === "vencimento"
                          ? "vermelho"
                          : "azul"
                      }
                    >
                      {naturezaMovimentacao(selecionado)}
                    </SeloE02>
                  }
                />
                <ListaInfoE02
                  itens={[
                    ["Data e hora", dataHora.format(new Date(selecionado.created_at))],
                    [
                      "Lote",
                      selecionado.lotes?.codigo ??
                        (selecionado.referencia_tipo === "manual"
                          ? "Legado sem lote confirmado"
                          : "Sem lote confirmado"),
                    ],
                    ["Quantidade", `${numero.format(selecionado.quantidade)} un.`],
                    [
                      "Saldo antes → depois",
                      `${numero.format(selecionado.saldo_anterior)} → ${numero.format(selecionado.saldo_posterior)}`,
                    ],
                    ["Responsável", nomeResponsavel(selecionado.usuario_id)],
                    ["Pedido relacionado", nomePedido(selecionado)],
                  ]}
                />
                <SecaoDetalheE02 icone={ClipboardList} titulo="Motivo e observações">
                  <p className="e02-7-texto-apoio">
                    {selecionado.observacao || "Sem observações registradas."}
                  </p>
                </SecaoDetalheE02>
                {acoes}
              </div>
            ) : (
              <VazioE02>Nenhum movimento selecionado.</VazioE02>
            )}
          </PainelE02>
        </aside>
      </div>
    </div>
  );
}
