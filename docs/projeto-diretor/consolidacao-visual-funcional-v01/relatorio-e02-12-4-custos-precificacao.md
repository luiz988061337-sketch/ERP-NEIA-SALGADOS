# E02.12.4 (3/4) — Composição de custos e precificação

**Base:** `2eedb40` — tag `checkpoint-e02-12-4-receitas-rendimentos`
**Branch:** `consolidacao-visual-funcional-v01`
**Natureza:** camada funcional de cálculo (pura) + preparação técnica. **Nenhuma migration, gravação remota, alteração de preço ou de layout.**

## 1. Situação de partida

- Item 1/4 concluído (custo desconhecido ≠ zero, rendimento 1 sinalizado, precificação não cai por falha de fichas).
- Item 2/4 concluído parcialmente: cálculo de receitas-base implementado em `src/lib/receitas-base.ts`; persistência depende de migrations futuras, **não executadas**.
- `src/lib/precificacao.ts` mantém as fórmulas aprovadas (custo direto, rateio, preço sugerido, margem, selo, kit).
- CMV real e Financeiro Premium permanecem intocados.

## 2. O que foi implementado

Novo módulo **`src/lib/custos-precificacao.ts`** (puro, sem React, sem banco, sem localStorage):

- `montarComposicao(entrada, opcoes?)` — composição individual por produto e modalidade.
- `calcularComboComposicao(entrada)` — combo/kit a partir dos componentes efetivos.
- `custosPorQuantidade(custoUnitario)` — unidade, 50 e 100.

Cada linha de custo carrega **origem** (`confirmado`, `estimado`, `parcial`, `desconhecido`, `nao_aplicavel`), **grupo** (insumo, embalagem, mão de obra, óleo, energia, outros, rateio, taxa) e **classificação** (direto, indireto, fixo, variável).

### Status consolidado

| Status | Critério |
|---|---|
| `confirmado` | todas as linhas aplicáveis confirmadas |
| `estimado` | todas presentes, ao menos uma estimada, nenhuma desconhecida/parcial |
| `parcial` | alguma linha desconhecida ou parcial, ou duplicidade detectada |
| `desconhecido` | insumos sem ficha/receita ou nenhum custo conhecido |

Margem e preço sugerido **só** são exibidos como válidos quando `status` é `confirmado`/`estimado`; em `parcial`/`desconhecido` a margem é `null` e `podeAplicarPreco = false`. A aplicação continua separada: `podeAplicarPreco` é apenas um sinal; o módulo **não grava preço**.

## 3. Fórmulas e critérios

### Custo

```
custoTotal      = Σ linhas conhecidas que compõem o custo (inclui rateio fixo)
custoDireto     = Σ linhas "direto"
custoIndireto   = Σ linhas "indireto"
custoFixo       = Σ linhas "fixo" (rateio + outros)
custoVariavel   = Σ linhas "variavel" (insumos, embalagem, mão de obra, óleo, gás/energia)
custo50         = custoTotal × 50
custo100        = custoTotal × 100
```

- **Perdas**: já vêm dentro do custo da ficha/receita (`custoInsumos`, `calcularProduto`). O módulo apenas informa `perdasJaIncluidas`; **não soma de novo**.
- **Taxa comercial**: `taxaValor = preço × taxa%`; fica **fora** do custo total e entra apenas na margem.
- **Rateio fixo**: entra uma única vez em `custoTotal`; não é reaplicado como despesa variável.

### Preço e margem

```
receitaLiquida        = preçoConsiderado − taxaValor
margemContribuicao    = receitaLiquida − custoVariavel
margemAposRateio      = receitaLiquida − custoTotal
margem%               = margemAposRateio ÷ preço
markup%               = (preço − custoTotal) ÷ custoTotal × 100
markupMultiplicador   = preço ÷ custoTotal
preço mínimo          = custoTotal ÷ (1 − taxa%)      (equilíbrio, margem 0)
preço sugerido        = custoTotal ÷ (1 − margem% − taxa%)   (fórmula 0076 preservada)
```

Margem (sobre preço) e markup (sobre custo) são expostos em campos distintos, com teste demonstrando que não são iguais.

### Classificação adotada

| Linha | Grupo | Classificação | Conta no custo | Conta no variável |
|---|---|---|---|---|
| Insumos (ficha/receita) | insumo | direto/variável | sim | sim |
| Embalagem | embalagem | direto/variável | sim | sim |
| Mão de obra (por unidade) | mao_obra | direto/variável | sim | sim |
| Óleo de fritura | oleo | direto/variável | sim (só fritura) | sim |
| Gás/energia | energia | direto/variável | sim (frito/assado) | sim |
| Outros custos operacionais | outros | indireto/fixo | sim, se informado | não |
| Rateio de fixos | rateio | indireto/fixo | sim | não |
| Taxa comercial | taxa | variável | **não** | **não** |

