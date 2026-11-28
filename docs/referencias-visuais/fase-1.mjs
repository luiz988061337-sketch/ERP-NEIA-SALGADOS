const cash = (screen) => ({ code: "Fase 1", nav: "financeiro", tabs: ["Visão geral", "Custos", "Contas a pagar", "Contas a receber", "Caixa", "Relatórios"], active: 4, ...screen });
const pdv = (screen) => ({ code: "Fase 1", nav: "pdv", tabs: ["Comanda", "Recebimento"], active: 1, ...screen });
const totals = [
  ["Saldo inicial", "R$ 100,00", "Valor da abertura", "Wallet"],
  ["Entradas brutas", "R$ 244,90", "Dinheiro entregue e suprimento", "ArrowDownLeft"],
  ["Saídas brutas", "R$ 25,10", "Sangria e R$ 5,10 de troco", "ArrowUpRight"],
  ["Saldo esperado", "R$ 319,80", "Saldo físico da sessão", "CircleCheck", "green"]
];
const openingSummary = [["Situação do caixa", "Fechado"], ["Nova sessão", "Aguardando abertura"], ["Responsável", "Operador do turno"], ["Valor inicial informado", "R$ 100,00"]];
const sessionSummary = [["Saldo inicial", "R$ 100,00"], ["Entradas líquidas", "R$ 239,80"], ["Saídas líquidas", "R$ 20,00"], ["Troco exibido no bruto", "R$ 5,10"], ["Saldo esperado", "R$ 319,80"]];
const changeNote = "O troco aparece na saída bruta. O recebimento líquido já desconta o troco.";
const posItems = ["Comanda #F015", ["Produto", "Quantidade", "Total"], [["Coxinha de frango", "50 un.", "R$ 94,90"]], "ShoppingBag"];
const movTable = ["Suprimentos e sangrias", ["Hora", "Movimento", "Motivo", "Responsável", "Valor"], [["09:05", "Suprimento", "Reforço de troco", "Operador A", "+R$ 50,00"], ["13:10", "Sangria", "Retirada autorizada", "Operador A", "−R$ 20,00"]], "ArrowLeftRight"];

