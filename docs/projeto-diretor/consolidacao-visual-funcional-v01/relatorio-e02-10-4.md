# E02.10.4 — Reconciliação, catálogo e fechamento local

**Checkpoint local atualizado · nenhuma ação remota · E02.10 ainda não concluída**

Base `b9f0007`, complemento sobre `cc8785a`, tag `checkpoint-e02-10-4`, branch `consolidacao-visual-funcional-v01`, 05/12/2026. Este relatório cobre o avanço posterior ao [relatório E02.10.3](relatorio-e02-10-3.md) e incorpora o complemento aprovado pelo proprietário em 05/12/2026. O plano de publicação está em [plano-publicacao-e02-10-4.md](plano-publicacao-e02-10-4.md) e o catálogo em [catalogo-e02-10-4.md](catalogo-e02-10-4.md).

## 1. Resultado em uma página

| Frente | Resultado |
| --- | --- |
| Reconciliação dos dez pedidos | Dez reservas históricas encerradas na cópia local pela 0151, com trilha, motivo, responsável, evidência e chave idempotente; nenhum movimento físico ou financeiro. |
| Migration 0129 definitiva | Versão restrita e idempotente da ponte experimental; tabela e RPC de vínculos; zero vínculos na instalação; ensaio de autorização, conflito e idempotência aprovado. |
| Sequência de migrations | `0129 → 0146 → 0147 → 0148 → 0149 → 0150 → 0151` aplicada no clone descartável, com `COMMIT`; a 0152 (registros de teste) foi preparada e aplicada no clone. A E02.10.5 acrescentou as 0153 e 0154, também aplicadas apenas no clone. |
| Catálogo | 26 vínculos ativos: 5 UUIDs aprovados preservados e 21 produtos novos deterministas, todos bloqueados. 29 produtos, 15 preços, 25 combos fixos, 7 kits inativos, 3 bebidas e 4 embalagens. |
| Pedidos de teste | #1018–#1022 encerrados como `cancelado` + `reembolsado`, com estorno integral de R$ 614,60 pela RPC oficial e ledger zerado. #1013–#1017 preservados como histórico e marcados como teste. |
| Separação de dados | 0152 criada; 15 pedidos existentes marcados como teste (11 do lote 1013–1023 e 4 do lote de homologação central), com função `pedido_e_registro_teste` para os indicadores futuros. |
| #1023 | Encerrado na E02.10.5 pela via restrita da 0153 (ver [relatório E02.10.5](relatorio-e02-10-5.md)); antes do encerramento, o bloqueio operacional estava comprovado em ensaio com rollback. |
| Testes pendentes | Catálogo de 26 vínculos, guardas da 0151, dez reservas, fechamento dos cinco pedidos, marcação de teste e bloqueio do #1023 ensaiados; regressões anteriores preservadas. A E02.10.5 acrescentou os ensaios da 0153 e a verificação de integridade. |
| Invariantes | Hashes de pedidos, itens, pagamentos, reservas, caixa, contas e estoque conferidos em cada etapa; nenhum lote ou movimento físico inventado. |
| Publicação | Plano, ordem, validação, inventário assistido, ativação controlada e reversão atualizados para o catálogo completo, a 0152 e as 0153/0154; nada executado. |
| Bloqueio real | Autorização expressa de publicação; inventário físico; decisão de ativação comercial. |

## 2. Reconciliação dos pedidos #1013–#1022

