# E02.12.4 (2/4) — Receitas-base, massas compartilhadas e rendimentos

**Base:** `6416f88` — tag `checkpoint-e02-12-4-fichas-tecnicas-insumos`
**Branch:** `consolidacao-visual-funcional-v01`
**Natureza desta etapa:** diagnóstico + camada pura de cálculo testada. **Nenhuma migration foi criada ou aplicada** e nenhum registro real foi inserido.

## 1. Conclusão objetiva

O schema atual **não suporta receitas-base compartilhadas** de forma persistida:

- `fichas_tecnicas.produto_id` é `UNIQUE` (`0075_estoque_insumos.sql:45`): existe no máximo uma ficha por produto.
- `ficha_itens` só referencia `insumos` (`0075:53-60`): não existe item do tipo “sub-receita”.
- Não existe tabela de receitas, componentes, rendimento por status nem conversão por insumo.
- A baixa de estoque (`0075`/`0083`) expande apenas `ficha_itens → insumos`, então uma massa compartilhada não tem como ser consumida proporcionalmente.

Portanto, **não é possível declarar receitas compartilhadas operacionais** sem alteração estrutural autorizada. O que foi entregue nesta etapa é a **regra de cálculo pura e testada** que servirá de base para a migration proposta, sem simular persistência.

## 2. Estrutura existente aproveitada

| Recurso | Situação | Aproveitamento |
|---|---|---|
| `insumos` (`unidade_base`, `custo_medio`, categoria) | existe | ingredientes das receitas |
| `fichas_tecnicas` (rendimento, perda %, por cento) | existe | ficha do produto final |
| `ficha_itens` (insumo, quantidade, unidade) | existe | composição direta atual (legado) |
| `insumo_lotes` / `compras` | existe | custo médio por compras recebidas |
| `converterUnidade` (`src/lib/insumos.ts`) | existe | conversão kg/g, L/mL, un |
| `resumirFicha` / `custoInformado` (`src/lib/fichas.ts`) | existe (1/4) | custo desconhecido não vira zero |
| RLS de fichas/insumos (0083) | existe | base para as novas tabelas |

## 3. Implementado nesta etapa (sem banco)

Novo módulo **`src/lib/receitas-base.ts`** (puro, sem React, sem localStorage, sem persistência):

- `calcularReceita(id, catalogo)` — expande receita e sub-receitas, soma custos, aplica perda uma única vez por nível, devolve custo total, custo por unidade, pendências, duplicidades e erro.
- `apropriarReceita(id, quantidade, unidade, catalogo)` — apropriação proporcional (`consumo / rendimento`) com conversão de unidades compatíveis.
- `calcularProduto(consumos, catalogo)` — produto composto por uma ou mais receitas; devolve custo por unidade, 50 e 100 unidades.
- `receitasAfetadasPorInsumo(insumoId, catalogo)` — identifica fichas/receitas afetadas direta ou indiretamente por mudança de custo.
- Regras embutidas:
  - rendimento `confirmado` / `estimado` / `desconhecido`;
  - rendimento desconhecido **não** gera custo unitário;
  - rendimento estimado é calculado, mas sinalizado como não confirmado;
  - ingrediente sem custo gera **custo parcial**, nunca “conhecido”;
  - medida caseira (`null` + `medidaCaseira`, ex.: colheres) não é convertida em gramas;
  - unidade incompatível bloqueia o item;
  - referência circular é detectada e interrompida;
  - duplicidade de receita no produto ou de insumo na mesma receita é sinalizada e contada uma vez;
  - preço comercial não é lido, alterado nem exposto.

Teste correspondente: **`scripts/receitas-base-e02-12-4.test.mjs`** (43 verificações), com dados sintéticos isolados. A FT-001 é usada apenas como referência estrutural; nenhum custo real do proprietário foi presumido.

## 4. Grupos operacionais e o que falta confirmar

| Grupo | Representação futura | Pendência |
|---|---|---|
| Massa tradicional dos fritos (FT-001) | receita-base tipo `massa`, rendimento 1.600 un **confirmado** | converter colheres (colorau, Sabor Ami, caldo, Sazón) em gramas |
| Massa dos mini pastéis | receita-base tipo `massa` | quantidades e rendimento não informados |
| Massa dos assados e mini pizzas (FT-002) | receita-base tipo `massa` | Fermix (peso da embalagem), farinha e rendimento a confirmar |
| Massa das empadas | receita-base tipo `massa` | receita não detalhada |
| Recheios compartilhados | receita-base tipo `recheio` referenciada por várias fichas | quais recheios e rendimentos |
| Recheios específicos | receita-base tipo `recheio` usada por um produto | vínculos não confirmados |
| Exceções (ex.: kibe) | receita própria ou componente adicional | confirmar com o proprietário |

