# Classificação do fluxo financeiro geral — 28/11/2026

## Estado

Correção **validada localmente e documentada antes de publicar**. Nenhuma
alteração remota, migration, deploy, alias ou escrita em banco foi executada
nesta etapa. Produção `ruioyioynwwwiqbjznoa` permanece intacta. O alias oficial
de homologação continua apontando para o deployment anterior; o deployment de
prévia criado para a correção P0 do PDV ainda não foi promovido.

## Causa confirmada

O gráfico **“Fluxo de Caixa (últimos 6 meses)”** em `src/routes/financeiro.tsx`
alimentava as barras com `entradasCentavos` e `saidasCentavos` de
`montarFluxoCaixaMensal`. Esses campos representam o **caixa físico**: incluem
suprimento como entrada e sangria como saída.

Os indicadores operacionais e a DRE já usavam visões depuradas
(`entradasOperacionaisCentavos` e exclusão de `sangria`/`suprimento`). Existia,
portanto, divergência entre o gráfico geral e o restante do Financeiro.

Resposta à dúvida sobre os R$ 50,00: **sim, o suprimento estava sendo incluído
indevidamente como entrada no gráfico geral**, da mesma forma que a sangria de
R$ 20,00 aparecia como saída. Nenhum dos dois é receita ou despesa consolidada.

## Correção aplicada

- `src/lib/financeiro.ts`
  - nova função pura `ehTransferenciaInternaCaixa(categoria)`, com as categorias
    `sangria` e `suprimento`;
  - `FluxoCaixaMensal` passa a expor `saidasOperacionaisCentavos`, simétrico ao
    `entradasOperacionaisCentavos` já existente;
  - `entradasCentavos`, `saidasCentavos`, `entradasContasCentavos`,
    `saidasContasCentavos`, `trocoCentavos` e `resumoCaixaSessao` **permanecem
    inalterados**: continuam descrevendo o caixa físico;
  - DRE reutiliza a mesma classificação, sem duplicar regras.
- `src/routes/financeiro.tsx`
  - o gráfico passa a plotar `entradasOperacionaisCentavos` e
    `saidasOperacionaisCentavos`;
  - texto explicativo abaixo do gráfico deixa explícito que transferências
    internas ficam apenas no caixa físico.

## Regras observadas

| Situação | Tratamento no fluxo financeiro geral | Tratamento no caixa físico |
| --- | --- | --- |
| Recebimento efetivo de cliente | Entrada | Entrada |
| Pagamento externo (despesa/insumo) | Saída | Saída, quando em dinheiro |
| Suprimento de recursos internos | **Não entra** | Entrada |
| Sangria para cofre/conta própria | **Não sai** | Saída |
| Troco | Compõe o líquido do recebimento, sem nova dedução | Aparece nas visões bruta e líquida, sem duplicidade |
| Despesa paga com dinheiro sangrado | Saída externa própria, lançada uma única vez | Sangria e pagamento externo são eventos distintos |

A RPC `registrar_movimento_caixa` não possui parâmetro de destino/origem, e
`conta_pagamento_eventos` não registra para qual cofre ou conta própria a
sangria foi destinada. A classificação usa a categoria canônica (`sangria` e
`suprimento`), de forma conservadora: nenhuma transferência interna é promovida
a receita ou despesa por inferência. Se a sangria quitar uma despesa, a despesa
deve ser registrada separadamente como conta externa; o sistema **não** converte
a sangria automaticamente nem duplica o lançamento.

## Integridade da sessão validada

A sessão aberta `2d75be05-f4a8-4199-8f3e-4292df5de328` continua com:

- saldo inicial R$ 100,00;
- entradas líquidas R$ 239,80 (inclui R$ 50,00 de suprimento no caixa físico);
- saídas líquidas R$ 20,00 (sangria no caixa físico);
- entradas brutas R$ 244,90; saídas brutas R$ 25,10; troco R$ 5,10;
- **saldo R$ 319,80**.

No gráfico geral da mesma competência, os valores passam a ser: entradas
R$ 189,80 (dois recebimentos efetivos) e saídas R$ 0,00. A diferença em relação
ao extrato é exclusivamente a classificação, não uma alteração de dados.

O troco continua deduzido uma única vez na RPC canônica da 0142
(`valor_centavos` é o líquido; `troco_centavos` é informativo). Nenhum consumidor
subtrai `trocoCentavos` de `entradasCentavos`.

## Validação local

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | OK |
| `npm run teste:correcoes-homologacao` | 18/18 |
| `node --test scripts/dashboard-a01.test.mjs scripts/financeiro-parciais-modelo.test.mjs` | 37/37 |
| `npm run teste:pdv-pagamento-posterior` | 36 asserções OK |
| `npm run teste:pdv-0144-integracao` | 25 asserções OK |

Novos cenários cobertos:

1. sessão exata da homologação: extrato físico mantém R$ 239,80 / R$ 20,00 /
   R$ 319,80 e troco R$ 5,10, enquanto o fluxo geral mostra R$ 189,80 / R$ 0,00;
2. sangria seguida de despesa externa: caixa registra R$ 40,00 de saídas, o
   fluxo geral registra apenas R$ 20,00 e a DRE registra a despesa uma vez;
3. guarda estática no teste de homologação impede que o gráfico volte a usar
   `entradasCentavos`/`saidasCentavos`.

## Publicação

Concluída **somente em homologação**. Nenhuma migration, escrita remota em banco,
venda de teste, fechamento de caixa ou alteração em produção foi executada.

| Etapa | Resultado |
| --- | --- |
| Commit e checkpoint local | `ab76528`, tag `checkpoint-classificacao-fluxo-financeiro-2026-11-28`. |
| Push controlado | Fast-forward na branch oficial com auto-deploy bloqueado e restaurado para `null`; sem force push; branch alinhada `0 0`. |
| Build limpo | `vercel build --target preview` com o ambiente oficial de homologação e `NEIA_EXCECAO_0144=2026-11-28-autorizada`. |
| Barreiras locais | Destino/ambiente, flags, autenticação HTTP 200, bundle com chave `1f2315807669`, 0 referências de produção, 0 JWTs truncados e contrato atômico 0144 preservado. |
| Deployment de prévia | `dpl_2gPE9NkfjAArN3zvR8bjsXZK9haK`, URL `https://erp-neia-salgados-ch9mcnfv1-luiz988061337-3147s-projects.vercel.app`, `READY`, proteção `vercel_authentication` preservada. |
| Validação da prévia | 39 assets idênticos ao artefato local (hash SHA-256), chave publishable íntegra, marcadores do P0 e do fluxo financeiro presentes, zero marcas legadas/produção. |
| Alias oficial | Movido de `dpl_FyqhTFXYiU9BLARizNrhgEoyhfhc` para `dpl_2gPE9NkfjAArN3zvR8bjsXZK9haK`; `target=preview`, `READY`; assets-chave conferidos diretamente no endereço fixo. |
| Produção | Intacta: `erp-neia-salgados.vercel.app` → `dpl_DK144zp5kG9FSsL4J5HdniQ34Ukk`, `target=production`, `READY`. |

Checkpoint de publicação: `checkpoint-publicacao-classificacao-fluxo-2026-11-28`.
A recuperação imediata do alias continua disponível em
`dpl_47h7iWvjccEd2a7M2QoSgYP3XmZR`.