## 4. Modalidades comerciais

- **Congelado**: óleo e gás/forno ficam `nao_aplicavel`; embalagem, insumos, mão de obra de separação e rateio continuam. Teste garante que o congelado não recebe fritura/forno.
- **Frito / porção 50 / porção 100**: óleo e energia entram quando informados; sem valor informado ficam `desconhecido`, nunca zero.
- **Assado**: energia de forno entra se informada; ausência é `desconhecido` (“custo de forno não configurado”).
- **Combo / monte seu combo / kit**: usa `calcularComboComposicao`; soma componentes efetivos + embalagem do combo, sem custo físico independente. Componente repetido é sinalizado e contado uma vez.
- **Custo de 50/100**: multiplicação do unitário; embalagem específica de porção deve ser informada à parte (não inventada).

## 5. Fontes de dados utilizadas

- `resumirFicha` (`src/lib/fichas.ts`) — insumos, perdas e pendências da ficha.
- `calcularProduto`/`apropriarReceita` (`src/lib/receitas-base.ts`) — massas/recheios compartilhados.
- `precoSugerido` (`src/lib/precificacao.ts`) — fórmula aprovada da migration 0076.
- Valores operacionais informados pelo chamador: embalagem, mão de obra, óleo, gás/energia, outros, rateio, taxa.
- Preço comercial **lido apenas como referência de simulação**; nunca alterado.
- Banco continua sendo a fonte canônica; nenhum dado é persistido pelo módulo.

## 6. Testes

`npm run teste:e02-12-4-custos` — **58 verificações**, todas passando:

- custo completo confirmado e custo parcial/desconhecido;
- zero não vira custo confirmado;
- receita compartilhada em mais de um produto, sem duplicidade;
- rateio fixo uma vez, taxa fora do custo;
- congelado × frito (óleo/gás);
- custo de 50 e 100;
- combo com componentes de custos diferentes e componente repetido;
- margem × markup;
- alteração de custo refletida na simulação;
- preço real preservado e preço simulado separado;
- bloqueio de cálculo definitivo com dados insuficientes;
- perda já embutida não somada duas vezes.

Regressões: `teste:e02-12-4-fichas`, `teste:e02-12-4-receitas`, `teste:insumos`, `teste:precificacao`, `typecheck`, `git diff --check` — todas passando.

## 7. Dependências de persistência

1. **Receitas-base** (item 2/4): tabelas e backfill ainda **não autorizados**; o cálculo já aceita o catálogo, mas não há cadastro persistido.
2. **Confirmação de custo**: sem `insumos.custo_informado`, o módulo trata custo > 0 como `estimado`; `confirmado` exige flag do chamador. Migration proposta no relatório do item 2/4.
3. **Confirmação de rendimento**: sem `fichas_tecnicas.status_rendimento`, rendimento informado não pode ser marcado como confirmado no banco.
4. **Custo no consumo**: sem `insumo_movimentacoes.custo_unitario`, CMV real continua não apurável (item 4/4).
5. **Modalidade por produto/modalidade de preço**: a modalidade é fornecida ao cálculo; persistir preço por modalidade é responsabilidade do catálogo comercial existente, não desta etapa.
6. **Fator de conversão por insumo** (óleo, embalagem etc.): continua dependente de migration.

Não foi criada nenhuma migration nesta etapa.

## 8. Dados ainda necessários do proprietário

- FT-002: peso da embalagem Fermix, quantidade final de farinha, rendimento.
- Metodologia das colheres da FT-001 (peso por colher).
- Recheios compartilhados/específicos e rendimentos.
- Rendimento final por produto (massa ≠ produto final).
- Custos reais de óleo, gás/energia, mão de obra e custos fixos mensais.
- Embalagem por modalidade (unidade, 50, 100, congelado, combo/kit).
- Composições e preços reais dos combos prontos e do “monte seu combo”.
- Confirmação de quais produtos são vendidos congelados e quais são preparados.

## 9. Limitações e conclusão

- **Implementação funcional:** camada de cálculo pura, testada, com status de custo, composição por modalidade, margem × markup, simulação e bloqueios.
- **Preparação técnica:** integração persistida (receitas compartilhadas, confirmação de custo/rendimento, custo no consumo) depende de migrations ainda não autorizadas.
- A UI de precificação existente **não foi reconstruída**; nenhum preço comercial foi alterado.
- **Não se declara precificação real concluída** enquanto custos e rendimentos reais não forem confirmados.

## 10. Arquivos e Git

Novos:
- `src/lib/custos-precificacao.ts`
- `scripts/custos-precificacao-e02-12-4.test.mjs`
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/relatorio-e02-12-4-custos-precificacao.md`

Alterado:
- `package.json` (script `teste:e02-12-4-custos`).

Checkpoint: `checkpoint-e02-12-4-custos-precificacao`.
Itens 4/4, E02.12.5 e E03 não iniciados.
