import { useState, type ReactNode } from "react";
import { CalendarDays, ClipboardList, History, LockKeyhole, Package, Snowflake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IndicadorVisual, PainelVisual } from "@/components/admin/visual-v01";
import { HistoricoSalgados } from "./salgados-historico";

export const visoesEstoque = ["Visão geral", "Lotes", "Reservas", "Movimentações", "Perdas", "Inventário", "Histórico", "Reposição", "Vínculos"] as const;
export type VisaoEstoque = typeof visoesEstoque[number];

type SaborVisual = {
  chave: string;
  nome: string;
  produto?: {
    id: string;
    nome: string;
    minimo: number;
    fisico: number;
    reservado: number;
    disponivel: number;
    lotesTodos: { id: string; codigo: string; validade: string | null; restante: number; status: string }[];
    reservas: { id: string; pedidoId: string; quantidade: number; consumido: number; pendente: number }[];
  } | null | undefined;
};

function Tabela({ colunas, dados, vazio }: { colunas: string[]; dados: { id: string; celulas: ReactNode[] }[]; vazio: string }) {
  return dados.length ? (
    <div className="overflow-x-auto">
      <table className="visual-v01-tabela min-w-[530px]">
        <thead><tr>{colunas.map((coluna) => <th key={coluna} scope="col">{coluna}</th>)}</tr></thead>
        <tbody>{dados.map(({ id, celulas }) => <tr key={id}>{celulas.map((valor, i) => <td key={i}>{valor}</td>)}</tr>)}</tbody>
      </table>
    </div>
  ) : <p className="text-muted-foreground">{vazio}</p>;
}

