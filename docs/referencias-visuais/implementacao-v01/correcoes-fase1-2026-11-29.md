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
- **Menu lateral**: PDV e Produção agora passam `menuCentralAtendente` ao
  `AdminShell`, mesma fonte única já usada por Dashboard e Administração. A
  opção aparece somente para `admin` ou `atendente`, sem liberar módulos para
  não autorizados. A estrutura, paleta, largura e identidade aprovadas no
  commit `07b96de` permanecem inalteradas.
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
