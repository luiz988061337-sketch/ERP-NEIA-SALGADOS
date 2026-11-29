# Implementação visual v01 — andamento em 28/11/2026

Atualização de 29/11/2026. Consulte a [matriz individual das 28 propostas](matriz-v01.md), o [relatório de transferência para o OpenCode](transferencia-opencode.md) e o [relatório de consolidação do Grupo 1](consolidacao-grupo1-2026-11-29.md) para o estado mais recente da worktree, dos commits e da validação. As tabelas abaixo registram a entrega inicial.

| Referência | Registro |
| --- | --- |
| ERP operacional | Branch oficial `resgate-visual-h01-h07-codex`, checkpoint `65ee2cf` verificado como ancestral |
| Frente de trabalho | `feat/implementacao-visual-v01` em worktree isolada |
| Galeria | [28 referências aprovadas](../indice-propostas.md) · `62e9660` · `checkpoint-aprovacao-visual-geral-v01-2026-11-28` |
| Identidade visual | Dashboard A01 e menu `AdminShell` |
| Homologação | [Alias oficial do ERP](https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app) · projeto `erp-neia-salgados` · Supabase `lflzlcqinarrcgncafol` |

A documentação da aprovação foi reaplicada sobre a base oficial na worktree visual. Os 28 PNGs originais conferem com a tag. Os checkpoints abaixo são locais e registram a implementação disponível, com a conformidade e a comprovação descritas por módulo.

## Continuidade local — 29/11/2026 (após `45bec98`)

- **F1-01..F1-10 integrados localmente** nas rotas existentes, preservando contratos financeiros/operacionais. F1-03 agora exige justificativa quando há falta/sobra e anexa a `caixa_sessoes.observacao` sem apagar nota de abertura.
- **Validação**: `grupo1-integracao-visual.test.mjs` 4/4, `tsc` limpo, suítes PDV/Central/recebimento/aceite/correções/0144/atomico OK, `verificar:flags/auth`, `teste:seguranca` OK, `teste:fases` 133 OK + 1 falha preexistente (`fallback admin marca cancelada`, asserção desatualizada desde `968664d`).
- **Build/barreiras**: build protegido com env temporária 0144-off aprovado; `verificar-publicacao-homolog.mjs` aprovou destino, flags, `/auth/v1/settings` HTTP 200 e bundle (399 arquivos, 12 refs homolog, 0 prod, hash `1f2315807669`). `provar` retornou 200 nas rotas principais.
- **0145/0144**: 0145 canônica `20261128071003`/`pdv_pagamento_posterior_0145` não reaplicada; 0144 on no preview real, bloqueada fora da exceção autorizada. Build local usou cópia temporária off.
- **Capturas autenticadas**: pendentes por ausência de sessão confirmada; cópia isolada de perfil Chrome criada em `C:\Users\User\AppData\Local\Temp\opencode\ca-chrome-auth-20261129` apenas para apoio, sem uso automático.

## Progresso e diferenças em relação à referência