Nenhum vínculo entre os 26 sabores e as receitas-base é presumido. A ligação produto → receita deverá ser cadastrada manualmente.

## 5. Lacunas que exigem migration

1. **Receitas-base e composição** — não existem tabelas para receita, componentes e sub-receitas.
2. **Confirmação de rendimento** — `rendimento` é `NOT NULL DEFAULT 1`; não há status. O valor 1 continua sendo lido como padrão não confirmado.
3. **Confirmação de custo** — `insumos.custo_medio` é `NOT NULL DEFAULT 0`; não distingue “custo zero comprovado” de “não informado”.
4. **Custo no consumo** — `insumo_movimentacoes` de consumo não grava `custo_unitario`, então o CMV real não é apurável.
5. **Conversão por insumo** — não há unidade de compra/fator de conversão por insumo.
6. **Ciclos** — precisam de validação no banco (trigger/RPC), não apenas na camada de cálculo.

## 6. Proposta consolidada de migrations (NÃO aplicada)

Ordem sugerida, cada passo com backup e janela autorizada. SQL é rascunho de referência, sujeito a revisão do proprietário.

### 6.1 Receitas-base e componentes

```sql
CREATE TABLE public.receitas_base (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('massa','recheio','preparo','cobertura','outro')),
  rendimento numeric(14,3) CHECK (rendimento IS NULL OR rendimento > 0),
  unidade_rendimento text NOT NULL DEFAULT 'un'
    CHECK (unidade_rendimento IN ('un','g','kg','ml','l')),
  status_rendimento text NOT NULL DEFAULT 'desconhecido'
    CHECK (status_rendimento IN ('confirmado','estimado','desconhecido')),
  perda_pct numeric(5,2) NOT NULL DEFAULT 0 CHECK (perda_pct BETWEEN 0 AND 100),
  ativo boolean NOT NULL DEFAULT true,
  observacao text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status_rendimento <> 'confirmado' OR rendimento IS NOT NULL)
);

CREATE TABLE public.receita_componentes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receita_id uuid NOT NULL REFERENCES public.receitas_base(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('insumo','receita')),
  insumo_id uuid REFERENCES public.insumos(id) ON DELETE RESTRICT,
  componente_receita_id uuid REFERENCES public.receitas_base(id) ON DELETE RESTRICT,
  quantidade numeric(14,4) CHECK (quantidade IS NULL OR quantidade > 0),
  unidade text NOT NULL DEFAULT 'g' CHECK (unidade IN ('g','kg','ml','l','un')),
  medida_caseira text,
  CHECK (
    (tipo = 'insumo'  AND insumo_id IS NOT NULL AND componente_receita_id IS NULL) OR
    (tipo = 'receita' AND componente_receita_id IS NOT NULL AND insumo_id IS NULL)
  ),
  CHECK (componente_receita_id IS NULL OR componente_receita_id <> receita_id)
);

CREATE UNIQUE INDEX receita_componentes_insumo_uk
  ON public.receita_componentes (receita_id, insumo_id) WHERE insumo_id IS NOT NULL;
CREATE UNIQUE INDEX receita_componentes_sub_uk
  ON public.receita_componentes (receita_id, componente_receita_id) WHERE componente_receita_id IS NOT NULL;
```

### 6.2 Ligação da ficha do produto (compatível com o legado)

Adicionar `ficha_componentes` polimórfica e **não remover** `ficha_itens` na primeira fase:

```sql
CREATE TABLE public.ficha_componentes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ficha_id uuid NOT NULL REFERENCES public.fichas_tecnicas(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('insumo','receita')),
  insumo_id uuid REFERENCES public.insumos(id) ON DELETE RESTRICT,
  receita_id uuid REFERENCES public.receitas_base(id) ON DELETE RESTRICT,
  quantidade numeric(14,4) CHECK (quantidade IS NULL OR quantidade > 0),
  unidade text NOT NULL DEFAULT 'g' CHECK (unidade IN ('g','kg','ml','l','un')),
  medida_caseira text,
  CHECK (
    (tipo = 'insumo'  AND insumo_id IS NOT NULL AND receita_id IS NULL) OR
    (tipo = 'receita' AND receita_id IS NOT NULL AND insumo_id IS NULL)
  )
);
```

Backfill idempotente (executar **uma vez**, após backup):

```sql
INSERT INTO public.ficha_componentes (ficha_id, tipo, insumo_id, quantidade, unidade)
SELECT fi.ficha_id, 'insumo', fi.insumo_id, fi.quantidade, fi.unidade
FROM public.ficha_itens fi
WHERE NOT EXISTS (
  SELECT 1 FROM public.ficha_componentes fc
  WHERE fc.ficha_id = fi.ficha_id AND fc.insumo_id = fi.insumo_id
);
```

