import { CalendarClock, ChartNoAxesCombined, ClipboardList, Database, History, MessageSquareText, SlidersHorizontal, Snowflake } from "lucide-react";
import { BlocoVisual, CabecalhoVisual, IndicadorVisual, PainelVisual } from "./visual-v01";

export const titulosNeiaV01 = {
  previsoes: { titulo: "Néia Inteligência — Previsões", descricao: "Demanda esperada, necessidade de estoque e capacidade da produção" },
  consulta: { titulo: "Néia Inteligência — Consulta inteligente", descricao: "Consulte a operação e confira o período e as fontes de cada resposta" },
};

export function PrevisoesVisualV01({ mostrarCabecalho = true }: { mostrarCabecalho?: boolean }) {
  return (
    <BlocoVisual className="space-y-3">
      {mostrarCabecalho && <CabecalhoVisual {...titulosNeiaV01.previsoes} />}
      <div className="visual-v01-cards">
        <IndicadorVisual icone={ChartNoAxesCombined} titulo="Vendas previstas" valor="—" detalhe="Previsão indisponível" />
        <IndicadorVisual icone={ClipboardList} titulo="Demanda prevista" valor="—" detalhe="Previsão indisponível" />
        <IndicadorVisual icone={CalendarClock} titulo="Maior demanda" valor="—" detalhe="Faixa horária indisponível" />
        <IndicadorVisual icone={Snowflake} titulo="Necessidade de estoque" valor="—" detalhe="Depende da previsão de demanda" />
      </div>
      <div className="visual-v01-grade">
        <div className="space-y-3">
          <PainelVisual icone={ChartNoAxesCombined} titulo="Demanda prevista por horário">
            <p className="text-muted-foreground">A fonte de previsões por horário ainda está indisponível.</p>
          </PainelVisual>
          <PainelVisual icone={Snowflake} titulo="Demanda por sabor">
            <p className="text-muted-foreground">A estimativa por sabor depende da fonte de previsões.</p>
          </PainelVisual>
        </div>
        <div className="space-y-3">
          <PainelVisual icone={SlidersHorizontal} titulo="Simulador de cenários">
            <p className="text-muted-foreground">Simulação indisponível até a integração do cálculo de cenários.</p>
          </PainelVisual>
          <PainelVisual icone={Database} titulo="Fontes da previsão">
            <p className="text-muted-foreground">Nenhuma fonte integrada para previsão.</p>
          </PainelVisual>
        </div>
      </div>
    </BlocoVisual>
  );
}

export function ConsultaVisualV01({ mostrarCabecalho = true }: { mostrarCabecalho?: boolean }) {
  return (
    <BlocoVisual className="space-y-3">
      {mostrarCabecalho && <CabecalhoVisual {...titulosNeiaV01.consulta} />}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(190px,1fr)_minmax(0,3fr)_minmax(220px,1.5fr)]">
        <PainelVisual icone={History} titulo="Histórico">
          <p className="text-muted-foreground">O histórico depende da integração da consulta.</p>
        </PainelVisual>
        <PainelVisual icone={MessageSquareText} titulo="Consulta da operação">
          <p className="visual-v01-aviso">A consulta em linguagem natural está indisponível.</p>
        </PainelVisual>
        <PainelVisual icone={Database} titulo="Fontes e período">
          <p className="text-muted-foreground">As fontes, o período e as ações sugeridas serão apresentados com a resposta.</p>
        </PainelVisual>
      </div>
    </BlocoVisual>
  );
}
