# E02.12.4.1 — persistência integrada de receitas, custo de insumos, fabricação e CMV

Data: 2026-12-09
Base: commit `85748ac` (`checkpoint-e02-12-4-estoque-cmv-financeiro`)
Branch: `consolidacao-visual-funcional-v01`
Worktree: `C:\workspace\neia-consolidacao-visual-funcional-v01`

## 1. O que esta etapa entrega

A E02.12.4 entregou camadas **puras** de cálculo (fichas, receitas-base, custos,
lotes, CMV, precificação). Esta etapa NÃO recalculou nada disso: ela dá
**persistência e integração** ao que já estava validado, sem criar cadastro,
estoque, controle financeiro ou rotina de movimentação paralelos.

Entregas:

1. Migrations consolidadas `0156`–`0160` (numeração conferida: a última existente
   era `0155_e02_10_7_autoridade_comercial.sql`).
2. RPCs únicas para recebimento de compra, baixa FEFO de insumo, fabricação
   múltipla com custo, alocação reserva→lote e ledger de CMV.
3. Ensaio em PostgreSQL 17 **local descartável** (fora do repositório) aplicando
   `0000`–`0160` e 59 asserções de integração.
4. Adaptadores tipados para as telas (`src/lib/persistencia-e02-12-4.ts`), sem
   reconstruir layout algum.
5. Matriz de telas, compatibilidade, plano de publicação/reversão e pendências.

Nada foi aplicado em homologação, produção ou qualquer banco remoto. Nenhum push.

## 2. Migrations

### `0156_e02_12_4_receitas_fichas.sql`

- `insumos.custo_informado` (custo declarado sem lote, nunca vira histórico).
- `fichas_tecnicas.status_rendimento`, `versao_atual`, `origem_consumo`
  (`por_pedido` default preserva 0075/0083; `por_fabricacao`; `nao_aplicavel`).
- `receitas_base`, `receita_componentes` (insumo **ou** sub-receita),
  `ficha_componentes`, `ficha_versoes` (append-only), `insumo_conversoes`.
- `receita_gera_ciclo`, trigger `receita_componentes_guard` (ciclo recusado no
  banco antes de qualquer cálculo).
- `receita_necessidades`, `ficha_necessidades` — expansão proporcional com
  rendimento confirmado/estimado/desconhecido; nunca tratam desconhecido como 0.
- `registrar_versao_ficha` — snapshot imutável + incremento de versão.
- Trigger `ficha_itens_espelhar` só para linhas `origem='backfill_ficha_itens'`:
  `ficha_itens` continua funcionando e `ficha_componentes` acompanha.
- Backfill idempotente das fichas existentes.

### `0157_e02_12_4_custo_insumos_consumo.sql`

- Colunas de aquisição/custo em `insumo_lotes`/`insumo_movimentacoes`
  (documento, desconto, despesas, custo confirmado, chave de idempotência).
- `insumo_consumo_lote` — qual lote pagou cada baixa e a que custo.
- `consumir_insumo_fefo` — **única** rotina de baixa de insumo: FEFO por
  validade, custo histórico do lote, idempotência por chave, `consumo`/`perda`.
- `receber_compra_item_detalhado` — recebimento com unidade de compra, fator
  comprovado, desconto/despesas e status de custo; sem confirmação explícita o
  lote nasce `estimado`.
- `consumir_insumos_pedido` unificada: ignora fichas `por_fabricacao` e
  `nao_aplicavel` (evita baixar duas vezes o insumo do congelado).

### `0158_e02_12_4_fabricacao_custo.sql`

- `lote_fabricado_custo` (custo de insumos, operacional rateado, total,
  unitário, status, versão da ficha, responsável, composição).
- `lote_fabricado_origem` (insumo → lote fabricado; FK **deferida**, pois o
  custo é gravado ao final da mesma transação).
- `registrar_fabricacao_multipla_custo` — chama a `0148` e, na **mesma
  transação**, consome insumos com custo. Replay da mesma chave/fingerprint
  devolve o custo gravado e não baixa de novo. Falta de insumo aborta tudo.
