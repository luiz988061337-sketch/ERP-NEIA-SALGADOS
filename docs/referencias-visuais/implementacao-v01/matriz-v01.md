# Matriz de implementação visual v01

A aprovação de 28/11/2026 cobre as 28 referências da [galeria v01](../galeria.html), no checkpoint `62e9660` e na tag `checkpoint-aprovacao-visual-geral-v01-2026-11-28`. Os PNGs originais de 1920 × 1080 conferem com a tag. O Dashboard A01 orienta o tema e a navegação.

A coluna de fidelidade registra a comparação das referências com a estrutura do código. A conferência de fontes renderizadas, dimensões, alinhamento e responsividade continua pendente nas rotas autenticadas. **Pendente**, nas colunas de captura e validação, significa que ainda falta o registro em 1920 × 1080 da tela completa e a conferência autenticada em desktop e celular.

**Implementado visualmente** identifica uma estrutura já ligada à rota e aos dados ou estados operacionais do módulo. **Parcialmente implementado** indica que ainda faltam áreas ou estados do PNG. **Aguardando integração na rota** identifica componentes preparados cuja ligação com a rota depende de autorização de integração. Em F1-05 a F1-10 os contratos funcionais já estão na base consolidada `4a34123`.

## 28 propostas

| ID | Módulo | Rota real e estado | PNG aprovado | Captura 1920 × 1080 | Fidelidade visual | Situação visual | Situação funcional | Validado em rota autenticada | Pendências | Commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A02.2-01 | Néia Inteligência — Previsões | `/admin#neia-inteligencia` → Previsões | [PNG](../v01/A02.2/previsoes.png) | Pendente | Indicadores, painéis e colunas presentes no estado indisponível | Implementado visualmente | Fontes e simulação indisponíveis | Pendente | Séries reais por horário e sabor, fontes, simulador e salvamento de cenário | `39a2667` |
| A02.3-01 | Néia Inteligência — Consulta inteligente | `/admin#neia-inteligencia` → Consulta inteligente | [PNG](../v01/A02.3/consulta-inteligente.png) | Pendente | Estrutura de histórico, consulta e fontes no estado indisponível | Implementado visualmente | Consulta, permissões específicas e histórico aguardam integração | Pendente | Confirmar fontes, permissões, histórico e ações da consulta | `39a2667` |
| A05-01 | Cadastro de Produtos e Combos | `/admin#produtos` | [PNG](../v01/A05/produtos-e-combos.png) | Pendente | Tabela, filtros, indicadores, fotos cadastradas e detalhe lateral ligados ao catálogo | Parcialmente implementado | Cadastro, categorias, disponibilidade e edição existentes | Pendente | Detalhe de composição personalizada ou fixa, embalagem e revisão por sabor | `ca8d342` |
| A06-01 | Estoque — Lotes e validade | `/admin#estoque-salgados` → Lotes | [PNG](../v01/A06/lotes-e-validade.png) | Pendente | Quatro indicadores, tabela e detalhe do lote | Implementado visualmente | Lotes e validades existentes | Pendente | Conferir com lote próximo do vencimento e estado sem lote | `d085a0d` |
| A06-02 | Estoque — Reservas | `/admin#estoque-salgados` → Reservas | [PNG](../v01/A06/reservas.png) | Pendente | Indicadores, tabela e detalhe vinculados ao pedido e sabor | Parcialmente implementado | Reserva operacional por pedido e sabor | Pendente | Atribuição da reserva a lote e confirmação do estado agendado | `d085a0d` |
| A06-03 | Estoque — Movimentações | `/admin#estoque-salgados` → Movimentações | [PNG](../v01/A06/movimentacoes.png) | Pendente | Indicadores da página, tabela filtrável e detalhe lateral do evento | Parcialmente implementado | Histórico de movimentação e responsável existentes | Pendente | Totais do período por tipo e saldos por linha da referência | `437ab3d` |
| A06-04 | Estoque — Perdas | `/admin#estoque-salgados` → Perdas | [PNG](../v01/A06/perdas.png) | Pendente | Tabela, indicadores e conferência lateral. Registro abre o formulário existente | Parcialmente implementado | Registro de perda disponível conforme permissão | Pendente | Formulário lateral no estado de lançamento e classificação de motivos conforme a referência | `437ab3d` |
| A06-05 | Estoque — Inventário | `/admin#estoque-salgados` → Inventário | [PNG](../v01/A06/inventario.png) | Pendente | Tabela e detalhe de ajuste com saldos anterior e posterior | Parcialmente implementado | Ajustes e abertura do fluxo existente disponíveis conforme permissão | Pendente | Conjunto de contagens por inventário e conferência de divergências em lote | `437ab3d` |
| A06-06 | Estoque — Histórico | `/admin#estoque-salgados` → Histórico | [PNG](../v01/A06/historico.png) | Pendente | Trilha filtrável com detalhe de movimento e lote | Implementado visualmente | Eventos e saldos vêm do histórico atual | Pendente | Conferir exemplos vinculados a pedidos e paginação | `437ab3d` |
| A06-07 | Estoque — Reposição | `/admin#estoque-salgados` → Reposição | [PNG](../v01/A06/reposicao.png) | Pendente | Tabela, painel de sabor e indicadores de mínimo | Parcialmente implementado | Consulta do saldo disponível e mínimo cadastrado | Pendente | Fluxo formal de sugestão, prioridade e aprovação de reposição | `437ab3d` |
| A06-08 | Estoque — Vínculos operacionais | `/admin#estoque-salgados` → Vínculos | [PNG](../v01/A06/vinculos-operacionais.png) | Pendente | Indicadores, tabela e detalhe de vínculo por sabor | Parcialmente implementado | Vínculo canônico confirmado por sabor | Pendente | Modalidade comercial, composição e quantidade unitária por vínculo | `437ab3d` |
| A09-01 | Motoboys, Turnos e Acertos | `/admin#motoboys` · `/financeiro#caixa` → Acertos e pagamentos dos motoboys | [PNG](../v01/A09/motoboys-turnos-e-acertos.png) | Pendente | Tabelas reais de turnos e acertos a conferir, indicadores da página e conferência lateral selecionável | Parcialmente implementado | Cadastro, conferência e pagamento usam as operações existentes | Pendente | Turnos por dia e presença, turnos pagos e histórico de pagamentos da referência | `114322d` |
| A11-01 | Fiscal e Contador | `/fiscal` · `/contador` | [PNG](../v01/A11/fiscal-e-contador.png) | Pendente | Quatro indicadores, tabela filtrável, painel fiscal e acesso ao contador | Parcialmente implementado | Emissão, eventos e relatórios preservam as rotas existentes | Pendente | Resumo de relatórios do contador na página fiscal, confirmação de status do certificado e filtro por competência | `614f19b` |
| A12-01 | Compras, Fornecedores e Insumos | `/admin#compras` | [PNG](../v01/A12/compras-fornecedores-e-insumos.png) | Pendente | Pedidos, recebimento e reposição em duas colunas | Parcialmente implementado | Pedidos, fornecedor e recebimento existentes | Pendente | Histórico de preços, destinação da conta e detalhes de recebimento por linha | `3776b24` |
| A13-01 | Precificação, Cupons e Orçamentos | `/admin#precificacao` · `/admin#cupons` · `/orcamentos` | [PNG](../v01/A13/precificacao-cupons-e-orcamentos.png) | Pendente | Tabela filtrável e simulador lateral com a apuração existente. Ações de navegação para cupons e orçamentos | Parcialmente implementado | Custos, simulador e gestão preservam as fontes atuais | Pendente | Listagem de cupons e orçamentos na visão conjunta e sincronização de custos fixos | `79b796b` |
| A14-01 | Clientes e Comercial | `/clientes` | [PNG](../v01/A14/clientes-e-comercial.png) | Pendente | Indicadores de inatividade, tabela e detalhe CRM. Campanhas mantêm fluxo próprio | Parcialmente implementado | CRM, campanhas, exportação e opt-out existentes | Pendente | Conferir histórico, filtros e caixa de campanhas com registros reais | `0dc31b0` |
| A15-01 | Funcionários, Permissões e Auditoria | `/equipe` · `/admin#usuarios` · `/admin#logs` | [PNG](../v01/A15/funcionarios-permissoes-e-auditoria.png) | Pendente | Indicadores operacionais, busca, filtros e detalhe de cadastro | Parcialmente implementado | Equipe, escalas, pontos e auditoria já existentes | Pendente | Fontes de PIN, revisões, permissões individuais e eventos recentes na mesma tela | `adf3861` |
| A16-01 | Configurações, Impressão e Loja | `/admin#loja` · `/admin#entregas` · `/impressao` | [PNG](../v01/A16/configuracoes-impressao-e-loja.png) | Pendente | Indicadores, resumo da loja, canais e painel de acesso à fila de impressão | Parcialmente implementado | Parâmetros, taxa/km, prazos e fila existentes | Pendente | Quadros de segurança, alertas, horários, integrações e estado dos dispositivos | `c62d37f` |
| F1-01 | Caixa — Extrato detalhado | `/financeiro#caixa` → Extrato | [PNG](../v01/Fase-1/01-extrato-detalhado-da-sessao.png) | Pendente | Indicadores, filtros, tabela e resumo da sessão | Implementado visualmente | Extrato e apuração canônicos | Pendente | Conferir sinal, bruto, líquido, troco, responsável e estado sem sessão | `11f9969` |
| F1-02 | Caixa — Abertura | `/financeiro#caixa` → Abertura | [PNG](../v01/Fase-1/02-abertura-de-caixa.png) | Pendente | Situação, responsável, resumo e formulário em duas colunas | Implementado visualmente | Abertura pela operação existente | Pendente | Conferir estados aberto, fechado e carregando no navegador | `11f9969` |
| F1-03 | Caixa — Fechamento e conferência | `/financeiro#caixa` → Fechamento | [PNG](../v01/Fase-1/03-fechamento-de-caixa.png) | Pendente | Resumo da apuração, saldo contado, sinalização de falta/sobra e campo de justificativa quando há diferença | Implementado visualmente | Fechamento canônico; quando há diferença, exige justificativa e a anexa a `caixa_sessoes.observacao`, preservando a nota de abertura | Pendente | Captura autenticada 1920×1080 e largura estreita; confirmar persistência/legibilidade com sessão real e decidir se o contrato futuro precisa campo próprio além de `observacao` | `11f9969`, integração local 29/11/2026 |
| F1-04 | Caixa — Suprimentos e sangrias | `/financeiro#caixa` → Suprimentos e sangrias | [PNG](../v01/Fase-1/04-suprimentos-e-sangrias.png) | Pendente | Visão separada, lançamentos e lista filtrada | Parcialmente implementado | Lançamentos e classificação existentes | Pendente | Painel lateral de conferência individual da movimentação, com o registro real | `11f9969` |
| F1-05 | PDV — Recebimento | `/pdv` → Recebimento | [PNG](../v01/Fase-1/05-recebimento-no-pdv.png) | Pendente | Painel de comanda/conferência ligado ao estado real do PDV; indicadores usam `calc.total`, recebimento confirmado e saldo canônico | Implementado visualmente | Preserva `Registrar pedido`, `Receber agora`, `Pagar na retirada`, adiantamentos e contrato 0144/0145 | Pendente | Captura autenticada 1920×1080 e largura estreita; comparar com PNG em dados reais | integração local 29/11/2026 |
| F1-06 | PDV — Troco em dinheiro | `/pdv` → Recebimento em dinheiro | [PNG](../v01/Fase-1/06-troco-destacado.png) | Pendente | Troco destacado a partir de linhas confirmadas em dinheiro; não recalcula regra financeira | Implementado visualmente | Troco segue o cálculo/estado existente do PDV; caixa físico continua condicionado ao fluxo canônico | Pendente | Captura autenticada com recebimento em dinheiro e troco real | integração local 29/11/2026 |
| F1-07 | PDV — Pagamentos múltiplos | `/pdv` → Pagamentos múltiplos | [PNG](../v01/Fase-1/07-pagamentos-multiplos.png) | Pendente | Tabela de pagamentos exibe forma, valor, entregue, troco e situação por linha real | Implementado visualmente | Confirmação por forma, adiantamentos e efeitos no caixa preservados pelos contratos existentes | Pendente | Captura autenticada com múltiplas linhas confirmadas/parciais | integração local 29/11/2026 |
| F1-08 | PDV — Pagamento parcial | `/pdv` → Pagamento parcial | [PNG](../v01/Fase-1/08-pagamentos-parciais.png) | Pendente | Indicadores e tabela mostram já recebido/saldo restante com base em `avaliacaoPagamento` | Implementado visualmente | Recebimentos parciais, complemento e retirada preservam eventos/contratos canônicos | Pendente | Captura autenticada com saldo restante real | integração local 29/11/2026 |
| F1-09 | Central da Atendente — Confirmar retirada | `/admin#central-atendente` → pedido pronto | [PNG](../v01/Fase-1/09-confirmacao-da-retirada.png) | Pendente | Diálogo de retirada usa indicadores reais e painéis `Pedido #N` / `Conferência de pagamento` | Implementado visualmente | Ações de retirada/recebimento continuam nas funções e RPCs/capacidades existentes | Pendente | Captura autenticada com pedido pronto, quitado e com saldo | integração local 29/11/2026 |
| F1-10 | Pedidos — Detalhes financeiros | `/admin#pedidos` → detalhe do pedido | [PNG](../v01/Fase-1/10-detalhes-financeiros-do-pedido.png) | Pendente | `ResumoPagamentoCanonico` apresentado no painel visual “Detalhes financeiros”, sem duplicar ledger | Implementado visualmente | Eventos e leitura financeira preservam fonte canônica/preview existente | Pendente | Captura autenticada do detalhe do pedido com eventos reais | integração local 29/11/2026 |