Todos os dez pertencem à conta do proprietário `8a788a93-0ecf-483e-a402-cc09f84fcd9c` (`luiz988061337@gmail.com`). Os nomes registram “teste fase 1” (#1013) e “teste homologação …” (#1018–#1022); #1016 está documentado como teste manual do PDV; #1014/#1015 foram confirmados como testes; #1017 segue o mesmo padrão de PDV balcão/Pix. Em 05/12/2026 o proprietário declarou que **todos os pedidos existentes são de teste** e que não há vendas reais cadastradas; a decisão está registrada no complemento desta etapa.

| Pedido | Status | Total | Recebido | Reserva | Evidência | Proposta |
| ---: | --- | ---: | ---: | --- | --- | --- |
| 1013 | entregue | R$ 94,90 | R$ 94,90 | ativa, sem produto/lote | Retirada e conferência em 28/11; sem consumo ou movimento | Encerrar a reserva; preservar o pedido e o pagamento |
| 1014 | entregue | R$ 94,90 | R$ 94,90 | ativa, sem produto/lote | Retirada e conferência em 28/11 | Idem |
| 1015 | entregue | R$ 94,90 | R$ 94,90 | ativa, sem produto/lote | Retirada e conferência em 28/11 | Idem |
| 1016 | entregue | R$ 94,90 | R$ 94,90 | ativa, sem produto/lote | Teste manual do PDV documentado | Idem |
| 1017 | entregue | R$ 94,90 | R$ 94,90 | ativa, sem produto/lote | Retirada e conferência em 30/11 | Idem |
| 1018 | pronto | R$ 159,90 | R$ 159,90 | ativa, sem produto/lote | Conferência em 03/12; sem retirada | Encerrar a reserva; decidir se o pedido é teste, histórico ou segue aberto |
| 1019 | recebido | R$ 94,90 | R$ 94,90 | ativa, sem produto/lote | Sem conferência, retirada ou composição | Encerrar a reserva; decidir o pedido |
| 1020 | recebido | R$ 159,90 | R$ 159,90 | ativa, sem produto/lote | Sem conferência, retirada ou composição | Idem |
| 1021 | recebido | R$ 159,90 | R$ 159,90 | ativa, sem produto/lote | Pix R$ 60,00 + dinheiro R$ 99,90, troco R$ 10,10; sessão de caixa | Idem; preservar os dois eventos e o troco |
| 1022 | recebido | R$ 94,90 | R$ 40,00 | ativa, sem produto/lote | Pix R$ 40,00; saldo pendente R$ 54,90 | Idem; decidir o saldo sem estorno automático |

O ledger dos dez soma **R$ 1.089,10** em recebimentos registrados. Nenhuma reserva tem produto, lote, consumo ou movimento físico. Nenhum pedido, pagamento, item, conta ou evento de caixa foi alterado nesta etapa.

### 2.1 O que a 0151 faz

A migration `0151_reconciliacao_reservas_historicas.sql` cria:

- `public.reconciliacao_reservas_historicas`: trilha imutável com reserva original, pedido, status anterior/novo, motivo, responsável, evidência, chave idempotente e data;
- `public.reconciliar_reserva_historica(uuid, text, uuid, text)`: RPC `SECURITY DEFINER`, restrita a `admin`, que encerra **somente** reservas ativas sem produto/lote, sem consumo e sem movimento físico;
- recusa explícita para reserva com identidade física, consumo, movimento, pedido em estado não reconciliável, usuário sem permissão e chave idempotente divergente;
- registro em `admin_logs` e preservação de pedidos, pagamentos, ledger, estoque e lotes.

A reserva não é apagada: passa de `ativa` para `cancelada`. Nenhum movimento físico é criado. A reversão segura está em `scripts/homologacao-pg17/reverter-0151-reconciliacao-reservas.sql` e bloqueia se a trilha não estiver vazia.

### 2.2 Ensaio da reconciliação

No clone `neia_e02104_ensaio`, em transação com `ROLLBACK`:

- dez reservas encerradas, dez linhas de trilha, zero reservas ativas nos dez pedidos;
- motivo, responsável e evidência preenchidos;
- repetição da mesma chave devolve `ja_reconciliada`;
- #1023 é recusada com `reserva_com_identidade_fisica`;
- usuário fora de `admin` recebe `permissao_negada` antes de qualquer escrita;
- hashes de pedidos, itens, pagamentos, reservas (identidade), caixa, contas e ledger permanecem iguais;
- nenhum `estoque_mov`, `estoque_movimentacoes` ou `reserva_consumos` novo.

Marcador: `E02104_RECONCILIACAO_COM_ROLLBACK_OK`.

### 2.3 Achado separado: #1023

O pedido #1023, de 03/12 às 21:30, tem total **R$ 0,85**, produto real `0d365131-59f4-49a6-a384-ddccb2f4f43d` (“bolinho de milho com queijo”) e reserva ativa. Ele está **fora dos dez**, não foi alterado e não pode ser encerrado pela 0151. O valor de R$ 0,85 é vedado como preço comercial.

O proprietário aprovou preparar o cancelamento pelo fluxo operacional normal. O ensaio local comprovou dois bloqueios independentes:

1. `cancelar_pedido_atomico` recusa pedido com `pagamento_status='pago'` retornando `pagamento_nao_elegivel`; a 0093 só aceita `pendente`.
2. Mesmo após o estorno sancionado e o reembolso, `liberar_pedido_atomico` recusa a reserva ativa com `reconciliacao_pendente` porque `reserva_proveniencia` está vazia. Os caminhos legados (`liberar_reserva_atomica`/`liberar_reserva_pedido`) creditariam `produtos.estoque` e criariam movimento físico fictício — proibidos.

Nada foi alterado no #1023: o ensaio termina com `ROLLBACK`. O cancelamento exige uma decisão específica sobre um caminho administrativo auditado para a reserva com identidade física e sem lote, ou a manutenção do pedido aberto. Marcador: `E02104_1023_BLOQUEIO_OPERACIONAL_CONFIRMADO_COM_ROLLBACK_OK`.

### 2.4 Execução local aprovada em 05/12/2026

Na cópia isolada `neia_e02104_ensaio`, com `COMMIT` e reexecução idempotente:

- `scripts/homologacao-pg17/encerrar-dez-reservas-e02-10-4.sql` encerrou as dez reservas (#1013–#1022), criou dez linhas de trilha e registrou `dez_reservas_historicas_encerradas` em `admin_logs`. Antes: 11 reservas ativas; depois: 1 (apenas #1023). Hashes de pedidos, itens, pagamentos, caixa, contas e identidade das reservas permaneceram iguais. Marcador: `E02104_DEZ_RESERVAS_ENCERRADAS_OK`.
- O mesmo roteiro, reexecutado, não escreveu nada novo e voltou a terminar com o marcador.
- Nenhum `estoque_mov`, `estoque_movimentacoes` ou `reserva_consumos` foi criado; nenhum lote existe.

## 3. Migration 0129 definitiva

`drizzle/migrations/0129_vinculos_operacionais_salgados.sql` substitui a ponte experimental da E02.10.3. Escopo restrito:

- tabela `sabores_estoque_vinculos`, vazia na instalação;
- RPC administrativa `vincular_sabor_estoque_produto`;
- leitura de equipe e escrita somente pela RPC;
- preflight que exige `sabores_estoque`, `produtos`, `admin_logs`, `auth.users`, `has_role` e `criar_pedido_com_reserva`;
- exigência de que o executor seja o proprietário histórico da RPC de pedidos (`postgres`);
- recusa de tabela existente com formato divergente;
- idempotência e bloqueio de substituição, produto repetido e sabor inexistente.

Não altera pedidos, itens, pagamentos, ledger, reservas, lotes, estoque, 0143, 0144 ou 0145. Não cria vínculo automático e não libera estoque.

Ensaio no clone: vínculo inicial, projeção sincronizada, repetição `ja_registrado`, conflito de sabor, conflito de produto, recusa de não-admin e de anônimo, contagem final 1, tudo com `ROLLBACK`. Marcador: `E02104_0129_RPC_OK`.

## 4. Sequência aplicada no clone

A sequência `0129 → 0146 → 0147 → 0148 → 0149 → 0150 → 0151` foi aplicada no clone descartável como `postgres`, com `COMMIT` em cada etapa. Resultado:

| Prova | Resultado |
| --- | --- |
| Objetos novos | 13 tabelas, 16 funções, 4 colunas opcionais em tabelas existentes |
| Colunas removidas ou com tipo/nulabilidade alterado | 0 |
| Assinaturas das RPCs da aplicação anterior | Preservadas |
| `registrar_venda_pdv_atomica` (0145) | Hash `811ecf6606108cbea0c7c42e5da36fff`, inalterado |
| `criar_pedido_com_reserva` | Assinatura preservada; caminho legado sem kit mantém quantidade, preço e histórico |
| Dados históricos e financeiros | Hashes iguais aos da restauração integral |
| Catálogo | Após as migrations e antes da carga: 0 vínculos, 0 combos, 0 bebidas e 0 embalagens; 21 sabores sem produto. Depois da carga local: 26 vínculos, 29 produtos, 32 combos, 3 bebidas e 4 embalagens. |

As três funções com hash alterado (`criar_pedido_com_reserva`, `reservar_pedido_atomico`, `liberar_pedido_atomico`) mantêm a mesma assinatura e ganharam apenas o tratamento de kits. O caminho legado foi exercitado com pedido sem `kit_chave`: status `criado`, total R$ 3,80, pagamento imediato `pago`, reserva de 2 unidades, sem multiplicação por kit e sem campos de kit no item.

## 5. Catálogo comercial

O detalhamento está em [catalogo-e02-10-4.md](catalogo-e02-10-4.md). Resumo:

- **26 vínculos ativos:** os 5 UUIDs aprovados (Bolinha de queijo, Bolinho de calabresa, Bolinho de milho com queijo, Coxinha de frango e Risoles de presunto e queijo) foram preservados e os outros 21 sabores receberam produto determinista;
- **21 produtos novos:** UUID `md5('e02.10:sabor:'||chave)`, nome canônico, categoria comercial correspondente, preço unitário derivado de `sabor_50`, `estoque=0`, `disponivel=false` e `custo=NULL`;
- **15 preços de categoria**, de R$ 42,50 a R$ 54,00 no monte combo/sabor 50 e de R$ 0,75 a R$ 0,98 no congelado, replicados na configuração dos 26 produtos;
- **25 combos fixos** e **7 kits promocionais**, todos inativos, com as bebidas dos kits conferidas;
- **3 bebidas** e **4 embalagens**, sem estoque inventado;
- os cinco produtos históricos mantêm UUID, nome, `preco = 0,85`, estoque e disponibilidade do dump; nenhum valor legado foi sobrescrito.

A carga definitiva é `scripts/homologacao-pg17/carga-catalogo-26-e02-10-4.sql`. Ela foi executada com `COMMIT` na cópia local e o ensaio `scripts/homologacao-pg17/ensaiar-catalogo-26-e02-10-4.test.sql` a executou **duas vezes na mesma transação**, terminando com `ROLLBACK`. Marcador: `E02104_CATALOGO_26_COM_ROLLBACK_OK`. A repetição não duplicou vínculo, produto, preço, combo, bebida ou embalagem; nenhum pedido, pagamento, ledger, reserva ou movimento foi alterado. O ensaio confere também que todo sabor citado em combo tem vínculo e que a ativação de kit continua bloqueada pela 0147.

## 5.1 Encerramento dos pedidos de teste #1018–#1022

O roteiro `scripts/homologacao-pg17/regularizar-pedidos-teste-e02-10-4.sql` foi executado com `COMMIT` e reexecutado sem efeito novo. Para cada pedido:

1. estornou integralmente, pela RPC `estornar_pagamento_pedido`, cada recebimento ainda não estornado (inclusive os R$ 40,00 parciais do #1022);
2. marcou `pagamento_status='reembolsado'` (saída sancionada pela 0094);
3. encerrou o pedido como `cancelado`, com linha em `pedido_status_historico` e sem chamar liberação quando não havia reserva ativa — as reservas já tinham sido encerradas pela 0151;
4. conferiu ledger de cada pedido em zero, ausência de reserva ativa, hashes de itens, caixa, contas, estoque e reservas inalterados.

Resultado: 6 eventos de pagamento e 6 estornos, R$ 614,60 estornados, saldo zero nos cinco pedidos. Marcador: `E02104_PEDIDOS_TESTE_1018_1022_ENCERRADOS_OK`. O #1022 não gerou cobrança nem dívida: os R$ 54,90 nunca recebidos foram encerrados junto com o pedido de teste.

## 5.2 Separação dos registros de teste (0152)

A migration aditiva `0152_e02_10_4_registros_teste.sql` cria:

- `public.registros_teste` (pedido, motivo, evidência, responsável, chave idempotente e data), com RLS e sem escrita direta;
- `public.marcar_pedido_teste(uuid,text,text,uuid)`, restrita a `admin`, idempotente e auditada em `admin_logs`;
- `public.pedido_e_registro_teste(uuid)`, consulta booleana para os indicadores futuros.

O roteiro `scripts/homologacao-pg17/marcar-pedidos-teste-e02-10-4.sql` marcou **15 pedidos**: #1013–#1023 e os quatro pedidos de homologação central `2147000301`, `2147000302`, `2147000321` e `2147000322`. A marcação não alterou pedidos, itens, pagamentos, ledger, caixa, contas, estoque ou reservas. Marcador: `E02104_REGISTROS_TESTE_MARCADOS_OK`. Reexecutado, devolve `ja_marcado` sem duplicar linha. A consulta canônica para os indicadores é `NOT public.pedido_e_registro_teste(p.id)` ou `NOT EXISTS (SELECT 1 FROM public.registros_teste rt WHERE rt.pedido_id = p.id)`.

A reversão `scripts/homologacao-pg17/reverter-0152-registros-teste.sql` bloqueia enquanto houver qualquer pedido marcado (ensaio: `reversao_bloqueada: 15 pedido(s) marcado(s) como teste`).

## 6. Testes concluídos

### 6.1 Ensaios SQL na cópia restaurada integral

| Fluxo | Roteiro | Resultado |
| --- | --- | --- |
| Catálogo completo dos 26 sabores, idempotente | `ensaiar-catalogo-26-e02-10-4.test.sql` | `E02104_CATALOGO_26_COM_ROLLBACK_OK` |
| Guardas da 0151 (pedido em aberto, identidade física, sem movimento/ledger) | `ensaiar-0151-nao-encerra-abertos-e02-10-4.test.sql` | `E02104_0151_GUARDAS_COM_ROLLBACK_OK` |
| Troco positivo, suprimento e sangria | `ensaio-caixa-e02-10-3.test.sql` | `E02103_TROCO_SUPRIMENTO_SANGRIA_COM_ROLLBACK_OK` |
| Fechamento de caixa (exato e com diferença justificada) | `ensaiar-fechamento-e02-10-4.test.sql` | `E02104_FECHAMENTO_COM_ROLLBACK_OK` (SQL; a conferência autenticada da tela fica para a janela) |
| Reconciliação das dez reservas | `ensaiar-reconciliacao-e02-10-4.test.sql` | `E02104_RECONCILIACAO_COM_ROLLBACK_OK` |
| Compatibilidade do contrato de banco da aplicação anterior | `ensaiar-compatibilidade-e02-10-4.test.sql` | `E02104_COMPATIBILIDADE_ANTERIOR_COM_ROLLBACK_OK` |
| Pagamentos múltiplos e parciais (0145) | `scripts/central-pg17/ensaio-0145.test.sql` | `E02104_0145_PAGAMENTOS_MULTIPLOS_OK` |
| RPC de vínculos (0129) | ensaio transacional | `E02104_0129_RPC_OK` |
| Recebimento parcial, troco, idempotência, duplicidade e retirada quitada | `scripts/homologacao-pg17/retirada-quitacao-balcao.test.sql` | 34 asserções, 0 erro, `exit=0` |

### 6.2 Execuções locais com `COMMIT` (cópia isolada)

| Fluxo | Roteiro | Resultado |
| --- | --- | --- |
| Carga dos 26 vínculos | `carga-catalogo-26-e02-10-4.sql` | 26 vínculos, 29 produtos, 15 preços, 32 combos, 3 bebidas, 4 embalagens, 0 lotes |
| Dez reservas históricas | `encerrar-dez-reservas-e02-10-4.sql` | `E02104_DEZ_RESERVAS_ENCERRADAS_OK` (duas execuções) |
| Pedidos #1018–#1022 | `regularizar-pedidos-teste-e02-10-4.sql` | `E02104_PEDIDOS_TESTE_1018_1022_ENCERRADOS_OK` (duas execuções) |
| Marcação de teste | `marcar-pedidos-teste-e02-10-4.sql` | `E02104_REGISTROS_TESTE_MARCADOS_OK` (duas execuções; 15 pedidos) |
| Bloqueio do #1023 | `ensaiar-cancelamento-1023-e02-10-4.test.sql` | `E02104_1023_BLOQUEIO_OPERACIONAL_CONFIRMADO_COM_ROLLBACK_OK` |
| Reversão da 0152 com trilha | `reverter-0152-registros-teste.sql` | bloqueio esperado com 15 marcações |

O ensaio `retirada-quitacao-balcao.test.sql` roda em cluster PostgreSQL 17 descartável próprio, porque o próprio roteiro exige `127.0.0.1` e cria o schema do zero. Ele foi executado em cluster temporário isolado (porta 55432, `initdb` novo, sem dados reais), não na cópia restaurada, e comprovou: saldo parcial vindo do ledger; Admin sem capacidade bloqueado; atendente com `receber_pagamento` autorizada; recebimento parcial em produção; mesma chave não duplica; chave reutilizada em outro pedido recusada; valor acima do saldo recusado; troco não vira receita; pedido quitado pelo devido; auditoria de observações; retirada com saldo parcial bloqueada; retirada quitada sem novo pagamento. O cluster temporário foi encerrado e o banco descartado depois do ensaio.

### 6.3 Suítes locais já aprovadas

`financeiro-operacoes-atomicas` (1), `pdv-pagamento-posterior` (38), `pdv-0144-integracao` (28), `pdv-atomico-adaptador` (30), `pdv-correcoes-p0` (35), `recebimento-balcao` (14), `correcoes-homologacao` (19), `criacao` (203), `criacao-wrapper`, `integracao`, `fases` (134) e `pdv-estado-interface` (11).

### 6.4 Compatibilidade com a aplicação anterior

- 100% das colunas consumidas pela aplicação anterior continuam presentes;
- as únicas quatro colunas novas em tabelas existentes (`pedido_item_componentes.nome_snapshot`, `pedido_item_componentes.tipo_comercial`, `pedido_itens.kit_chave`, `pedido_itens.kit_unidades_por_combo`) são opcionais;
- as assinaturas das RPCs anteriores permanecem iguais;
- a RPC financeira 0145 está inalterada;
- o caminho legado de criação de pedido foi executado com sucesso no clone.

## 7. Publicação preparada, não executada

O [plano de publicação](plano-publicacao-e02-10-4.md) define:

1. destino único de homologação, branch oficial e flags obrigatórias;
2. ordem `0129 → 0146 → 0147 → 0148 → 0149 → 0150 → 0151 → 0152 → 0153 → 0154`, com executor `postgres`;
3. reconciliação do histórico sem reaplicar DDL;
4. encerramento das dez reservas com motivo, responsável, evidência e chave idempotente;
5. carga comercial dos 26 vínculos, idempotente;
6. encerramento dos pedidos #1018–#1022 com estorno pela RPC oficial e ledger zerado;
7. marcação dos 15 pedidos de teste e uso de `pedido_e_registro_teste` nos indicadores;
8. validação de contagens, hashes, permissões e smoke test;
9. inventário físico assistido antes de qualquer ativação;
10. ativação controlada por item;
11. reversão por etapa, com preservação de histórico.

Nenhuma etapa remota foi executada. Não houve push, deploy, migration remota, alteração de flags, permissões ou produção.

## 8. Decisões registradas e pendências reais

O complemento de 05/12/2026 registrou:

1. **Reservas #1013–#1022:** encerramento administrativo aprovado e executado na cópia local pela 0151;
2. **Pedidos #1018–#1022:** encerramento aprovado e executado como `cancelado` + `reembolsado`, com estorno integral de R$ 614,60 e sem dívida real;
3. **Saldo do #1022:** os R$ 54,90 não representam dívida e foram encerrados com o pedido;
4. **Catálogo:** 26 vínculos completos aprovados, com os cinco UUIDs preservados e os 21 produtos novos bloqueados;
5. **Separação de teste:** 15 pedidos marcados na 0152; indicadores futuros devem excluí-los.

Continuam pendentes, sem autorização para execução remota:

- **#1023:** encerrado na E02.10.5 pela 0153, com trilha e estorno de R$ 0,85; ver [relatório E02.10.5](relatorio-e02-10-5.md).
- **Publicação:** autorizar a janela de homologação, o backup, a sequência de migrations e as 0152/0153/0154.
- **Inventário físico:** contar e registrar os lotes dos 26 sabores antes de liberar estoque.
- **Ativação comercial:** decidir por item ou grupo, incluindo combos, kits e bebidas.
- **Indicadores:** filtro de teste implementado em todas as telas de negócio; falta apenas publicar a 0154 e conferir na janela.

Enquanto essas decisões não forem registradas, a E02.10 permanece **aberta**. A entrega atual é um checkpoint local auditável, não uma declaração de conclusão.

## 9. Arquivos e estado do Git

Arquivos desta etapa (além dos já registrados no checkpoint anterior):

- `drizzle/migrations/0129_vinculos_operacionais_salgados.sql`
- `drizzle/migrations/0151_reconciliacao_reservas_historicas.sql`
- `drizzle/migrations/0152_e02_10_4_registros_teste.sql`
- `scripts/homologacao-pg17/reverter-0129-vinculos-e02-10-4.sql`
- `scripts/homologacao-pg17/reverter-0151-reconciliacao-reservas.sql`
- `scripts/homologacao-pg17/reverter-0152-registros-teste.sql`
- `scripts/homologacao-pg17/ensaiar-reconciliacao-e02-10-4.test.sql`
- `scripts/homologacao-pg17/ensaiar-fechamento-e02-10-4.test.sql`
- `scripts/homologacao-pg17/ensaiar-compatibilidade-e02-10-4.test.sql`
- `scripts/homologacao-pg17/ensaiar-catalogo-26-e02-10-4.test.sql`
- `scripts/homologacao-pg17/ensaiar-0151-nao-encerra-abertos-e02-10-4.test.sql`
- `scripts/homologacao-pg17/ensaiar-cancelamento-1023-e02-10-4.test.sql`
- `scripts/homologacao-pg17/carga-catalogo-26-e02-10-4.sql`
- `scripts/homologacao-pg17/encerrar-dez-reservas-e02-10-4.sql`
- `scripts/homologacao-pg17/regularizar-pedidos-teste-e02-10-4.sql`
- `scripts/homologacao-pg17/marcar-pedidos-teste-e02-10-4.sql`
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/relatorio-e02-10-4.md`
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/plano-publicacao-e02-10-4.md`
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/catalogo-e02-10-4.md`

A cópia integral original `neia-e02103-7ace7f6ec7a6438488feefc36b1f3e0f` permanece preservada. O clone `neia_e02104_ensaio` é descartável e não deve ser promovido.

## 10. Próximo passo

1. Registrar o checkpoint local com commit e tag.
2. Apresentar a decisão pendente do #1023 e a autorização de publicação.
3. Após a autorização, executar a janela de homologação conforme o plano, começando pelo backup e pela restauração de prova.
4. Não iniciar a E03 antes do fechamento da E02.10.
