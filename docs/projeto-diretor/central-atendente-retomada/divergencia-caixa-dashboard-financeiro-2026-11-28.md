# Divergência Dashboard × Financeiro Premium — apuração por sessão (28/11/2026)

## Estado e limites

- Branch local isolada: `correcoes-homologacao-funcional`, base `f6e576f` (checkpoint publicado `c086572` preservado).
- Homologação: `lflzlcqinarrcgncafol`, `NEIA_AMBIENTE=homologacao`, `VITE_DEMO_PREVIEW=0`, alias fixo inalterado.
- Produção `ruioyioynwwwiqbjznoa`: **intacta**. Nenhum push, deploy, migration, escrita remota, concessão de papel ou fechamento de caixa nesta rodada.
- A sessão aberta do PDV 0144 **não foi fechada**; nenhum pedido, ledger ou histórico foi reescrito; não houve backfill artificial.
- Publicação depende de autorização expressa do proprietário.

## Causa confirmada

O Dashboard já usava `montarFluxoCaixaMensal`, que conta `public.pedido_pagamento_eventos` (ledger 0106/0139/0142/0144) em `entradasCentavos`. O Financeiro Premium e o cálculo do fechamento, por outro lado, somavam apenas `entradasPedidosCentavos + entradasContasCentavos` e `saidasContasCentavos`, omitindo os recebimentos efetivos em dinheiro do ledger.