## Integração

Os 12 checkpoints iniciais permanecem nos commits originais. A consolidação local de 29/11/2026 uniu as duas frentes em um único repositório, sem push, deploy ou migration:

| Registro | Valor |
| --- | --- |
| Base comum | `65ee2cf` (branch oficial `resgate-visual-h01-h07-codex`) |
| Frente visual | `feat/implementacao-visual-v01` em `9108a57` |
| Frente funcional | `correcoes-homologacao-funcional` em `36cc5a0` |
| Branch de consolidação | `consolidacao-visual-funcional-v01` |
| Merge local | `4a34123` — sem conflitos |
| Worktree isolada | `C:\workspace\neia-consolidacao-visual-funcional-v01` |
| Checkpoint | `checkpoint-consolidacao-grupo1-2026-11-29` |
| Checkpoint F1 integrado | `checkpoint-grupo1-integracao-visual-f1-2026-11-29` (`fc29bf8`) |
| Checkpoint P0 financeiro | `checkpoint-fase1-correcoes-p0-2026-11-29` (`4898df0`) |
| Checkpoint ajustes visuais | `checkpoint-fase1-ajustes-visuais-2026-11-29` (`3422932`) |
| Checkpoint P0 pagamentos múltiplos | `checkpoint-fase1-p0-pagamentos-multiplos-2026-11-29` (`8677566`) |
| Checkpoint PDV compacto | `checkpoint-fase1-pdv-compacto-2026-11-29` (`e6c8aab`) |
| Checkpoint Financeiro A01 | `checkpoint-fase1-financeiro-a01-2026-11-29` (`f70b2bf`) |
| Checkpoint navegação e alertas | `checkpoint-fase1-navegacao-alertas-2026-11-29` |

