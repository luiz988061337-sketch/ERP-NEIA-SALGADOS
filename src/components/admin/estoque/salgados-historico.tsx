import { useState, type ReactNode } from "react";
import { ClipboardList, Clock, History, Package, TriangleAlert } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { DarkTable, DarkTableRow } from "@/components/admin/erp-ui";
import { IndicadorVisual, PainelVisual } from "@/components/admin/visual-v01";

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
  const selecionado = registrosPagina.find((movimento) => movimento.id === movimentoId) ?? registrosPagina[0];
  const alterar =
    (setter: (v: string) => void) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setPagina(0);
      setter(event.target.value);
    };
  const listagem = (
    <>
      <div className="est-dialog-grid">
        <label>
          Sabor
          <select value={sabor} onChange={alterar(setSabor)}>
            <option value="">Todos os sabores disponíveis</option>
            {produtos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          Operação
          <select value={operacao} onChange={alterar(setOperacao)}>
            <option value="">Todas</option>
            {Object.entries(operacoes).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Código exato do lote
          <input value={lote} onChange={alterar(setLote)} />
        </label>
        <label>
          Nome do responsável
          <input value={responsavel} onChange={alterar(setResponsavel)} />
        </label>
        <label>
          De
          <input type="date" value={inicio} onChange={alterar(setInicio)} />
        </label>
        <label>
          Até
          <input type="date" value={fim} onChange={alterar(setFim)} />
        </label>
      </div>
      {invalido && <p role="alert">A data inicial deve preceder a data final.</p>}
      {resultado.isFetching && <p role="status">Carregando histórico…</p>}
      {resultado.isError && (
        <p role="alert">
          Não foi possível consultar o histórico.{" "}
          <button onClick={() => void resultado.refetch()}>Tentar novamente</button>
        </p>
      )}
      {!invalido && (!ids.length || resultado.isSuccess) && (
        <DarkTable
          className="est-dialog-tabela"
          colunas={[
            "Data e hora",
            "Sabor",
            "Lote",
            "Operação",
            "Quantidade",
            "Saldo",
            "Responsável",
            "Observações",
          ]}
          vazio={!movimentos.length ? "Nenhuma movimentação encontrada." : undefined}
        >
          {registrosPagina.map((m) => (
            <DarkTableRow key={m.id}>
              <td>{painel ? (
                <button type="button" className="text-left font-semibold" aria-pressed={m.id === selecionado?.id}
                  onClick={() => setMovimentoId(m.id)}>{dataHora.format(new Date(m.created_at))}</button>
              ) : dataHora.format(new Date(m.created_at))}</td>
              <td>{produtos.find((p) => p.id === m.produto_id)?.nome ?? "Sabor indisponível"}</td>
              <td>{m.lotes?.codigo ?? "—"}</td>
              <td>{operacoes[m.tipo] ?? m.tipo}</td>
              <td>{m.quantidade}</td>
              <td>
                {m.saldo_anterior} → {m.saldo_posterior}
              </td>
              <td>{(m.usuario_id && resultado.data?.nomes.get(m.usuario_id)) || "—"}</td>
              <td>{m.observacao || "—"}</td>
            </DarkTableRow>
          ))}
        </DarkTable>
      )}
      {(pagina > 0 || movimentos.length > 25) && (
        <div className="est-dialog-acoes">
          <button disabled={!pagina} onClick={() => setPagina(pagina - 1)}>
            Anterior
          </button>
          <button disabled={movimentos.length <= 25} onClick={() => setPagina(pagina + 1)}>
            Próxima
          </button>
        </div>
      )}
    </>
  );
  if (!painel) return listagem;

  const titulo = painel === "Perdas" ? "Registros de perda"
    : painel === "Inventário" ? "Ajustes de contagem"
    : painel === "Histórico" ? "Trilha de estoque" : "Movimentações do período";
  const pronto = (!ids.length || resultado.isSuccess) && !invalido;
  const totalPerdas = painel === "Perdas" && operacao === "perda"
    ? registrosPagina.reduce((total, movimento) => total + Math.abs(movimento.quantidade), 0)
    : undefined;
  return (
    <div className="space-y-3">
      <div className="visual-v01-cards">
        <IndicadorVisual icone={History} titulo="Eventos nesta página" valor={pronto ? registrosPagina.length : "—"} />
        {totalPerdas !== undefined ? (
          <IndicadorVisual icone={TriangleAlert} titulo="Perdas nesta página" valor={pronto ? totalPerdas + " un." : "—"} />
        ) : (
          <IndicadorVisual icone={Package} titulo="Lote em detalhe" valor={selecionado?.lotes?.codigo ?? "—"} />
        )}
        <IndicadorVisual icone={Clock} titulo="Evento mais recente da página"
          valor={registrosPagina[0] ? dataHora.format(new Date(registrosPagina[0].created_at)) : "—"} />
      </div>
      <div className="visual-v01-grade">
        <PainelVisual titulo={titulo} icone={History}>{listagem}</PainelVisual>
        <PainelVisual titulo={painel === "Perdas" ? "Conferência de perda"
          : painel === "Inventário" ? "Conferência de inventário" : "Detalhe do evento"} icone={ClipboardList}>
          {selecionado ? (
            <dl className="visual-v01-detalhes">
              <div><dt>Movimento</dt><dd>{operacoes[selecionado.tipo] ?? selecionado.tipo}</dd></div>
              <div><dt>Sabor</dt><dd>{produtos.find((produto) => produto.id === selecionado.produto_id)?.nome ?? "—"}</dd></div>
              <div><dt>Lote</dt><dd>{selecionado.lotes?.codigo ?? "—"}</dd></div>
              <div><dt>Quantidade</dt><dd>{selecionado.quantidade} un.</dd></div>
              <div><dt>Saldo antes → depois</dt><dd>{selecionado.saldo_anterior} → {selecionado.saldo_posterior}</dd></div>
              <div><dt>Responsável</dt><dd>{(selecionado.usuario_id && resultado.data?.nomes.get(selecionado.usuario_id)) || "—"}</dd></div>
              <div><dt>Observações</dt><dd>{selecionado.observacao || "—"}</dd></div>
            </dl>
          ) : <p className="text-muted-foreground">Nenhum movimento selecionado.</p>}
          {acoes}
        </PainelVisual>
      </div>
    </div>
  );
}
