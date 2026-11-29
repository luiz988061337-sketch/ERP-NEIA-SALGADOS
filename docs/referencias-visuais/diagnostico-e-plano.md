# Diagnóstico visual e plano por módulo

## Diagnóstico da base local

A comparação usa o código e os registros existentes do Projeto Diretor no commit `79609a2`. A captura A01 de 28/11 em anexo determina a aparência. Os registros históricos datam a aprovação de cada módulo e documentam testes anteriores.

| Painel atual | Diagnóstico e ponto de conferência |
| --- | --- |
| Dashboard A01, Minhas tarefas e Néia Inteligência | A01 define o grafite azulado, o contraste e a densidade. A02 e tarefas já aproveitam classes A01. Manter o Dashboard como referência e conferir a legibilidade das informações secundárias. |
| Pedidos H02 e Estoque de Salgados | Já reaproveitam classes A01. Preservar as quatro colunas de Pedidos e a visão aprovada de estoque. Concentrar a próxima revisão nos detalhes e em estados de erro, vazio e falta de dados. |
| Central da Atendente | Preservar três colunas, distinção de retirada e entrega, alertas e permissões. O detalhe financeiro e a janela de retirada são candidatos a ajustes de hierarquia e fontes. |
| PDV e Financeiro Premium | As referências aprovadas convivem com componentes e estilos de gerações distintas. Padronizar contraste, valor recebido, saldo, troco e totais da sessão. Trabalhar no contrato financeiro já consolidado pelo OpenCode. |
| Produção | Conservar três colunas e a hierarquia de prazo, quantidade, atraso, ação de preparo e conferência. Revisar a leitura dos estados operacionais e o encaixe em celular. |
| Central de Entregas | O código ainda usa dourados `#d4a94a` e `#f2ce6b` e indica o compromisso “Cliente até” em `text-xs`. Preservar mapa, filtros, métricas e cartões aprovados. Ampliar compromisso, atraso e status do motoboy na próxima revisão visual. |
| App Motoboy | Referência móvel própria. A interface segue na frente do OpenCode. A revisão futura deve conferir logomarca, contraste, rotas do dia e detalhe de rota. |
| A05 e A09–A16 | Existem destinos e componentes em diferentes níveis de implementação. As propostas usam o mesmo shell para tratar catálogo, tarefas operacionais, cadastros e detalhes sem reestruturar as telas já aprovadas. |

O tema legado `src/erp-dark.css` define fundo `#0b0a08`, painel `#151412`, borda dourada e dourado `#d4a94a`. A A01 usa fundo `#0a1015`, superfície `#10171d`, borda `#4e5861` e amarelo `#ffd252`. A coexistência confirma a diferença de tonalidade no código. Mapear o consumo de tokens e os estados de cada painel antes de trocar a cor em um componente compartilhado.

## Tokens oficiais extraídos do código

| Elemento | Valor | Fonte e aplicação |
| --- | --- | --- |
| Fundo do Dashboard e navegação | `#0a1015` | `.neia-a01` e `AdminShell` |
| Superfície de painel | `#10171d` | `--a01-painel`, cabeçalho e rodapé do menu |
| Início da superfície do cartão | `#182027` | Cartão A01 com diferença leve de tonalidade |
| Superfície de seletores e campos | `#131b22` e `#151c22` | Menu, formulários e campo de busca |
| Borda funcional | `#4e5861` | `--a01-linha` |
| Separador de linhas | `#34404a` | Tabelas e linhas de status |
| Texto principal | `#f5f7fa` | `--a01-texto` |
| Texto secundário | `#bac5cc` | `--a01-suave` |
| Ação principal e atenção | `#ffd252` | Menu ativo, foco, botão e alerta textual |
| Texto sobre botão dourado | `#17110a` | `.neia-a01-dourado` |
| Realce de navegação | `#26313a` | Hover de item e seleção secundária |
| Confirmação | `#63eb9e` | Estado de sucesso |
| Acompanhamento | `#7dd4ff` | Processo ativo e informação |
| Erro ou atraso | `#ff8790` | Diferença, atraso e falha |
| Tipografia | Baloo 2 em títulos e Nunito Sans no corpo | Variáveis de `src/styles.css`. Corpo A01 em 15 px e título principal até 35 px. |
| Dimensões de referência | Menu 224 px, busca até 560 px, canto de cartão 12 px e espaçamento de grade 12 px | `AdminShell` e CSS A01. Áreas críticas podem usar mais espaço conforme o conteúdo. |

