# Aprovação visual geral v01 — ERP Néia Salgados

Em **28/11/2026**, o proprietário aprovou expressamente as **28 propostas visuais v01**, incluindo as sinalizações de falta e sobra no fechamento do caixa. Qualquer divergência entre dinheiro contado e saldo esperado exige justificativa. O registro é de aprovação visual. A implementação e a homologação funcional ocorrerão em etapas próprias.

| Registro | Referência |
| --- | --- |
| Imagens originais aprovadas | `62e9660`, 28 PNGs de 1920 × 1080 |
| Tag de aprovação | `checkpoint-aprovacao-visual-geral-v01-2026-11-28` |
| Referência visual principal | Dashboard A01, com identidade reafirmada pelo proprietário em 28/11/2026 |
| Base operacional publicada informada pelo proprietário | `79609a2`. Base oficial verificada em 29/11/2026: `65ee2cf`. Correção funcional local: `36cc5a0`. Consolidação local das duas frentes: `4a34123`. |
| Galeria e índice | [Galeria offline](../../referencias-visuais/galeria.html) · [28 aprovações](../../referencias-visuais/indice-propostas.md) · [Checkpoint](../../referencias-visuais/checkpoint.md) |

## Padrão definitivo

Preservar o grafite azulado, o amarelo dourado suave, o menu lateral original, a tipografia legível, o logotipo, os componentes padronizados e as cores semânticas dos status. Usar a estrutura aprovada de cada módulo. Nova interpretação visual depende de autorização do proprietário.

[Dashboard A01](../A01-dashboard/status.md) · [Paleta e componentes](../../referencias-visuais/diagnostico-e-plano.md)

## Execução visual em worktree isolada

O proprietário autorizou a implementação local em paralelo ao OpenCode, a partir de `65ee2cf`. A ordem de execução agrupa Administrativo, Financeiro, preparação de PDV/Atendente e Néia Inteligência. O [relatório da frente visual](../../referencias-visuais/implementacao-v01/README.md) registra os commits locais, as evidências e as dependências. Em 29/11/2026 as duas frentes foram reunidas localmente na branch `consolidacao-visual-funcional-v01` (`4a34123`), com validação completa e sem conflitos — ver [consolidação do Grupo 1](../../referencias-visuais/implementacao-v01/consolidacao-grupo1-2026-11-29.md). A ligação dos componentes do Grupo 3 aos fluxos do PDV e da Atendente continua dependendo de autorização específica de integração e de conferência autenticada da base consolidada.

## Ordem registrada no plano original

| Ordem | Módulo e registro | Propostas v01 | Checkpoint de implementação | Checkpoint de validação |
| --- | --- | --- | --- | --- |
| 1 | [Financeiro Premium e Caixa](financeiro-premium-caixa.md) | F1-01, F1-02, F1-03, F1-04 | `checkpoint-visual-v01-caixa-local` · consolidado em `checkpoint-consolidacao-grupo1-2026-11-29`; F1-03 com justificativa local em `caixa_sessoes.observacao` | Pendente captura autenticada |
| 2 | [PDV e pagamentos](pdv-pagamentos.md) | F1-05, F1-06, F1-07, F1-08 | Contratos em `36cc5a0`; componente em `e40a1c2`; consolidação `checkpoint-consolidacao-grupo1-2026-11-29`; integrado localmente em `pdv.tsx` | Pendente captura autenticada |
| 3 | [Central da Atendente e Pedidos](atendente-pedidos.md) | F1-09, F1-10 | Contratos em `36cc5a0`; componente em `e40a1c2`; consolidação `checkpoint-consolidacao-grupo1-2026-11-29`; integrado localmente em `central-pedidos.tsx` | Pendente captura autenticada |
| 4 | [Cadastro de Produtos e Combos](produtos-combos.md) | A05-01 | Pendente | Pendente |
| 5 | [Estoque de Salgados](estoque-salgados.md) | A06-01, A06-02, A06-03, A06-04, A06-05, A06-06, A06-07, A06-08 | Pendente | Pendente |
| 6 | [Funcionários, Permissões e Auditoria](funcionarios-permissoes-auditoria.md) | A15-01 | Pendente | Pendente |
| 7 | [Motoboys, Turnos e Acertos](motoboys-turnos-acertos.md) | A09-01 | Pendente | Pendente |
| 8 | [Compras, Fornecedores e Insumos](compras-fornecedores-insumos.md) | A12-01 | Pendente | Pendente |
| 9 | [Precificação, Cupons e Orçamentos](precificacao-cupons-orcamentos.md) | A13-01 | Pendente | Pendente |
| 10 | [Clientes e Comercial](clientes-comercial.md) | A14-01 | Pendente | Pendente |
| 11 | [Fiscal e Contador](fiscal-contador.md) | A11-01 | Pendente | Pendente |
| 12 | [Configurações, Impressão e Loja](configuracoes-impressao-loja.md) | A16-01 | Pendente | Pendente |
| 13 | [Néia Inteligência — Previsões e Consulta](neia-inteligencia.md) | A02.2-01, A02.3-01 | Pendente | Pendente |

## Condições do plano original

O OpenCode conclui a Fase 1 operacional, incluindo a correção do bloqueio de pedidos com pagamento na retirada. Confirmar o próximo checkpoint do OpenCode e atualizar a base antes da primeira implementação visual. A execução de cada módulo depende de autorização específica do proprietário.

Após a autorização, aplicar as referências à base operacional consolidada e preservar as mudanças do OpenCode. Usar a apuração financeira canônica do ERP. Os contratos RPC, banco de dados, permissões e autenticação ficam fora do escopo visual. O projeto conserva o mesmo endereço oficial de homologação. Integração e publicação dependem das autorizações do Projeto Diretor.

Cada ficha de módulo indica as propostas, o escopo da implementação futura e o que deve ser conferido. Registrar nela o identificador do checkpoint de implementação e o da validação, com a evidência correspondente.
