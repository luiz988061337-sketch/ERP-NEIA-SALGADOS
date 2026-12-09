# E02.12.4 (4/4) — Integração entre fichas técnicas, estoque, CMV e Financeiro Premium

**Base:** `3b54f6a` — tag `checkpoint-e02-12-4-custos-precificacao`
**Branch:** `consolidacao-visual-funcional-v01`
**Natureza:** camada funcional de cálculo (pura) + preparação técnica. **Nenhuma migration executada, nenhuma gravação remota, nenhum preço alterado, nenhum layout reconstruído.**
**Itens 1/4, 2/4 e 3/4:** preservados integralmente (testes de regressão executados).

## 1. Conclusão objetiva

A integração foi **modelada e testada na camada de cálculo**, mas **não está operacional ponta a ponta**: o banco ainda não persiste receitas-base, versão de ficha, custo no consumo, custo do lote fabricado nem eventos de CMV. Nenhuma estrutura nova foi criada e nenhum histórico foi preenchido com valor inventado.

- **Implementado e testado:** custo de aquisição com conversão/desconto/despesas, FEFO com custo histórico, fabricação com perdas e rateio, custo do lote fabricado, deduplicação por utilização, baixa única fabricação→fritura, CMV de vendas/combos/kits, reserva sem CMV, cancelamento/devolução, eventos com estorno autorizado, integração com a DRE existente, rentabilidade, taxas fixas na precificação.
- **Preparado, dependente de persistência:** receitas compartilhadas, confirmação de custo/rendimento, custo no consumo, custo do lote fabricado, ledger de CMV.
- **Dependente de dados reais:** custo real por produto, rendimento final, composição/preço dos combos, custos operacionais.
- **Pendente:** CMV real apurado sobre vendas reais; uso das novas funções pelas telas.

Nenhuma migration foi aplicada. A proposta consolidada está na seção 7 e exige autorização expressa.

## 2. Contratos existentes reutilizados

| Contrato | Situação encontrada | Uso nesta etapa |
|---|---|---|
| `insumos` (0075) | `custo_medio NOT NULL DEFAULT 0`; sem flag de confirmação | custo > 0 tratado como estimado; 0 = ausente |
| `insumo_lotes` (0075) | `custo_unitario numeric(14,4) NOT NULL DEFAULT 0` **já existe** | fonte do custo histórico do lote |
| `insumo_movimentacoes` (0075/0083) | `custo` existe, mas o consumo não grava custo nem lote | lacuna principal do CMV |
| `fichas_tecnicas` (0075) | `produto_id UNIQUE`, `rendimento NOT NULL DEFAULT 1`, sem versão e sem status | versão tratada como opcional; rendimento 1 segue não confirmado |
| `ficha_itens` (0075) | referencia apenas `insumos` | base do backfill de componentes |
| `lotes` (0023) | lote de produto acabado **sem coluna de custo** | custo do lote fabricado fica em tabela satélite proposta |
| `reservas_estoque` (0023) | status `ativa/liberada/consumida/cancelada` | reserva não reconhece CMV |
| `estoque_movimentacoes` (0042) | sem custo | reserva/retirada não geram CMV |
| `pedido_item_componentes` (0097) | composição de combo/kit por `produto_id` + `quantidade` | CMV de combo/kit soma componentes |
| `montarDRE` / `cmvConsumo` (financeiro.ts) | já distingue `cmv` de `comprasInsumos` | único ponto de entrada no Financeiro |
| `usePedidosTeste` / `pedidos_teste_ids` (0154) | classificação canônica de teste | exclusão dos indicadores |
| `fabricacao-salgados.ts` (0148) | idempotência/lotes na RPC | fachada preservada; nenhuma RPC alterada |

**Nenhuma fonte paralela foi criada** (sem localStorage, sem segundo controle financeiro).

## 3. O que foi implementado

### 3.1 `src/lib/custo-lotes.ts` (novo)