| Módulo | Referência | Implementação local e diferenças | Checkpoint |
| --- | --- | --- | --- |
| Cadastro de Produtos e Combos | A05-01 | Título, navegação de catálogo, quatro indicadores reais, filtros, tabela, foto cadastrada e detalhe lateral. Preço, disponibilidade, edição, categoria e estoque vêm dos fluxos existentes. Composição fixa ou personalizada, embalagem vinculada e métricas de revisão por sabor dependem de dados operacionais próprios. | `checkpoint-visual-v01-a05-local` |
| Estoque de Salgados | A06-01 a A06-08 | Navegação para Lotes, Reservas, Movimentações, Perdas, Inventário, Histórico, Reposição e Vínculos com os dados existentes. A reserva exibida é por sabor e pedido. O vínculo de reserva ao lote, o inventário como conjunto de contagens, o fluxo de aprovação de reposição e os vínculos por modalidade dependem dos contratos de estoque. | `checkpoint-visual-v01-a06-local` |
| Funcionários, Permissões e Auditoria | A15-01 | Título, indicadores de funcionários e escalas, tabelas ampliadas e navegação para permissões e auditoria pelos destinos existentes. O quadro lateral e os indicadores de turnos e PIN da referência ainda precisam de revisão visual e confirmação de fontes. | `checkpoint-visual-v01-a15-local` |
| Compras, Fornecedores e Insumos | A12-01 | Painel em duas colunas com pedidos, acompanhamento do recebimento e reposição por mínimo. Preserva rascunho, fornecedor, ações e dados já existentes. Histórico de preço e vínculo de conta nas linhas dependem de fonte operacional confirmada. | `checkpoint-visual-v01-a12-local` |
| Motoboys, Turnos e Acertos | A09-01 | Cadastro administrativo no tema A01, com acesso aos acertos existentes no Financeiro. O quadro de turnos, presença e acerto consolidado ainda precisa de validação dos contratos e da apresentação. | `checkpoint-visual-v01-a09-local` |
| Precificação, Cupons e Orçamentos | A13-01 | Navegação para os módulos existentes e identificação do painel. A apresentação de custos, precificação e simulador mantém seus componentes atuais. O arranjo do detalhe lateral ainda precisa de revisão. | `checkpoint-visual-v01-a13-local` |
| Clientes e Comercial | A14-01 | Título, escopo de tema e tabelas dos fluxos reais de CRM e campanhas. O resumo por faixas de inatividade e o histórico lateral da referência ainda precisam de conferência com as fontes do CRM. | `checkpoint-visual-v01-a14-local` |
| Fiscal e Contador | A11-01 | Largura, tipografia e tema aplicados às páginas existentes. A proximidade da tabela de documentos com o quadro fiscal lateral ainda precisa de revisão. | `checkpoint-visual-v01-a11-local` |
| Configurações, Impressão e Loja | A16-01 | Navegação entre loja, prazos e taxas e impressão pelos caminhos existentes. Campos da loja e fila de impressão com o tema A01. Quadros de alertas, segurança e integrações precisam de revisão de cobertura. | `checkpoint-visual-v01-a16-local` |
| Financeiro Premium e Caixa | F1-01 a F1-04 | Quatro indicadores, extrato em tabela, abertura, conferência e movimentos em painéis responsivos. Falta, sobra e valor conferido são sinalizados usando `diferencaCaixa`. O fechamento atual grava valor e diferença. A justificativa de divergência aprovada depende de um destino persistente para esse dado. Consolidado com a frente funcional em `4a34123`. | `checkpoint-visual-v01-caixa-local` · `checkpoint-consolidacao-grupo1-2026-11-29` |
| PDV, Central da Atendente e Pedidos | F1-05 a F1-10 | Componentes de apresentação preparados para receber o resumo real, a comanda, a retirada e os eventos de pagamento. A base consolidada `4a34123` já contém os contratos funcionais de `36cc5a0`; a ligação dos componentes às rotas aguarda autorização de integração e conferência autenticada. | `checkpoint-visual-v01-recebimento-preparo-local` · `checkpoint-consolidacao-grupo1-2026-11-29` |
| Néia Inteligência | A02.2-01 e A02.3-01 | Painéis de Previsões e Consulta já acessíveis pelas abas reais. Os estados indisponíveis ocupam a estrutura da referência. Séries, simulação, histórico, fontes, respostas e ações ficam dependentes dos serviços correspondentes. | `checkpoint-visual-v01-a02-local` |

### Integração do Grupo 3

O contrato visual precisa acomodar **Registrar pedido**, **Receber agora**, **Pagar na retirada**, adiantamentos e pagamentos múltiplos. Registrar no PDV por funcionário autorizado deve usar a aceitação do fluxo oficial, manter a produção independente do pagamento e só confirmar retirada após preparo e entrega efetiva. Os componentes preparados recebem valores e controles do chamador. A integração deve conferir a base oficial mais recente e o checkpoint do OpenCode antes de tocar nos arquivos operacionais.

## Validação local

- TypeScript, build de homologação e verificação do bundle.
- 69 testes selecionados de catálogo, estoque, caixa, Financeiro e Néia Inteligência.
- [Previsões](A02.2-componente-previsoes.png) e [Consulta inteligente](A02.3-componente-consulta.png) foram capturadas em 1920 × 1080 em renderização isolada do código da implementação, usando o CSS compilado. A largura de 390 px também foi verificada.
- Na comparação A02.2/A02.3, a implementação mantém grupos de painéis, hierarquia e colunas previstas. Os indicadores, respostas e histórico ilustrativos da referência foram substituídos pelos estados indisponíveis que correspondem ao sistema atual.
- O servidor de desenvolvimento validou a configuração de homologação e anunciou a porta. O navegador e o acesso HTTP local não conseguiram abrir a rota. As capturas das rotas autenticadas e a comparação final de todos os módulos ainda dependem de acesso a um ambiente local navegável.
- Na consolidação de 29/11/2026, o build protegido serviu a aplicação e dez rotas responderam `200` a requisições externas, incluindo `/pdv` e `/financeiro`. O timeout anterior não se reproduziu. A conferência autenticada continua pendente.

Esta rodada ficou na worktree visual. A [consolidação do Grupo 1](consolidacao-grupo1-2026-11-29.md) reuniu as duas frentes em `4a34123`. A integração dos componentes F1-05 a F1-10 e a publicação no alias oficial dependem de autorização do proprietário.

## Commits dos checkpoints locais

| Módulo | Commit |
| --- | --- |
| A05 | ca8d342 |
| A06 | d085a0d |
| A15 | acba062 |
| A12 | 3776b24 |
| A09 | 0fc4ebe |
| A13 | 182fe38 |
| A14 | bb8f955 |
| A11 | 6f1e379 |
| A16 | aa67a12 |
| CAIXA | 5620ab0 |
| RECEBIMENTO-PREPARO | e40a1c2 |
| A02 | 39a2667 |
