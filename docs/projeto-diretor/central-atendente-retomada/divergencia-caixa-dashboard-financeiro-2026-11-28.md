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
| `npm run teste:correcoes-homologacao` | 18/18 (inclui P0.05–P0.12) |
| `npm run teste:recebimento-balcao` | 14/14 |
| `npm run teste:central` | todos OK |
| `node --test scripts/dashboard-a01.test.mjs scripts/financeiro-parciais-modelo.test.mjs` | 35/35 |
| `npm run teste:pdv-0144-integracao` / `npm run teste:pdv-atomico-adaptador` | 25 + 30 asserções OK |
| `npm run teste:seguranca` | 32/32 |
| `npm run verificar:flags` | 6/6 |
| `npm run teste:verificar-bundle` | 4/4 |
| `npm run build:homolog` (ambiente oficial do Preview) | OK, bundle limpo, sem deploy |
| `npm run verificar:publicacao` | todas as barreiras locais OK, inclui HTTP 200 |

Casos cobertos pelo novo teste P0.05/P0.06: sessão exata do homologado (entradas R$ 239,80, saídas R$ 20,00, saldo R$ 319,80); pedido pendente não entra; parcial conta somente o recebido; Pix fora do caixa físico; evento de outra sessão não contabilizado; troco de R$ 5,10 não vira receita.

### Build de homologação

Na primeira rodada o `npm run build:homolog` foi bloqueado corretamente porque o terminal herdava configuração de produção e uma chave publishable legada de 36 caracteres; nenhuma credencial foi inventada ou impressa. Na complementação final, o build foi executado com o **ambiente oficial do Preview** (`.vercel/.env.preview.local`), a flag 0144 ligada e a exceção autorizada, após remoção do artefato anterior. Resultado:

- `arquivos verificados: 398`;
- homologação: 12 arquivos; produção: **0**;
- chaves publishable no bundle: **1**, hash curto `1f2315807669`, igual à oficial;
- header JWT truncado: **0**;
- `✔ bundle limpo`.

A barreira completa (`npm run verificar:publicacao -- --env=.vercel/.env.preview.local --dir=.vercel/output`) confirmou destino/ambiente, flags, `/auth/v1/settings` com **HTTP 200** e bundle limpo: **`publicação de homologação autorizada pelas barreiras locais`**. A leitura HTTP do alias fixo também respondeu **200**. Nenhum deploy, push ou alteração remota foi executado.

## Complementação final (checkpoint 67b1a83)

### Extrato detalhado e visão bruta

- `extratoCaixaSessao()` em `src/lib/financeiro.ts` deriva do mesmo ledger do fluxo: horário, pedido, tipo de movimento, valor entregue, troco, valor líquido, sinal e responsável. Suprimento e sangria vêm dos eventos de contas em dinheiro; eventos de outras sessões e meios não dinheiro são excluídos; pedido com conta ledger não é duplicado.
- O Financeiro Premium passou a exibir esse extrato na aba Caixa, com responsável resolvido por `profiles` sob RLS e rótulo comum `Nome não disponível para este perfil` quando o nome não é visível.
- `resumoCaixaSessao()` agora informa também entradas/saídas brutas e troco. Para a sessão de referência: **entradas brutas R$ 244,90**, **saídas brutas R$ 25,10**, troco R$ 5,10, saldo inalterado **R$ 319,80**. O troco entra do cliente e volta ao cliente: aparece nas duas visões brutas e **não é descontado duas vezes** no líquido.

### Janela Confirmar retirada e Central

- Já estavam implementados e foram apenas comprovados: as quatro formas efetivas (`dinheiro`, `pix`, `credito`, `debito`), múltiplos recebimentos com complementação de saldo, preservação de pedidos já quitados, verificação por chave idempotente e aceite/encaminhamento sem registro financeiro (`FORMAS_EFETIVAS`, `validarRecebimentoBalcao`, `registrarRecebimento`, `verificarTentativa`).
- A preferência original pode ser ajustada no próprio seletor antes do recebimento; o texto da janela deixa isso explícito. O campo gravado continua sendo a **forma efetiva**, sem alterar o pedido já criado nem burlar a guarda 0141.
- O cartão principal da Central agora mostra **troco previsto e troco registrado** pela fonte canônica, sem consultas na prévia visual.

### Modalidade e responsáveis

- Confirmada a semântica: `online` é **modalidade de confirmação do pagamento** (derivada no servidor para toda retirada), não canal de origem nem meio de pagamento. A aba Pagamento da H02 deixou de rotular o valor como “Online”/“Na entrega ou retirada” e passou a usar **“Modalidade de pagamento — Pagamento online (confirmação)”**. Nenhuma regra, migration, impressão ou liberação foi alterada.
- A origem comum dos nomes indisponíveis é a leitura de `profiles` sob RLS. Financeiro, ledger/H02 e Néia Inteligência já usam rótulos honestos; o Financeiro foi alinhado ao vocabulário comum. Nenhuma permissão ou consulta foi alterada.

### Segurança financeira

- `resumoCaixaSessao` permanece a fonte única em Dashboard, Financeiro e fechamento.
- Fallback legado de leitura de ledger no Financeiro foi removido: sem ledger, o caixa fica indisponível em vez de apurar saldo parcial.
- A barreira de build agora exige o hash curto oficial `1f2315807669`; os testes usam apenas o hash de uma chave fictícia, sem expor a oficial.
- Cobertos por testes: vínculo à sessão, ausência de duplicidade, parciais/múltiplos, dinheiro antecipado imediato, pedido pendente sem entrada fictícia, retirada quitada sem novo recebimento e fechamento com R$ 319,80.

## Pendências reais

1. Autorização expressa do proprietário para publicar no alias fixo de homologação. As barreiras locais já estão aprovadas; **nenhum push ou deploy foi executado nesta rodada**.
2. Conferência manual: Financeiro e Dashboard com R$ 239,80 / R$ 20,00 / R$ 319,80; extrato bruto R$ 244,90 / R$ 25,10; fechamento com o mesmo esperado. A sessão atual permanece aberta até decisão do proprietário.
3. UUID da conta Auth com perfil `atendente` continua pendente; testes com administrador não substituem a validação pelo perfil real.
4. Capacidade `executar_financeiro`, composição canônica do Kit Reunião e ativo aprovado da Coca-Cola 2L seguem como pendências já registradas, sem alteração nesta rodada.