- `calcularCustoAquisicao(entrada)` — quantidade, unidade de compra/consumo, conversão comprovada, valor, desconto, despesas, fornecedor, lote, validade, data e custo unitário na unidade base.
- `compararCustos({ historico, reposicao, estimado })` — separa reposição (simulação) de histórico (CMV/lote).
- `consumirFEFO(lotes, quantidade, insumoId?)` — validade mais próxima primeiro, lote vencido ignorado, custo histórico por lote, sem mutar a entrada.
- `consolidarConsumos(declarados)` — mesma identidade com `usoId` distinto é uso legítimo; só a mesma utilização repetida é duplicidade.
- `consolidarBaixas(eventos)` — idempotência por chave e bloqueio de rebaixa na fritura do que já saiu na fabricação.
- `calcularFabricacao(entrada)` — necessidade → FEFO → perdas → rateio → **custo do lote fabricado** com composição, origem dos insumos, versão da ficha, responsável, data e critério de rateio.

### 3.2 `src/lib/cmv.ts` (novo)

- `calcularCmvVendas(vendas, opcoes)` — CMV pelo custo histórico, combos/kits por componentes, cancelamento/devolução, custo preservado como perda, exclusão de teste e deduplicação por venda.
- `reconhecerEventosCmv(eventos)` — ledger lógico: reserva/retirada não geram CMV; um CMV por pedido; cancelamento antes/depois do consumo; estorno só com autorização.
- `integrarFinanceiroCmv(entrada)` — alimenta `montarDRE` via `cmvConsumo`, impede dupla contabilização e bloqueia lucro definitivo com custo incompleto.
- `rentabilidadePorModalidade` / `rentabilidadePorProduto` — sem ratear receita de combo por estimativa.

### 3.3 Revisões mínimas e retrocompatíveis

- `receitas-base.ts`: `ConsumoReceita.usoId` opcional. Sem `usoId`, o comportamento anterior é mantido (testes do 2/4 continuam passando).
- `custos-precificacao.ts`:
  - `ComponenteCombo.usoId` opcional (mesma regra).
  - `precoMinimoComTaxas` / `precoSugeridoComTaxas` com taxa percentual **e** fixa.
  - `taxaCanalFixa` opcional; com valor zero o resultado é idêntico ao do 3/4.

## 4. Fórmulas e critérios de apropriação

### Aquisição

```
valorLiquido      = valorBruto − desconto + despesas
quantidadeBase    = quantidadeCompra × fatorConversao
fatorConversao    = fator explícito OU conversão métrica (kg↔g, l↔ml) OU 1 (mesma unidade)
custoUnitarioBase = valorLiquido ÷ quantidadeBase
```

- Sem valor, sem quantidade ou sem conversão comprovada → `desconhecido`, nunca zero.
- Custo > 0 sem comprovação → `estimado`; com `confirmado=true` → `confirmado`.
- `cx → un` nunca converte sem fator explícito.

### FEFO e custo histórico

```
ordem          = validade ASC (nulos por último), criadoEm ASC, loteId
consumo        = min(restante, faltante) por lote, ignorando vencidos
custoAlocacao  = quantidade × custoUnitarioBase do lote
status         = confirmado (tudo coberto e com custo)
               | parcial    (falta estoque ou algum lote sem custo)
               | desconhecido (nenhuma alocação com custo)
```

### Fabricação

```
custoInsumos      = Σ consumo FEFO (custo histórico)
custoPerdas       = Σ quantidade × custoUnitario
                    (se ausente, usa o custo médio dos lotes consumidos na própria fabricação)
custoOperacional  = rateio/indireto informado (ausente = não aplicável)
custoTotal        = custoInsumos + custoPerdas + custoOperacional
custoUnitarioLote = custoTotal ÷ produzido        (somente status confirmado/estimado)
```

- `produzido <= 0` → custo unitário nulo e bloqueio.
- rendimento desconhecido/estimado rebaixa o status; não inventa quantidade.
- perda sem custo derivável → `parcial`.
- fabricação já registrada (`jaRegistrada`) não consome de novo.

### CMV

```
custoVenda = Σ (quantidade × custoUnitario histórico do lote)
CMV        = Σ custoVenda das vendas reconhecidas, exceto canceladas/devolvidas/teste
reserva    → CMV = 0 (não há baixa física)
retirada   → não é venda
cancelada  → CMV = 0; se consumoOcorrido, custoPreservado = custo (perda)
devolvida  → CMV = 0; se não reaproveitável, custoPreservado = custo (perda)
combo/kit  → Σ componentes efetivos (sem custo próprio)
```

- Qualquer item sem custo → `cmv = null` (nunca zero) e `status = parcial`.
- `cmvPreservado` é exposto separado do CMV e direcionado a perda.

