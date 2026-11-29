import type { ReactNode } from "react";
import { ClipboardList, CreditCard, type LucideIcon } from "lucide-react";
import { BlocoVisual, CabecalhoVisual, IndicadorVisual, PainelVisual } from "./visual-v01";

/**
 * Estrutura aprovada das referências F1-05 a F1-10.
 *
 * Os componentes apenas apresentam valores e controles entregues pelo chamador:
 * nenhuma regra de pagamento, caixa, troco, aceite ou retirada é recalculada
 * aqui. A ligação com cada rota operacional reutiliza os estados e as ações já
 * existentes.
 */
export type IndicadorConferencia = {
  titulo: string;
  valor: ReactNode;
  detalhe?: string | undefined;
  icone: LucideIcon;
};

export type PropriedadesConferencia = {
  /** Título opcional da visão completa. Omitido quando a rota já tem cabeçalho. */
  titulo?: string;
  descricao?: string;
  indicadores: IndicadorConferencia[];
  tituloItens: string;
  tituloConferencia: string;
  iconeItens?: LucideIcon;
  iconeConferencia?: LucideIcon;
  itens: ReactNode;
  conferencia: ReactNode;
  /** Empilha os painéis e reduz os cartões em colunas estreitas (PDV). */
  compacto?: boolean;
};

function ConferenciaOperacional({
  titulo,
  descricao,
  indicadores,
  tituloItens,
  tituloConferencia,
  iconeItens = ClipboardList,
  iconeConferencia = CreditCard,
  itens,
  conferencia,
  compacto = false,
}: PropriedadesConferencia) {
  return (
    <BlocoVisual
      className={["visual-v01-embutido space-y-3", compacto ? "visual-v01-compacto" : ""]
        .filter(Boolean)
        .join(" ")}
    >
      {titulo ? (
        <CabecalhoVisual titulo={titulo} {...(descricao ? { descricao } : {})} />
      ) : null}
      {compacto ? (
        <dl className="visual-v01-resumo-compacto">
          {indicadores.map((indicador) => (
            <div key={indicador.titulo}>
              <dt>{indicador.titulo}</dt>
              <dd>{indicador.valor}</dd>
              {indicador.detalhe ? <small>{indicador.detalhe}</small> : null}
            </div>
          ))}
        </dl>
      ) : (
        <div className="visual-v01-cards">
          {indicadores.map((indicador) => (
            <IndicadorVisual
              key={indicador.titulo}
              titulo={indicador.titulo}
              valor={indicador.valor}
              detalhe={indicador.detalhe}
              icone={indicador.icone}
            />
          ))}
        </div>
      )}
      <div className="visual-v01-grade">
        <PainelVisual titulo={tituloItens} icone={iconeItens}>
          {itens}
        </PainelVisual>
        <PainelVisual titulo={tituloConferencia} icone={iconeConferencia}>
          {conferencia}
        </PainelVisual>
      </div>
    </BlocoVisual>
  );
}

/** F1-05 a F1-08 — comanda e recebimento no PDV. */
export function RecebimentoPdvVisualV01(props: PropriedadesConferencia) {
  return <ConferenciaOperacional {...props} />;
}

/** F1-09 — conferência e confirmação da retirada na Central da Atendente. */
export function RetiradaAtendenteVisualV01(props: PropriedadesConferencia) {
  return <ConferenciaOperacional {...props} />;
}

/** F1-10 — eventos de pagamento e dados financeiros do pedido. */
export function DetalhesFinanceirosPedidoVisualV01(props: PropriedadesConferencia) {
  return <ConferenciaOperacional {...props} />;
}
