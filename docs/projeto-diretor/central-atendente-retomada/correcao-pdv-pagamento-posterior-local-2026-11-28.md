# Correção local do P0 do PDV — pagamento posterior (28/11/2026)

## Estado

Trabalho **local**, na branch `correcoes-homologacao-funcional` (HEAD inicial
`65ee2cf`), originado do checkpoint publicado `79609a2` da branch
`resgate-visual-h01-h07-codex`. Nenhum push, deploy, migration remota, RPC,
permissão, alteração de dados ou acesso à produção foi executado. A homologação
oficial permanece no checkpoint já publicado e aguarda autorização para esta
correção.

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

## Complemento P0 — aceite operacional no PDV

O pedido registrado por funcionário autorizado no PDV agora nasce
**operacionalmente aceito**, sem ação manual posterior na Central:

- a criação atômica da 0095 continua gravando `actor`, `user_id` e
  `criacao_atomica:pdv`; nenhum papel ou capacidade foi ampliado;
- o PDV reutiliza `executarAceiteAtendente`, adaptador único da RPC canônica
  `aceitar_pedido_atendente` (0084), com autor `{ id: user?.id, papeis: roles }`;
- a 0084 grava `aceito_em_atendente` e `aceito_por` **sem alterar** status,
  pagamento, agendamento, prioridade ou produção;
- reenvio da mesma chave devolve `conflito`, tratado como pedido já aceito;
- falha real do aceite **não** é disfarçada: o pedido permanece registrado e o
  aviso informa que a Central precisará aceitar manualmente.

O aceite não inicia nem conclui a preparação. Na visão canônica, o pedido aceito
sai de **Em análise** e entra em **Em produção** como **Aguardando preparo**
(`estaEmPreparo=false`); somente a ação explícita da produção muda esse estado.
Pedidos do site preservam o aceite manual obrigatório e o alerta sonoro de
“aguardando aceitação” até o reconhecimento. Pagamento não determina conclusão
operacional: pago, parcial e pendente seguem para a fila; a retirada continua
exigindo confirmação do saldo e da entrega efetiva. Nenhum evento financeiro ou
de aceite é duplicado.

Limite técnico registrado: o aceite é chamado pelo frontend após a criação e,
portanto, não é atômico com ela. Um aceite imutável e específico de “origem PDV”
exigiria alteração de RPC/migration, sem autorização nesta etapa. Por isso a
falha é informada ao operador em vez de ser simulada como sucesso.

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
| `npm run typecheck` | 0 erros |
| `npm run teste:pdv-pagamento-posterior` | 38 asserções OK |
| `npm run teste:pdv-estado-interface` | `ENSAIOS_INTERFACE_PDV_OK` (11 cenários, cliques reais) |
| `npm run teste:pdv-0144-integracao` | 25 asserções OK |
| `npm run teste:pdv-atomico-adaptador` | 30 asserções OK |
| `npm run teste:correcoes-homologacao` | 19 testes OK |
| `npm run teste:pdv-atomico-proposta` | 13 testes OK |
| `npm run teste:recebimento-balcao` | 14 testes OK |
| `npm run teste:central` | OK, incluindo 5 asserções do complemento P0 |
| `npm run teste:aceite-local` | 7 cenários e verificações estáticas OK |
| `npm run teste:producao` | OK |
| `npm run teste:seguranca` | 32 testes OK |
| `npm run verificar:flags` | 6 testes OK |
| `npm run verificar:auth` | 3 testes OK |
| `npm run build` (flag 0144 `on`) + `node scripts/verificar-bundle-pdv-0144.mjs --esperar=on --dir=.output/public` | bundle atômico sem legado |
| `npm run build:homolog` (com flag 0144 `off`) | bundle limpo: homologação, chave íntegra, 0 referências de produção |
| `powershell -File scripts/central-pg17/ensaio-final-0145.ps1 -Scratch <fora-do-erp>` | `ENSAIO_FINAL_0145_OK` |