### Financeiro (sem segundo controle)

```
custoMercadorias = CMV apurado  ou  compras de insumos pagas (proxy explícito)
lucroBruto       = líquida − custoMercadorias
resultado        = lucroBruto − despesas pagas
lucroDefinitivo  = (CMV status = confirmado) e cmvApurado
```

- Compra de insumo não é despesa novamente quando o CMV é reconhecido.
- Rateio fixo no produto + fixos globais não podem ser somados no resultado (`custoFixoDuplicado`).

### Precificação (taxas)

```
P_minimo    = (custo + taxaFixa) ÷ (1 − taxaPercentual)
P_sugerido  = (custo + taxaFixa) ÷ (1 − taxaPercentual − margem)
```

Base explícita: percentual sobre o preço de venda; fixa por venda. Taxa não compõe o custo.

## 5. Eventos de reconhecimento do CMV

| Evento | Efeito |
|---|---|
| `reserva` | Ignorado: sem CMV e sem baixa antecipada |
| `retirada` | Ignorado: retirada física não é venda |
| `consumo_producao` | Ignorado no CMV: entra no custo do lote |
| `venda` | Reconhece receita |
| `cmv` | Reconhece custo **uma única vez por pedido** |
| `cancelamento` | Impede CMV futuro; preserva CMV/custo já ocorrido |
| `devolucao` | Não devolve estoque consumido automaticamente |
| `perda` | Separada do CMV |
| `estorno` | Só aplica com `autorizado=true`; sem isso fica auditado |

Critério de competência: o CMV é reconhecido no evento `cmv` (venda reconhecida), não no pagamento, na retirada ou na entrega. Isso mantém separação entre regime de caixa e competência.

## 6. Testes executados

| Suite | Resultado |
|---|---|
| `npm run teste:e02-12-4-estoque-cmv` (novo) | **156 verificações, todas passando** |
| `teste:e02-12-4-fichas` | passando |
| `teste:e02-12-4-receitas` | passando |
| `teste:e02-12-4-custos` | passando (58 verificações) |
| `teste:insumos` | passando |
| `teste:precificacao` | passando |
| `teste:e02-12-3-financeiro-premium` | passando |
| `teste:e02-12-3-ponto-equilibrio` | passando |
| `teste:e02-12-3-caixa` | passando |
| `teste:combo-cadastro-e02-1` | passando |
| `teste:pdv-modalidades-e02-2` | passando |
| `teste:e02-8c1` | passando |
| `teste:integracao` | passando (transacionais permanecem fora desta etapa) |
| `teste:producao` | passando |
| `npm run typecheck` | passando |
| `npx eslint` (arquivos novos/alterados) | sem erros |
| `git diff --check` | sem erros |

Cobertura obrigatória do 4/4 no teste novo:

- mesmo insumo com dois custos; desconto/despesas; conversão comprovada e recusada;
- FEFO com custos distintos, lote vencido ignorado, estoque insuficiente;
- custo de reposição × histórico e ausência de efeito retroativo;
- receita compartilhada proporcional e uso legítimo repetido × duplicidade;
- fabricação completa, parcial, sem rendimento e idempotente;
- perdas com custo derivado e perda sem custo;
- baixa única e fritura que não rebaixa o congelado;
- venda de lotes distintos, combo, kit e combo sem composição;
- reserva sem CMV, cancelamento antes/depois do consumo, devolução;
- eventos duplicados, segundo CMV ignorado, estorno autorizado/recusado;
- DRE com CMV, sem dupla contabilização, lucro definitivo × parcial;
- margem com custo desconhecido;
- exclusão de registros de teste;
- preços comerciais preservados;
- preço mínimo/sugerido com taxa percentual e fixa.

**Nenhum registro demonstrativo do ERP foi usado**: os testes usam dados sintéticos isolados.

## 7. Proposta consolidada de migrations (NÃO aplicada)

Reúne os quatro itens, sem sobreposição. Ordem obrigatória; cada fase é independente e reversível. O SQL é rascunho de referência sujeito a revisão.

### Fase 0 — preparação

Backup lógico, janela autorizada, `supabase db diff` limpo e snapshot das contagens (26 sabores, 25 combos, 7 kits, 3 bebidas, 4 embalagens, pedidos/itens/pagamentos/reservas/caixa/contas/ledger).

