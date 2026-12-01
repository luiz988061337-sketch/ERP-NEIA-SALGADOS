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
import {
  AvisoE02,
  BarraFiltrosE02,
  BuscaE02,
  CampoE02,
  DetalheCabecalhoE02,
  IndicadorE02,
  ListaInfoE02,
  PainelE02,
  SecaoDetalheE02,
  SeloE02,
  SelectE02,
  VazioE02,
} from "@/components/admin/e02-7-layout";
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
  minimo = 530,
}: {
  colunas: string[];
  dados: { id: string; celulas: ReactNode[]; selecionado?: boolean }[];
  vazio: string;
  minimo?: number;
}) {
  return dados.length ? (
    <div className="e02-7-tabela-rolagem">
      <table className="e02-7-tabela" style={{ minWidth: minimo }}>
        <thead>
          <tr>
            {colunas.map((coluna) => (
              <th
                key={coluna}
                scope="col"
                className={
                  /un\.|Físico|Reservado|Disponível|Pendente|Consumido|Mínimo/i.test(coluna)
                    ? "num"
                    : undefined
                }
              >
                {coluna}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dados.map(({ id, celulas, selecionado }) => (
            <tr key={id} data-selecionado={selecionado ? "true" : undefined}>
              {celulas.map((valor, i) => (
                <td key={i}>{valor}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <VazioE02>{vazio}</VazioE02>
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
  const textoBusca =
    visao === "Lotes"
      ? "Buscar lote ou sabor"
      : visao === "Reservas"
        ? "Buscar pedido ou sabor"
        : "Buscar sabor";
  const filtro = (
    <BuscaE02
      ariaLabel={"Buscar em " + visao}
      placeholder={textoBusca}
      valor={busca}
      onChange={setBusca}
    />
  );
  const detalhes = (sabor: SaborVisual) => (
    <ListaInfoE02
      itens={[
        ["Físico do sabor", sabor.produto?.fisico ?? "—"],
        ["Reservado do sabor", sabor.produto?.reservado ?? "—"],
        ["Disponível do sabor", sabor.produto?.disponivel ?? "—"],
      ]}
    />
  );
  if (visao === "Por período") {
    const dataPorPedido = new Map(pedidosParaPeriodo.map((pedido) => [pedido.id, pedido.data]));
    const linhasPeriodo = linhas.filter(
      (sabor) =>
        (categoriaPeriodo === "todas" || sabor.categoria === categoriaPeriodo) &&
        sabor.nome.toLocaleLowerCase("pt-BR").includes(termo),
    );
    const avaliar = (sabor: SaborVisual) =>
      calcularEstoquePeriodo({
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
      <div className="e02-7-empilhado" data-testid="estoque-por-periodo">
        <div className="visual-v01-cards e02-7-kpis">
          <IndicadorE02
            icone={Package}
            rotulo="Saldo do período"
            valor={totalSaldoPeriodo}
            detalhe="Físico atual − reservas do período"
            tom="ouro"
          />
          <IndicadorE02
            icone={LockKeyhole}
            rotulo="Reservas do período"
            valor={totalReservasPeriodo}
            detalhe="Compromissos protegidos"
            tom="azul"
          />
          <IndicadorE02
            icone={CheckCircle2}
            rotulo="Disponível real"
            valor={totalDisponivelReal}
            detalhe="Com reserva de segurança"
            tom="verde"
          />
          <IndicadorE02
            icone={TriangleAlert}
            rotulo="Precisa fabricar"
            valor={totalFabricacao}
            detalhe={`${linhasComFabricacao.length} sabores acima do saldo`}
            tom="vermelho"
          />
        </div>
        <div className="e02-7-grade">
          <PainelE02
            icone={CalendarDays}
            titulo="Estoque e compromissos por período"
            descricao="Escolha o período, a categoria e a margem de segurança por sabor."
          >
            <div className="e02-7-empilhado">
              <BarraFiltrosE02>
                <div className="e02-7-paginas" role="group" aria-label="Período do estoque">
                  {(["diario", "semanal", "mensal", "data"] as const).map((opcao) => (
                    <Button
                      key={opcao}
                      type="button"
                      variant={periodo === opcao ? "default" : "outline"}
                      className="e02-7-btn e02-7-btn-mini"
                      onClick={() => setPeriodo(opcao)}
                    >
                      {opcao === "diario"
                        ? "Diário"
                        : opcao === "semanal"
                          ? "Semanal"
                          : opcao === "mensal"
                            ? "Mensal"
                            : "Data específica"}
                    </Button>
                  ))}
                </div>
                <CampoE02 rotulo="Data de referência">
                  <Input
                    type="date"
                    value={dataPeriodo}
                    onChange={(event) => setDataPeriodo(event.target.value)}
                  />
                </CampoE02>
                <CampoE02 rotulo="Categoria">
                  <SelectE02
                    value={categoriaPeriodo}
                    onChange={(event) => setCategoriaPeriodo(event.target.value)}
                    aria-label="Categoria do período"
                  >
                    <option value="todas">Todas</option>
                    {[...new Set(linhas.map((sabor) => sabor.categoria).filter(Boolean))].map(
                      (categoria) => (
                        <option key={categoria} value={categoria}>
                          {categoria}
                        </option>
                      ),
                    )}
                  </SelectE02>
                </CampoE02>
                <CampoE02 rotulo="Margem por sabor">
                  <Input
                    aria-label="Margem de segurança por sabor"
                    type="number"
                    min={0}
                    step={1}
                    value={margemPeriodo}
                    onChange={(event) =>
                      setMargemPeriodo(Math.max(0, Number(event.target.value) || 0))
                    }
                    style={{ width: 108 }}
                  />
                </CampoE02>
                <div className="e02-7-filtros-acoes">
                  <Button
                    type="button"
                    variant={soPrecisaFabricar ? "default" : "outline"}
                    className="e02-7-btn e02-7-btn-mini"
                    aria-pressed={soPrecisaFabricar}
                    onClick={() => setSoPrecisaFabricar((atual) => !atual)}
                    title="Mostra apenas sabores cujo saldo do período já não cobre a margem de segurança"
                  >
                    <TriangleAlert size={15} aria-hidden /> Só quem precisa fabricar
                  </Button>
                </div>
                {filtro}
              </BarraFiltrosE02>
              <AvisoE02 tom="ouro" icone={TriangleAlert}>
                Saldo do período = físico atual − reservas do período. Disponível para venda
                considera todas as reservas vigentes. Não é previsão garantida de estoque futuro e
                não inclui fabricação não confirmada.
              </AvisoE02>
              <Tabela
                colunas={[
                  "Sabor",
                  "Físico atual",
                  "Reservas do período",
                  "Saldo do período",
                  "Disponível real",
                  "Fabricação",
                  "Detalhes",
                ]}
                vazio="Nenhum sabor neste filtro."
                minimo={820}
                dados={linhasExibidas.map((sabor) => {
                  const calculo = avaliar(sabor);
                  return {
                    id: sabor.chave,
                    selecionado: selecao === sabor.chave,
                    celulas: [
                      <b>{sabor.nome}</b>,
                      calculo.cadastrado ? sabor.produto?.fisico : "Não cadastrado",
                      calculo.reservasPeriodo ?? "—",
                      calculo.saldoPeriodo ?? "—",
                      <b className="e02-7-verde">{calculo.disponivelReal ?? "—"}</b>,
                      (calculo.necessidadeFabricacao ?? 0) > 0 ? (
                        <b className="e02-7-vermelho">{calculo.necessidadeFabricacao}</b>
                      ) : (
                        "—"
                      ),
                      <Button
                        type="button"
                        variant="outline"
                        className="e02-7-btn e02-7-btn-mini"
                        onClick={() =>
                          setSelecao(selecao === sabor.chave ? undefined : sabor.chave)
                        }
                      >
                        Pedidos
                      </Button>,
                    ],
                  };
                })}
              />
            </div>
          </PainelE02>
          <aside className="e02-7-detalhe">
            <PainelE02
              icone={ClipboardList}
              titulo={
                escolhidoPeriodo
                  ? `Compromissos de ${escolhidoPeriodo.nome}`
                  : "Compromissos do período"
              }
              descricao="Reservas anteriores permanecem protegidas."
            >
              {escolhidoPeriodo ? (
                <div
                  className="e02-7-empilhado"
                  data-testid={`compromissos-${escolhidoPeriodo.chave}`}
                >
                  <DetalheCabecalhoE02
                    titulo={escolhidoPeriodo.nome}
                    subtitulo={`${avaliar(escolhidoPeriodo).compromissosAnteriores ?? "—"} un. de compromissos anteriores à data`}
                    avatar={<LockKeyhole size={28} aria-hidden />}
                    selos={
                      <SeloE02
                        tom={
                          (avaliar(escolhidoPeriodo).necessidadeFabricacao ?? 0) > 0
                            ? "vermelho"
                            : "verde"
                        }
                      >
                        {(avaliar(escolhidoPeriodo).necessidadeFabricacao ?? 0) > 0
                          ? "Precisa fabricar"
                          : "Saldo suficiente"}
                      </SeloE02>
                    }
                  />
                  <ListaInfoE02
                    itens={[
                      ["Saldo do período", avaliar(escolhidoPeriodo).saldoPeriodo ?? "—"],
                      ["Disponível real", avaliar(escolhidoPeriodo).disponivelReal ?? "—"],
                      ["Reservas do período", avaliar(escolhidoPeriodo).reservasPeriodo ?? "—"],
                    ]}
                  />
                  <SecaoDetalheE02 icone={ClipboardList} titulo="Pedidos do período">
                    <ul className="e02-7-info">
                      {avaliar(escolhidoPeriodo).compromissosPeriodo.map((compromisso) => (
                        <div key={`${compromisso.pedidoId}-${compromisso.data}`}>
                          <dt>
                            {pedidoLabel(compromisso.pedidoId)} ·{" "}
                            {new Date(compromisso.data).toLocaleString("pt-BR", {
                              timeZone: "America/Sao_Paulo",
                            })}
                          </dt>
                          <dd>{compromisso.pendente} un.</dd>
                        </div>
                      ))}
                      {!avaliar(escolhidoPeriodo).compromissosPeriodo.length && (
                        <div>
                          <dt>Nenhuma reserva pendente no período.</dt>
                          <dd>—</dd>
                        </div>
                      )}
                    </ul>
                  </SecaoDetalheE02>
                </div>
              ) : (
                <VazioE02>
                  Selecione “Pedidos” em um sabor para ver os compromissos do período.
                </VazioE02>
              )}
            </PainelE02>
          </aside>
        </div>
      </div>
    );
  }
  if (visao === "Lotes") {
    const lote = lotes.find((item) => item.id === selecao) ?? lotes[0];
    const vencendo = lotesAtivos.filter((item) => proximoVencimento(item.validade)).length;
    const vencidos = lotesAtivos.filter((item) => item.validade && item.validade < hoje).length;
    return (
      <div className="e02-7-empilhado">
        <div className="e02-7-kpis">
          <IndicadorE02
            icone={Package}
            rotulo="Lotes ativos"
            valor={lotesAtivos.length}
            detalhe="Com saldo disponível"
            tom="ouro"
          />
          <IndicadorE02
            icone={CalendarDays}
            rotulo="A vencer em 7 dias"
            valor={vencendo}
            detalhe="Prioridade FEFO"
            tom="azul"
          />
          <IndicadorE02
            icone={Snowflake}
            rotulo="Físico total por sabor"
            valor={totalFisico + " un."}
            detalhe="Somatório dos lotes"
            tom="verde"
          />
          <IndicadorE02
            icone={TriangleAlert}
            rotulo="Lotes vencidos"
            valor={vencidos}
            detalhe="Requerem baixa ou inventário"
            tom="vermelho"
          />
        </div>
        <div className="e02-7-grade">
          <PainelE02
            icone={Package}
            titulo={`Lotes disponíveis (${lotes.length})`}
            descricao="Ordenados por validade para preservar o FEFO."
          >
            <div className="e02-7-empilhado">
              <BarraFiltrosE02>
                {filtro}
                <span className="e02-7-legenda-chip">
                  <LockKeyhole size={14} aria-hidden /> Reservado por sabor{" "}
                  <b>{totalReservado} un.</b>
                </span>
              </BarraFiltrosE02>
              <Tabela
                colunas={["Lote", "Sabor", "Validade", "Físico", "Prioridade"]}
                vazio="Nenhum lote ativo com saldo neste filtro."
                dados={lotes.map((item) => ({
                  id: item.id,
                  selecionado: lote?.id === item.id,
                  celulas: [
                    <button
                      type="button"
                      aria-pressed={lote?.id === item.id}
                      className="e02-7-azul"
                      style={{ background: "none", border: 0, cursor: "pointer", fontWeight: 750 }}
                      onClick={() => setSelecao(item.id)}
                    >
                      {item.codigo}
                    </button>,
                    item.sabor.nome,
                    formatoData(item.validade),
                    item.restante + " un.",
                    item.validade && item.validade < hoje ? (
                      <SeloE02 tom="vermelho">Vencido</SeloE02>
                    ) : proximoVencimento(item.validade) ? (
                      <SeloE02 tom="ouro">Validade próxima</SeloE02>
                    ) : item.validade ? (
                      <SeloE02 tom="verde">Válido</SeloE02>
                    ) : (
                      <SeloE02 tom="cinza">Sem validade</SeloE02>
                    ),
                  ],
                }))}
              />
            </div>
          </PainelE02>
          <aside className="e02-7-detalhe">
            {lote ? (
              <PainelE02
                icone={ClipboardList}
                titulo={"Lote " + lote.codigo}
                descricao={lote.sabor.nome}
              >
                <DetalheCabecalhoE02
                  titulo={lote.codigo}
                  subtitulo={lote.sabor.nome}
                  avatar={<Package size={28} aria-hidden />}
                  selos={
                    <SeloE02
                      tom={
                        lote.validade && lote.validade < hoje
                          ? "vermelho"
                          : proximoVencimento(lote.validade)
                            ? "ouro"
                            : "verde"
                      }
                    >
                      {lote.validade && lote.validade < hoje
                        ? "Vencido"
                        : proximoVencimento(lote.validade)
                          ? "Validade próxima"
                          : "Válido"}
                    </SeloE02>
                  }
                  acoes={
                    <Button
                      className="e02-7-btn e02-7-btn-ouro e02-7-btn-mini"
                      onClick={abrirMovimentos}
                    >
                      Ver movimentações
                    </Button>
                  }
                />
                <SecaoDetalheE02 icone={CalendarDays} titulo="Validade e saldo">
                  <ListaInfoE02
                    itens={[
                      ["Validade", formatoData(lote.validade)],
                      ["Físico no lote", lote.restante + " un."],
                    ]}
                  />
                </SecaoDetalheE02>
                <SecaoDetalheE02 icone={Package} titulo="Saldos do sabor">
                  {detalhes(lote.sabor)}
                </SecaoDetalheE02>
                <p className="e02-7-texto-apoio">A reserva consultada é por sabor.</p>
              </PainelE02>
            ) : (
              <VazioE02>Nenhum lote disponível para detalhar.</VazioE02>
            )}
          </aside>
        </div>
      </div>
    );
  }
  if (visao === "Reservas") {
    const reserva = reservas.find((item) => item.id === selecao) ?? reservas[0];
    return (
      <div className="e02-7-empilhado">
        <div className="e02-7-kpis">
          <IndicadorE02
            icone={LockKeyhole}
            rotulo="Unidades reservadas"
            valor={totalReservado + " un."}
            detalhe="Comprometidas com pedidos"
            tom="ouro"
          />
          <IndicadorE02
            icone={Package}
            rotulo="Físico por sabor"
            valor={totalFisico + " un."}
            detalhe="Saldo físico total"
            tom="azul"
          />
          <IndicadorE02
            icone={CheckCircle2}
            rotulo="Disponível para venda"
            valor={Math.max(0, totalFisico - totalReservado) + " un."}
            detalhe="Físico menos reservas"
            tom="verde"
          />
          <IndicadorE02
            icone={ClipboardList}
            rotulo="Reservas ativas"
            valor={reservas.length}
            detalhe="Pedidos com saldo pendente"
            tom="cinza"
          />
        </div>
        <div className="e02-7-grade">
          <PainelE02
            icone={LockKeyhole}
            titulo={`Reservas por pedido e sabor (${reservas.length})`}
            descricao="Selecione uma reserva para conferir o compromisso."
          >
            <div className="e02-7-empilhado">
              <BarraFiltrosE02>{filtro}</BarraFiltrosE02>
              <Tabela
                colunas={["Pedido", "Sabor", "Reservado", "Consumido", "Pendente"]}
                vazio="Nenhuma reserva ativa neste filtro."
                dados={reservas.map((item) => ({
                  id: item.id,
                  selecionado: reserva?.id === item.id,
                  celulas: [
                    <button
                      type="button"
                      aria-pressed={reserva?.id === item.id}
                      className="e02-7-azul"
                      style={{ background: "none", border: 0, cursor: "pointer", fontWeight: 750 }}
                      onClick={() => setSelecao(item.id)}
                    >
                      {item.pedido}
                    </button>,
                    item.sabor.nome,
                    item.quantidade,
                    item.consumido,
                    <b className={item.pendente > 0 ? "e02-7-ouro" : "e02-7-verde"}>
                      {item.pendente}
                    </b>,
                  ],
                }))}
              />
            </div>
          </PainelE02>
          <aside className="e02-7-detalhe">
            {reserva ? (
              <PainelE02
                icone={ClipboardList}
                titulo={reserva.pedido}
                descricao={reserva.sabor.nome}
              >
                <DetalheCabecalhoE02
                  titulo={reserva.pedido}
                  subtitulo={reserva.sabor.nome}
                  avatar={<LockKeyhole size={28} aria-hidden />}
                  selos={<SeloE02 tom="ouro">Reserva ativa</SeloE02>}
                />
                <ListaInfoE02
                  itens={[
                    ["Reservado", reserva.quantidade + " un."],
                    ["Consumido", reserva.consumido + " un."],
                    ["Pendente", reserva.pendente + " un."],
                  ]}
                />
                <SecaoDetalheE02 icone={Package} titulo="Saldos do sabor">
                  {detalhes(reserva.sabor)}
                </SecaoDetalheE02>
              </PainelE02>
            ) : (
              <VazioE02>Nenhuma reserva ativa para detalhar.</VazioE02>
            )}
          </aside>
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
              className="e02-7-btn e02-7-btn-ouro"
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
      <div className="e02-7-empilhado">
        <div className="e02-7-kpis">
          <IndicadorE02
            icone={TriangleAlert}
            rotulo="Abaixo do mínimo"
            valor={pendencias.length - semMinimo}
            detalhe="Precisam de reposição"
            tom="vermelho"
          />
          <IndicadorE02
            icone={ClipboardList}
            rotulo="Sem mínimo"
            valor={semMinimo}
            detalhe="Cadastro incompleto"
            tom="ouro"
          />
          <IndicadorE02
            icone={Package}
            rotulo="Sabores monitorados"
            valor={linhas.length}
            detalhe="Catálogo oficial"
            tom="azul"
          />
          <IndicadorE02
            icone={CheckCircle2}
            rotulo="Acima do mínimo"
            valor={Math.max(0, linhas.length - pendencias.length)}
            detalhe="Sem ação necessária"
            tom="verde"
          />
        </div>
        <div className="e02-7-grade">
          <PainelE02
            icone={Package}
            titulo={`Sabores para revisão (${itens.length})`}
            descricao="Somente itens com estoque mínimo configurado ou abaixo dele."
          >
            <div className="e02-7-empilhado">
              <BarraFiltrosE02>{filtro}</BarraFiltrosE02>
              <Tabela
                colunas={["Sabor", "Físico", "Reservado", "Disponível", "Mínimo", "Situação"]}
                vazio="Nenhum sabor para revisão neste filtro."
                minimo={680}
                dados={itens.map(({ chave, nome, produto }) => ({
                  id: chave,
                  selecionado: escolhido?.chave === chave,
                  celulas: [
                    <button
                      type="button"
                      className="e02-7-azul"
                      style={{
                        background: "none",
                        border: 0,
                        cursor: "pointer",
                        fontWeight: 750,
                        textAlign: "left",
                      }}
                      aria-pressed={escolhido?.chave === chave}
                      onClick={() => setSelecao(chave)}
                    >
                      {nome}
                    </button>,
                    produto?.fisico,
                    produto?.reservado,
                    produto?.disponivel,
                    produto?.minimo || "—",
                    produto?.minimo ? (
                      <SeloE02 tom="ouro">Abaixo do mínimo</SeloE02>
                    ) : (
                      <SeloE02 tom="cinza">Sem mínimo</SeloE02>
                    ),
                  ],
                }))}
              />
            </div>
          </PainelE02>
          <aside className="e02-7-detalhe">
            {escolhido ? (
              <PainelE02
                icone={ClipboardList}
                titulo={escolhido.nome}
                descricao="Saldo do sabor selecionado."
              >
                <DetalheCabecalhoE02
                  titulo={escolhido.nome}
                  subtitulo="Revisão de estoque mínimo"
                  avatar={<Package size={28} aria-hidden />}
                  selos={
                    <SeloE02 tom={escolhido.produto?.minimo ? "ouro" : "cinza"}>
                      {escolhido.produto?.minimo ? "Abaixo do mínimo" : "Sem mínimo"}
                    </SeloE02>
                  }
                />
                {detalhes(escolhido)}
                <Button
                  variant="outline"
                  className="e02-7-btn e02-7-btn-mini"
                  onClick={() => abrirProduto(escolhido.chave)}
                >
                  Ver detalhes do sabor
                </Button>
              </PainelE02>
            ) : (
              <VazioE02>Nenhum sabor pendente de reposição.</VazioE02>
            )}
          </aside>
        </div>
      </div>
    );
  }
  const escolhida = porSabor.find((sabor) => sabor.chave === selecao) ?? porSabor[0];
  const vinculoAtual = vinculos.find((vinculo) => vinculo.chave === escolhida?.chave);
  const idSelecionado = produtoEscolhido || vinculoAtual?.produtoId || "";
  const vinculados = linhas.filter(confirmado).length;
  return (
    <div className="e02-7-empilhado">
      <div className="e02-7-kpis">
        <IndicadorE02
          icone={Package}
          rotulo="Sabores do catálogo"
          valor={linhas.length}
          detalhe="Base canônica oficial"
          tom="ouro"
        />
        <IndicadorE02
          icone={Link2}
          rotulo="Vínculos confirmados"
          valor={vinculados}
          detalhe="Produto comercial associado"
          tom="verde"
        />
        <IndicadorE02
          icone={TriangleAlert}
          rotulo="A revisar"
          valor={linhas.length - vinculados}
          detalhe="Confirmação manual pendente"
          tom="vermelho"
        />
        <IndicadorE02
          icone={ClipboardList}
          rotulo="Produtos candidatos"
          valor={produtosParaVinculo.length}
          detalhe="Disponíveis para vínculo"
          tom="azul"
        />
      </div>
      <div className="e02-7-grade">
        <PainelE02
          icone={ClipboardList}
          titulo={`Vínculos entre catálogo e estoque (${porSabor.length})`}
          descricao="Vínculos não são criados automaticamente."
        >
          <div className="e02-7-empilhado">
            <BarraFiltrosE02>{filtro}</BarraFiltrosE02>
            <AvisoE02 tom="ouro" icone={TriangleAlert}>
              A confirmação operacional depende do contrato de vínculos autorizado; esta tela apenas
              localiza o produto comercial candidato.
            </AvisoE02>
            <Tabela
              colunas={["Sabor", "Produto cadastrado", "Situação"]}
              vazio="Nenhum sabor neste filtro."
              dados={porSabor.map((sabor) => ({
                id: sabor.chave,
                selecionado: escolhida?.chave === sabor.chave,
                celulas: [
                  <button
                    type="button"
                    className="e02-7-azul"
                    style={{
                      background: "none",
                      border: 0,
                      cursor: "pointer",
                      fontWeight: 750,
                      textAlign: "left",
                    }}
                    aria-pressed={escolhida?.chave === sabor.chave}
                    onClick={() => setSelecao(sabor.chave)}
                  >
                    {sabor.nome}
                  </button>,
                  confirmado(sabor) ? sabor.produto?.nome : "—",
                  confirmado(sabor) ? (
                    <SeloE02 tom="verde" icone={CheckCircle2}>
                      Confirmado
                    </SeloE02>
                  ) : (
                    <SeloE02 tom="ouro" icone={TriangleAlert}>
                      Pendente
                    </SeloE02>
                  ),
                ],
              }))}
            />
          </div>
        </PainelE02>
        <aside className="e02-7-detalhe">
          {escolhida ? (
            <PainelE02
              icone={Link2}
              titulo={escolhida.nome}
              descricao="Confirmação manual por chave canônica."
            >
              <DetalheCabecalhoE02
                titulo={escolhida.nome}
                subtitulo="Identidade oficial do sabor"
                avatar={<Link2 size={28} aria-hidden />}
                selos={
                  <SeloE02
                    tom={confirmado(escolhida) ? "verde" : "ouro"}
                    icone={confirmado(escolhida) ? CheckCircle2 : TriangleAlert}
                  >
                    {confirmado(escolhida) ? "Vinculado" : "Pendente"}
                  </SeloE02>
                }
              />
              <ListaInfoE02
                itens={[
                  ["Produto cadastrado", confirmado(escolhida) ? escolhida.produto?.nome : "—"],
                  ["Vínculo de estoque", confirmado(escolhida) ? "Confirmado" : "Pendente"],
                  ["Chave canônica", <code>{escolhida.chave}</code>],
                ]}
              />
              <SecaoDetalheE02 icone={Link2} titulo="Confirmar vínculo manual">
                <p className="e02-7-texto-apoio">
                  Nenhum nome é vinculado automaticamente. Selecione o produto comercial
                  correspondente.
                </p>
                <select
                  aria-label={`Produto comercial para ${escolhida.nome}`}
                  value={idSelecionado}
                  onChange={(event) => setProdutoEscolhido(event.target.value)}
                  className="e02-7-select"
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
                  className="e02-7-btn e02-7-btn-mini"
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
              </SecaoDetalheE02>
              <div className="e02-7-form-acoes">
                <Button
                  variant="outline"
                  className="e02-7-btn e02-7-btn-mini"
                  onClick={() => abrirProduto(escolhida.chave)}
                >
                  Ver detalhes do sabor
                </Button>
                <Button
                  variant="outline"
                  className="e02-7-btn e02-7-btn-mini"
                  onClick={() => abrirCadastroVinculos(escolhida.nome)}
                >
                  Localizar produto comercial
                </Button>
              </div>
            </PainelE02>
          ) : (
            <VazioE02>Selecione um sabor para conferir o vínculo.</VazioE02>
          )}
        </aside>
      </div>
    </div>
  );
}