A rodada de 29/11 após a conferência manual corrigiu o P0 financeiro do PDV e aplicou os ajustes visuais/operacionais aprovados para F1-01..F1-10, sem publicar. O detalhamento está em [correcoes-fase1-2026-11-29.md](correcoes-fase1-2026-11-29.md). As capturas autenticadas em 1920 × 1080 e largura estreita seguem pendentes: o build local foi refeito com a configuração oficial de homologação, mas a conferência no navegador depende de login do proprietário. F1-09 continua dependente de cenário controlado autorizado. |

As duas frentes não alteraram os mesmos arquivos: o merge preservou integralmente `src/routes/pdv.tsx` e `src/lib/pdv-recebimento.ts` da correção funcional (`36cc5a0`) e trouxe as alterações visuais dos demais módulos, inclusive o Caixa (F1-01 a F1-04). As branches originais e as tags permanecem intactas. O relatório da etapa está em [consolidacao-grupo1-2026-11-29.md](consolidacao-grupo1-2026-11-29.md).

F1-05 a F1-10 continuam com os componentes de apresentação preparados em `src/components/admin/recebimento-visual-v01.tsx`, agora sobre a base que já contém os contratos funcionais do PDV. A ligação desses componentes às rotas depende de autorização específica de integração e de conferência autenticada; ela não foi executada nesta etapa.