### Fase 1 — confirmação de custo, rendimento e conversão (itens 1/4 e 2/4)

```sql
ALTER TABLE public.insumos
  ADD COLUMN IF NOT EXISTS custo_informado boolean NOT NULL DEFAULT false;
UPDATE public.insumos SET custo_informado = true
 WHERE custo_medio > 0 AND custo_informado = false;   -- cópia de verdade existente

ALTER TABLE public.fichas_tecnicas
  ADD COLUMN IF NOT EXISTS status_rendimento text NOT NULL DEFAULT 'desconhecido'
  CHECK (status_rendimento IN ('confirmado','estimado','desconhecido'));

CREATE TABLE IF NOT EXISTS public.insumo_conversoes (
  insumo_id uuid NOT NULL REFERENCES public.insumos(id) ON DELETE CASCADE,
  unidade_compra text NOT NULL,
  fator_para_base numeric(14,6) NOT NULL CHECK (fator_para_base > 0),
  comprovado boolean NOT NULL DEFAULT false,
  PRIMARY KEY (insumo_id, unidade_compra)
);
```

Sem presumir confirmação: `status_rendimento` começa `desconhecido`.

### Fase 2 — receitas-base e componentes (item 2/4)

`receitas_base`, `receita_componentes` e `ficha_componentes` conforme o relatório do 2/4, com:

- CHECK de tipo (`insumo` XOR `receita`) e auto-referência proibida;
- índices únicos por `(receita_id, insumo_id)` e `(receita_id, componente_receita_id)`;
- função `receita_gera_ciclo` + trigger `BEFORE INSERT OR UPDATE` em `receita_componentes` e `ficha_componentes`;
- backfill idempotente **apenas** de `ficha_itens` → `ficha_componentes`;
- `ficha_itens` mantida como somente leitura na primeira fase.

### Fase 3 — versão de ficha e custo no consumo (item 4/4)

```sql
ALTER TABLE public.fichas_tecnicas
  ADD COLUMN IF NOT EXISTS versao_atual integer NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS public.ficha_versoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ficha_id uuid NOT NULL REFERENCES public.fichas_tecnicas(id) ON DELETE CASCADE,
  versao integer NOT NULL CHECK (versao > 0),
  snapshot jsonb NOT NULL,
  motivo text,
  criado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (ficha_id, versao)
);

ALTER TABLE public.insumo_movimentacoes
  ADD COLUMN IF NOT EXISTS custo_unitario numeric(14,6),
  ADD COLUMN IF NOT EXISTS lote_fabricacao_id uuid REFERENCES public.lotes(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.insumo_consumo_lote (
  movimento_id uuid NOT NULL REFERENCES public.insumo_movimentacoes(id) ON DELETE CASCADE,
  lote_id uuid NOT NULL REFERENCES public.insumo_lotes(id) ON DELETE RESTRICT,
  quantidade numeric(14,4) NOT NULL CHECK (quantidade > 0),
  custo_unitario numeric(14,6) NOT NULL CHECK (custo_unitario >= 0),
  custo numeric(14,4) NOT NULL CHECK (custo >= 0),
  PRIMARY KEY (movimento_id, lote_id)
);
```

`insumo_lotes.custo_unitario` **já existe** e é reutilizado — não se cria coluna duplicada. Consumos históricos ficam `NULL` (nunca preenchidos por estimativa).

### Fase 4 — custo do lote fabricado (item 4/4)

```sql
CREATE TABLE IF NOT EXISTS public.lote_fabricado_custo (
  lote_id uuid PRIMARY KEY REFERENCES public.lotes(id) ON DELETE CASCADE,
  fabricacao_id uuid NOT NULL,
  produto_id uuid NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
  ficha_id uuid REFERENCES public.fichas_tecnicas(id) ON DELETE SET NULL,
  ficha_versao integer,
  produzido integer NOT NULL CHECK (produzido > 0),
  custo_total numeric(14,4) NOT NULL CHECK (custo_total >= 0),
  custo_unitario numeric(14,6),
  status text NOT NULL CHECK (status IN ('confirmado','estimado','parcial','desconhecido')),
  criterio_rateio text,
  responsavel uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  composicao jsonb NOT NULL DEFAULT '[]'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.lote_fabricado_origem (
  lote_id uuid NOT NULL REFERENCES public.lote_fabricado_custo(lote_id) ON DELETE CASCADE,
  insumo_id uuid NOT NULL REFERENCES public.insumos(id) ON DELETE RESTRICT,
  lote_insumo_id uuid REFERENCES public.insumo_lotes(id) ON DELETE SET NULL,
  quantidade numeric(14,4) NOT NULL CHECK (quantidade > 0),
  custo_unitario numeric(14,6),
  PRIMARY KEY (lote_id, insumo_id, lote_insumo_id)
);
```