- Rateio operacional calculado **por lote** (inclusive sem ficha), para que o
  valor exibido e o persistido sejam idênticos.

### `0159_e02_12_4_cmv_eventos.sql`

- `reserva_lote_alocacao` + `alocar_reserva_lote` — elo explícito entre a reserva
  autoritativa da `0088` (sem lote) e o lote fabricado. **Não movimenta
  estoque**: só rastreabilidade.
- `cmv_eventos` append-only com `tipo` =
  `reserva | retirada | consumo_producao | venda | cmv | perda | estorno`;
  reserva, retirada e consumo ficam separados de venda/CMV.
- `registrar_evento_cmv` — valida papel, exige autorização para estorno,
  correção é sempre evento novo com `corrige`.
- `reconhecer_cmv_pedido` — só reconhece venda efetivada (entrega/retirada),
  usa alocação explícita e, na ausência dela, o legado da `0042`; sem lote
  devolve `parcial`/`desconhecido`, nunca 0 confiável. Um CMV por pedido.
- `cancelar_cmv_pedido` — estorna por evento novo e registra perda
  separadamente, só com autorização.
- `cmv_apurado_periodo` — CMV/perdas/receita do período, exclui pedidos de
  teste (`pedidos_teste_ids`) e não conta correção duas vezes.

### `0160_e02_12_4_rls_auditoria.sql`

- RLS em todas as tabelas novas; leitura de histórico (custo de lote, eventos
  de CMV, consumo, versões) liberada só a papéis internos, escrita direta
  apenas em receitas/fichas.
- `bloquear_alteracao_historico` + `insumo_lote_custo_guard` (GUC
  `neia.manutencao` para manutenção autorizada).
- `REVOKE ... FROM PUBLIC, anon` e `GRANT EXECUTE ... TO authenticated` em todas
  as RPCs; `contador` incluído nas leituras financeiras.

## 3. Contratos das RPCs (resumo)

| RPC | Entrada principal | Saída |
| --- | --- | --- |
| `receber_compra_item_detalhado` | item, qtd, unidade, validade, chave, fator, desconto, despesas, documento, custo confirmado | `status` (`recebido`/`ja_recebido`), `lote_id`, `quantidade_base`, `custo_unitario_base`, `custo_status` |
| `consumir_insumo_fefo` | insumo, qtd, referência, usuário, chave, lote fabricado, tipo | `status`, `movimento_id`, `custo_total`, `custo_status`, `alocacoes[]`, `lotes_sem_custo[]` |
| `registrar_fabricacao_multipla_custo` | lançamento jsonb, datas, código, chave, fingerprint, obs, custo operacional, confirmado, critério | `lotes[]`, `custos[]` por lote |
| `alocar_reserva_lote` | reserva, lote, quantidade, chave | `alocado`/`ja_alocado`, `alocacao_id` |
| `reconhecer_cmv_pedido` | pedido, chave, motivo | `cmv_reconhecido`/`venda_nao_efetivada`/`ja_reconhecido`/`parcial`, custo e status |
| `cancelar_cmv_pedido` | pedido, chave, motivo, autorizado, reclassificar perda | `estornado`/`ja_estornado`/`sem_cmv`, `perda_id` |
| `cmv_apurado_periodo` | início, fim | `cmv`, `cmv_parcial`, `perdas`, `receita`, `cmv_status`, `pedidos`, `excluidos_teste[]` |
| `receita_necessidades` / `ficha_necessidades` | id + quantidade | linhas `insumo_id`, `quantidade_base`, `status` |
| `registrar_versao_ficha` | ficha, motivo | `versao_registrada`, `nova_versao`, `registrada` |

`src/lib/persistencia-e02-12-4.ts` tipa essas respostas e **devolve o erro da
RPC** para a tela. Nenhum caminho marca gravação como concluída sem resposta
`ok`.

## 4. Ensaio local (resultado real)

Harness: `scripts/homologacao-pg17/ensaiar-e02-12-4.ps1`
Massa: `scripts/homologacao-pg17/e02-12-4-persistencia.test.sql`