export const phaseOne = [
  cash({
    slug: "01-extrato-detalhado-da-sessao", title: "Caixa — Extrato detalhado da sessão",
    subtitle: "Conferência de dinheiro por pedido e por movimento da sessão",
    filters: ["Sessão CX-F01 • Aberta", "Todos os movimentos", "28/11/2026"],
    metrics: totals,
    table: ["Movimentos da sessão", ["Horário", "Referência", "Movimento", "Entregue", "Troco", "Líquido no caixa", "Responsável"], [
      ["09:05", "SUP-F01", "Suprimento", "—", "—", "+R$ 50,00", "Operador A"],
      ["10:35", "#F014", "Recebimento", "R$ 94,90", "R$ 0,00", "+R$ 94,90", "Operador A"],
      ["12:22", "#F015", "Recebimento", "R$ 100,00", "R$ 5,10", "+R$ 94,90", "Operador A"],
      ["13:10", "SAN-F01", "Sangria", "—", "—", "−R$ 20,00", "Operador A"]
    ], "ScrollText"],
    detail: ["Resumo da sessão CX-F01", "Visão do efeito líquido dos movimentos.", sessionSummary, "blue|" + changeNote, "Conferir fechamento"],
    note: "Pix e cartão são conferidos no detalhe do pedido e ficam fora do saldo físico."
  }),
  cash({
    slug: "02-abertura-de-caixa", title: "Caixa — Abertura da sessão",
    subtitle: "Informe o dinheiro inicial e identifique o responsável pela abertura",
    metrics: [["Situação", "Fechado", "Aguardando abertura", "LockKeyhole"], ["Operador", "Operador A", "Equipe de gestão", "UserRound"], ["Data", "28/11/2026", "Turno atual", "CalendarDays"]],
    table: ["Conferência de abertura", ["Ação", "Registro"], [["Verificar dinheiro físico", "Valor contado pelo operador"], ["Identificar responsável", "Operador A"], ["Vincular ao turno", "Sessão criada na confirmação"]], "ClipboardCheck"],
    detail: ["Abrir caixa", "O valor inicial é o dinheiro presente na abertura da sessão.", openingSummary, "blue|O recebimento em dinheiro exige caixa aberto e vinculado à sessão.", "Confirmar abertura"],
    variant: "fields", fields: [["Valor inicial contado", "R$ 100,00"], ["Observação", "Troco inicial do turno"]]
  }),
  cash({
    slug: "03-fechamento-de-caixa", title: "Caixa — Fechamento e conferência",
    subtitle: "Compare o saldo esperado da sessão com o dinheiro contado",
    metrics: totals,
    table: ["Composição do saldo físico", ["Componente", "Valor", "Efeito"], [["Saldo inicial", "R$ 100,00", "Abertura"], ["Recebimentos líquidos em dinheiro", "R$ 189,80", "Entrada de pedidos"], ["Suprimentos", "R$ 50,00", "Entrada de caixa"], ["Sangrias", "R$ 20,00", "Saída de caixa"]], "Calculator"],
    detail: ["Conferência do fechamento", "Sessão CX-F01 • responsável Operador A.", [["Saldo esperado da sessão", "R$ 319,80"], ["Dinheiro contado", "R$ 319,80"], ["Diferença", "R$ 0,00"]], "green|Valor contado confere com o saldo esperado.", "Revisar fechamento"],
    variant: "fields", fields: [["Dinheiro contado", "R$ 319,80"]], emphasis: ["Saldo esperado", "R$ 319,80"], note: changeNote
  }),
  cash({
    slug: "04-suprimentos-e-sangrias", title: "Caixa — Suprimentos e sangrias",
    subtitle: "Confira os movimentos autorizados e suas justificativas",
    filters: ["Sessão CX-F01", "Todos os movimentos", "Todos os responsáveis"],
    metrics: [["Suprimentos", "R$ 50,00", "Entrada de caixa", "ArrowDownLeft"], ["Sangrias", "R$ 20,00", "Saída de caixa", "ArrowUpRight"], ["Movimentos registrados", "2", "Na sessão selecionada", "ClipboardList"]],
    table: movTable,
    detail: ["Conferir sangria SAN-F01", "Registro da sessão em dinheiro.", [["Valor", "R$ 20,00"], ["Motivo", "Retirada autorizada"], ["Responsável", "Operador A"], ["Horário", "13:10"]], "blue|O movimento altera o caixa físico. A conferência de faturamento e despesas usa seus lançamentos próprios.", "Ver registro"]
  }),
  pdv({
    slug: "05-recebimento-no-pdv", title: "PDV / Balcão — Recebimento",
    subtitle: "Confira a comanda, a forma efetiva de recebimento e a situação do caixa",
    metrics: [["Total da comanda", "R$ 94,90", "50 salgados • retirada", "ShoppingBag"], ["Saldo a receber", "R$ 94,90", "Pagamento pendente", "Wallet"], ["Caixa físico", "Aberto", "Sessão CX-F01", "CircleCheck", "green"]],
    table: posItems,
    detail: ["Receber no balcão", "O pedido permanece pendente até a confirmação do valor efetivamente recebido.", [["Modalidade do pedido", "Retirada no balcão"], ["Telefone", "Opcional na retirada presencial"], ["Preferência informada", "Dinheiro"]], "blue|Pix e cartão exigem confirmação efetiva. Dinheiro exige sessão de caixa aberta.", "Revisar recebimento"],
    variant: "fields", fields: [["Forma efetiva", "Dinheiro"], ["Valor a receber", "R$ 94,90"]]
  }),
  pdv({
    slug: "06-troco-destacado", title: "PDV / Balcão — Troco em dinheiro",
    subtitle: "Confira o valor entregue, o troco a devolver e o valor líquido",
    metrics: [["Valor da comanda", "R$ 94,90", "Pedido #F015", "ShoppingBag"], ["Dinheiro entregue", "R$ 100,00", "Valor informado pelo operador", "Banknote"], ["Troco a devolver", "R$ 5,10", "Previsto até confirmação", "Coins", "green"]],
    table: posItems,
    detail: ["Recebimento em dinheiro", "Caixa aberto • sessão CX-F01.", [["Valor líquido a registrar", "R$ 94,90"], ["Situação atual", "Aguardando confirmação"]], "blue|Antes de confirmar, confira o dinheiro recebido e entregue o troco.", "Confirmar recebimento"],
    variant: "fields", fields: [["Dinheiro entregue", "R$ 100,00"], ["Valor devido", "R$ 94,90"]], emphasis: ["Troco a devolver", "R$ 5,10"], check: "Recebi agora"
  }),
  pdv({
    slug: "07-pagamentos-multiplos", title: "PDV / Balcão — Pagamentos múltiplos",
    subtitle: "Conferência de uma comanda quitada com mais de uma forma de pagamento",
    metrics: [["Total da comanda", "R$ 94,90", "Pedido #F016", "ShoppingBag"], ["Total confirmado", "R$ 94,90", "2 recebimentos efetivos", "Wallet", "green"], ["Saldo a receber", "R$ 0,00", "Quitado", "CircleCheck"]],
    table: ["Formas efetivas", ["Forma", "Valor", "Confirmação", "Efeito no caixa físico"], [["Pix", "R$ 40,00", "green|Confirmado", "R$ 0,00"], ["Cartão de crédito", "R$ 54,90", "green|Confirmado", "R$ 0,00"]], "CreditCard"],
    detail: ["Conferência de pagamento", "Pedido #F016 • retirada no balcão.", [["Preferência informada", "Pix"], ["Formas efetivas", "Pix + crédito"], ["Valor recebido", "R$ 94,90"], ["Saldo em aberto", "R$ 0,00"]], "green|A soma dos recebimentos confirmados quita este pedido.", "Ver detalhe da comanda"]
  }),
  pdv({
    slug: "08-pagamentos-parciais", title: "PDV / Balcão — Pagamento parcial",
    subtitle: "Mostre o que já foi confirmado e o saldo que ainda precisa ser recebido",
    metrics: [["Total da comanda", "R$ 94,90", "Pedido #F017", "ShoppingBag"], ["Recebido até agora", "R$ 40,00", "Pix confirmado", "Wallet"], ["Em aberto", "R$ 54,90", "Pagamento parcial", "Clock"]],
    table: ["Histórico de recebimentos", ["Horário", "Forma efetiva", "Valor recebido", "Situação"], [["14:32", "Pix", "R$ 40,00", "green|Confirmado"]], "ReceiptText"],
    detail: ["Complementar pagamento", "Pedido #F017 • pagamento parcial.", [["Recebimentos confirmados", "R$ 40,00"], ["Saldo em aberto", "R$ 54,90"]], "gold|A quitação depende de confirmação efetiva do saldo restante.", "Revisar complemento"],
    variant: "fields", fields: [["Forma do complemento", "Selecionar"], ["Valor a receber", "R$ 54,90"]]
  }),
  {
    code: "Fase 1", slug: "09-confirmacao-da-retirada", nav: "central-atendente", title: "Central da Atendente — Confirmar retirada",
    subtitle: "Confira liberação da produção e situação do pagamento antes da entrega no balcão",
    tabs: ["Em análise", "Em produção", "Prontos"], active: 2,
    metrics: [["Pedido", "#F016", "Retirada no balcão", "ClipboardList"], ["Produção", "Conferida", "Liberada para retirada", "ChefHat", "green"], ["Pagamento", "Quitado", "R$ 94,90 confirmados", "CircleCheck"]],
    table: ["Conferência antes da entrega", ["Item", "Resultado"], [["Quantidade total", "50 unidades"], ["Embalagem", "1 caixa de 50"], ["Conferência da cozinha", "green|Concluída"], ["Retirada presencial", "Cliente no balcão"]], "ClipboardCheck"],
    detail: ["Confirmar retirada · #F016", "Pedido pronto e quitado.", [["Forma efetiva", "Pix + crédito"], ["Total recebido", "R$ 94,90"], ["Saldo em aberto", "R$ 0,00"], ["Retirada", "Aguardando confirmação"]], "green|Confirme apenas a entrega do pedido ao cliente. O pagamento já foi registrado.", "Confirmar retirada"]
  },
  {
    code: "Fase 1", slug: "10-detalhes-financeiros-do-pedido", nav: "pedidos", title: "Pedidos — Detalhes financeiros",
    subtitle: "Confira preferência, recebimentos efetivos, troco, estornos e saldo do pedido",
    tabs: ["Resumo", "Itens e produção", "Pagamento", "Histórico"], active: 2,
    metrics: [["Total do pedido", "R$ 94,90", "Pedido #F015", "ShoppingBag"], ["Recebido líquido", "R$ 94,90", "Sessão CX-F01", "Wallet", "green"], ["Saldo pendente", "R$ 0,00", "Quitado", "CircleCheck"]],
    table: ["Eventos de pagamento", ["Horário", "Forma efetiva", "Entregue", "Troco registrado", "Líquido", "Situação"], [["12:22", "Dinheiro", "R$ 100,00", "R$ 5,10", "R$ 94,90", "green|Confirmado"]], "ScrollText"],
    detail: ["Dados financeiros do pedido", "Pedido #F015 • origem PDV / Balcão • retirada.", [["Preferência original", "Dinheiro"], ["Forma efetiva", "Dinheiro"], ["Troco previsto", "R$ 5,10"], ["Troco registrado", "R$ 5,10"], ["Estornos", "R$ 0,00"], ["Saldo pendente", "R$ 0,00"]], "blue|O aceite e o encaminhamento à produção são ações operacionais. O recebimento é registrado em evento próprio.", "Ver pedido"],
    note: "Quando o perfil não tiver leitura do ledger, a situação exibida será “Dados financeiros indisponíveis para este perfil”."
  }
];