`lotes` **não** é alterada: a RPC 0148 continua com o contrato atual. O custo fica na tabela satélite.

### Fase 5 — CMV e correções (item 4/4)

```sql
CREATE TABLE IF NOT EXISTS public.cmv_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave text NOT NULL UNIQUE,
  pedido_id uuid NOT NULL REFERENCES public.pedidos(id) ON DELETE RESTRICT,
  venda_id uuid,
  tipo text NOT NULL CHECK (tipo IN
    ('reserva','retirada','consumo_producao','venda','cmv','cancelamento','devolucao','perda','estorno')),
  valor numeric(14,4),
  custo numeric(14,4),
  composicao jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'confirmado'
    CHECK (status IN ('confirmado','estimado','parcial','desconhecido')),
  autorizado boolean NOT NULL DEFAULT false,
  corrige uuid REFERENCES public.cmv_eventos(id) ON DELETE SET NULL,
  motivo text,
  criado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  criado_em timestamptz NOT NULL DEFAULT now()
);

-- Um único CMV por pedido; correções passam por `corrige`.
CREATE UNIQUE INDEX IF NOT EXISTS cmv_eventos_cmv_unico
  ON public.cmv_eventos (pedido_id) WHERE tipo = 'cmv' AND corrige IS NULL;
```

O ledger financeiro existente continua sendo a autoridade: `cmv_eventos` é a fonte do número que a DRE consome via `cmvConsumo`.

### Fase 6 — RLS, permissões e auditoria

- RLS espelhando 0083: leitura `admin/financeiro/producao`; escrita `admin/financeiro`.
- `REVOKE ALL` de `anon` e `PUBLIC`; `GRANT` explícito para `authenticated`/`service_role`.
- `updated_at` por trigger; alterações relevantes em `admin_logs`.
- Nenhuma alteração em 0144/0145, flags, permissões existentes ou preços.

### Backfill seguro

| Passo | Regra |
|---|---|
| `insumo_lotes` | nada a fazer: `custo_unitario` já existe |
| `insumos.custo_informado` | apenas `custo_medio > 0` |
| `ficha_componentes` | cópia idempotente de `ficha_itens` |
| `ficha_versoes` | versão 1 = snapshot atual (sem inventar histórico anterior) |
| `insumo_consumo_lote` | **nenhum backfill** retroativo |
| `lote_fabricado_custo` | só fabricações novas |
| `cmv_eventos` | só vendas reconhecidas após ativação |

### Estratégia de reversão

1. Desligar as flags de aplicação (nenhuma migration destrutiva).
2. `DROP` das tabelas novas na ordem inversa (6→1).
3. Remover colunas adicionadas somente depois que nenhum código as ler.
4. Nunca reverter apagando dados históricos de lote/CMV já gravados.

## 8. Compatibilidade e o que não muda

- Nenhuma RPC alterada; 0144/0145 intocados.
- `ficha_itens`, `insumo_movimentacoes.custo`, `lotes` e `estoque_movimentacoes` preservados.
- `montarDRE` continua aceitando `cmvConsumo` opcional; sem ele, o comportamento atual (proxy de compras) permanece.
- Preços comerciais, modalidades, combos, kits, bebidas e embalagens intocados.
- Nenhum `DROP`, nenhum backfill de custo inventado.

## 9. Dados reais ainda necessários do proprietário