Depois da validação, `ficha_itens` pode ficar como somente leitura e ser removida em migration futura. A aplicação deve ser migrada antes da remoção.

### 6.3 Prevenção de ciclos no banco

Função `public.receita_gera_ciclo(p_receita uuid, p_componente uuid)` com CTE recursiva, chamada por trigger `BEFORE INSERT OR UPDATE` em `receita_componentes` e `ficha_componentes`. Deve recusar auto-referência e caminho de volta à origem. Requer `SECURITY DEFINER` com `search_path` fixo e sem acesso anônimo.

### 6.4 Confirmação de custo e rendimento

```sql
ALTER TABLE public.insumos
  ADD COLUMN custo_informado boolean NOT NULL DEFAULT false;
UPDATE public.insumos SET custo_informado = true WHERE custo_medio > 0;

ALTER TABLE public.fichas_tecnicas
  ADD COLUMN status_rendimento text NOT NULL DEFAULT 'desconhecido'
  CHECK (status_rendimento IN ('confirmado','estimado','desconhecido'));
-- Sem presumir confirmação: tudo começa como 'desconhecido'.
```

Regra de aplicação: compras/recebimentos passam a marcar `custo_informado = true`; o proprietário confirma rendimento explicitamente.

### 6.5 Custo no consumo e conversão por insumo

```sql
ALTER TABLE public.insumo_movimentacoes
  ADD COLUMN custo_unitario numeric(14,6);

CREATE TABLE public.insumo_conversoes (
  insumo_id uuid NOT NULL REFERENCES public.insumos(id) ON DELETE CASCADE,
  unidade_compra text NOT NULL,
  fator_para_base numeric(14,6) NOT NULL CHECK (fator_para_base > 0),
  PRIMARY KEY (insumo_id, unidade_compra)
);
```

Novos consumos gravam o custo unitário do momento; históricos permanecem `NULL` (nunca preenchidos com valor inventado).

### 6.6 Segurança, auditoria e compatibilidade

- RLS espelhando 0083: leitura para `admin/financeiro/producao`; escrita apenas `admin/financeiro`.
- `GRANT` explícito para `authenticated`/`service_role`, sem acesso anônimo.
- `updated_at` via trigger; alterações relevantes registradas em `admin_logs`.
- Novas tabelas não alteram preços, produtos, combos, flags nem RPCs 0144/0145.
- Nenhum `DROP` na primeira fase; backfill e convivência com `ficha_itens`.
- Rollback: manter tabelas novas isoladas até a aplicação usar a nova estrutura; desativar via feature flag de aplicação, não por migration destrutiva.

## 7. Limitações identificadas

- Não há receita-base persistida; o módulo novo é **cálculo e diagnóstico**, não cadastro operacional.
- A UI de fichas continua no modelo atual (um produto → uma ficha → insumos diretos).
- O custo unitário de consumo continua não gravado; CMV real segue não apurado.
- Não há fator de conversão por insumo; compras continuam na unidade base com conversão manual.
- Rendimento 1 continua sem significado de confirmação.

## 8. Pendências do proprietário

1. Confirmar quantidades e rendimento da FT-002.
2. Definir metodologia das colheres da FT-001 (peso por colher) — não converter sem confirmação.
3. Informar recheios compartilhados e quais sabores usam cada massa/recheio.
4. Confirmar rendimentos reais por receita e por produto final.
5. Autorizar (ou não) as migrations propostas na seção 6.
6. Definir se a confirmação de custo será por compra recebida, por ajuste manual ou ambos.

## 9. Testes executados

- `npm run teste:e02-12-4-receitas` — 43 verificações, todas passando.
- `npm run teste:e02-12-4-fichas` — regressão do item 1/4, passando.
- `npm run teste:insumos` — passando.
- `npm run teste:precificacao` — passando.
- `npm run typecheck` — passando.
- `git diff --check` — sem erros.

Cobertura do teste novo: receita reutilizada por dois produtos; apropriação proporcional; rendimento confirmado de 1.600; rendimento desconhecido; rendimento estimado; ingrediente sem custo; colher sem conversão; conversões compatíveis/incompatíveis; mudança de custo refletida; identificação de receitas afetadas; duplicidade de receita e de insumo; referência circular; perda única; custo 50/100; preservação do preço comercial.

## 10. Situação final

**Conclusão parcial declarada.** A camada de cálculo e o diagnóstico estão prontos e testados. O suporte persistido a receitas compartilhadas depende de migration ainda **não autorizada**; nenhum cadastro real, custo real ou vínculo automático foi criado. Itens 3/4, E02.12.5 e E03 não foram iniciados.