- Cluster PostgreSQL 17 **novo**, criado fora do ERP, senha aleatória, loopback,
  `SHOW data_directory` conferido antes da primeira escrita, servidor encerrado
  ao final. Nada remoto.
- Cadeia aplicada: `plataforma-sintetica.sql` → manifesto de instalação limpa
  (`0000`–`0123`) → `plataforma-e02-12-4.sql`
  (`sabores_estoque` ausente no repo + schema `supabase_migrations` usado pela
  `0128`) → `0129`, `0146`, `0147`, `0148`, `0152`, `0154` → `0156`–`0160` →
  ensaio.
- Resultado: **OK** em todas as migrations e no ensaio. Não restou dado (o
  ensaio termina em `ROLLBACK`).

Cobertura do ensaio (59 asserções + 2 verificações de denúncia):

| Bloco | Verificado |
| --- | --- |
| Receitas (0156) | expansão proporcional com perda (100 un → 27,5 g), sub-receita, ciclo bloqueado no banco, versão imutável, espelho `ficha_itens` ↔ `ficha_componentes`, atendente não versiona |
| Compras (0157) | 3 compras com custos diferentes, custo base por unidade, status `estimado` sem confirmação e `confirmado` com confirmação, replay idempotente sem duplicar lote, reposição não reescreve custo histórico, conversão `cx`→`12 un` só com fator comprovado |
| Fabricação (0158) | custo 1,00 no lote 1 e 2,00 no lote 2 (histórico preservado), replay sem segunda baixa, 2 sabores com operacional de 10,00 rateado sem perda (5,00 cada), rastreabilidade, estoque intacto quando a fabricação falha, ficha `por_fabricacao` não baixa no pedido |
| CMV (0159) | reserva atômica + alocação ao lote, não reconhece antes da entrega, CMV 8,00 (4 × 2,00) confirmado na entrega, um CMV por pedido, DRE = 8,00, cancelamento após consumo estorna e registra perda de 8,00 separadamente, estorno sem autorização recusado, produção não registra evento financeiro, pedido de teste sai da DRE |
| Segurança (0160) | admin lê CMV, atendente não lê CMV nem custo de lote, `anon` sem privilégio |
| Preservação | preço comercial 8,00 intacto, fichas originais com rendimento/origem preservados |

Limite do ensaio: a cadeia entre `0123` e `0156` não é integralmente aplicável
em cluster limpo porque migrations anteriores (`0124`–`0128`, `0130`–`0155`)
dependem de objetos que só existem na plataforma Supabase
(`producao_remessas` etc.). O ensaio aplica somente a cadeia mínima exigida
pelas migrations desta etapa. Isso é limitação do **harness local**, não das
migrations novas — que não alteram nenhum objeto dessas migrations.

## 5. Matriz de telas

| Tela | Situação | Integração preparada | Dependência para ficar operacional |
| --- | --- | --- | --- |
| Insumos | existente | `receberCompraDetalhada`, `consumirInsumoFefo`, `necessidadesFicha` | tela usar os adaptadores no lugar de escrita direta em lote |
| Entradas/Movimentações | existente | `receberCompraDetalhada` (fator, desconto, despesas, confirmação) | expor confirmação de custo e documento |
| Fichas Técnicas | existente | `necessidadesFicha`, `registrarVersaoFicha`, `ficha_componentes` | UI chamar versão antes de editar |
| Receitas-base | **nova persistência** | `receitas_base`, `receita_componentes`, `necessidadesReceita` | tela de massas/recheios (não existe UI ainda) |
| Fabricação múltipla | existente | `registrarFabricacaoComCusto` | substituir chamada à `0148` pela RPC com custo |
| Estoque de Salgados | existente | `alocarReservaLote` + `reconhecerCmvPedido` | alocar lote na reserva e reconhecer na efetivação |
| Precificação | existente | consome `custo-lotes`/`custos-precificacao` (já puros) | expor custo histórico por lote |
| Financeiro Premium | existente | `apurarCmvPeriodo` → `cmvConsumo` de `montarDRE` | substituir indicador manual pelo apurado |

Nenhuma tela foi reconstruída. Os adaptadores são a única ponte nova; a UI
segue com os layouts aprovados.