1. FT-002: peso da embalagem Fermix, farinha final e rendimento.
2. Metodologia das colheres da FT-001 (peso por colher).
3. Recheios compartilhados/específicos e rendimentos.
4. Rendimento final por produto (massa ≠ produto final).
5. Custos reais de óleo, gás/energia, mão de obra e custos fixos mensais.
6. Embalagem por modalidade (unidade, 50, 100, congelado, combo, kit).
7. Composição efetiva dos 25 combos e dos 7 kits (sabor/bebida por componente).
8. Quais produtos são vendidos congelados e quais são preparados.
9. Critério de competência do CMV aprovado (qual evento fecha a venda).
10. Política de devolução (reaproveitável ou perda) e quem pode autorizar estorno.
11. Autorização expressa das migrations da seção 7.

## 10. Matriz consolidada de conclusão da E02.12.4

| Funcionalidade | Classificação | Evidência |
|---|---|---|
| Custo desconhecido ≠ zero (fichas/insumos) | Implementada e testada | item 1/4 + regressão |
| Rendimento 1 sinalizado | Implementada e testada | item 1/4 |
| Receita-base compartilhada proporcional | Implementada e testada (cálculo) | 2/4 + 4/4 |
| Uso legítimo repetido × duplicidade | Implementada e testada | `usoId` + testes |
| Ciclos e receitas afetadas | Implementada e testada | item 2/4 |
| Persistência de receitas | Preparada, dependente de persistência | Fase 2 (não aplicada) |
| Composição de custo por modalidade | Implementada e testada | item 3/4 |
| Margem × markup | Implementada e testada | itens 3/4 e 4/4 |
| Simulação sem alterar preço | Implementada e testada | itens 3/4 e 4/4 |
| Preço mínimo/sugerido com taxa fixa | Implementada e testada | 4/4 |
| Custo de aquisição e conversão | Implementada e testada (cálculo) | 4/4 |
| Custo histórico do lote de insumo | Implementada e testada (cálculo); persistência parcial | `insumo_lotes.custo_unitario` existe; consumo não grava |
| FEFO com custos distintos | Implementada e testada | 4/4 |
| Fabricação: necessidade, perdas, rateio | Implementada e testada (cálculo) | 4/4 |
| Custo do lote fabricado | Preparada, dependente de persistência | Fase 4 |
| Baixa única e fritura do congelado | Implementada e testada | 4/4 |
| CMV de vendas por lote | Implementada e testada (cálculo) | 4/4 |
| CMV de combos e kits | Implementada e testada | 4/4 |
| Reserva sem CMV / retirada não é venda | Implementada e testada | 4/4 |
| Cancelamento antes/depois do consumo | Implementada e testada | 4/4 |
| Devolução e perdas | Implementada e testada | 4/4 |
| Estorno/correção auditável | Implementada e testada (ledger lógico); persistência dependente | Fase 5 |
| Integração com Financeiro Premium | Implementada e testada (camada); uso na UI pendente | `integrarFinanceiroCmv` |
| Rentabilidade por modalidade/produto | Implementada e testada; produto exige receita por item | 4/4 |
| Exclusão de registros de teste | Implementada e testada | contrato 0154 |
| Preservação de 26/25/7/3/4/FT-001 | Preservada | nenhum arquivo de catálogo alterado |
| CMV real apurado sobre vendas reais | Pendente | depende de Fases 3–5 + dados |
| Custo real por produto | Dependente de dados reais | seção 9 |

## 11. Arquivos, commit, tag e Git

Novos:
- `src/lib/custo-lotes.ts`
- `src/lib/cmv.ts`
- `scripts/estoque-cmv-e02-12-4.test.mjs`
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/relatorio-e02-12-4-estoque-cmv-financeiro.md`

Alterados:
- `package.json` (script `teste:e02-12-4-estoque-cmv`).
- `src/lib/receitas-base.ts` (`usoId` opcional).
- `src/lib/custos-precificacao.ts` (`usoId`, taxas fixas, fórmulas com taxa fixa).

Checkpoint: `checkpoint-e02-12-4-estoque-cmv-financeiro`.
Nenhum push, deploy, migration ou acesso a produção.

## 12. Pendências e próximos passos

1. Revisão e autorização expressa do proprietário para as migrations da seção 7.
2. Definir os dados da seção 9 antes de apurar CMV real.
3. Ligar a UI de precificação às novas funções (custo de reposição na simulação; histórico no CMV).
4. Implementar as RPCs de fabricação/consumo para gravar `insumo_consumo_lote`, `lote_fabricado_custo` e `cmv_eventos`.
5. E02.12.5 e E03 **não iniciados**.
