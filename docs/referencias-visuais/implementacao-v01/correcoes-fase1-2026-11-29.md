# Correções da Fase 1 após conferência manual (29/11/2026)

Base: `fc29bf8`, branch `consolidacao-visual-funcional-v01`, worktree
`C:\workspace\neia-consolidacao-visual-funcional-v01`, servidor local
`http://127.0.0.1:8172`. Nenhuma alteração em produção, push, deploy, merge na
branch oficial, migration ou escrita remota foi executada nesta rodada.

## Confirmação da configuração efetivamente servida

Antes de alterar código, conferimos o bundle servido no navegador:

- `.vercel/.env.preview.local`: `NEIA_AMBIENTE=homologacao`,
  `VITE_DEMO_PREVIEW=0`, `VITE_SUPABASE_PROJECT_ID=lflzlcqinarrcgncafol`,
  `VITE_FF_PDV_CONTRATO_0144=on`.
- `.output/public/assets/index-DDXTuUDq.js` (bundle efetivamente servido):
  `VITE_FF_PDV_CONTRATO_0144: off`.

Ou seja, o servidor local estava entregando um build anterior, gerado com a
flag 0144 desligada somente no processo. Isso explica os cenários em que o
campo de dinheiro entregue não aparecia e a simples digitação era tratada como
pagamento. O build definitivo desta rodada é refeito com a configuração oficial
(`0144=on`) e não usa o build `0144-off` como evidência de validação.

## Grupo P0 — financeiro do PDV

Correções aplicadas:

- `trocoRecebimentoPdv` em `src/lib/pdv-recebimento.ts` centraliza o troco como
  `dinheiro entregue − valor líquido do pagamento`, em centavos, sem criar
  segunda lógica financeira.
- O PDV passa a apresentar **total da comanda**, **valor informado**,
  **recebido confirmado** e **troco previsto** em linhas separadas. O resumo com
  rolagem horizontal foi removido da operação normal.
- O campo de pagamento passa a ser identificado como **valor líquido do
  pagamento**; o campo **dinheiro entregue** permanece distinto e só aparece
  para dinheiro.
- A confirmação continua explícita por linha. O valor recebido mostrado vem de
  `avaliacaoPagamento.valorRecebidoCentavos`, alimentado somente por linhas
  confirmadas. Nenhum evento de ledger é gravado antes da finalização atômica.
- Valores informados acima do total são bloqueados com alerta visível; o saldo
  negativo não é mascarado.
- `Pagar na retirada` continua preservando valores manuais, descartando apenas
  sugestões automáticas ainda não confirmadas; sem adiantamento, o pedido fica
  pendente, sem linha efetiva e sem movimentação financeira.

Defaults aprovados preservados: comanda de R$ 94,90 com Pix previsto na
retirada e sem adiantamento permanece com recebido R$ 0,00, saldo R$ 94,90 e
situação pendente.

### Teste dirigido

`npm run teste:pdv-correcoes-p0`: **23 asserções OK**, cobrindo os cinco
cenários da conferência (troco, confirmação indevida, retirada acima do total,
pagamento parcial e múltiplos). Também verifica no código servido a presença
dos rótulos distintos, do cálculo canônico e da ausência da tabela com rolagem
horizontal.

`npm run teste:pdv-pagamento-posterior`: **38 asserções OK**.
`npx tsc --noEmit`: sem erros.

## Ajustes visuais e operacionais aprovados

- **PDV**: resumo financeiro compacto em cartões, uma coluna funcional, campos
  por modalidade, botões com área de toque ampliada, troco destacado,
  confirmação explícita por linha, linhas compactas sem tabela com rolagem
  horizontal, `Registrar pedido` sempre disponível e catálogo com rolagem
  independente. Cliente e agendamento continuam recolhíveis.
- **Identidade A01 do PDV**: fundo grafite azulado, cartões grafite, bordas
  discretas, amarelo em ações/seleções, verde para valores positivos, vermelho
  para erros e fontes maiores. O CSS é escopado a `.admin-pdv-l1`; o menu
  lateral aprovado não é alterado. Os PNGs originais das referências foram
  preservados.
- **F1-01**: cálculos canônicos intactos; responsável exibido pelo cadastro
  existente (`profiles`, com identificador curto como fallback de RLS).
