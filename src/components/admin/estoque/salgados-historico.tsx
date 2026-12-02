import { useState, type ReactNode } from "react";
import { ClipboardList, Clock, History, Package, TriangleAlert } from "lucide-react";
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

const operacoes = {
  entrada_manual: "Entrada",
  entrada_producao: "Entrada da produção",
  perda: "Perda",
  ajuste: "Inventário",
  venda: "Retirada",
  reserva: "Reserva",
  liberacao: "Liberação",
  cancelamento: "Cancelamento",
  vencimento: "Vencimento",
  devolucao: "Devolução",
  degustacao: "Degustação",
} as const;
const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
/** Data de Brasília no formato aaaa-mm-dd, sem depender do fuso do navegador. */
function dataBrasilia(offsetDias = 0) {
  const agora = new Date();
  agora.setDate(agora.getDate() + offsetDias);
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}
/** Identificação visual por tipo de movimento. */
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

export function HistoricoSalgados({
  produtos,
  inicial,
  tipoInicial,
  painel,
  acoes,
}: {
  produtos: { id: string; nome: string }[];
  inicial?: string | undefined;
  tipoInicial?: keyof typeof operacoes | undefined;
  painel?: "Movimentações" | "Histórico" | "Perdas" | "Inventário";
  acoes?: ReactNode;
}) {
  const [sabor, setSabor] = useState(inicial ?? "");
  const [operacao, setOperacao] = useState<string>(tipoInicial ?? "");
  const [lote, setLote] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [atalho, setAtalho] = useState<"hoje" | "7" | "30" | "personalizado" | "">("");
  const [pagina, setPagina] = useState(0);
  const [movimentoId, setMovimentoId] = useState<string>();
  const ids = sabor ? [sabor] : produtos.map((p) => p.id);
  const invalido = !!inicio && !!fim && inicio > fim;
  const resultado = useQuery({
    queryKey: ["historico-salgados", ids, operacao, lote, responsavel, inicio, fim, pagina],
    enabled: !!ids.length && !invalido,
    queryFn: async ({ signal }) => {
      let consulta = supabase
        .from("estoque_movimentacoes")
        .select(
          "id, produto_id, usuario_id, tipo, quantidade, saldo_anterior, saldo_posterior, observacao, created_at, lotes(codigo)",
        )
        .in("produto_id", ids);
      if (operacao) consulta = consulta.eq("tipo", operacao as keyof typeof operacoes);
      if (inicio) consulta = consulta.gte("created_at", inicio + "T00:00:00-03:00");
      if (fim) consulta = consulta.lte("created_at", fim + "T23:59:59.999999-03:00");
      if (lote.trim()) {
        const codigos = await supabase
          .from("lotes")
          .select("id")
          .in("produto_id", ids)
          .eq("codigo", lote.trim())
          .abortSignal(signal);
        if (codigos.error) throw codigos.error;
        if (!codigos.data.length) return { movimentos: [], nomes: new Map<string, string>() };
        consulta = consulta.in(
          "lote_id",
          codigos.data.map((l) => l.id),
        );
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
        if (!perfis.data.length) return { movimentos: [], nomes: new Map<string, string>() };
        consulta = consulta.in(
          "usuario_id",
          perfis.data.map((p) => p.id),
        );
      }
      const { data, error } = await consulta
        .order("created_at", { ascending: false })
        .order("id")
        .range(pagina * 25, pagina * 25 + 25)
        .abortSignal(signal);
      if (error) throw error;
      const autores = [...new Set(data.flatMap((m) => (m.usuario_id ? [m.usuario_id] : [])))];
      const perfis = autores.length
        ? await supabase.from("profiles").select("id, nome").in("id", autores).abortSignal(signal)
        : null;
      return { movimentos: data, nomes: new Map(perfis?.data?.map((p) => [p.id, p.nome]) ?? []) };
    },
  });
  const movimentos = resultado.data?.movimentos ?? [];
  const registrosPagina = movimentos.slice(0, 25);
  const selecionado =
    registrosPagina.find((movimento) => movimento.id === movimentoId) ?? registrosPagina[0];
  const alterar =
    (setter: (v: string) => void) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setPagina(0);
      setter(event.target.value);
    };
  const aplicarAtalho = (tipo: "hoje" | "7" | "30" | "personalizado") => {
    setPagina(0);
    setAtalho(tipo);
    if (tipo === "personalizado") return;
    const dias = tipo === "hoje" ? 0 : tipo === "7" ? -6 : -29;
    setInicio(dataBrasilia(dias));
    setFim(dataBrasilia(0));
  };
  const listagem = (
    <div className="e02-7-empilhado">
      <BarraFiltrosE02>
        <CampoE02 rotulo="Sabor">
          <select
            aria-label="Filtrar histórico por sabor"
            value={sabor}
            onChange={alterar(setSabor)}
          >
            <option value="">Todos os sabores disponíveis</option>
            {produtos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </CampoE02>
        <CampoE02 rotulo="Operação">
          <select
            aria-label="Filtrar histórico por operação"
            value={operacao}
            onChange={alterar(setOperacao)}
          >
            <option value="">Todas</option>
            {Object.entries(operacoes).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </CampoE02>
        <CampoE02 rotulo="Código exato do lote">
          <input value={lote} onChange={alterar(setLote)} />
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
          Carregando histórico…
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
            <table className="e02-7-tabela" style={{ minWidth: 1050 }}>
              <thead>
                <tr>
                  {[
                    "Data e hora",
                    "Sabor",
                    "Lote",
                    "Operação",
                    "Quantidade",
                    "Saldo",
                    "Responsável",
                    "Observações",
                  ].map((coluna) => (
                    <th key={coluna} scope="col">
                      {coluna}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {registrosPagina.map((m) => (
                  <tr key={m.id} data-selecionado={m.id === selecionado?.id ? "true" : undefined}>
                    <td>
                      {painel ? (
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
                          aria-pressed={m.id === selecionado?.id}
                          onClick={() => setMovimentoId(m.id)}
                        >
                          {dataHora.format(new Date(m.created_at))}
                        </button>
                      ) : (
                        dataHora.format(new Date(m.created_at))
                      )}
                    </td>
                    <td>
                      {produtos.find((p) => p.id === m.produto_id)?.nome ?? "Sabor indisponível"}
                    </td>
                    <td>{m.lotes?.codigo ?? "—"}</td>
                    <td>
                      <SeloE02 tom={tomOperacao[m.tipo] ?? "cinza"}>
                        {operacoes[m.tipo] ?? m.tipo}
                      </SeloE02>
                    </td>
                    <td>{m.quantidade}</td>
                    <td>
                      {m.saldo_anterior} → {m.saldo_posterior}
                    </td>
                    <td>{(m.usuario_id && resultado.data?.nomes.get(m.usuario_id)) || "—"}</td>
                    <td className="e02-7-suave">{m.observacao || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <VazioE02>Nenhuma movimentação encontrada.</VazioE02>
          )}
        </div>
      )}
      {(pagina > 0 || movimentos.length > 25) && (
        <div className="e02-7-rodape-tabela">
          <span>Página {pagina + 1} · até 25 eventos por página</span>
          <div className="e02-7-rodape-controles">
            <button
              type="button"
              className="e02-7-btn e02-7-btn-mini"
              disabled={!pagina}
              onClick={() => setPagina(pagina - 1)}
            >
              Anterior
            </button>
            <button
              type="button"
              className="e02-7-btn e02-7-btn-mini"
              disabled={movimentos.length <= 25}
              onClick={() => setPagina(pagina + 1)}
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
        : painel === "Histórico"
          ? "Trilha de estoque"
          : "Movimentações do período";
  const pronto = (!ids.length || resultado.isSuccess) && !invalido;
  const totalPerdas =
    painel === "Perdas" && operacao === "perda"
      ? registrosPagina.reduce((total, movimento) => total + Math.abs(movimento.quantidade), 0)
      : undefined;
  const ultimo = registrosPagina[0];
  const responsaveis = new Set(
    registrosPagina.flatMap((movimento) => (movimento.usuario_id ? [movimento.usuario_id] : [])),
  ).size;
  const tipos = new Set(registrosPagina.map((movimento) => movimento.tipo)).size;
  return (
    <div className="e02-7-empilhado">
      <div className="visual-v01-cards e02-7-kpis">
        <IndicadorE02
          icone={History}
          rotulo="Eventos nesta página"
          valor={pronto ? registrosPagina.length : "—"}
          detalhe={operacao ? operacoes[operacao as keyof typeof operacoes] : "Todas as operações"}
          tom="ouro"
        />
        {totalPerdas !== undefined ? (
          <IndicadorE02
            icone={TriangleAlert}
            rotulo="Perdas nesta página"
            valor={pronto ? totalPerdas + " un." : "—"}
            detalhe="Somatório absoluto"
            tom="vermelho"
          />
        ) : (
          <IndicadorE02
            icone={Package}
            rotulo="Lote em detalhe"
            valor={selecionado?.lotes?.codigo ?? "—"}
            detalhe="Evento selecionado"
            tom="azul"
          />
        )}
        <IndicadorE02
          icone={Clock}
          rotulo="Evento mais recente da página"
          valor={ultimo ? dataHora.format(new Date(ultimo.created_at)) : "—"}
          detalhe="Data e hora de Brasília"
          tom="verde"
        />
        <IndicadorE02
          icone={ClipboardList}
          rotulo="Responsáveis nesta página"
          valor={pronto ? responsaveis : "—"}
          detalhe={
            pronto
              ? `${tipos} ${tipos === 1 ? "tipo de operação" : "tipos de operação"}`
              : "Aguardando consulta"
          }
          tom="cinza"
        />
      </div>
      <div className="e02-7-grade">
        <PainelE02
          icone={History}
          titulo={titulo}
          descricao="Filtros combinam sabor, operação, lote, responsável e período."
        >
          {listagem}
        </PainelE02>
        <aside className="e02-7-detalhe">
          <PainelE02
            icone={ClipboardList}
            titulo={
              painel === "Perdas"
                ? "Conferência de perda"
                : painel === "Inventário"
                  ? "Conferência de inventário"
                  : "Detalhe do evento"
            }
            descricao="Registro selecionado na tabela."
          >
            {selecionado ? (
              <div className="e02-7-empilhado">
                <DetalheCabecalhoE02
                  titulo={operacoes[selecionado.tipo] ?? selecionado.tipo}
                  subtitulo={
                    produtos.find((produto) => produto.id === selecionado.produto_id)?.nome ?? "—"
                  }
                  avatar={<History size={28} aria-hidden />}
                  selos={
                    <SeloE02
                      tom={
                        selecionado.tipo === "perda" || selecionado.tipo === "vencimento"
                          ? "vermelho"
                          : "azul"
                      }
                    >
                      {selecionado.tipo === "perda" ? "Perda" : "Movimentação"}
                    </SeloE02>
                  }
                />
                <ListaInfoE02
                  itens={[
                    ["Data e hora", dataHora.format(new Date(selecionado.created_at))],
                    ["Lote", selecionado.lotes?.codigo ?? "—"],
                    ["Quantidade", `${selecionado.quantidade} un.`],
                    [
                      "Saldo antes → depois",
                      `${selecionado.saldo_anterior} → ${selecionado.saldo_posterior}`,
                    ],
                    [
                      "Responsável",
                      (selecionado.usuario_id &&
                        resultado.data?.nomes.get(selecionado.usuario_id)) ||
                        "—",
                    ],
                  ]}
                />
                <SecaoDetalheE02 icone={ClipboardList} titulo="Observações">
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
