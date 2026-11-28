export const modules = [
  {
    code: "A02.2", slug: "previsoes", nav: "neia-inteligencia", variant: "forecast",
    title: "Néia Inteligência — Previsões",
    subtitle: "Demanda esperada, necessidade de estoque e capacidade da produção",
    tabs: ["Monitoramento preventivo", "Previsões", "Consulta inteligente"], active: 1,
    metrics: [["Vendas previstas", "R$ 1.260–1.540", "Amanhã, cenário base", "TrendingUp"], ["Demanda prevista", "650–780 un.", "Estimativa por faixa", "ShoppingCart"], ["Maior demanda", "17h–19h", "Faixa de pico", "Clock"], ["Estoque em atenção", "2 sabores", "Necessidade de reposição", "Snowflake"]],
    table: ["Demanda por sabor", ["Sabor", "Estimativa", "Disponível", "Necessidade"], [["Coxinha de frango", "260–310 un.", "250 un.", "gold|Até 60 un."], ["Bolinha de queijo", "175–210 un.", "180 un.", "gold|Até 30 un."], ["Kibe", "90–110 un.", "140 un.", "green|Coberto"], ["Mini pastel de carne", "Sem faixa", "80 un.", "blue|Dados insuficientes"]], "Snowflake"],
    detail: ["Simulador de cenários", "Ajuste os parâmetros e avalie o efeito na demanda estimada.", [["Variação de demanda", "+15%"], ["Equipe disponível", "2 pessoas"], ["Fritadeiras disponíveis", "2"], ["Capacidade estimada no pico", "700 un."]], "gold|Cenário de alta pode superar a capacidade disponível. Conferir disponibilidade e priorizar os pedidos agendados.", "Sugerir tarefa"],
    secondary: ["Fontes da previsão", ["Fonte", "Período", "Situação"], [["Vendas e pedidos", "01–27 nov.", "green|Disponível"], ["Estoque por lote", "28 nov. • 15:00", "green|Disponível"], ["Equipe por turno", "28 nov.", "blue|Dados insuficientes"]], "Database"],
    note: "A previsão identifica as fontes. A criação de tarefa depende de aprovação."
  },
  {
    code: "A02.3", slug: "consulta-inteligente", nav: "neia-inteligencia", variant: "chat",
    title: "Néia Inteligência — Consulta inteligente",
    subtitle: "Consulte a operação e confira o período e as fontes de cada resposta",
    tabs: ["Monitoramento preventivo", "Previsões", "Consulta inteligente"], active: 2
  },
  {
    code: "A05", slug: "produtos-e-combos", nav: "produtos", secondarySide: true,
    title: "Cadastro de Produtos e Combos",
    subtitle: "Catálogo comercial, composição e vínculo com o estoque por sabor",
    tabs: ["Produtos", "Combos", "Sabores e categorias", "Modalidades", "Embalagens"],
    filters: ["Buscar produto ou sabor", "Todas as categorias", "Todas as modalidades", "Disponibilidade"],
    metrics: [["Produtos cadastrados", "18", "Catálogo ilustrativo", "ClipboardList"], ["Combos revisados", "3", "Fixos e personalizados", "Layers"], ["Vínculos a conferir", "2", "Sabores no estoque", "Link2"], ["Composição pendente", "1", "Aguardando definição", "TriangleAlert"]],
    table: ["Produtos e combos", ["Nome", "Categoria", "Modalidade", "Preço", "Disponibilidade"], [
      ["photo:coxinha-1.jpg|Coxinha de frango", "Fritos", "Avulso", "R$ 1,90/un.", "green|Disponível"],
      ["photo:bolinha-queijo-1.jpg|Bolinha de queijo", "Fritos", "Avulso", "R$ 1,95/un.", "green|Disponível"],
      ["photo:kibe-1.jpg|Kibe", "Fritos", "Avulso", "R$ 2,10/un.", "green|Disponível"],
      ["Monte seu combo", "Combos", "Personalizada", "Conforme seleção", "green|Disponível"],
      ["Kit Reunião", "Combos", "Fixa", "A definir", "gold|Composição pendente"]], "ClipboardList"],
    detail: ["Kit Reunião", "Composição fixa • conferir antes de liberar para a operação.", [["Sabores e quantidades", "A cadastrar"], ["Embalagem", "A vincular"], ["Vínculo por sabor", "A conferir"], ["Custo e margem", "Indisponíveis"]], "gold|Composição operacional não cadastrada. A lista de sabores e quantidades depende do cadastro confirmado.", "Revisar cadastro"],
    secondary: ["Composição personalizada", ["Sabor para seleção", "Quantidade escolhida", "Estoque vinculado"], [["Coxinha de frango", "— un.", "green|Coxinha de frango"], ["Bolinha de queijo", "— un.", "green|Bolinha de queijo"], ["Kibe", "— un.", "green|Kibe"]], "Layers"],
    note: "As fotos são ativos existentes do ERP. Preços, disponibilidade e métricas são ilustrativos."
  },
  {
    code: "A09", slug: "motoboys-turnos-e-acertos", nav: "motoboys",
    title: "Motoboys, Turnos e Acertos",
    subtitle: "Acompanhe presença, entregas e os valores a conferir no fim do turno",
    tabs: ["Turnos e acertos", "Cadastro de motoboys", "Histórico de pagamentos"],
    filters: ["28/11/2026", "Todos os turnos", "Todos os motoboys"],
    metrics: [["Em turno", "2", "Presença confirmada", "Bike"], ["Entregas concluídas", "5", "No período selecionado", "PackageCheck"], ["A conferir", "1 turno", "Repasse e despesas", "ClipboardList"], ["Pago no período", "R$ 53,00", "Acerto registrado", "Wallet"]],
    table: ["Turnos do dia", ["Motoboy", "Turno", "Presença", "Entregas", "Acerto"], [["Motoboy A", "08:00–16:00", "07:55", "3", "gold|A conferir"], ["Motoboy B", "08:00–16:00", "08:10", "2", "green|Pago por Pix"], ["Motoboy C", "16:00–22:00", "Aguardando", "0", "blue|Agendado"]], "Bike"],
    detail: ["Conferência do turno · Motoboy A", "08:00–16:00 • fechamento sujeito à conferência do responsável.", [["Fixo do turno", "R$ 40,00"], ["Taxas por entrega", "R$ 18,00"], ["Gorjetas", "R$ 4,00"], ["Troco adiantado pelo motoboy", "R$ 5,10"], ["Desconto autorizado", "R$ 0,00"], ["Total do acerto ilustrativo", "R$ 67,10"]], "gold|R$ 189,80 recebidos de clientes. Conferir o repasse à loja em registro próprio antes do fechamento.", "Conferir acerto"],
    secondary: ["Histórico de pagamentos", ["Data", "Motoboy", "Meio", "Valor", "Situação"], [["28/11", "Motoboy B", "Pix", "R$ 53,00", "green|Pago"], ["27/11", "Motoboy A", "Dinheiro", "R$ 57,00", "green|Pago"]], "ReceiptText"],
    note: "Confirmar a regra de retenção e repasse antes de homologar este fluxo."
  },
  {
    code: "A11", slug: "fiscal-e-contador", nav: "fiscal",
    title: "Fiscal e Contador",
    subtitle: "Acompanhe documentos, pendências fiscais e relatórios para a contabilidade",
    tabs: ["Documentos fiscais", "Emissão", "Cancelamentos", "Certificado A1", "Relatórios"],
    filters: ["Novembro de 2026", "Todos os tipos", "Todas as situações"],
    metrics: [["Regime informado", "MEI", "Cadastro da empresa", "Building2"], ["Documentos na lista", "4", "Período selecionado", "ReceiptText"], ["Pendências fiscais", "2", "Dados para conferência", "ClipboardList"], ["Emissão no ERP", "Inativa", "Etapa visual", "LockKeyhole"]],
    table: ["Documentos fiscais", ["Documento", "Pedido", "Data", "Valor", "Situação"], [["NF 0042", "#F020", "27/11/2026", "R$ 189,80", "green|Registrada"], ["NF 0041", "#F019", "27/11/2026", "R$ 94,90", "green|Registrada"], ["NF 0040", "#F018", "26/11/2026", "R$ 94,90", "soft|Cancelada"], ["Pedido sem documento vinculado", "#F017", "26/11/2026", "R$ 94,90", "gold|Conferir"]], "Files"],
    detail: ["Configuração fiscal", "Identificação, certificado e conferência dos dados da empresa.", [["Regime informado", "MEI"], ["Certificado digital", "A1"], ["Validade", "A verificar"], ["Emissão integrada", "Inativa"]], "blue|A emissão atual é feita em sistema externo. A configuração integrada será avaliada em etapa própria.", "Ver pendências"],
    secondary: ["Relatórios para o contador", ["Relatório", "Período", "Situação"], [["Vendas por meio de pagamento", "Novembro/2026", "blue|Para conferência"], ["Documentos e cancelamentos", "Novembro/2026", "blue|Para conferência"]], "FileSpreadsheet"]
  },
  {
    code: "A12", slug: "compras-fornecedores-e-insumos", nav: "compras",
    title: "Compras, Fornecedores e Insumos",
    subtitle: "Acompanhe pedidos de compra, recebimento e compromissos a prazo",
    tabs: ["Compras", "Fornecedores", "Insumos", "Histórico de preços", "Reposição"],
    filters: ["Buscar compra ou fornecedor", "Todas as situações", "Novembro de 2026"],
    metrics: [["Compras em aberto", "3", "Aguardando recebimento", "ShoppingCart"], ["A vencer", "R$ 840,00", "Contas de compras a prazo", "Wallet"], ["Itens para reposição", "2", "Aguardando aprovação", "Package"], ["Recebidas no período", "5", "Com custo registrado", "PackageCheck"]],
    table: ["Pedidos de compra", ["Compra", "Fornecedor", "Previsão", "Condição", "Total", "Situação"], [["CP-024", "Fornecedor A", "30/11", "14 dias", "R$ 420,00", "blue|A receber"], ["CP-023", "Fornecedor B", "01/12", "À vista", "R$ 180,00", "blue|A receber"], ["CP-022", "Fornecedor A", "02/12", "14 dias", "R$ 420,00", "blue|A receber"], ["CP-021", "Fornecedor C", "27/11", "À vista", "R$ 138,00", "green|Recebida"]], "ShoppingCart"],
    detail: ["Compra CP-024", "Fornecedor A • conferência do recebimento vinculada à compra.", [["Insumo", "Farinha de trigo"], ["Volume previsto", "30 kg"], ["Custo unitário previsto", "R$ 14,00/kg"], ["Conta a pagar", "14 dias • R$ 420,00"]], "blue|Conferir quantidade recebida, preço e vínculo com contas a pagar antes de concluir.", "Abrir recebimento"],
    secondary: ["Sugestões de reposição", ["Insumo", "Disponível", "Mínimo", "Status"], [["Farinha de trigo", "8 kg", "10 kg", "gold|A revisar"], ["Óleo para fritura", "4 L", "6 L", "gold|A revisar"]], "Package"]
  },
  {
    code: "A13", slug: "precificacao-cupons-e-orcamentos", nav: "precificacao",
    title: "Precificação, Cupons e Orçamentos",
    subtitle: "Conheça o custo antes de definir preço, desconto ou orçamento",
    tabs: ["Precificação", "Fichas técnicas", "Cupons", "Orçamentos"],
    filters: ["Buscar produto", "Todas as categorias", "Todas as situações"],
    metrics: [["Fichas com custo", "12", "Insumos e rendimento registrados", "ChefHat"], ["Embalagens vinculadas", "10", "Custos incluídos na simulação", "Package"], ["Cupons em revisão", "2", "Verificar limite autorizado", "Tag"], ["Orçamentos em aberto", "3", "Aguardando confirmação", "ClipboardList"]],
    table: ["Custo e preço por produto", ["Produto", "Insumos / 50", "Embalagem", "Custo total", "Preço", "Margem"], [["Coxinha de frango", "R$ 38,00", "R$ 5,00", "R$ 43,00", "R$ 94,90", "green|54,7%"], ["Bolinha de queijo", "R$ 45,00", "R$ 5,00", "R$ 50,00", "R$ 94,90", "green|47,3%"], ["Kit Reunião", "—", "—", "—", "—", "gold|Custo indisponível"]], "Calculator"],
    detail: ["Simulador de preço", "Coxinha de frango • 50 unidades", [["Preço antes do desconto", "R$ 94,90"], ["Desconto informado", "R$ 14,90"], ["Preço após desconto", "R$ 80,00"], ["Piso ilustrativo da simulação", "R$ 85,00"]], "red|Preço abaixo do piso ilustrativo. A aprovação do cupom fica bloqueada neste cenário.", "Revisar desconto"],
    secondary: ["Orçamentos e cupons", ["Item", "Tipo", "Status"], [["ORC-12 • pedido para evento", "Orçamento", "blue|Rascunho"], ["Campanha de recompra", "Cupom", "gold|Conferir margem"]], "Tag"],
    note: "O piso e os valores desta tela são exemplos. As regras aprovadas do ERP continuam sendo a referência para a implementação."
  },
  {
    code: "A14", slug: "clientes-e-comercial", nav: "clientes-crm",
    title: "Clientes e Comercial",
    subtitle: "Consulte pedidos, frequência de compra, avaliações e oportunidades de reativação",
    tabs: ["Clientes", "Segmentos", "Campanhas", "Avaliações"],
    filters: ["Buscar cliente", "Faixa de inatividade", "Canal de origem", "Consentimento"],
    metrics: [["Clientes ativos", "84", "Compra nos últimos 29 dias", "Users"], ["30–59 dias", "18", "Primeira faixa de reativação", "CalendarDays"], ["60–89 dias", "11", "Segunda faixa de reativação", "CalendarDays"], ["90 dias ou mais", "9", "Terceira faixa de reativação", "CalendarDays"]],
    table: ["Carteira de clientes", ["Cliente", "Última compra", "Compras", "Ticket médio", "Segmento", "Contato"], [["Cliente A", "22/11/2026", "7", "R$ 105,00", "green|Ativo", "Permitido"], ["Cliente B", "17/10/2026", "3", "R$ 94,90", "gold|30–59 dias", "Permitido"], ["Cliente C", "12/09/2026", "4", "R$ 112,50", "gold|60–89 dias", "Descadastrado"], ["Cliente D", "10/08/2026", "2", "R$ 94,90", "blue|90+ dias", "Sem consentimento"]], "Users"],
    detail: ["Cliente B", "Histórico resumido • 3 compras registradas", [["Último pedido", "#F041 • R$ 94,90"], ["Frequência", "3 compras no histórico"], ["Avaliação mais recente", "5 de 5"], ["Campanha sugerida", "Reativação 30–59 dias"]], "blue|A campanha começa em rascunho. Revise o público elegível e as preferências de contato antes de aprovar.", "Preparar rascunho"],
    secondary: ["Campanhas", ["Campanha", "Público", "Situação"], [["Recompra de clientes", "30–59 dias", "blue|Rascunho"], ["Reativação trimestral", "90+ dias", "gold|Aguardando aprovação"]], "Megaphone"]
  },
  {
    code: "A15", slug: "funcionarios-permissoes-e-auditoria", nav: "equipe",
    title: "Funcionários, Permissões e Auditoria",
    subtitle: "Consulte funções, turnos, identificação individual e histórico de acesso",
    tabs: ["Funcionários", "Funções e permissões", "Turnos", "Auditoria"],
    filters: ["Buscar por nome", "Todas as funções", "Situação de acesso"],
    metrics: [["Funcionários ativos", "6", "Equipe cadastrada", "Users"], ["Em turno", "3", "Presença registrada", "Clock"], ["PIN configurado", "5", "Identificação individual", "KeyRound"], ["Revisões de acesso", "1", "Aguardando responsável", "ShieldCheck"]],
    table: ["Equipe cadastrada", ["Funcionário", "Função", "Turno", "PIN", "Acesso"], [["Operador A", "Atendente", "08:00–16:00", "Configurado", "green|Ativo"], ["Operador B", "Caixa", "08:00–16:00", "Configurado", "green|Ativo"], ["Operador C", "Produção", "08:00–16:00", "Configurado", "green|Ativo"], ["Operador D", "Produção", "16:00–22:00", "A configurar", "gold|Em revisão"]], "Users"],
    detail: ["Acesso individual · Operador B", "Função Caixa • permissões ilustrativas para revisão.", [["Registrar recebimento no PDV", "Permissão individual"], ["Executar sangria", "Exige autorização"], ["Operações administrativas", "Restrito ao responsável"], ["PIN", "Configurado • oculto"]], "blue|As alterações de acesso ficam registradas no histórico e dependem de autorização.", "Ver histórico de acesso"],
    secondary: ["Atividades recentes", ["Horário", "Operador", "Atividade", "Módulo"], [["09:12", "Operador A", "Aceitou pedido #F021", "Atendente"], ["08:07", "Operador B", "Conferiu abertura de caixa", "PDV"]], "ScrollText"]
  },
  {
    code: "A16", slug: "configuracoes-impressao-e-loja", nav: "loja",
    title: "Configurações, Impressão e Loja",
    subtitle: "Consulte os parâmetros da loja, dispositivos, integrações e segurança",
    tabs: ["Loja e horários", "Prazos e taxas", "Impressão", "Alertas e interface", "Integrações e segurança"],
    metrics: [["Horários", "Por dia", "Defina dias e faixas de atendimento", "Clock"], ["Prazo de retirada", "40–60 min", "Referência operacional", "ShoppingBag"], ["Prazo de entrega", "60–90 min", "Referência operacional", "Truck"], ["Entrega", "R$ 1,50/km", "Taxa mínima R$ 6,00", "MapPin"]],
    table: ["Parâmetros da loja", ["Parâmetro", "Configuração exibida", "Aplicação"], [["Empresa", "Néia Salgados", "Cadastro da loja"], ["Horário de funcionamento", "A consultar por dia", "Disponibilidade da loja"], ["Pedidos com assados", "Acréscimo de 10 min", "Referência de prazo"], ["Alertas da Atendente", "75% • intervalo de 30 s", "Reconhecimento individual"], ["Preferências de interface", "A01 • grafite azulado", "Administração"]], "Store"],
    detail: ["Impressão e segurança", "Dispositivos e estado de configuração.", [["Comandas", "TANCA TP-550 USB"], ["Documentos A4", "HP Smart Tank 584"], ["Fila de impressão", "A consultar"], ["Integrações", "Configuração restrita"], ["Acesso a configurações", "Responsável autorizado"]], "blue|Teste de impressão e ajuste de parâmetros exigem conferência com a equipe.", "Ver impressoras"],
    secondary: ["Integrações e preferências", ["Recurso", "Etapa"], [["Néia Voice", "Planejado"], ["Galeria de vozes", "Planejada"], ["Alertas sonoros", "Configuração existente"]], "Settings"]
  }
];
