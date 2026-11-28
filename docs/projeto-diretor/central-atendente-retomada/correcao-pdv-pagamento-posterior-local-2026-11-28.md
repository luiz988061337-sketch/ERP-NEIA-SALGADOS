# Correção local do P0 do PDV — pagamento posterior (28/11/2026)

## Estado

Trabalho **local**, sobre o checkpoint publicado `79609a2` da branch
`resgate-visual-h01-h07-codex`. Nenhum push, deploy, migration remota, alteração
de dados ou acesso à produção foi executado. A homologação oficial permanece no
checkpoint já publicado e aguarda autorização para esta correção.

## Causa do bloqueio

O validador do PDV tratava toda linha `dinheiro` como recebimento obrigatório:

- `src/routes/pdv.tsx` exigia “Recebi agora” antes de finalizar qualquer venda;
- o adaptador `src/lib/pdv-venda-atomica.ts` validava toda linha não dinheiro com
  `confirmado === true` e toda linha dinheiro com valor entregue;
- a RPC 0144 exigia que a soma de `p_pagamentos` fechasse com o total.

Consequência: um pedido de R$ 94,90 para pagamento na retirada não podia ser
registrado. A interface também mostrava “Pagamento fechado” como se houvesse
quitação.

## Separação dos três momentos

1. **Registrar pedido** — `Pagar na retirada` envia `modo_recebimento=retirada`,
   `pagamento_imediato=false`, `p_pagamentos=[]` (ou somente adiantamentos
   efetivos), `caixa_sessao_id=null`. O pedido nasce `pendente`; nenhum evento
   financeiro é gravado; o caixa não é movimentado. A forma prevista continua em
   `forma_pagamento` e nas observações.
2. **Receber efetivamente** — `Receber agora` no PDV usa a RPC canônica da 0142
   pela 0144/0145. A Central da Atendente continua sendo o ponto de recebimento
   posterior. Parciais e múltiplas formas são permitidos; cada linha usa a chave
   estável `pdv:<pedido>:<linha>`, distinta da chave `balcao:` da Central.
3. **Concluir retirada** — fluxo da Central permanece inalterado: aceite,
   encaminhamento e retirada não registram pagamento por si mesmos.

O rótulo da comanda passou a ser **Aguardando pagamento** quando há saldo, com
**Já recebido**, **Saldo restante** e campos monetários identificados em reais.
Quando o modo é retirada, o botão passa a ser **Registrar pedido**. A mensagem
antiga que exigia recebimento em dinheiro foi removida.

## Minuta SQL local

`drizzle/migrations/0145_pdv_pagamento_posterior.sql` substitui **somente o
corpo** de `registrar_venda_pdv_atomica(uuid, jsonb, jsonb, jsonb, uuid)`. A 0144
não é reaplicada.

- `modo_recebimento='agora'`: mantém a soma exatamente igual ao total e exige
  confirmação efetiva de cada linha;
- `modo_recebimento='retirada'`: aceita zero, parcial ou múltiplas linhas
  confirmadas; a soma não pode ultrapassar o total; o saldo fica pendente;
- dinheiro com recebimento efetivo continua exigindo caixa aberto; Pix/cartão
  não dependem do caixa;
- pedido pré-existente do fluxo antigo continua recusado como `ja_criado_legado`;
- nenhuma capacidade ou papel é ampliado; a RPC canônica da 0142 continua sendo
  a única escritora do ledger.

A minuta não foi aplicada. Aplicação futura depende de autorização expressa,
backup recuperável, janela coordenada e destino declarado (`lflzlcqinarrcgncafol`).

## Testes executados

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | OK |
| `npm run teste:pdv-pagamento-posterior` | 36 asserções OK |
| `npm run teste:pdv-0144-integracao` | 25 asserções OK |
| `npm run teste:pdv-atomico-adaptador` | 30 asserções OK |
| `npm run teste:correcoes-homologacao` | 18 testes OK |
| `npm run teste:pdv-atomico-proposta` | 13 testes OK |
| `npm run teste:recebimento-balcao` | 14 testes OK |
| `npm run teste:central` | OK |
| `npm run teste:aceite-local` | OK |
| `npm run teste:seguranca` | 32 testes OK |
| `npm run verificar:flags` | 6 testes OK |
| `powershell -File scripts/central-pg17/ensaio-final-0145.ps1 -Scratch <fora-do-erp>` | `ENSAIO_FINAL_0145_OK` |

O ensaio PostgreSQL 17 descartável executou, na ordem: stub, 0142, 0144, 0145,
suíte legada da 0144 (modo padrão intacto), nova suíte 0145 e reversão com
ledger preservado. Cenários cobertos: R$ 94,90 sem evento; saldo R$ 319,80 do
resumo financeiro preservado; parcial de R$ 60,00 com saldo R$ 34,90; duas
formas; repetição sem duplicidade; dinheiro com troco de R$ 10,00 no ensaio
parcial; caixa fechado; soma acima do total; modo inválido; linha sem
confirmação. Nenhuma conexão remota foi aberta.

## Arquivos alterados

- `src/routes/pdv.tsx`
- `src/lib/pdv-recebimento.ts` (novo)
- `src/lib/pdv-venda-atomica.ts`
- `drizzle/migrations/0145_pdv_pagamento_posterior.sql` (nova minuta local)
- `scripts/pdv-pagamento-posterior.test.mjs` (novo)
- `scripts/correcoes-homologacao.test.mjs`
- `scripts/pdv-atomico-proposta.test.mjs`
- `scripts/central-pg17/ensaio-0145.test.sql` (novo)
- `scripts/central-pg17/ensaio-0145.verificar.sql` (novo)
- `scripts/central-pg17/ensaio-final-0145.ps1` (novo)
- `package.json`
- este relatório

A modificação preexistente em `supabase/.temp/cli-latest` foi preservada e não
entra no checkpoint.

## Resultado visual e pendências

Não houve publicação nem conferência visual em homologação nesta etapa; a
validação foi estática e comportamental, em memória e em banco descartável.

Pendências reais:

1. autorização do proprietário para aplicar a 0145 no destino homologado;
2. publicação coordenada do novo bundle no alias oficial;
3. conferência manual do fluxo `Pagar na retirada` no endereço oficial;
4. validação com perfil `atendente` depende de UUID e autorização;
5. aprovação definitiva da Fase 1 continua pendente.