## 6. Compatibilidade com a versão publicada

- `fichas_tecnicas.origem_consumo` é `por_pedido` por padrão: a baixa por
  pedido da `0075`/`0083` continua idêntica até alguém marcar `por_fabricacao`.
- `ficha_itens` e colunas legadas permanecem; `ficha_componentes` é espelho.
- `reservas_estoque`/`estoque_movimentacoes`/`lotes` não tiveram semântica
  alterada; a alocação de lote é tabela nova, sem débito.
- `estoque_movimentacoes` (0042) e RPCs `0144`/`0145` intocadas.
- Nenhuma migration anterior foi editada.
- Preços, 26 sabores, 25 combos, 7 kits inativos, 3 refrigerantes e 4
  embalagens não são tocados por `0156`–`0160` (nada de DML nesses cadastros).
- `0156`–`0160` são idempotentes na criação de objetos; o backfill de fichas é
  `ON CONFLICT`/`WHERE NOT EXISTS`.

## 7. Plano de publicação e reversão

Publicação (exige autorização expressa; **não executar agora**):

1. Conferir em homologação `lflzlcqinarrcgncafol` que a última migration
   aplicada é `0155`.
2. Backup/snapshot do banco antes da janela.
3. Aplicar `0156` → `0160` na ordem, uma transação por arquivo
   (`ON_ERROR_STOP`), sem `push`/deploy automático.
4. Verificar pós-aplicação: `receita_necessidades` responde, nenhuma ficha com
   `status_rendimento` nulo, backfill espelhou `ficha_itens`, RLS ativa nas
   tabelas novas, `cmv_eventos` vazia, preços inalterados.
5. Só então liberar telas para usar os adaptadores.

Reversão:

- Como nada depende das tabelas novas para o fluxo publicado, reverter =
  `DROP` dos objetos criados em `0156`–`0160` (tabelas, funções, triggers,
  políticas, colunas adicionadas) **sem** tocar em `ficha_itens`,
  `reservas_estoque`, `estoque_movimentacoes` ou `lotes`.
- Dados já gerados em `cmv_eventos`/`lote_fabricado_custo` não podem ser
  apagados: se houver uso real, a reversão exige exportação dessas tabelas
  antes do `DROP`.

## 8. Decisões operacionais pendentes (não tomadas aqui)

1. **Competência do CMV**: reconhecer na efetivação da venda
   (entrega/retirada) é **proposta** desta etapa. Precisa de aprovação
   explícita antes de virar regra definitiva.
2. **Quais produtos são fabricados em lote** (congelados, `por_fabricacao`) e
   quais são preparados por pedido (`por_pedido`). Sem isso, o custo de
   fabricação não cobre o catálogo real.
3. **Política de devolução**: quando é perda, quando é reaproveitável e quem
   autoriza estorno.
4. **Entregas parciais**: o contrato atual é um CMV por pedido; pedidos com
   entregas parciais/múltiplos lotes precisam de definição antes de uso real.
5. **Fritura/preparo**: confirmar que não baixa insumo de ficha
   `por_fabricacao` (comportamento atual do ensaio).

## 9. Dados reais pendentes

FT-002 (Fermix/farinha/rendimento), colheres da FT-001, recheios e rendimentos,
rendimentos finais por produto, custos de óleo/gás/energia/mão de obra/fixos,
embalagem por modalidade, composição efetiva dos 25 combos/7 kits, quais
produtos são congelados × preparados, política de devolução e quem autoriza
estorno. Nenhum valor foi inventado nesta etapa.

## 10. Git

- Arquivos novos: `drizzle/migrations/015{6,7,8,9}_*.sql`,
  `drizzle/migrations/0160_*.sql`,
  `scripts/homologacao-pg17/{ensaiar-e02-12-4.ps1,e02-12-4-persistencia.test.sql,plataforma-e02-12-4.sql}`,
  `src/lib/persistencia-e02-12-4.ts`, este relatório.
- Nenhum arquivo existente de cálculo, tela ou migration foi alterado.
- Sem push, sem deploy, sem migration remota.
