import type { ReactNode } from "react";
import { ClipboardList, CreditCard, ShoppingBag, Wallet } from "lucide-react";
import { BlocoVisual, CabecalhoVisual, IndicadorVisual, PainelVisual } from "./visual-v01";

type ResumoOperacao = {
  total: string;
  recebido: string;
  saldo: string;
  troco?: string;
};
type PropriedadesConferencia = {
  titulo: string;
  descricao?: string;
  resumo: ResumoOperacao;
  itens: ReactNode;
  conferencia: ReactNode;
};

function ConferenciaOperacional({ titulo, descricao, resumo, itens, conferencia, tituloItens, tituloConferencia }: PropriedadesConferencia & {
  tituloItens: string;
  tituloConferencia: string;
}) {
  return (
    <BlocoVisual className="space-y-3">
      <CabecalhoVisual titulo={titulo} descricao={descricao ?? ""} />
      <div className="visual-v01-cards">
        <IndicadorVisual titulo="Total do pedido" valor={resumo.total} icone={ShoppingBag} />
        <IndicadorVisual titulo="Recebido" valor={resumo.recebido} icone={Wallet} />
        <IndicadorVisual titulo="Saldo a receber" valor={resumo.saldo} icone={CreditCard} />
        {resumo.troco !== undefined && <IndicadorVisual titulo="Troco a devolver" valor={resumo.troco} icone={Wallet} />}
      </div>
      <div className="visual-v01-grade">
        <PainelVisual titulo={tituloItens} icone={ClipboardList}>{itens}</PainelVisual>
        <PainelVisual titulo={tituloConferencia} icone={CreditCard}>{conferencia}</PainelVisual>
      </div>
    </BlocoVisual>
  );
}

export function RecebimentoPdvVisualV01(props: PropriedadesConferencia) {
  return <ConferenciaOperacional {...props} tituloItens="Comanda" tituloConferencia="Recebimento" />;
}

export function RetiradaAtendenteVisualV01(props: PropriedadesConferencia) {
  return <ConferenciaOperacional {...props} tituloItens="Conferência antes da entrega" tituloConferencia="Confirmar retirada" />;
}

export function DetalhesFinanceirosPedidoVisualV01(props: PropriedadesConferencia) {
  return <ConferenciaOperacional {...props} tituloItens="Eventos de pagamento" tituloConferencia="Dados financeiros do pedido" />;
}