Os protótipos renderizam o `AdminShell` real e usam o CSS da A01. A barra superior tem a disposição A01 de busca, alertas, ajuda e perfil. Texto de operação entre 14 e 16 px, valores críticos entre 16 e 20 px e indicadores em 27 px ou mais. Rótulos textuais acompanham as cores dos estados.

## Plano técnico de referência

A aprovação visual das 28 propostas foi registrada em 28/11/2026. A [ordem definitiva de implementação e validação](../projeto-diretor/aprovacao-visual-v01/README.md) prevalece. A execução aguarda a conclusão operacional da Fase 1 e autorização por módulo.

| Frente | Trabalho previsto depois da aprovação visual | Conferência |
| --- | --- | --- |
| A01, A02.1/A02.1.1 e navegação | Usar o padrão atual na integração das telas novas. Revisar apenas legibilidade onde houver ajuste aprovado. | Menu por papel, navegação, busca, recomendações, tarefas e perfil |
| H02, Atendente e Produção | Aplicar tipografia e contraste nas estruturas existentes. Revisar detalhes financeiros, liberação e prazos. | Quatro colunas H02, três da Atendente e da Produção, prazos, alertas e conferência |
| PDV e Financeiro / Fase 1 | Confirmar com o OpenCode o checkpoint consolidado e revisar a interface sobre os componentes operacionais atuais. | Sessão aberta, dinheiro, Pix e cartão, troco, divididos, parciais, retirada quitada, extrato e fechamento |
| Central de Entregas e App Motoboy | Ajustar cores e legibilidade na Central. Coordenar as referências móveis e os testes do app com o OpenCode. | Atribuição direta, liberação, retirada, mapa, cartões, prazo prometido e estados da rota |
| A02.2 | Definir período, fontes, qualidade e cobertura antes de ligar previsões. Aplicar o layout aprovado ao painel existente. | Estimativas, recortes por horário e sabor, dados insuficientes e aprovação de tarefa |
| A02.3 | Definir leitura por papel, fontes, histórico e aprovação humana. | Respostas com período e fonte, acesso, falhas de consulta e ações sugeridas |
| A05 | Reusar catálogo e fotos. Revisar elementos de composição, custos, embalagem e vínculos conforme dados aprovados. | Avulso, fixo, personalizado e Kit Reunião aguardando composição enquanto a fonte faltar |
| A06 | Preservar a visão principal aprovada e revisar cada complemento sobre estoque canônico. | Lote FEFO, reservas, movimentos, perdas, inventário, histórico e reposição com aprovação |
| A09 | Revisar cadastro e turnos, confirmar repasse e aplicar a conferência visual de acertos. | Fixo por turno, taxa, gorjeta, dinheiro, troco, reembolso, desconto autorizado e histórico |
| A11 | Validar a estrutura de documentos, cancelamentos, pendências, A1 e relatórios para o contador. | Regime MEI e emissão integrada em etapa própria |
| A12 | Reusar cadastros e fluxos de compra, fornecedor, insumo e recebimento. | Condições a prazo, preço, vínculo de conta e sugestão de compra |
| A13 | Revisar composição de custo e apresentação de margem, cupom e orçamento. | Fichas, embalagem, piso autorizado, preço e descontos |
| A14 | Revisar interface sobre CRM e campanhas atuais. | Faixas de inatividade, avaliações, consentimento, descadastro e rascunho |
| A15 | Revisar apresentação por papel e trilha de auditoria. | PIN, operações permitidas por indivíduo e visibilidade de eventos |
| A16 | Aplicar elementos aprovados às configurações existentes. | Horários, avisos, taxas, impressoras e configurações por papel |

O Estoque do Dia, o WhatsApp Inteligente, a Néia Voice e a galeria de vozes permanecem no planejamento futuro. Home e cardápio públicos têm identidade própria. Cada implementação da v01 depende de autorização por módulo, validação local e autorização própria para publicação no endereço oficial.