- **F1-02**: com caixa aberto, o painel exibe `Caixa aberto`, responsável,
  horário e saldo inicial, sem orientar abertura de sessão.
- **F1-03**: falta em vermelho, sobra em amarelo e conferência correta em
  verde; diferença destacada, campo monetário legível, justificativa
  obrigatória e bloqueio sem justificativa. Botão `Fechar caixa` após a
  conferência. Persistência conjunta, observação de abertura e auditoria
  preservadas.
- **F1-04**: indicadores de entradas/saídas, formulários distintos para
  sangria e suprimento com confirmação explícita antes da gravação, tabela com
  horário, origem, tipo, entregue, troco, líquido e responsável.
- **Menu lateral**: a visibilidade da Central da Atendente passou a ser
  decidida em uma única fonte (`useNavegacaoAdministrativa`), consumida pelo
  `AdminShell`; nenhuma rota habilita a opção manualmente. A opção aparece
  somente para `admin` ou `atendente`, sem liberar módulos para não
  autorizados. A estrutura, paleta, largura e identidade aprovadas no commit
  `07b96de` permanecem inalteradas.
- **Central da Atendente**: três colunas preservadas, cartões compactos,
  rolagem independente por coluna, cabeçalhos e indicadores visíveis,
  atrasados em vermelho, horários agendados em destaque, alertas sonoros em
  painel recolhível e detalhes complementares no diálogo. Indicadores seguem
  o filtro ativo.
- **F1-10**: `ResumoPagamentoCanonico` preservado como única fonte do ledger;
  diálogo reorganizado com total, recebido líquido, saldo, forma prevista,
  forma efetiva, troco, estornos, operação e histórico individual com
  responsável e horário. Nenhum ledger duplicado.
- **Catálogo comercial — divergência registrada**: itens com imagem de
  salgados em refrigerantes, vendas em 15/20/25 unidades e sabores fora dos
  26 oficiais foram observados na homologação. Nenhum histórico foi excluído,
  preço inventado ou pedido antigo alterado; o acerto de cadastro fica
  reservado à etapa de cadastro comercial, com autorização e reconciliação
  documentada.

### Validação desta etapa

- `node --test scripts/grupo1-integracao-visual.test.mjs`: **5/5**.
- `npm run teste:pdv-correcoes-p0`: **23 asserções OK**.
- `npm run teste:pdv-pagamento-posterior`: **38 asserções OK**.
- `npm run teste:central`, `npm run teste:fases` (**134/0**),
  `npm run teste:seguranca`, `npm run verificar:flags` e
  `npx tsc --noEmit`: sem regressões.
- Build local refeito com `.vercel/.env.preview.local` e o marcador autorizado
  `NEIA_EXCECAO_0144=2026-11-28-autorizada`. O bundle servido contém
  `VITE_FF_PDV_CONTRATO_0144:on` em todos os chunks, `VITE_DEMO_PREVIEW=0`,
  nenhuma referência a produção e chave publishable oficial íntegra. Nenhum
  deploy foi executado.
- Servidor local: `http://127.0.0.1:8172`, com `/api/versao` e `/pdv`
  respondendo 200.
- Conferência visual automatizada da rota de prévia `/preview-l2-pdv` em
  1920 × 1080 e 390 × 844: sem rolagem horizontal, fundo A01
  `rgb(10, 16, 21)`, catálogo com rolagem própria em tela estreita, botão
  `Registrar pedido` visível e rótulos financeiros distintos presentes.
  Capturas salvas fora do repositório em
  `C:\Users\User\AppData\Local\Temp\opencode\fase1-capturas-20261129`.
- **Pendente**: capturas autenticadas das rotas reais e os cenários P0 no
  navegador dependem de login manual do proprietário. F1-09 segue dependente
  de cenário controlado autorizado.

## Checkpoints finais da Fase 1 (29/11/2026)

Quatro checkpoints locais adicionais fecharam a Fase 1 sem publicar:

