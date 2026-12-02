export type PeriodoEstoque = "diario" | "semanal" | "mensal" | "data";

export type CompromissoEstoque = {
  pedidoId: string;
  data: string;
  pendente: number;
};

export function intervaloPeriodoEstoque(periodo: PeriodoEstoque, dataBase: string) {
  const inicio = new Date(`${dataBase}T00:00:00Z`);
  if (Number.isNaN(inicio.getTime())) throw new Error("Data de estoque inválida.");
  const fim = new Date(inicio);
  if (periodo === "semanal") fim.setUTCDate(fim.getUTCDate() + 7);
  else if (periodo === "mensal") fim.setUTCMonth(fim.getUTCMonth() + 1);
  else fim.setUTCDate(fim.getUTCDate() + 1);
  return { inicio: inicio.toISOString(), fim: fim.toISOString() };
}

export function calcularEstoquePeriodo(params: {
  fisico: number | null;
  disponivelReal: number | null;
  compromissos: readonly CompromissoEstoque[];
  periodo: PeriodoEstoque;
  dataBase: string;
  margem?: number;
}) {
  if (params.fisico === null || params.disponivelReal === null) {
    return {
      cadastrado: false,
      reservasPeriodo: null,
      compromissosAnteriores: null,
      saldoPeriodo: null,
      disponivelReal: null,
      necessidadeFabricacao: null,
      reservasFuturas: null,
      compromissosPeriodo: [],
      compromissosAntes: [],
    };
  }
  const { inicio, fim } = intervaloPeriodoEstoque(params.periodo, params.dataBase);
  const emPeriodo = params.compromissos.filter(
    (item) => item.pendente > 0 && item.data >= inicio && item.data < fim,
  );
  const anteriores = params.compromissos.filter((item) => item.pendente > 0 && item.data < inicio);
  // Reservas posteriores ao período continuam protegidas e não entram no saldo,
  // mas precisam ficar visíveis para não serem confundidas com disponibilidade.
  const futuras = params.compromissos.filter((item) => item.pendente > 0 && item.data >= fim);
  const reservasPeriodo = emPeriodo.reduce((soma, item) => soma + item.pendente, 0);
  const saldoPeriodo = params.fisico - reservasPeriodo;
  const margem = Math.max(0, Math.trunc(params.margem ?? 100));
  return {
    cadastrado: true,
    reservasPeriodo,
    compromissosAnteriores: anteriores.reduce((soma, item) => soma + item.pendente, 0),
    saldoPeriodo,
    // Nunca libera reservas futuras nem trata saldo do período como disponível.
    disponivelReal: params.disponivelReal,
    necessidadeFabricacao: Math.max(0, margem - saldoPeriodo),
    reservasFuturas: futuras.reduce((soma, item) => soma + item.pendente, 0),
    compromissosPeriodo: emPeriodo,
    compromissosAntes: anteriores,
  };
}
