/**
 * Ledger fictício e determinístico para medir a largura da aba Pagamento do
 * modal H02. Não consulta banco, não grava e não altera nenhuma regra: apenas
 * devolve linhas longas o suficiente para exponer overflow horizontal.
 */
import { DarkTable, DarkTableRow } from "../../src/components/admin/erp-ui";

const EVENTOS = [
  ["30/11/2026 14:32", "Adiantamento", "Pix", "Pix", "R$ 40,00", "—", "Não registrada neste lançamento", "atendente@neia.com", "Observação longa de conferência do recebimento parcial"],
  ["30/11/2026 14:35", "Recebimento", "Dinheiro", "Dinheiro", "R$ 54,90", "R$ 60,00", "R$ 5,10", "atendente@neia.com", "Troco entregue no balcão conforme conferência"],
  ["30/11/2026 14:40", "Estorno", "Crédito", "Crédito", "R$ 10,00", "—", "Não registrada neste lançamento", "admin@neia.com", "Estorno registrado após conferência da operação"],
];

export function useRecebimentosPedido() {
  return {
    isPending: false,
    isError: false,
    refetch: async () => undefined,
    data: {
      disponivel: true,
      totalCentavos: 9490,
      pagoCentavos: 9490,
      estornadoCentavos: 1000,
      trocoRegistradoCentavos: 510,
      saldoCentavos: 0,
      quitado: true,
      eventos: EVENTOS.map((linha, i) => ({
        id: `evt-${i}`,
        created_at: linha[0],
        tipo: linha[1],
        forma_efetiva: linha[3],
        valor_centavos: 4000,
        valor_entregue_centavos: i === 1 ? 6000 : null,
        troco_centavos: i === 1 ? 510 : null,
        autorNome: linha[7],
        motivo: linha[8],
      })),
    },
  };
}

export function RecebimentosPedido() {
  return (
    <section className="h02-recebimentos mt-3" aria-label="Recebimentos registrados no ledger">
      <h3 className="mb-2 font-semibold">Recebimentos registrados no ledger</h3>
      <dl className="h02-dados">
        <div><dt>Forma escolhida pelo cliente</dt><dd>Pix</dd></div>
        <div><dt>Total do pedido</dt><dd>R$ 94,90</dd></div>
        <div><dt>Recebido líquido</dt><dd>R$ 94,90</dd></div>
        <div><dt>Estornos</dt><dd>R$ 10,00</dd></div>
        <div><dt>Troco registrado</dt><dd>R$ 5,10</dd></div>
        <div><dt>Saldo restante</dt><dd>R$ 0,00</dd></div>
        <div><dt>Situação</dt><dd>Quitado conforme o ledger</dd></div>
      </dl>
      <DarkTable
        className="h02-tabela"
        colunas={[
          "Data e hora",
          "Lançamento",
          "Preferência original",
          "Forma efetiva",
          "Valor",
          "Entregue",
          "Troco",
          "Responsável",
          "Observação",
        ]}
      >
        {EVENTOS.map((linha, i) => (
          <DarkTableRow key={i}>
            {linha.map((celula, j) => <td key={j}>{celula}</td>)}
          </DarkTableRow>
        ))}
      </DarkTable>
      <p className="h02-nota">
        Cada linha é um lançamento efetivo do ledger, sem duplicidade. Troco e valor entregue só
        aparecem quando foram gravados no lançamento.
      </p>
    </section>
  );
}