O arquivo `.vercel/.env.preview.local` permanece com `VITE_FF_PDV_CONTRATO_0144=on`;
a barreira de publicação o bloqueia corretamente. Para o build de homologação
acima, apenas o processo local foi ajustado para `off`, sem editar arquivo de
ambiente. Nenhum deploy foi feito.

O ensaio PostgreSQL 17 descartável executou, na ordem: stub, 0142, 0144, 0145,
suíte legada da 0144 (modo padrão intacto), nova suíte 0145 e reversão com
ledger preservado. Cenários cobertos: R$ 94,90 sem evento; saldo R$ 319,80 do
resumo financeiro preservado; parcial de R$ 60,00 com saldo R$ 34,90; duas
formas; repetição sem duplicidade; dinheiro com troco de R$ 10,00 no ensaio
parcial; caixa fechado; soma acima do total; modo inválido; linha sem
confirmação. Nenhuma conexão remota foi aberta.

## Arquivos alterados nesta etapa

- `src/routes/pdv.tsx` — estado do pagamento, modo de recebimento, aceite
  automático e botão único **Registrar pedido**;
- `src/lib/pdv-recebimento.ts` — `valorAutomatico`,
  `pagamentosAoAlternarModo` e validações puras;
- `scripts/central-pedidos.test.mjs` — mapeamento operacional do PDV aceito;
- `scripts/correcoes-homologacao.test.mjs` — guardas P0.13;
- `scripts/pdv-pagamento-posterior.test.mjs` — asserção da transição de modo;
- `scripts/pdv-estado-pagamento-interface.test.mjs` (novo) — 11 cenários com
  cliques reais no componente real;
- `scripts/fixtures/` (novo) — sessão, Supabase e `AdminShell` fictícios;
- `src/isolated-pdv-pagamento/` (novo) — entrada Vite isolada do PDV real;
- `package.json` — script `teste:pdv-estado-interface`;
- este relatório.

Reaproveitados, sem alteração: `src/lib/atendente-aceite.ts`,
`src/lib/pdv-venda-atomica.ts`, as migrations 0084, 0095 e 0145 e os testes da
etapa anterior. Nenhuma migration, RPC, permissão, flag de ambiente ou arquivo
de configuração remota foi modificado.

### Git status antes do checkpoint

```
 M package.json
 M scripts/central-pedidos.test.mjs
 M scripts/correcoes-homologacao.test.mjs
 M scripts/pdv-pagamento-posterior.test.mjs
 M src/lib/pdv-recebimento.ts
 M src/routes/pdv.tsx
?? scripts/fixtures/
?? scripts/pdv-estado-pagamento-interface.test.mjs
?? src/isolated-pdv-pagamento/
```

A modificação preexistente em `supabase/.temp/cli-latest` foi preservada e não
entra no checkpoint.

## Resultado visual e pendências

Não houve publicação nem conferência visual em homologação nesta etapa; a
validação foi comportamental no componente real, com cliques reais em servidor
Vite isolado, além de testes puros, guardas estáticas e builds locais. Nenhuma
venda, aceite, pagamento ou fechamento de caixa foi executado em banco remoto.

Pendências reais:

1. autorização do proprietário para aplicar a 0145 no destino homologado;
2. decisão coordenada sobre a flag 0144 no ambiente de homologação (o arquivo
   de preview a mantém ligada e a barreira de publicação a bloqueia);
3. publicação coordenada do novo bundle no alias oficial;
4. conferência manual do fluxo `Pagar na retirada` e da chegada do pedido em
   **Em produção / Aguardando preparo** no endereço oficial;
5. validação com perfil `atendente` depende de UUID e autorização;
6. se for exigido aceite atômico com a criação e auditoria imutável específica
   de “origem PDV”, será necessária alteração de RPC/migration autorizada;
7. aprovação definitiva da Fase 1 continua pendente.
