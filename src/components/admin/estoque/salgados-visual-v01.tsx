import { useState, type ReactNode } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Link2,
  LockKeyhole,
  Package,
  Snowflake,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IndicadorVisual, PainelVisual } from "@/components/admin/visual-v01";
import { HistoricoSalgados } from "./salgados-historico";
import type { VinculoManual } from "@/lib/vinculos-operacionais";
import { calcularEstoquePeriodo, type PeriodoEstoque } from "@/lib/estoque-periodo";

export const visoesEstoque = [
  "Visão geral",
  "Por período",
  "Lotes",
  "Reservas",
  "Movimentações",
  "Perdas",
  "Inventário",
  "Histórico",
  "Reposição",
  "Vínculos",
] as const;
export type VisaoEstoque = (typeof visoesEstoque)[number];

type SaborVisual = {
  chave: string;
  nome: string;
  categoria?: string;
  produto?:
    | {
        id: string;
        nome: string;
        minimo: number;
        fisico: number;
        reservado: number;
        disponivel: number;
        lotesTodos: {
          id: string;
          codigo: string;
          validade: string | null;
          restante: number;
          status: string;
        }[];
        reservas: {
          id: string;
          pedidoId: string;
          quantidade: number;
          consumido: number;
          pendente: number;
        }[];
      }
    | null
    | undefined;
};

