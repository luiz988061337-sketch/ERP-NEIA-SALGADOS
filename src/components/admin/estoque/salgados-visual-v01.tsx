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
import { SUGESTOES_CONFIRMADAS, type VinculoManual } from "@/lib/vinculos-operacionais";
import { normalizarNomeSabor } from "@/lib/catalogo-sabores-estoque";
import { calcularEstoquePeriodo, type PeriodoEstoque } from "@/lib/estoque-periodo";
import type { lerSituacaoSalgado } from "@/lib/situacao-salgados";

export const visoesEstoque = [
  "Visão geral",
  "Por período",
  "Lotes",
  "Reservas",
  "Movimentações e Histórico",
  "Perdas",
  "Inventário",
  "Reposição",
  "Vínculos",
] as const;
export type VisaoEstoque = (typeof visoesEstoque)[number];

type SaborVisual = {
  chave: string;
  nome: string;
  categoria?: string;
  /** Situação canônica compartilhada com a Visão geral (desconhecido × zero). */
  situacao?: ReturnType<typeof lerSituacaoSalgado>;
  produto?:
    | {
        id: string;
        nome: string;
        minimo: number;
        fisico: number;
        reservado: number;
        disponivel: number;
        tipo_venda?: string | null;
        lotesTodos: {
          id: string;
          codigo: string;
          produzido_em?: string | null;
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

/**
 * E02.8.B — saldo canônico do sabor: a situação calculada prevalece, inclusive
 * quando é desconhecida (null). O bruto do produto pode trazer zero sem lotes e
 * nunca pode virar saldo conhecido nem zerar o total.
 */
function saldoCanonico(
  sabor: SaborVisual,
  campo: "fisico" | "reservado" | "disponivel",
) {
  if (sabor.situacao) return sabor.situacao[campo];
  return sabor.produto ? sabor.produto[campo] : null;
}

/**
 * E02.8.B — colunas quantitativas: cabeçalho e células usam a MESMA regra de
 * alinhamento, para não separar números à direita de valores à esquerda.
 */
const colunaQuantitativa = (coluna: string | undefined) =>
  !!coluna && /un\.|Físico|Reservado|Disponível|Pendente|Consumido|Mínimo|Fabricar|Margem/i.test(coluna);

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
                className={colunaQuantitativa(coluna) ? "num" : undefined}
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
                <td key={i} className={colunaQuantitativa(colunas[i]) ? "num" : undefined}>
                  {valor}
                </td>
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
  persistidos = [],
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
  /** Chaves com vínculo efetivamente persistido no banco (não apenas local). */
  persistidos?: readonly string[];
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
  const [margemReposicao, setMargemReposicao] = useState(100);
  const [categoriaReposicao, setCategoriaReposicao] = useState("todas");
  const [necessidadeReposicao, setNecessidadeReposicao] = useState("todas");
  const [categoriaLotes, setCategoriaLotes] = useState("todas");
  const [situacaoLotes, setSituacaoLotes] = useState("todos");
  const [dataLotes, setDataLotes] = useState("");
  const [categoriaReservas, setCategoriaReservas] = useState("todas");
  const [momentoReservas, setMomentoReservas] = useState("todos");
  const [dataReservas, setDataReservas] = useState("");
  const [categoriaVinculos, setCategoriaVinculos] = useState("todas");
  const [situacaoVinculos, setSituacaoVinculos] = useState("todos");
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
  const dataDoPedido = new Map(pedidosParaPeriodo.map((pedido) => [pedido.id, pedido.data]));
  const reservas = linhas
    .flatMap((sabor) =>
      (sabor.produto?.reservas ?? [])
        .filter((reserva) => reserva.pendente > 0)
        .map((reserva) => {
          const data = dataDoPedido.get(reserva.pedidoId) ?? null;
          const dia = data ? data.slice(0, 10) : null;
          return {
            ...reserva,
            sabor,
            pedido: pedidoLabel(reserva.pedidoId),
            data,
            dataHora: data
              ? data.slice(0, 10).split("-").reverse().join("/") +
                (data.length > 10 ? " " + data.slice(11, 16) : "")
              : "Sem data",
            tipoVenda: sabor.produto?.tipo_venda ?? null,
            recorte:
              dia === null ? ("sem-data" as const) : dia === hoje ? ("hoje" as const) : dia > hoje ? ("futura" as const) : ("passada" as const),
          };
        }),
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
        ["Físico do sabor", saldoCanonico(sabor, "fisico") ?? "—"],
        ["Reservado do sabor", saldoCanonico(sabor, "reservado") ?? "—"],
        ["Disponível do sabor", saldoCanonico(sabor, "disponivel") ?? "—"],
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
        fisico: saldoCanonico(sabor, "fisico"),
        disponivelReal: saldoCanonico(sabor, "disponivel"),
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
    const somar = (fn: (sabor: SaborVisual) => number | null) => {
      const valores = linhasExibidas.map(fn);
      const incompletos = valores.filter((valor) => valor === null).length;
      // E02.7.3 — totais parciais: só somam valores conhecidos; quando nenhum sabor
      // está cadastrado, o total permanece desconhecido (nunca zero confirmado).
      const conhecidos = valores.filter((valor): valor is number => valor !== null).map((valor) => valor);
      const total = conhecidos.length > 0 ? conhecidos.reduce((soma, valor) => soma + valor, 0) : null;
      return {
        total,
        incompletos,
      };
    };
    const saldoPeriodo = somar((sabor) => avaliar(sabor).saldoPeriodo);
    const fabricacao = somar((sabor) => avaliar(sabor).necessidadeFabricacao);
    const reservasPeriodo = somar((sabor) => avaliar(sabor).reservasPeriodo);
    const disponivelReal = somar((sabor) => avaliar(sabor).disponivelReal);
    const futuras = somar((sabor) => avaliar(sabor).reservasFuturas);
    const detalheSoma = (rotulo: string, incompletos: number) =>
      incompletos ? `${rotulo} · ${incompletos} sem cadastro` : rotulo;
    return (
      <div className="e02-7-empilhado" data-testid="estoque-por-periodo">
        <div className="visual-v01-cards e02-7-kpis">
          <IndicadorE02
            icone={Package}
            rotulo="Saldo do período"
            valor={saldoPeriodo.total ?? "—"}
            detalhe={detalheSoma("Físico atual − reservas do período", saldoPeriodo.incompletos)}
            tom="ouro"
          />
          <IndicadorE02
            icone={LockKeyhole}
            rotulo="Reservas do período"
            valor={reservasPeriodo.total}
            detalhe={detalheSoma("Compromissos protegidos", reservasPeriodo.incompletos)}
            tom="azul"
          />
          <IndicadorE02
            icone={CheckCircle2}
            rotulo="Disponível real"
            valor={disponivelReal.total ?? "—"}
            detalhe={detalheSoma("Todas as reservas vigentes", disponivelReal.incompletos)}
            tom="verde"
          />
          <IndicadorE02
            icone={CalendarDays}
            rotulo="Reservas futuras"
            valor={futuras.total ?? "—"}
            detalhe={detalheSoma("Posteriores ao período", futuras.incompletos)}
            tom="cinza"
          />
          <IndicadorE02
            icone={TriangleAlert}
            rotulo="Precisa fabricar"
            valor={fabricacao.total ?? "—"}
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
                considera todas as reservas vigentes, inclusive as futuras, que continuam
                protegidas. Totais com “sem cadastro” estão incompletos e não são estimativa de
                estoque futuro. Não é previsão garantida.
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
                      [
                        "Reservas após o período",
                        avaliar(escolhidoPeriodo).reservasFuturas ?? "—",
                      ],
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
    const categoriasLotes = [...new Set(linhas.map((sabor) => sabor.categoria).filter(Boolean))];
    const lotesFiltrados = lotes.filter((item) => {
      if (categoriaLotes !== "todas" && item.sabor.categoria !== categoriaLotes) return false;
      if (dataLotes && (!item.validade || item.validade < dataLotes)) return false;
      if (situacaoLotes === "vencido")
        return !!item.validade && item.validade < hoje;
      if (situacaoLotes === "vencendo") return proximoVencimento(item.validade);
      if (situacaoLotes === "valido")
        return (
          !!item.validade && item.validade >= hoje && !proximoVencimento(item.validade)
        );
      if (situacaoLotes === "sem-validade") return !item.validade;
      return true;
    });
    const lote = lotesFiltrados.find((item) => item.id === selecao) ?? lotesFiltrados[0];
    const vencendo = lotesAtivos.filter((item) => proximoVencimento(item.validade)).length;
    const vencidos = lotesAtivos.filter((item) => item.validade && item.validade < hoje).length;
    // FEFO por sabor: primeiro lote válido com saldo. Lotes vencidos não podem ser vendidos.
    const fefoPorSabor = new Map<string, string>();
    for (const item of [...lotesAtivos]
      .filter((loteItem) => !!loteItem.validade && loteItem.validade >= hoje)
      .sort((a, b) => (a.validade ?? "").localeCompare(b.validade ?? ""))) {
      if (!fefoPorSabor.has(item.sabor.chave)) fefoPorSabor.set(item.sabor.chave, item.id);
    }
    const saldoSabor = (sabor: SaborVisual) => saldoCanonico(sabor, "fisico");
    const reservadoSabor = (sabor: SaborVisual) => saldoCanonico(sabor, "reservado");
    const disponivelSabor = (sabor: SaborVisual) => saldoCanonico(sabor, "disponivel");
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
            detalhe="Bloqueados para venda"
            tom="vermelho"
          />
        </div>
        <div className="e02-7-grade">
          <PainelE02
            icone={Package}
            titulo={`Lotes disponíveis (${lotesFiltrados.length})`}
            descricao="Ordenados por validade para preservar o FEFO."
          >
            <div className="e02-7-empilhado">
              <BarraFiltrosE02>
                <CampoE02 rotulo="Categoria">
                  <SelectE02
                    aria-label="Categoria dos lotes"
                    value={categoriaLotes}
                    onChange={(event) => setCategoriaLotes(event.target.value)}
                  >
                    <option value="todas">Todas</option>
                    {categoriasLotes.map((categoria) => (
                      <option key={categoria} value={categoria}>
                        {categoria}
                      </option>
                    ))}
                  </SelectE02>
                </CampoE02>
                <CampoE02 rotulo="Situação">
                  <SelectE02
                    aria-label="Situação dos lotes"
                    value={situacaoLotes}
                    onChange={(event) => setSituacaoLotes(event.target.value)}
                  >
                    <option value="todos">Todas</option>
                    <option value="valido">Válidos</option>
                    <option value="vencendo">Vencem em até 7 dias</option>
                    <option value="vencido">Vencidos (bloqueados)</option>
                    <option value="sem-validade">Sem validade</option>
                  </SelectE02>
                </CampoE02>
                <CampoE02 rotulo="Validade a partir de">
                  <Input
                    aria-label="Validade a partir de"
                    type="date"
                    value={dataLotes}
                    onChange={(event) => setDataLotes(event.target.value)}
                  />
                </CampoE02>
                {filtro}
              </BarraFiltrosE02>
              <span className="e02-7-legenda-chip">
                <LockKeyhole size={14} aria-hidden /> Reservado por sabor{" "}
                <b>{totalReservado} un.</b>
              </span>
              <Tabela
                colunas={[
                  "Lote",
                  "Sabor",
                  "Fabricação",
                  "Validade",
                  "Saldo",
                  "Reservado",
                  "Disponível",
                  "FEFO",
                ]}
                vazio="Nenhum lote ativo com saldo neste filtro."
                minimo={900}
                dados={lotesFiltrados.map((item) => {
                  const bloqueado = !!item.validade && item.validade < hoje;
                  return {
                    id: item.id,
                    selecionado: lote?.id === item.id,
                    celulas: [
                      <button
                        type="button"
                        aria-pressed={lote?.id === item.id}
                        className="e02-7-azul"
                        style={{
                          background: "none",
                          border: 0,
                          cursor: "pointer",
                          fontWeight: 750,
                        }}
                        onClick={() => setSelecao(item.id)}
                      >
                        {item.codigo}
                      </button>,
                      item.sabor.nome,
                      formatoData(item.produzido_em ?? null),
                      formatoData(item.validade),
                      item.restante + " un.",
                      reservadoSabor(item.sabor) === null
                        ? "—"
                        : reservadoSabor(item.sabor) + " un.",
                      disponivelSabor(item.sabor) === null ? (
                        <small className="e02-7-suave">Não cadastrado</small>
                      ) : (
                        disponivelSabor(item.sabor) + " un."
                      ),
                      bloqueado ? (
                        <SeloE02 tom="vermelho">Bloqueado</SeloE02>
                      ) : fefoPorSabor.get(item.sabor.chave) === item.id ? (
                        <SeloE02 tom="verde">FEFO</SeloE02>
                      ) : proximoVencimento(item.validade) ? (
                        <SeloE02 tom="ouro">Validade próxima</SeloE02>
                      ) : (
                        <SeloE02 tom="cinza">Aguardando</SeloE02>
                      ),
                    ],
                  };
                })}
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
                    <>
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
                          ? "Vencido · bloqueado"
                          : proximoVencimento(lote.validade)
                            ? "Validade próxima"
                            : "Válido"}
                      </SeloE02>
                      {fefoPorSabor.get(lote.sabor.chave) === lote.id && (
                        <SeloE02 tom="verde">Próximo FEFO</SeloE02>
                      )}
                    </>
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
                <SecaoDetalheE02 icone={CalendarDays} titulo="Fabricação, validade e saldo">
                  <ListaInfoE02
                    itens={[
                      ["Fabricação", formatoData(lote.produzido_em ?? null)],
                      ["Validade", formatoData(lote.validade)],
                      ["Saldo no lote", lote.restante + " un."],
                    ]}
                  />
                </SecaoDetalheE02>
                <SecaoDetalheE02 icone={Package} titulo="Saldos do sabor">
                  {detalhes(lote.sabor)}
                </SecaoDetalheE02>
                {lote.validade && lote.validade < hoje ? (
                  <AvisoE02 tom="vermelho" icone={TriangleAlert}>
                    Lote vencido: a venda está bloqueada. Registre a perda ou o inventário para
                    regularizar.
                  </AvisoE02>
                ) : (
                  <p className="e02-7-texto-apoio">A reserva consultada é por sabor.</p>
                )}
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
    const categoriasReservas = [...new Set(linhas.map((sabor) => sabor.categoria).filter(Boolean))];
    const filtradas = reservas
      .filter(
        (item) => categoriaReservas === "todas" || item.sabor.categoria === categoriaReservas,
      )
      .filter((item) => momentoReservas === "todos" || item.recorte === momentoReservas)
      .filter((item) => {
        if (!dataReservas) return true;
        return (item.data ? item.data.slice(0, 10) : "") === dataReservas;
      })
      .sort((a, b) => (a.data ?? "9999").localeCompare(b.data ?? "9999"));
    const reserva = filtradas.find((item) => item.id === selecao) ?? filtradas[0];
    const hojeReservas = reservas.filter((item) => item.recorte === "hoje");
    const futurasReservas = reservas.filter((item) => item.recorte === "futura");
    const passadasReservas = reservas.filter((item) => item.recorte === "passada");
    const semDataReservas = reservas.filter((item) => item.recorte === "sem-data");
    const unidades = (lista: typeof reservas) =>
      lista.reduce((total, item) => total + item.pendente, 0);
    const conhecidos = linhas.filter((sabor) => sabor.situacao?.disponivel !== null);
    const disponivelVenda = conhecidos.reduce(
      (total, sabor) => total + Math.max(0, sabor.situacao?.disponivel ?? 0),
      0,
    );
    const semCadastro = linhas.length - conhecidos.length;
    const rotuloMomento = {
      hoje: "Hoje",
      futura: "Futura",
      passada: "Passada",
      "sem-data": "Sem data",
    } as const;
    const tomMomento = {
      hoje: "ouro",
      futura: "azul",
      passada: "cinza",
      "sem-data": "cinza",
    } as const;
    const rotuloModalidade = (tipo: string | null | undefined) =>
      tipo === "combo_50"
        ? "Porção de 50"
        : tipo === "unidade"
          ? "Unidade"
          : "Não registrada";
    return (
      <div className="e02-7-empilhado">
        <div className="e02-7-kpis">
          <IndicadorE02
            icone={CalendarDays}
            rotulo="Reservas para hoje"
            valor={unidades(hojeReservas)}
            detalhe={`${hojeReservas.length} ${hojeReservas.length === 1 ? "compromisso" : "compromissos"}`}
            tom="ouro"
          />
          <IndicadorE02
            icone={LockKeyhole}
            rotulo="Reservas futuras"
            valor={unidades(futurasReservas)}
            detalhe={`${futurasReservas.length} ${futurasReservas.length === 1 ? "pedido" : "pedidos"} agendados`}
            tom="azul"
          />
          <IndicadorE02
            icone={Package}
            rotulo="Disponível para venda"
            valor={semCadastro === linhas.length ? "—" : disponivelVenda + " un."}
            detalhe={
              semCadastro > 0
                ? `${semCadastro} ${semCadastro === 1 ? "sabor" : "sabores"} sem cadastro`
                : "Físico menos todas as reservas"
            }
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
            titulo={`Reservas por pedido e sabor (${filtradas.length})`}
            descricao="Hoje e futuras ficam separadas para a operação não vender acima do disponível."
          >
            <div className="e02-7-empilhado">
              <BarraFiltrosE02>
                <CampoE02 rotulo="Categoria">
                  <SelectE02
                    aria-label="Categoria das reservas"
                    value={categoriaReservas}
                    onChange={(event) => setCategoriaReservas(event.target.value)}
                  >
                    <option value="todas">Todas</option>
                    {categoriasReservas.map((categoria) => (
                      <option key={categoria} value={categoria}>
                        {categoria}
                      </option>
                    ))}
                  </SelectE02>
                </CampoE02>
                <CampoE02 rotulo="Momento">
                  <SelectE02
                    aria-label="Momento das reservas"
                    value={momentoReservas}
                    onChange={(event) => setMomentoReservas(event.target.value)}
                  >
                    <option value="todos">Todos</option>
                    <option value="hoje">Hoje ({hojeReservas.length})</option>
                    <option value="futura">Futuras ({futurasReservas.length})</option>
                    <option value="passada">Passadas ({passadasReservas.length})</option>
                    <option value="sem-data">Sem data ({semDataReservas.length})</option>
                  </SelectE02>
                </CampoE02>
                <CampoE02 rotulo="Data do pedido">
                  <Input
                    aria-label="Data das reservas"
                    type="date"
                    value={dataReservas}
                    onChange={(event) => setDataReservas(event.target.value)}
                  />
                </CampoE02>
                {filtro}
              </BarraFiltrosE02>
              <AvisoE02 tom="ouro" icone={TriangleAlert}>
                Reservas ativas ficam protegidas: a venda é bloqueada quando a quantidade ultrapassa o
                disponível. Reservas futuras continuam contando no saldo e não podem ser ignoradas.
              </AvisoE02>
              <Tabela
                colunas={["Pedido", "Sabor", "Quantidade", "Data/hora", "Momento", "Modalidade"]}
                vazio="Nenhuma reserva ativa neste filtro."
                minimo={820}
                dados={filtradas.map((item) => ({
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
                    <b>{item.pendente}</b>,
                    item.dataHora,
                    <SeloE02 tom={tomMomento[item.recorte]}>{rotuloMomento[item.recorte]}</SeloE02>,
                    rotuloModalidade(item.tipoVenda),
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
                  selos={
                    <>
                      <SeloE02 tom={tomMomento[reserva.recorte]}>
                        {rotuloMomento[reserva.recorte]}
                      </SeloE02>
                      <SeloE02 tom="ouro">Reserva ativa</SeloE02>
                    </>
                  }
                />
                <ListaInfoE02
                  itens={[
                    ["Origem", "Reserva de pedido"],
                    ["Data/hora", reserva.dataHora],
                    ["Modalidade", rotuloModalidade(reserva.tipoVenda)],
                    ["Reservado", reserva.quantidade + " un."],
                    ["Consumido", reserva.consumido + " un."],
                    ["Pendente", reserva.pendente + " un."],
                  ]}
                />
                <SecaoDetalheE02 icone={Package} titulo="Saldos do sabor">
                  {detalhes(reserva.sabor)}
                </SecaoDetalheE02>
                {(reserva.sabor.situacao?.disponivel ?? 0) < reserva.pendente && (
                  <AvisoE02 tom="vermelho" icone={TriangleAlert}>
                    O pendente desta reserva supera o disponível do sabor. A venda acima do
                    disponível deve permanecer bloqueada até a regularização do estoque.
                  </AvisoE02>
                )}
              </PainelE02>
            ) : (
              <VazioE02>Nenhuma reserva ativa para detalhar.</VazioE02>
            )}
          </aside>
        </div>
      </div>
    );
  }
  if (visao === "Movimentações e Histórico" || visao === "Perdas" || visao === "Inventário") {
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
    const margem = Math.max(0, Math.trunc(margemReposicao || 0));
    const avaliadas = linhas.map((sabor) => {
      const fisico = sabor.situacao?.fisico ?? null;
      const reservasAtivas = sabor.situacao?.reservado ?? null;
      const conhecido = fisico !== null && reservasAtivas !== null;
      // Fórmula aprovada: fabricar = máximo(0, reservas ativas + margem − físico).
      const sugerido = conhecido ? Math.max(0, reservasAtivas + margem - fisico) : null;
      // Situação física e necessidade de fabricação são dimensões distintas:
      // físico zerado com reservas/margem também precisa fabricar. O rótulo
      // "zerado" nunca pode esconder uma sugestão de fabricação positiva.
      const precisaFabricar = sugerido !== null && sugerido > 0;
      const zerado = fisico === 0;
      const classificacao = !conhecido
        ? ("desconhecido" as const)
        : precisaFabricar
          ? ("precisa" as const)
          : zerado
            ? ("zerado" as const)
            : ("saudavel" as const);
      return { ...sabor, fisico, reservasAtivas, sugerido, precisaFabricar, zerado, classificacao };
    });
    const categorias = [...new Set(linhas.map((sabor) => sabor.categoria).filter(Boolean))];
    const filtradas = avaliadas
      .filter((item) => categoriaReposicao === "todas" || item.categoria === categoriaReposicao)
      .filter(
        (item) =>
          necessidadeReposicao === "todas" ||
          (necessidadeReposicao === "precisa" && item.precisaFabricar) ||
          (necessidadeReposicao === "zerado" && item.zerado) ||
          (necessidadeReposicao === "saudavel" &&
            item.sugerido !== null &&
            !item.precisaFabricar &&
            !item.zerado) ||
          (necessidadeReposicao === "desconhecido" && item.sugerido === null),
      )
      .filter((item) => item.nome.toLocaleLowerCase("pt-BR").includes(termo))
      .sort((a, b) => {
        if (a.sugerido === null && b.sugerido === null) return a.nome.localeCompare(b.nome);
        if (a.sugerido === null) return 1;
        if (b.sugerido === null) return -1;
        return b.sugerido - a.sugerido;
      });
    const escolhido = filtradas.find((sabor) => sabor.chave === selecao) ?? filtradas[0];
    const desconhecidos = avaliadas.filter((s) => s.sugerido === null).length;
    const zerados = avaliadas.filter((s) => s.zerado).length;
    const precisam = avaliadas.filter((s) => s.precisaFabricar);
    const saudaveis = avaliadas.filter(
      (s) => s.sugerido !== null && !s.precisaFabricar && !s.zerado,
    ).length;
    const totalSugerido = precisam.reduce((total, sabor) => total + (sabor.sugerido ?? 0), 0);
    const rotuloClassificacao = {
      desconhecido: "Sem cadastro",
      zerado: "Zerado",
      precisa: "Precisa fabricar",
      saudavel: "Saudável",
    } as const;
    const tomClassificacao = {
      desconhecido: "cinza",
      zerado: "vermelho",
      precisa: "ouro",
      saudavel: "verde",
    } as const;
    return (
      <div className="e02-7-empilhado">
        <div className="e02-7-kpis">
          <IndicadorE02
            icone={TriangleAlert}
            rotulo="Precisam fabricar"
            valor={precisam.length}
            detalhe={
              totalSugerido > 0 ? `${totalSugerido} un. sugeridas` : "Sugestão sujeita a aprovação"
            }
            tom="vermelho"
          />
          <IndicadorE02
            icone={Package}
            rotulo="Zerados"
            valor={zerados}
            detalhe="Físico conhecido igual a zero; alguns também precisam fabricar"
            tom="ouro"
          />
          <IndicadorE02
            icone={CheckCircle2}
            rotulo="Saudáveis"
            valor={saudaveis}
            detalhe="Cobrem reservas e margem"
            tom="verde"
          />
          <IndicadorE02
            icone={LockKeyhole}
            rotulo="Sem cadastro"
            valor={desconhecidos}
            detalhe="Não calcula fabricação definitiva"
            tom="cinza"
          />
        </div>
        <div className="e02-7-grade">
          <PainelE02
            icone={Package}
            titulo={`Sugestões de fabricação (${filtradas.length})`}
            descricao="Fabricar = máximo(0, reservas ativas + margem − físico conhecido). A sugestão não altera o estoque."
          >
            <div className="e02-7-empilhado">
              <BarraFiltrosE02>
                <CampoE02 rotulo="Categoria">
                  <SelectE02
                    aria-label="Categoria da reposição"
                    value={categoriaReposicao}
                    onChange={(event) => setCategoriaReposicao(event.target.value)}
                  >
                    <option value="todas">Todas</option>
                    {categorias.map((categoria) => (
                      <option key={categoria} value={categoria}>
                        {categoria}
                      </option>
                    ))}
                  </SelectE02>
                </CampoE02>
                <CampoE02 rotulo="Necessidade">
                  <SelectE02
                    aria-label="Necessidade da reposição"
                    value={necessidadeReposicao}
                    onChange={(event) => setNecessidadeReposicao(event.target.value)}
                  >
                    <option value="todas">Todas</option>
                    <option value="precisa">Precisa fabricar</option>
                    <option value="zerado">Zerados</option>
                    <option value="saudavel">Saudáveis</option>
                    <option value="desconhecido">Sem cadastro</option>
                  </SelectE02>
                </CampoE02>
                <CampoE02 rotulo="Margem por sabor">
                  <Input
                    aria-label="Margem de segurança da reposição"
                    type="number"
                    min={0}
                    step={1}
                    value={margemReposicao}
                    onChange={(event) =>
                      setMargemReposicao(Math.max(0, Number(event.target.value) || 0))
                    }
                    style={{ width: 108 }}
                  />
                </CampoE02>
                {filtro}
              </BarraFiltrosE02>
              <AvisoE02 tom="ouro" icone={TriangleAlert}>
                Estoque desconhecido não é zero. Enquanto o sabor não tiver saldo cadastrado, a tela
                não calcula fabricação definitiva. A sugestão é apenas uma proposta e depende de
                aprovação manual; ela não aumenta o estoque.
              </AvisoE02>
              <Tabela
                colunas={["Sabor", "Físico", "Reservas ativas", "Margem", "Fabricar", "Situação"]}
                vazio="Nenhum sabor neste filtro."
                minimo={720}
                dados={filtradas.map((item) => ({
                  id: item.chave,
                  selecionado: escolhido?.chave === item.chave,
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
                      aria-pressed={escolhido?.chave === item.chave}
                      onClick={() => setSelecao(item.chave)}
                    >
                      {item.nome}
                    </button>,
                    item.fisico === null ? (
                      <small className="e02-7-suave">Não cadastrado</small>
                    ) : (
                      item.fisico
                    ),
                    item.reservasAtivas === null ? "—" : item.reservasAtivas,
                    margem,
                    item.sugerido === null ? (
                      <small className="e02-7-suave">Indefinido</small>
                    ) : item.sugerido > 0 ? (
                      <b className="e02-7-ouro">{item.sugerido}</b>
                    ) : (
                      "—"
                    ),
                    <SeloE02 tom={tomClassificacao[item.classificacao]}>
                      {rotuloClassificacao[item.classificacao]}
                    </SeloE02>,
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
                descricao="Sugestão sujeita a aprovação manual."
              >
                <DetalheCabecalhoE02
                  titulo={escolhido.nome}
                  subtitulo="Reposição por sabor"
                  avatar={<Package size={28} aria-hidden />}
                  selos={
                    <SeloE02 tom={tomClassificacao[escolhido.classificacao]}>
                      {rotuloClassificacao[escolhido.classificacao]}
                    </SeloE02>
                  }
                />
                <ListaInfoE02
                  itens={[
                    [
                      "Físico conhecido",
                      escolhido.fisico === null ? "Não cadastrado" : `${escolhido.fisico} un.`,
                    ],
                    [
                      "Reservas ativas",
                      escolhido.reservasAtivas === null ? "—" : `${escolhido.reservasAtivas} un.`,
                    ],
                    ["Margem configurada", `${margem} un.`],
                    [
                      "Fabricação sugerida",
                      escolhido.sugerido === null
                        ? "Indefinida até cadastrar o estoque"
                        : `${escolhido.sugerido} un.`,
                    ],
                  ]}
                />
                <AvisoE02
                  tom={escolhido.classificacao === "desconhecido" ? "azul" : "ouro"}
                  icone={TriangleAlert}
                >
                  {escolhido.classificacao === "desconhecido"
                    ? "Sem saldo cadastrado não há cálculo definitivo de fabricação."
                    : "A sugestão não é uma entrada de estoque. Registre a produção real no lançamento de entrada após a aprovação."}
                </AvisoE02>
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
  const persistidosSet = new Set(persistidos);
  const situacaoDe = (sabor: SaborVisual) =>
    persistidosSet.has(sabor.chave)
      ? ("persistido" as const)
      : confirmado(sabor)
        ? ("local" as const)
        : ("pendente" as const);
  const categoriasVinculos = [...new Set(linhas.map((sabor) => sabor.categoria).filter(Boolean))];
  const termoVinculos = normalizarNomeSabor(busca);
  const porSaborFiltrado = porSabor
    .filter((sabor) => !termoVinculos || normalizarNomeSabor(sabor.nome).includes(termoVinculos))
    .filter(
      (sabor) => categoriaVinculos === "todas" || sabor.categoria === categoriaVinculos,
    )
    .filter((sabor) => situacaoVinculos === "todos" || situacaoDe(sabor) === situacaoVinculos);
  const escolhida = porSaborFiltrado.find((sabor) => sabor.chave === selecao) ?? porSaborFiltrado[0];
  const sugestao = escolhida
    ? SUGESTOES_CONFIRMADAS.find((item) => item.chave === escolhida.chave)
    : undefined;
  const produtoSugerido = sugestao
    ? produtosParaVinculo.find(
        (produto) => normalizarNomeSabor(produto.nome) === sugestao.nome,
      )
    : undefined;
  const idSelecionado =
    produtoEscolhido || escolhida?.produto?.id || produtoSugerido?.id || "";
  const total = (tipo: "persistido" | "local" | "pendente") =>
    linhas.filter((sabor) => situacaoDe(sabor) === tipo).length;
  const rotuloSituacao = {
    persistido: "Persistido no banco",
    local: "Confirmado localmente",
    pendente: "Pendente",
  } as const;
  const tomSituacao = {
    persistido: "verde",
    local: "azul",
    pendente: "ouro",
  } as const;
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
          rotulo="Persistidos no banco"
          valor={total("persistido")}
          detalhe="Vínculo efetivo confirmado"
          tom="verde"
        />
        <IndicadorE02
          icone={CheckCircle2}
          rotulo="Confirmados localmente"
          valor={total("local")}
          detalhe="Aguardando persistência (0129)"
          tom="azul"
        />
        <IndicadorE02
          icone={TriangleAlert}
          rotulo="Pendentes"
          valor={total("pendente")}
          detalhe="Confirmação manual necessária"
          tom="vermelho"
        />
      </div>
      <div className="e02-7-grade">
        <PainelE02
          icone={ClipboardList}
          titulo={`Vínculos entre catálogo e estoque (${porSaborFiltrado.length})`}
          descricao="Confirmação local não é o mesmo que persistência efetiva no banco."
        >
          <div className="e02-7-empilhado">
            <BarraFiltrosE02>
              <CampoE02 rotulo="Categoria">
                <SelectE02
                  aria-label="Categoria dos vínculos"
                  value={categoriaVinculos}
                  onChange={(event) => setCategoriaVinculos(event.target.value)}
                >
                  <option value="todas">Todas</option>
                  {categoriasVinculos.map((categoria) => (
                    <option key={categoria} value={categoria}>
                      {categoria}
                    </option>
                  ))}
                </SelectE02>
              </CampoE02>
              <CampoE02 rotulo="Situação">
                <SelectE02
                  aria-label="Situação dos vínculos"
                  value={situacaoVinculos}
                  onChange={(event) => setSituacaoVinculos(event.target.value)}
                >
                  <option value="todos">Todas</option>
                  <option value="persistido">Persistidos ({total("persistido")})</option>
                  <option value="local">Confirmados localmente ({total("local")})</option>
                  <option value="pendente">Pendentes ({total("pendente")})</option>
                </SelectE02>
              </CampoE02>
              {filtro}
            </BarraFiltrosE02>
            <AvisoE02 tom="ouro" icone={TriangleAlert}>
              Vínculos não são criados automaticamente: a confirmação nesta tela é local e não
              grava no banco. A persistência efetiva depende do contrato de vínculos (0129/0146),
              ainda pendente. Nenhum vínculo é criado automaticamente pelo nome.
            </AvisoE02>
            <Tabela
              colunas={["Sabor", "Categoria", "Produto cadastrado", "Situação"]}
              vazio="Nenhum sabor neste filtro."
              dados={porSaborFiltrado.map((sabor) => ({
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
                  sabor.categoria ?? "—",
                  confirmado(sabor) ? sabor.produto?.nome ?? "—" : "—",
                  <SeloE02 tom={tomSituacao[situacaoDe(sabor)]}>
                    {rotuloSituacao[situacaoDe(sabor)]}
                  </SeloE02>,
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
                  <SeloE02 tom={tomSituacao[situacaoDe(escolhida)]}>
                    {rotuloSituacao[situacaoDe(escolhida)]}
                  </SeloE02>
                }
              />
              <ListaInfoE02
                itens={[
                  ["Produto cadastrado", confirmado(escolhida) ? escolhida.produto?.nome ?? "—" : "—"],
                  ["Categoria", escolhida.categoria ?? "—"],
                  ["Chave canônica", <code>{escolhida.chave}</code>],
                  [
                    "Persistência efetiva",
                    persistidosSet.has(escolhida.chave) ? "Confirmada no banco" : "Não persistida",
                  ],
                  [
                    "Confirmação local",
                    confirmado(escolhida) && !persistidosSet.has(escolhida.chave)
                      ? "Sim, apenas neste navegador"
                      : "Não",
                  ],
                ]}
              />
              <SecaoDetalheE02 icone={Link2} titulo="Confirmar vínculo manual">
                <p className="e02-7-texto-apoio">
                  Nenhum nome é vinculado automaticamente. Selecione o produto comercial
                  correspondente e confirme explicitamente.
                </p>
                {produtoSugerido && (
                  <AvisoE02 tom="azul" icone={Link2}>
                    Correspondência preparada: <b>{produtoSugerido.nome}</b> →{" "}
                    <b>{escolhida.nome}</b>. Só vale depois da sua confirmação explícita.
                  </AvisoE02>
                )}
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
