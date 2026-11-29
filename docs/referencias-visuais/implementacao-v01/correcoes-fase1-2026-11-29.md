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