function Tabela({
  colunas,
  dados,
  vazio,
}: {
  colunas: string[];
  dados: { id: string; celulas: ReactNode[] }[];
  vazio: string;
}) {
  return dados.length ? (
    <div className="overflow-x-auto">
      <table className="visual-v01-tabela min-w-[530px]">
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
          {dados.map(({ id, celulas }) => (
            <tr key={id}>
              {celulas.map((valor, i) => (
                <td key={i}>{valor}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p className="text-muted-foreground">{vazio}</p>
  );
}

export function EstoqueVisualV01({
  visao,
  linhas,
  hoje,
  confirmado,
  vinculos = [],
  produtosParaVinculo = [],
  onConfirmarVinculo,
  podeMovimentar,
  abrirCadastroVinculos,
  abrirPerda,
  abrirInventario,
  abrirMovimentos,
  abrirProduto,
  pedidoLabel,
  historicoProdutos,
  formatoData,
  pedidosParaPeriodo = [],
}: {
  visao: Exclude<VisaoEstoque, "Visão geral">;
  linhas: SaborVisual[];
  hoje: string;
  confirmado: (sabor: SaborVisual) => boolean;
  vinculos?: readonly VinculoManual[];
  produtosParaVinculo?: readonly { id: string; nome: string }[];
  onConfirmarVinculo?: ((vinculo: Omit<VinculoManual, "confirmadoEm">) => void) | undefined;
  podeMovimentar: boolean;
  abrirCadastroVinculos: (nome?: string) => void;
  abrirPerda: () => void;
  abrirInventario: () => void;
  abrirMovimentos: () => void;
  abrirProduto: (chave: string) => void;
  pedidoLabel: (id: string) => string;
  historicoProdutos: { id: string; nome: string }[];
  formatoData: (data: string | null) => string;
  pedidosParaPeriodo?: readonly { id: string; data: string }[];
}) {
  const [busca, setBusca] = useState("");
  const [selecao, setSelecao] = useState<string>();
  const [produtoEscolhido, setProdutoEscolhido] = useState("");
  const [periodo, setPeriodo] = useState<PeriodoEstoque>("diario");
  const [dataPeriodo, setDataPeriodo] = useState(hoje);
  const [categoriaPeriodo, setCategoriaPeriodo] = useState("todas");
  const [margemPeriodo, setMargemPeriodo] = useState(100);
  const [soPrecisaFabricar, setSoPrecisaFabricar] = useState(false);
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const totalFisico = linhas.reduce((total, sabor) => total + (sabor.produto?.fisico ?? 0), 0);
  const totalReservado = linhas.reduce(
    (total, sabor) => total + (sabor.produto?.reservado ?? 0),
    0,
  );
  const lotesAtivos = linhas.flatMap((sabor) =>
    (sabor.produto?.lotesTodos ?? [])
      .filter((lote) => lote.status === "ativo" && lote.restante > 0)
      .map((lote) => ({ ...lote, sabor })),
  );
  const lotes = lotesAtivos
    .filter((lote) =>
      [lote.codigo, lote.sabor.nome].some((t) => t.toLocaleLowerCase("pt-BR").includes(termo)),
    )
    .sort((a, b) => (a.validade ?? "9999").localeCompare(b.validade ?? "9999"));
  const dataLimite = new Date(hoje + "T00:00:00Z");
  dataLimite.setUTCDate(dataLimite.getUTCDate() + 7);
  const limite = dataLimite.toISOString().slice(0, 10);
  const proximoVencimento = (validade: string | null) =>
    validade && validade >= hoje && validade <= limite;
  const reservas = linhas
    .flatMap((sabor) =>
      (sabor.produto?.reservas ?? [])
        .filter((reserva) => reserva.pendente > 0)
        .map((reserva) => ({ ...reserva, sabor, pedido: pedidoLabel(reserva.pedidoId) })),
    )
    .filter((reserva) =>
      [reserva.sabor.nome, reserva.pedido].some((t) =>
        t.toLocaleLowerCase("pt-BR").includes(termo),
      ),
    );
  const porSabor = linhas.filter((sabor) => sabor.nome.toLocaleLowerCase("pt-BR").includes(termo));
  const filtro = (
    <Input
      aria-label={"Buscar em " + visao}
      placeholder={
        visao === "Lotes"
          ? "Buscar lote ou sabor"
          : visao === "Reservas"
            ? "Buscar pedido ou sabor"
            : "Buscar sabor"
      }
      value={busca}
      onChange={(event) => setBusca(event.target.value)}
      className="max-w-sm"
    />
  );
  const detalhes = (sabor: SaborVisual) => (
    <dl className="visual-v01-detalhes">
      <div>
        <dt>Físico do sabor</dt>
        <dd>{sabor.produto?.fisico ?? "—"}</dd>
      </div>
      <div>
        <dt>Reservado do sabor</dt>
        <dd>{sabor.produto?.reservado ?? "—"}</dd>
      </div>
      <div>
        <dt>Disponível do sabor</dt>
        <dd>{sabor.produto?.disponivel ?? "—"}</dd>
      </div>
    </dl>
  );
  if (visao === "Por período") {
    const dataPorPedido = new Map(pedidosParaPeriodo.map((pedido) => [pedido.id, pedido.data]));
    const linhasPeriodo = linhas.filter((sabor) =>
      (categoriaPeriodo === "todas" || sabor.categoria === categoriaPeriodo) &&
      sabor.nome.toLocaleLowerCase("pt-BR").includes(termo),
    );
    const avaliar = (sabor: SaborVisual) => calcularEstoquePeriodo({
      fisico: sabor.produto?.fisico ?? null,
      disponivelReal: sabor.produto?.disponivel ?? null,
      compromissos: (sabor.produto?.reservas ?? []).map((reserva) => ({
        pedidoId: reserva.pedidoId,
        data: dataPorPedido.get(reserva.pedidoId) ?? `${hoje}T12:00:00Z`,
        pendente: reserva.pendente,
      })),
      periodo,
      dataBase: dataPeriodo,
      margem: margemPeriodo,
    });
    const escolhidoPeriodo = linhasPeriodo.find((sabor) => sabor.chave === selecao);
    const linhasComFabricacao = linhasPeriodo.filter(
      (sabor) => (avaliar(sabor).necessidadeFabricacao ?? 0) > 0,
    );
    const linhasExibidas = soPrecisaFabricar ? linhasComFabricacao : linhasPeriodo;
    const totalSaldoPeriodo = linhasExibidas.reduce(
      (total, sabor) => total + (avaliar(sabor).saldoPeriodo ?? 0),
      0,
    );
    const totalFabricacao = linhasExibidas.reduce(
      (total, sabor) => total + (avaliar(sabor).necessidadeFabricacao ?? 0),
      0,
    );
    const totalReservasPeriodo = linhasExibidas.reduce(
      (total, sabor) => total + (avaliar(sabor).reservasPeriodo ?? 0),
      0,
    );
    const totalDisponivelReal = linhasExibidas.reduce(
      (total, sabor) => total + (avaliar(sabor).disponivelReal ?? 0),
      0,
    );
    return (
      <div className="space-y-3" data-testid="estoque-por-periodo">
        <div className="visual-v01-cards">
          <IndicadorVisual icone={Package} titulo="Saldo do período" valor={totalSaldoPeriodo} detalhe="Físico atual − reservas do período" />
          <IndicadorVisual icone={LockKeyhole} titulo="Reservas do período" valor={totalReservasPeriodo} detalhe="Compromissos protegidos" />
          <IndicadorVisual icone={CheckCircle2} titulo="Disponível real" valor={totalDisponivelReal} detalhe="Com reserva de segurança" />
          <IndicadorVisual icone={TriangleAlert} titulo="Precisa fabricar" valor={totalFabricacao} detalhe={`${linhasComFabricacao.length} sabores acima do saldo`} />
        </div>
        <PainelVisual icone={CalendarDays} titulo="Estoque e compromissos por período">
          <div className="flex flex-wrap items-end gap-2">
            {(["diario", "semanal", "mensal", "data"] as const).map((opcao) => (
              <Button key={opcao} type="button" variant={periodo === opcao ? "default" : "outline"} onClick={() => setPeriodo(opcao)}>
                {opcao === "diario" ? "Diário" : opcao === "semanal" ? "Semanal" : opcao === "mensal" ? "Mensal" : "Data específica"}
              </Button>
            ))}
            <label className="space-y-1 text-xs"><span className="block">Data de referência</span><Input type="date" value={dataPeriodo} onChange={(event) => setDataPeriodo(event.target.value)} /></label>
            <label className="space-y-1 text-xs"><span className="block">Categoria</span><select className="h-9 rounded-md border border-input bg-background px-2" value={categoriaPeriodo} onChange={(event) => setCategoriaPeriodo(event.target.value)}><option value="todas">Todas</option>{[...new Set(linhas.map((sabor) => sabor.categoria).filter(Boolean))].map((categoria) => <option key={categoria} value={categoria}>{categoria}</option>)}</select></label>
            <label className="space-y-1 text-xs"><span className="block">Margem por sabor</span><Input aria-label="Margem de segurança por sabor" type="number" min={0} step={1} value={margemPeriodo} onChange={(event) => setMargemPeriodo(Math.max(0, Number(event.target.value) || 0))} className="w-28" /></label>
            <Button
              type="button"
              variant={soPrecisaFabricar ? "default" : "outline"}
              aria-pressed={soPrecisaFabricar}
              onClick={() => setSoPrecisaFabricar((atual) => !atual)}
              title="Mostra apenas sabores cujo saldo do período já não cobre a margem de segurança"
            >
              <TriangleAlert size={15} aria-hidden /> Só quem precisa fabricar
            </Button>
            {filtro}
          </div>
          <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
            Saldo do período = físico atual − reservas do período. Disponível para venda considera todas as reservas vigentes. Não é previsão garantida de estoque futuro e não inclui fabricação não confirmada.
          </p>
          <Tabela
            colunas={["Sabor", "Físico atual", "Reservas do período", "Saldo do período", "Disponível real", "Fabricação", "Detalhes"]}
            vazio="Nenhum sabor neste filtro."
            dados={linhasExibidas.map((sabor) => {
              const calculo = avaliar(sabor);
              return {
                id: sabor.chave,
                celulas: [
                  <b>{sabor.nome}</b>,
                  calculo.cadastrado ? sabor.produto?.fisico : "Não cadastrado",
                  calculo.reservasPeriodo ?? "—",
                  calculo.saldoPeriodo ?? "—",
                  calculo.disponivelReal ?? "—",
                  calculo.necessidadeFabricacao ?? "—",
                  <Button type="button" variant="outline" onClick={() => setSelecao(selecao === sabor.chave ? undefined : sabor.chave)}>Pedidos</Button>,
                ],
              };
            })}
          />
          {escolhidoPeriodo && (
            <section className="rounded-md border border-border/60 p-3 text-sm" data-testid={`compromissos-${escolhidoPeriodo.chave}`}>
              <h3 className="font-semibold">Compromissos de {escolhidoPeriodo.nome}</h3>
              <p className="text-xs text-muted-foreground">Compromissos anteriores à data: {avaliar(escolhidoPeriodo).compromissosAnteriores ?? "—"}. Eles permanecem protegidos.</p>
              <ul className="mt-2 space-y-1">
                {avaliar(escolhidoPeriodo).compromissosPeriodo.map((compromisso) => (
                  <li key={`${compromisso.pedidoId}-${compromisso.data}`} className="flex flex-wrap justify-between gap-2">
                    <span>{pedidoLabel(compromisso.pedidoId)} · {new Date(compromisso.data).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</span><b>{compromisso.pendente} un.</b>
                  </li>
                ))}
                {!avaliar(escolhidoPeriodo).compromissosPeriodo.length && <li className="text-muted-foreground">Nenhuma reserva pendente no período.</li>}
              </ul>
            </section>
          )}
        </PainelVisual>
      </div>
    );
  }
  if (visao === "Lotes") {
    const lote = lotes.find((item) => item.id === selecao) ?? lotes[0];
    return (
      <div className="space-y-3">
        <div className="visual-v01-cards">
          <IndicadorVisual icone={Package} titulo="Lotes ativos" valor={lotesAtivos.length} />
          <IndicadorVisual
            icone={CalendarDays}
            titulo="A vencer em 7 dias"
            valor={lotesAtivos.filter((item) => proximoVencimento(item.validade)).length}
          />
          <IndicadorVisual
            icone={Snowflake}
            titulo="Físico total por sabor"
            valor={totalFisico + " un."}
          />
          <IndicadorVisual
            icone={LockKeyhole}
            titulo="Reservado por sabor"
            valor={totalReservado + " un."}
          />
        </div>
        <div className="visual-v01-grade">
          <PainelVisual icone={Package} titulo="Lotes disponíveis">
            {filtro}
            <Tabela
              colunas={["Lote", "Sabor", "Validade", "Físico", "Prioridade"]}
              vazio="Nenhum lote ativo com saldo neste filtro."
              dados={lotes.map((item) => ({
                id: item.id,
                celulas: [
                  <button
                    type="button"
                    aria-pressed={lote?.id === item.id}
                    className="font-bold"
                    onClick={() => setSelecao(item.id)}
                  >
                    {item.codigo}
                  </button>,
                  item.sabor.nome,
                  formatoData(item.validade),
                  item.restante + " un.",
                  item.validade && item.validade < hoje
                    ? "Vencido"
                    : proximoVencimento(item.validade)
                      ? "Validade próxima"
                      : item.validade
                        ? "Válido"
                        : "Sem validade",
                ],
              }))}
            />
          </PainelVisual>
          {lote && (
            <PainelVisual icone={ClipboardList} titulo={"Lote " + lote.codigo}>
              <p>{lote.sabor.nome}</p>
              <dl className="visual-v01-detalhes">
                <div>
                  <dt>Validade</dt>
                  <dd>{formatoData(lote.validade)}</dd>
                </div>
                <div>
                  <dt>Físico no lote</dt>
                  <dd>{lote.restante} un.</dd>
                </div>
              </dl>
              {detalhes(lote.sabor)}
              <p className="text-sm text-muted-foreground">A reserva consultada é por sabor.</p>
              <Button className="visual-v01-acao" onClick={abrirMovimentos}>
                Ver movimentações
              </Button>
            </PainelVisual>
          )}
        </div>
      </div>
    );
  }
  if (visao === "Reservas") {
    const reserva = reservas.find((item) => item.id === selecao) ?? reservas[0];
    return (
      <div className="space-y-3">
        <div className="visual-v01-cards">
          <IndicadorVisual
            icone={LockKeyhole}
            titulo="Unidades reservadas"
            valor={totalReservado + " un."}
          />
          <IndicadorVisual icone={Package} titulo="Físico por sabor" valor={totalFisico + " un."} />
        </div>
        <div className="visual-v01-grade">
          <PainelVisual icone={LockKeyhole} titulo="Reservas por pedido e sabor">
            {filtro}
            <Tabela
              colunas={["Pedido", "Sabor", "Reservado", "Consumido", "Pendente"]}
              vazio="Nenhuma reserva ativa neste filtro."
              dados={reservas.map((item) => ({
                id: item.id,
                celulas: [
                  <button
                    type="button"
                    aria-pressed={reserva?.id === item.id}
                    className="font-bold"
                    onClick={() => setSelecao(item.id)}
                  >
                    {item.pedido}
                  </button>,
                  item.sabor.nome,
                  item.quantidade,
                  item.consumido,
                  item.pendente,
                ],
              }))}
            />
          </PainelVisual>
          {reserva && (
            <PainelVisual icone={ClipboardList} titulo={reserva.pedido}>
              {detalhes(reserva.sabor)}
            </PainelVisual>
          )}
        </div>
      </div>
    );
  }
  if (
    visao === "Movimentações" ||
    visao === "Histórico" ||
    visao === "Perdas" ||
    visao === "Inventário"
  ) {
    return (
      <HistoricoSalgados
        painel={visao}
        produtos={historicoProdutos}
        tipoInicial={visao === "Perdas" ? "perda" : visao === "Inventário" ? "ajuste" : undefined}
        acoes={
          podeMovimentar && (visao === "Perdas" || visao === "Inventário") ? (
            <Button
              className="visual-v01-acao"
              onClick={visao === "Perdas" ? abrirPerda : abrirInventario}
            >
              {visao === "Perdas" ? "Registrar perda" : "Abrir inventário"}
            </Button>
          ) : undefined
        }
      />
    );
  }
  if (visao === "Reposição") {
    const pendencias = linhas.filter(
      (sabor) =>
        sabor.produto &&
        (sabor.produto.minimo <= 0 || sabor.produto.disponivel < sabor.produto.minimo),
    );
    const itens = pendencias.filter((sabor) => porSabor.includes(sabor));
    const escolhido = itens.find((sabor) => sabor.chave === selecao) ?? itens[0];
    const semMinimo = pendencias.filter((sabor) => sabor.produto!.minimo <= 0).length;
    return (
      <div className="space-y-3">
        <div className="visual-v01-cards">
          <IndicadorVisual
            icone={TriangleAlert}
            titulo="Abaixo do mínimo"
            valor={pendencias.length - semMinimo}
          />
          <IndicadorVisual icone={ClipboardList} titulo="Sem mínimo" valor={semMinimo} />
        </div>
        <div className="visual-v01-grade">
          <PainelVisual icone={Package} titulo="Sabores para revisão">
            {filtro}
            <Tabela
              colunas={["Sabor", "Físico", "Reservado", "Disponível", "Mínimo", "Situação"]}
              vazio="Nenhum sabor para revisão neste filtro."
              dados={itens.map(({ chave, nome, produto }) => ({
                id: chave,
                celulas: [
                  <button
                    type="button"
                    className="text-left font-bold"
                    aria-pressed={escolhido?.chave === chave}
                    onClick={() => setSelecao(chave)}
                  >
                    {nome}
                  </button>,
                  produto?.fisico,
                  produto?.reservado,
                  produto?.disponivel,
                  produto?.minimo || "—",
                  produto?.minimo ? "Abaixo do mínimo" : "Sem mínimo",
                ],
              }))}
            />
          </PainelVisual>
          {escolhido && (
            <PainelVisual icone={ClipboardList} titulo={escolhido.nome}>
              {detalhes(escolhido)}
              <Button variant="outline" onClick={() => abrirProduto(escolhido.chave)}>
                Ver detalhes do sabor
              </Button>
            </PainelVisual>
          )}
        </div>
      </div>
    );
  }
  const escolhida = porSabor.find((sabor) => sabor.chave === selecao) ?? porSabor[0];
  const vinculoAtual = vinculos.find((vinculo) => vinculo.chave === escolhida?.chave);
  const idSelecionado = produtoEscolhido || vinculoAtual?.produtoId || "";
  const vinculados = linhas.filter(confirmado).length;
  return (
    <div className="space-y-3">
      <div className="visual-v01-cards">
        <IndicadorVisual icone={Package} titulo="Sabores do catálogo" valor={linhas.length} />
        <IndicadorVisual icone={Link2} titulo="Vínculos confirmados" valor={vinculados} />
        <IndicadorVisual
          icone={TriangleAlert}
          titulo="A revisar"
          valor={linhas.length - vinculados}
        />
      </div>
      <div className="visual-v01-grade">
        <PainelVisual icone={ClipboardList} titulo="Vínculos entre catálogo e estoque">
          {filtro}
          <p className="text-sm text-muted-foreground">
            Vínculos não são criados automaticamente. A confirmação operacional depende do contrato
            de vínculos autorizado; esta tela apenas localiza o produto comercial candidato.
          </p>
          <Tabela
            colunas={["Sabor", "Produto cadastrado", "Situação"]}
            vazio="Nenhum sabor neste filtro."
            dados={porSabor.map((sabor) => ({
              id: sabor.chave,
              celulas: [
                <button
                  type="button"
                  className="text-left font-bold"
                  aria-pressed={escolhida?.chave === sabor.chave}
                  onClick={() => setSelecao(sabor.chave)}
                >
                  {sabor.nome}
                </button>,
                confirmado(sabor) ? sabor.produto?.nome : "—",
                confirmado(sabor) ? "Confirmado" : "Pendente",
              ],
            }))}
          />
        </PainelVisual>
        {escolhida && (
          <PainelVisual icone={Link2} titulo={escolhida.nome}>
            <dl className="visual-v01-detalhes">
              <div>
                <dt>Produto cadastrado</dt>
                <dd>{confirmado(escolhida) ? escolhida.produto?.nome : "—"}</dd>
              </div>
              <div>
                <dt>Vínculo de estoque</dt>
                <dd>{confirmado(escolhida) ? "Confirmado" : "Pendente"}</dd>
              </div>
              <div>
                <dt>Chave canônica</dt>
                <dd>
                  <code>{escolhida.chave}</code>
                </dd>
              </div>
            </dl>
            <div className="space-y-2 rounded-md border border-border/60 bg-background/40 p-2">
              <p className="text-xs text-muted-foreground">
                Confirmação manual por chave canônica. Nenhum nome é vinculado automaticamente.
              </p>
              <select
                aria-label={`Produto comercial para ${escolhida.nome}`}
                value={idSelecionado}
                onChange={(event) => setProdutoEscolhido(event.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">Selecione o produto comercial</option>
                {produtosParaVinculo.map((produto) => (
                  <option key={produto.id} value={produto.id}>
                    {produto.nome}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                disabled={!idSelecionado || !onConfirmarVinculo}
                onClick={() => {
                  const produto = produtosParaVinculo.find((item) => item.id === idSelecionado);
                  if (!produto || !onConfirmarVinculo) return;
                  onConfirmarVinculo({
                    chave: escolhida.chave,
                    produtoId: produto.id,
                    nomeProduto: produto.nome,
                    origem: "manual",
                  });
                  setProdutoEscolhido("");
                }}
              >
                Confirmar vínculo manual
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => abrirProduto(escolhida.chave)}>
                Ver detalhes do sabor
              </Button>
              <Button variant="outline" onClick={() => abrirCadastroVinculos(escolhida.nome)}>
                Localizar produto comercial
              </Button>
            </div>
          </PainelVisual>
        )}
      </div>
    </div>
  );
}