Dados da validação manual (pedidos #1014 e #1015, R$ 94,90 cada, retirada sem telefone, dinheiro no balcão; #1015 com R$ 100,00 entregues e R$ 5,10 de troco):

| Grandeza | Valor |
| --- | ---: |
| Saldo inicial | R$ 100,00 |
| Recebimentos em dinheiro (ledger) | R$ 189,80 |
| Suprimento | R$ 50,00 |
| Sangria | R$ 20,00 |
| **Entradas da sessão** | **R$ 239,80** |
| **Saídas da sessão** | **R$ 20,00** |
| **Saldo correto** | **R$ 319,80** |

Diferença observada no Financeiro: R$ 189,80 = R$ 319,80 − R$ 130,00 (valor que restava após ignorar o ledger).

## Correções locais

### Fonte única da sessão

- `src/lib/financeiro.ts`: `resumoCaixaSessao(fluxo, saldoInicial)` passa a ser a única apuração de entradas, saídas e saldo; `EventoPagamentoPedidoCaixa` lê `caixa_sessao_id`; `montarFluxoCaixaMensal` aceita `caixaSessaoId` e não mistura eventos 0144 de outras sessões. Eventos legados sem sessão continuam admitidos pela janela temporal.
- `src/lib/dashboard-a01-dados.ts`: consulta os campos efetivos/entregue/troco/sessão e usa `resumoCaixaSessao`; saldo deixa de ser recalculado com soma parcial.
- `src/routes/financeiro.tsx`: cards, resumo e `esperado` do fechamento usam a mesma função; `antesDe` limita o fluxo ao instante atual; rótulos passam a dizer “recebimentos e suprimentos em dinheiro” e “dinheiro retirado no período”. O responsável da sessão passa a ter fallback honesto por RLS (nome do próprio usuário ou identificador curto com aviso de que o nome não é visível), sem burlar `profiles`.

### PDV (recebimento efetivo)

- `novoPagto` não presume valor entregue ao selecionar dinheiro; troco é calculado por linha e total antes da finalização, com `step="0.01"` e valores em reais via `brl()`.
- Finalização exige confirmação explícita **Recebi agora** também para dinheiro; o adaptador 0144 continua gravando o evento com `valor_entregue_centavos` informado, sem chamada à RPC legada.
- Consulta de caixa aberto/fechado no cabeçalho; “Pagamento fechado” não aparece com comanda vazia (“Comanda vazia”); nota distingue recebimento no balcão de pagamento na retirada.
- Dividido, parcial, idempotência e confirmação de Pix/cartão permanecem inalterados. Pix/cartão não incrementam o caixa físico.

### Central da Atendente

- `src/components/central-pedidos.tsx`: o detalhe do pedido exibe, pela fonte canônica do ledger, preferência original × forma efetiva, recebido líquido, estornos, troco previsto × registrado, saldo pendente e situação. Quando o perfil não pode ler o ledger, a mensagem é explícita e nenhum valor é presumido.
- Aceitar ou encaminhar à produção **não registra pagamento**; o texto está visível no mesmo resumo. Troco na tela de recebimento passa a ser rotulado como “previsto” até a confirmação.
- Kit Reunião permanece com `composição operacional não cadastrada` e `combos não registrados na produção`: nenhum sabor/quantidade foi inferido do nome e nenhuma baixa física foi feita.

## Regras preservadas

- Dinheiro entra no caixa quando efetivamente recebido, independentemente do status operacional do pedido.
- Suprimento não é faturamento; sangria não é automaticamente despesa; troco não é receita.
- Pagamento pendente, parcial, efetivo e estornado continuam conceitos distintos, sem duplicidade.
- Entregas com repasse do motoboy entram no caixa físico somente após conferência e recebimento efetivo; nada foi alterado nesse fluxo.
- Layout aprovado do menu lateral, rotas, cores, 224 px e demais funcionalidades publicadas permanecem intactos.

## Testes locais executados

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | OK |
| `npm run teste:correcoes-homologacao` | 13/13 (inclui P0.05–P0.07) |
| `npm run teste:recebimento-balcao` | 14/14 |
| `npm run teste:central` | todos OK |
| `node --test scripts/dashboard-a01.test.mjs scripts/financeiro-parciais-modelo.test.mjs` | 35/35 |
| `npm run teste:pdv-0144-integracao` / `npm run teste:pdv-atomico-adaptador` | 25 + 30 asserções OK |
| `npm run teste:seguranca` | 32/32 |
| `npm run verificar:flags` | 6/6 |
| `npm run teste:verificar-bundle` | 4/4 |
| `npm run build` | OK (artefato local, não publicado) |

Casos cobertos pelo novo teste P0.05/P0.06: sessão exata do homologado (entradas R$ 239,80, saídas R$ 20,00, saldo R$ 319,80); pedido pendente não entra; parcial conta somente o recebido; Pix fora do caixa físico; evento de outra sessão não contabilizado; troco de R$ 5,10 não vira receita.

### Build de homologação

`npm run build:homolog` foi **bloqueado corretamente** nesta worktree: o terminal herdava `VITE_SUPABASE_URL` e uma chave publishable legada (36 caracteres), e não há aqui a chave oficial `sb_publishable_...` do Preview. Nenhuma credencial foi inventada, impressa ou versionada. A barreira foi avaliada separadamente com URL/projeto/ambiente/demo lidos de `.env.homolog.local`, flag 0144 ligada com a exceção autorizada e chave sintática apenas para validar formato: **`build de homologação autorizado`**. O build real de publicação deve rodar no ambiente oficial com a chave íntegra e conferir `0` referências de produção no bundle.

Leitura HTTP anônima ao alias fixo retornou a tela de acesso do Vercel, não o bundle do ERP; não houve tentativa de autenticação nem alteração de deployment. A conferência final da versão publicada depende do proprietário.

## Pendências reais

1. Autorização expressa para publicar a correção no alias fixo de homologação, com a chave publishable oficial no ambiente de build.
2. Conferência manual pelo proprietário: Financeiro Premium e Dashboard com R$ 239,80 / R$ 20,00 / R$ 319,80; fechamento com o mesmo esperado; sessão atual permanece aberta até decisão dele.
3. UUID da conta Auth com perfil `atendente` continua pendente; testes com administrador não substituem a validação pelo perfil real.
4. Capacidade `executar_financeiro`, composição canônica do Kit Reunião e ativo aprovado da Coca-Cola 2L seguem como pendências já registradas, sem alteração nesta rodada.