| Checkpoint | Conteúdo |
| --- | --- |
| `checkpoint-fase1-p0-pagamentos-multiplos-2026-11-29` (`8677566`) | `avaliarRecebimentoPdv` preserva confirmações anteriores, valor recebido e saldo quando uma linha ainda aguarda confirmação; adiantamento nunca é presumido. |
| `checkpoint-fase1-pdv-compacto-2026-11-29` (`e6c8aab`) | Painel único do PDV, uma linha por forma de pagamento, catálogo e comanda com rolagem própria, `Registrar pedido` fixo e sem banners, textos técnicos, seletor/resumo repetidos ou degradês. |
| `checkpoint-fase1-financeiro-a01-2026-11-29` (`f70b2bf`) | Financeiro Premium com fundo contínuo A01 e uma única estrutura superior; Caixa F1-01 a F1-04 com tipografia legível, sem cabeçalhos dourados e sem valores repetidos. Fórmulas, dados, filtros, gráficos e ações preservados. |
| `checkpoint-fase1-navegacao-alertas-2026-11-29` | Navegação administrativa decidida em uma única fonte; tipografia do menu fixada no componente compartilhado; fim dos menus duplicados nos previews; alertas com padrão aprovado de 100%, 30 s e toque seguido de voz. |

### Navegação e alertas — causa estrutural resolvida

- `src/components/admin/use-navegacao-administrativa.ts` é a única fonte das
  decisões do menu. `AdminShell` consulta a sessão e os papéis diretamente; as
  props manuais (`menuCentralAtendente` e `menuPedidosAtendente`) foram
  removidas de `__root.tsx`, `admin.tsx`, `pdv.tsx` e `producao.tsx`.
- A regra aprovada é `centralAtendente = admin || atendente` e
  `pedidosAtendente = atendente && !admin`. Ela vale para navegação, F5, acesso
  direto e retorno do carregamento da sessão; o menu não depende da rota que o
  monta.
- A tipografia dos itens do menu passou a ser definida em
  `src/components/admin/admin-shell.css` com
  `[data-sidebar="sidebar"] [data-sidebar="menu-button"]`. Foram removidas a
  regra `html:has(...)` de `l1-a-legibilidade.css` e a exceção de 14 px dependente
  da aba em `dashboard-a01.css`. Medição no navegador: **14 px em todas as rotas
  com `AdminShell`**, inclusive `/preview-l2-pdv`.
- `jaTemAdminShell` passou a reconhecer `/preview/l1*`,
  `/preview/producao-painel` e `/preview/pedidos-atendente-v2`, que já têm
  navegação própria. Antes havia dois menus nessas telas. Rotas públicas
  (`/preview/pedidos`, R2-B e `/preview/admin/*`) permanecem sem menu
  administrativo, por desenho.
- Padrão dos alertas em `src/lib/central-pedidos.ts`: ativo, volume **100%**,
  repetição a cada **30 s** e **toque seguido de voz**. Preferências já salvas
  por usuário continuam sendo preservadas; `Restaurar padrão aprovado` aplica
  o novo padrão. A medição em `/preview-l2-atendente` confirmou
  `Ativo · 100% · 30s` e painel recolhível.
- A matriz completa de rotas/perfis está em [matriz-v01.md](matriz-v01.md).

### Validação final da Fase 1

- `npx tsc --noEmit`: sem erros.
- `node --test scripts/grupo1-integracao-visual.test.mjs`: **7/7**.
- `npm run teste:pdv-correcoes-p0`: **35 asserções OK**;
  `npm run teste:pdv-pagamento-posterior`: **38 asserções OK**.
- `npm run teste:fases`: **134/0**; `npm run teste:central`, `npm run teste:seguranca`
  e `npm run verificar:flags`: sem regressões.
- DOM em 1920 × 1080: nove rotas de prévia medidas com um único menu por tela,
  tipografia 14 px onde há `AdminShell` e `overflowX: 0`. Nenhum menu duplicado.
- Build local refeito com `.vercel/.env.preview.local` e
  `NEIA_EXCECAO_0144=2026-11-28-autorizada`: bundle limpo, sem referência a
  produção, uma chave publishable íntegra e hashes de 12 arquivos de
  homologação. Nenhum deploy, push, merge ou migration foi executado.
- **Pendências reais**: conferência autenticada (admin e atendente), capturas
  das rotas reais, F1-09 com pedido controlado, divergências de catálogo
  comercial e aprovação final do proprietário. Os estados de carregamento/negação
  de `/admin`, `/pdv` e `/producao` ainda renderizam sem sidebar própria; o menu
  aparece assim que a sessão é resolvida.
