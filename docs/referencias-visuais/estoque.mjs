const tabs = ["Visão geral", "Lotes", "Reservas", "Movimentações", "Perdas", "Inventário", "Histórico", "Reposição", "Vínculos"];
const complement = (screen) => ({ code: "A06", nav: "insumos", tabs, ...screen });

export const stock = [
  complement({
    slug: "lotes-e-validade", active: 1, title: "Estoque de Salgados — Lotes e validade",
    subtitle: "Conferência física por lote e prioridade pela validade mais próxima",
    filters: ["Buscar lote ou sabor", "Todos os sabores", "Validade"],
    metrics: [["Lotes ativos", "4", "Com saldo físico", "Package"], ["A vencer em 7 dias", "1", "Conferir prioridade", "CalendarDays"], ["Físico total na amostra", "610 un.", "Inclui reservas", "Snowflake"], ["Reservado na amostra", "100 un.", "Vinculado a pedidos", "LockKeyhole"]],
    table: ["Lotes disponíveis", ["Lote", "Sabor", "Validade", "Físico", "Reservado", "Disponível", "Prioridade"], [["LT-028", "Coxinha de frango", "02/12/2026", "150 un.", "50 un.", "100 un.", "gold|Consumir primeiro"], ["LT-031", "Coxinha de frango", "15/12/2026", "170 un.", "0 un.", "170 un.", "green|Válido"], ["LT-036", "Bolinha de queijo", "19/12/2026", "200 un.", "50 un.", "150 un.", "green|Válido"], ["LT-037", "Kibe", "21/12/2026", "90 un.", "0 un.", "90 un.", "green|Válido"]], "Package"],
    detail: ["Lote LT-028", "Coxinha de frango • saída orientada por validade (FEFO).", [["Entrada", "12/11/2026"], ["Validade", "02/12/2026"], ["Físico", "150 un."], ["Reservado", "50 un."], ["Disponível", "100 un."]], "gold|Validade próxima. Conferir este lote antes de retirar do freezer.", "Ver movimentações"]
  }),
  complement({
    slug: "reservas", active: 2, title: "Estoque de Salgados — Reservas",
    subtitle: "Verifique o que já está comprometido e quanto sobra para vender",
    filters: ["Buscar pedido ou sabor", "Todos os lotes", "Todas as situações"],
    metrics: [["Unidades reservadas", "100 un.", "Pedidas e ainda no freezer", "LockKeyhole"], ["Pedidos com reserva", "2", "Pedidos confirmados", "ClipboardList"], ["Reservas agendadas", "1 pedido", "Reserva mantida até preparo", "CalendarDays"]],
    table: ["Reservas por pedido e lote", ["Pedido", "Compromisso", "Sabor", "Lote", "Quantidade", "Situação"], [["#F031", "Hoje • 17:30", "Coxinha de frango", "LT-028", "50 un.", "blue|Reservado"], ["#F032", "29/11 • 11:00", "Bolinha de queijo", "LT-036", "50 un.", "gold|Agendado"]], "LockKeyhole"],
    detail: ["Pedido #F031", "Reserva registrada na confirmação do pedido.", [["Estoque físico do lote", "150 un."], ["Reservado para este pedido", "50 un."], ["Disponível no lote", "100 un."], ["Consumo registrado", "0 un."]], "blue|O consumo físico é registrado na retirada do freezer. Cancelamentos liberam somente o que ainda não foi retirado.", "Consultar pedido"]
  }),
  complement({
    slug: "movimentacoes", active: 3, title: "Estoque de Salgados — Movimentações",
    subtitle: "Rastreie entradas, reservas, consumo físico e devolução de saldo disponível",
    filters: ["Hoje", "Todos os tipos", "Todos os sabores", "Todos os responsáveis"],
    metrics: [["Entradas físicas", "+200 un.", "Recebimento de lote", "PackagePlus"], ["Consumo físico", "−50 un.", "Retirada do freezer", "PackageMinus"], ["Reservas criadas", "100 un.", "Impacto no disponível", "LockKeyhole"], ["Reserva liberada", "+50 un.", "Saldo voltou a ficar disponível", "UnlockKeyhole"]],
    table: ["Movimentações do período", ["Hora", "Movimento", "Sabor", "Origem", "Físico", "Disponível"], [["15:22", "Liberação de reserva", "Kibe", "#F027 • LT-037", "—", "+50 un."], ["15:05", "Consumo da reserva", "Coxinha de frango", "#F026 • LT-028", "−50 un.", "—"], ["14:18", "Reserva", "Coxinha de frango", "#F031 • LT-028", "—", "−50 un."], ["14:02", "Reserva", "Bolinha de queijo", "#F032 • LT-036", "—", "−50 un."], ["09:42", "Entrada", "Bolinha de queijo", "LT-036", "+200 un.", "+200 un."]], "ArrowLeftRight"],
    detail: ["Consumo registrado às 15:05", "Retirada de 50 unidades para o pedido #F026.", [["Sabor e lote", "Coxinha de frango • LT-028"], ["Responsável", "Operador A"], ["Variação física", "−50 un."], ["Variação de reserva", "−50 un."], ["Variação disponível", "0 un."]], "blue|As unidades já estavam reservadas no instante do consumo.", "Consultar histórico"]
  }),
  complement({
    slug: "perdas", active: 4, title: "Estoque de Salgados — Perdas",
    subtitle: "Registre o lote, a quantidade, o motivo e o responsável",
    metrics: [["Perdas registradas", "15 un.", "No recorte ilustrativo", "PackageMinus"], ["Registros", "2", "Com identificação do responsável", "ClipboardList"], ["Motivos", "2", "Avaria e validade", "TriangleAlert"]],
    table: ["Registros de perda", ["Data", "Sabor", "Lote", "Qtd.", "Motivo", "Responsável"], [["28/11", "Mini pastel de carne", "LT-025", "5 un.", "Avaria", "Operador C"], ["27/11", "Kibe", "LT-024", "10 un.", "Validade", "Operador B"]], "ClipboardList"],
    detail: ["Registrar perda", "Confira saldo e reservas antes de continuar.", [["Sabor", "Coxinha de frango"], ["Lote", "LT-028"], ["Quantidade a registrar", "5 un."], ["Motivo", "Embalagem danificada"], ["Responsável", "Operador A"]], "gold|Somente a quantidade física livre pode ser ajustada pelo fluxo de perda. Conferir reservas vinculadas em caso de divergência.", "Revisar perda"],
    variant: "fields"
  }),
  complement({
    slug: "inventario", active: 5, title: "Estoque de Salgados — Inventário",
    subtitle: "Compare a contagem física com o saldo por lote antes de aprovar ajustes",
    filters: ["Inventário INV-018", "Todos os sabores", "Mostrar divergências"],
    metrics: [["Lotes contados", "3", "Conferência em andamento", "ClipboardList"], ["Com divergência", "1 lote", "Aguardando autorização", "TriangleAlert"], ["Reservas protegidas", "100 un.", "Na amostra", "ShieldCheck"]],
    table: ["Contagem do inventário", ["Lote", "Sabor", "Saldo físico", "Contagem", "Reservado", "Diferença", "Situação"], [["LT-028", "Coxinha de frango", "150 un.", "145 un.", "50 un.", "−5 un.", "gold|Conferir"], ["LT-031", "Coxinha de frango", "170 un.", "170 un.", "0 un.", "0 un.", "green|Confere"], ["LT-036", "Bolinha de queijo", "200 un.", "200 un.", "50 un.", "0 un.", "green|Confere"]], "ClipboardList"],
    detail: ["Divergência no LT-028", "Coxinha de frango • ajuste sujeito à aprovação.", [["Contagem informada", "145 un."], ["Reservado", "50 un."], ["Disponível após ajuste", "95 un."], ["Diferença física", "−5 un."]], "gold|O responsável revisa a contagem, informa o motivo e autoriza o ajuste com histórico.", "Solicitar conferência"]
  }),
  complement({
    slug: "historico", active: 6, title: "Estoque de Salgados — Histórico",
    subtitle: "Acompanhe a trilha de alterações por sabor, lote, pedido e responsável",
    filters: ["25–28 nov. 2026", "Buscar lote, pedido ou evento", "Todos os responsáveis"],
    metrics: [["Eventos na lista", "4", "Período ilustrativo", "ScrollText"], ["Lote em detalhe", "LT-028", "Coxinha de frango", "Package"], ["Último evento", "15:05", "Consumo na produção", "Clock"]],
    table: ["Trilha do lote LT-028", ["Data e hora", "Evento", "Vínculo", "Quantidade", "Responsável"], [["28/11 • 15:05", "Consumo de reserva", "#F026", "50 un.", "Operador A"], ["28/11 • 14:18", "Reserva registrada", "#F031", "50 un.", "Operador B"], ["28/11 • 13:58", "Reserva registrada", "#F026", "50 un.", "Operador B"], ["12/11 • 09:25", "Entrada do lote", "Recebimento LT-028", "200 un.", "Operador C"]], "ScrollText"],
    detail: ["Evento de consumo · 15:05", "Registro histórico da retirada do freezer.", [["Vínculo", "Pedido #F026"], ["Lote", "LT-028"], ["Físico antes → depois", "200 → 150 un."], ["Reservado antes → depois", "100 → 50 un."], ["Disponível antes → depois", "100 → 100 un."]], "", "Abrir pedido"]
  }),
  complement({
    slug: "reposicao", active: 7, title: "Estoque de Salgados — Reposição",
    subtitle: "Revise sugestões de compra com base no saldo disponível e no mínimo cadastrado",
    filters: ["Todos os sabores", "Aguardando aprovação", "Prioridade"],
    metrics: [["Abaixo do mínimo", "2 sabores", "Por disponível", "TriangleAlert"], ["Sem mínimo", "1 sabor", "Aguardando cadastro", "FileQuestion"], ["Sugestões a revisar", "2", "Dependem de aprovação", "ClipboardCheck"]],
    table: ["Sugestões para revisão", ["Sabor", "Físico", "Reservado", "Disponível", "Mínimo", "Falta até o mínimo", "Status"], [["Mini pastel de carne", "60 un.", "20 un.", "40 un.", "100 un.", "60 un.", "gold|A revisar"], ["Kibe", "90 un.", "0 un.", "90 un.", "100 un.", "10 un.", "gold|A revisar"], ["Mini empada de frango", "90 un.", "0 un.", "90 un.", "—", "—", "blue|Sem mínimo"]], "PackagePlus"],
    detail: ["Mini pastel de carne", "Sugestão para atingir o mínimo do cadastro.", [["Disponível", "40 un."], ["Mínimo", "100 un."], ["Sugestão inicial", "60 un."], ["Responsável", "A definir na aprovação"]], "blue|A sugestão fica disponível para decisão do responsável. A compra segue o fluxo de Compras.", "Revisar sugestão"]
  }),
  complement({
    slug: "vinculos-operacionais", active: 8, title: "Estoque de Salgados — Vínculos operacionais",
    subtitle: "Confira a ligação entre sabores do estoque, produtos e modalidades de venda",
    filters: ["Buscar sabor ou produto", "Todas as modalidades", "Situação do vínculo"],
    metrics: [["Vínculos na amostra", "4", "Chave de estoque por sabor", "Link2"], ["Conferidos", "3", "Referência ilustrativa", "Link"], ["A revisar", "1", "Composição pendente", "TriangleAlert"]],
    table: ["Vínculos entre catálogo e estoque", ["Produto ou combo", "Modalidade", "Sabor de estoque", "Unidade", "Situação"], [["Coxinha de frango", "Avulso", "Coxinha de frango", "un.", "green|Vinculado"], ["Monte seu combo", "Personalizada", "Coxinha de frango", "un.", "green|Vinculado"], ["Monte seu combo", "Personalizada", "Bolinha de queijo", "un.", "green|Vinculado"], ["Kit Reunião", "Fixa", "A definir", "—", "gold|Composição pendente"]], "Link2"],
    detail: ["Coxinha de frango", "A mesma unidade de estoque atende as modalidades vinculadas.", [["Sabor de estoque", "Coxinha de frango"], ["Unidade canônica", "1 un."], ["Modalidades exemplificadas", "Avulso e personalizada"], ["Titular da validação", "Responsável pelo catálogo"]], "gold|O vínculo de combo fixo depende da composição e das quantidades oficialmente cadastradas.", "Ver produto"]
  }),
];