export function EstoqueVisualV01({ visao, linhas, hoje, confirmado, podeMovimentar, abrirPerda, abrirInventario, abrirMovimentos, abrirProduto, pedidoLabel, historicoProdutos, formatoData }: {
  visao: Exclude<VisaoEstoque, "Visão geral">;
  linhas: SaborVisual[];
  hoje: string;
  confirmado: (sabor: SaborVisual) => boolean;
  podeMovimentar: boolean;
  abrirPerda: () => void;
  abrirInventario: () => void;
  abrirMovimentos: () => void;
  abrirProduto: (chave: string) => void;
  pedidoLabel: (id: string) => string;
  historicoProdutos: { id: string; nome: string }[];
  formatoData: (data: string | null) => string;
}) {
  const [busca, setBusca] = useState("");
  const [selecao, setSelecao] = useState<string>();
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const totalFisico = linhas.reduce((total, sabor) => total + (sabor.produto?.fisico ?? 0), 0);
  const totalReservado = linhas.reduce((total, sabor) => total + (sabor.produto?.reservado ?? 0), 0);
  const lotesAtivos = linhas.flatMap((sabor) => (sabor.produto?.lotesTodos ?? [])
    .filter((lote) => lote.status === "ativo" && lote.restante > 0)
    .map((lote) => ({ ...lote, sabor })));
  const lotes = lotesAtivos.filter((lote) => [lote.codigo, lote.sabor.nome].some((t) => t.toLocaleLowerCase("pt-BR").includes(termo)))
    .sort((a, b) => (a.validade ?? "9999").localeCompare(b.validade ?? "9999"));
  const dataLimite = new Date(hoje + "T00:00:00Z");
  dataLimite.setUTCDate(dataLimite.getUTCDate() + 7);
  const limite = dataLimite.toISOString().slice(0, 10);
  const proximoVencimento = (validade: string | null) => validade && validade >= hoje && validade <= limite;
  const reservas = linhas.flatMap((sabor) => (sabor.produto?.reservas ?? [])
    .filter((reserva) => reserva.pendente > 0)
    .map((reserva) => ({ ...reserva, sabor, pedido: pedidoLabel(reserva.pedidoId) })))
    .filter((reserva) => [reserva.sabor.nome, reserva.pedido].some((t) => t.toLocaleLowerCase("pt-BR").includes(termo)));
  const porSabor = linhas.filter((sabor) => sabor.nome.toLocaleLowerCase("pt-BR").includes(termo));
  const filtro = <Input aria-label={"Buscar em " + visao} placeholder={visao === "Lotes" ? "Buscar lote ou sabor" : visao === "Reservas" ? "Buscar pedido ou sabor" : "Buscar sabor"} value={busca} onChange={(event) => setBusca(event.target.value)} className="max-w-sm" />;
  const detalhes = (sabor: SaborVisual) => (
    <dl className="visual-v01-detalhes">
      <div><dt>Físico do sabor</dt><dd>{sabor.produto?.fisico ?? "—"}</dd></div>
      <div><dt>Reservado do sabor</dt><dd>{sabor.produto?.reservado ?? "—"}</dd></div>
      <div><dt>Disponível do sabor</dt><dd>{sabor.produto?.disponivel ?? "—"}</dd></div>
    </dl>
  );
  if (visao === "Lotes") {
    const lote = lotes.find((item) => item.id === selecao) ?? lotes[0];
    return (
      <div className="space-y-3">
        <div className="visual-v01-cards">
          <IndicadorVisual icone={Package} titulo="Lotes ativos" valor={lotesAtivos.length} />
          <IndicadorVisual icone={CalendarDays} titulo="A vencer em 7 dias" valor={lotesAtivos.filter((item) => proximoVencimento(item.validade)).length} />
          <IndicadorVisual icone={Snowflake} titulo="Físico total por sabor" valor={totalFisico + " un."} />
          <IndicadorVisual icone={LockKeyhole} titulo="Reservado por sabor" valor={totalReservado + " un."} />
        </div>
        <div className="visual-v01-grade">
          <PainelVisual icone={Package} titulo="Lotes disponíveis">
            {filtro}
            <Tabela colunas={["Lote", "Sabor", "Validade", "Físico", "Prioridade"]} vazio="Nenhum lote ativo com saldo neste filtro."
              dados={lotes.map((item) => ({ id: item.id, celulas: [
                <button type="button" aria-pressed={lote?.id === item.id} className="font-bold" onClick={() => setSelecao(item.id)}>{item.codigo}</button>,
                item.sabor.nome, formatoData(item.validade), item.restante + " un.",
                item.validade && item.validade < hoje ? "Vencido" : proximoVencimento(item.validade) ? "Validade próxima" : item.validade ? "Válido" : "Sem validade",
              ] }))} />
          </PainelVisual>
          {lote && (
            <PainelVisual icone={ClipboardList} titulo={"Lote " + lote.codigo}>
              <p>{lote.sabor.nome}</p>
              <dl className="visual-v01-detalhes">
                <div><dt>Validade</dt><dd>{formatoData(lote.validade)}</dd></div>
                <div><dt>Físico no lote</dt><dd>{lote.restante} un.</dd></div>
              </dl>
              {detalhes(lote.sabor)}
              <p className="text-sm text-muted-foreground">A reserva consultada é por sabor.</p>
              <Button className="visual-v01-acao" onClick={abrirMovimentos}>Ver movimentações</Button>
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
          <IndicadorVisual icone={LockKeyhole} titulo="Unidades reservadas" valor={totalReservado + " un."} />
          <IndicadorVisual icone={Package} titulo="Físico por sabor" valor={totalFisico + " un."} />
        </div>
        <div className="visual-v01-grade">
          <PainelVisual icone={LockKeyhole} titulo="Reservas por pedido e sabor">
            {filtro}
            <Tabela colunas={["Pedido", "Sabor", "Reservado", "Consumido", "Pendente"]} vazio="Nenhuma reserva ativa neste filtro."
              dados={reservas.map((item) => ({ id: item.id, celulas: [
                <button type="button" aria-pressed={reserva?.id === item.id} className="font-bold" onClick={() => setSelecao(item.id)}>{item.pedido}</button>,
                item.sabor.nome, item.quantidade, item.consumido, item.pendente,
              ] }))} />
          </PainelVisual>
          {reserva && <PainelVisual icone={ClipboardList} titulo={reserva.pedido}>{detalhes(reserva.sabor)}</PainelVisual>}
        </div>
      </div>
    );
  }
  if (visao === "Movimentações" || visao === "Histórico" || visao === "Perdas" || visao === "Inventário") {
    return (
      <PainelVisual icone={History} titulo={visao}>
        {podeMovimentar && visao === "Perdas" && <Button className="visual-v01-acao" onClick={abrirPerda}>Registrar perda</Button>}
        {podeMovimentar && visao === "Inventário" && <Button className="visual-v01-acao" onClick={abrirInventario}>Abrir inventário</Button>}
        <HistoricoSalgados produtos={historicoProdutos} tipoInicial={visao === "Perdas" ? "perda" : visao === "Inventário" ? "ajuste" : undefined} />
      </PainelVisual>
    );
  }
  if (visao === "Reposição") {
    const abaixo = porSabor.filter((sabor) => sabor.produto && sabor.produto.minimo > 0 && sabor.produto.disponivel < sabor.produto.minimo);
    return (
      <PainelVisual icone={Package} titulo="Sabores abaixo do mínimo">
        {filtro}
        <Tabela colunas={["Sabor", "Físico", "Reservado", "Disponível", "Mínimo"]} vazio="Nenhum sabor com mínimo cadastrado está abaixo do limite neste filtro."
          dados={abaixo.map(({ chave, nome, produto }) => ({ id: chave, celulas: [nome, produto?.fisico, produto?.reservado, produto?.disponivel, produto?.minimo] }))} />
      </PainelVisual>
    );
  }
  return (
    <PainelVisual icone={ClipboardList} titulo="Vínculos por sabor">
      {filtro}
      <Tabela colunas={["Sabor", "Produto cadastrado", "Vínculo", "Cadastro"]} vazio="Nenhum sabor neste filtro."
        dados={porSabor.map((sabor) => ({ id: sabor.chave, celulas: [
          sabor.nome, confirmado(sabor) ? sabor.produto?.nome : "—", confirmado(sabor) ? "Confirmado" : "Pendente",
          <Button variant="outline" onClick={() => abrirProduto(sabor.chave)}>Ver detalhes do sabor</Button>,
        ] }))} />
    </PainelVisual>
  );
}