Para o Grupo 3, a aceitação automática exige funcionário autorizado. O preparo segue independente do pagamento. A confirmação da retirada exige preparo concluído e entrega efetiva. Os cálculos, a classificação e as fontes financeiras continuam a cargo dos fluxos canônicos.

## Matriz de navegação e alertas — Fase 1 final

A decisão do menu é única (`src/components/admin/use-navegacao-administrativa.ts`):
`centralAtendente = admin || atendente` e `pedidosAtendente = atendente && !admin`.
Nenhuma rota habilita itens manualmente. A tipografia dos itens é definida em
`src/components/admin/admin-shell.css` e medida em 14 px em todas as rotas com
`AdminShell`.

| Grupo | Rotas | Menu lateral | Central da Atendente |
| --- | --- | --- | --- |
| Operacionais com shell próprio | `/admin`, `/pdv`, `/producao` | 1 — aprovado | Sim para admin e atendente |
| Operacionais com menu global | `/atendente`, `/equipe`, `/crm-config`, `/operacao`, `/orcamentos`, `/recorrentes`, `/impressao`, `/contador`, `/fiscal`, `/motoboy`, `/central-entregas`, `/financeiro`, `/clientes`, `/campanhas` | 1 — aprovado | Sim para admin e atendente |
| Prévias com `AdminShell` | `/preview-l2-*`, `/preview/comercial*`, `/preview/financeiro-premium`, `/preview/central-entregas-v2`, `/preview/cadastro-produtos`, `/preview/combos`, `/preview/estoque-*`, `/preview/reembolsos-estornos*`, `/preview/reembolsos-estornos-origens` | 1 — aprovado | Não (modo prévia) |
| Prévias com navegação própria | `/preview/l1-*`, `/preview/producao-painel`, `/preview/pedidos-atendente-v2` | 1 — própria, sem global | Não (modo prévia) |
| Prévias públicas | `/preview/*` demais, `/preview/admin/*`, `/preview/pedidos`, `/preview/reembolsos-estornos-cliente*` | Nenhuma, por desenho | Não aplicável |
| Sem interface | `/mcp` (handler), `/gestao` (redireciona para `/admin`) | Nenhuma | Não aplicável |

Validação executada: nove rotas de prévia medidas em 1920 × 1080 com um único
menu por tela, `overflowX: 0` e 14 px onde há `AdminShell`; configuração dos
alertas conferida em `/preview-l2-atendente` (`Ativo · 100% · 30s`, painel
recolhível). A matriz por perfil autenticado — admin e atendente em navegação,
F5, acesso direto, logout/login e carregamento da sessão — segue pendente de
conferência do proprietário. Os estados de carregamento/negação de `/admin`,
`/pdv` e `/producao` não exibem sidebar; o menu aparece quando a sessão é
resolvida.
