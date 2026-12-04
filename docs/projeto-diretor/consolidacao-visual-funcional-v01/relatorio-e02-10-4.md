# E02.10.4 — Reconciliação, catálogo e fechamento local

**Checkpoint local · nenhuma ação remota · E02.10 ainda não concluída**

Base `b9f0007`, tag `checkpoint-e02-10-restauracao-integral`, branch `consolidacao-visual-funcional-v01`, 04/12/2026. Este relatório cobre o avanço posterior ao [relatório E02.10.3](relatorio-e02-10-3.md). O plano de publicação está em [plano-publicacao-e02-10-4.md](plano-publicacao-e02-10-4.md) e o catálogo em [catalogo-e02-10-4.md](catalogo-e02-10-4.md).

## 1. Resultado em uma página

| Frente | Resultado |
| --- | --- |
| Reconciliação dos dez pedidos | Diagnóstico fechado; dez reservas históricas sem produto/lote, sem consumo e sem movimento. Encerramento administrativo preparado na 0151 e ensaiado com rollback. |
| Migration 0129 definitiva | Versão restrita e idempotente da ponte experimental; tabela e RPC de vínculos; zero vínculos na instalação; ensaio de autorização, conflito e idempotência aprovado. |
| Sequência de migrations | 0129 → 0146 → 0147 → 0148 → 0149 → 0150 → 0151 aplicada no clone descartável, com `COMMIT`. |
| Catálogo | 5 vínculos aprovados, 21 sabores sem vínculo, 15 preços, 25 combos fixos, 7 kits inativos, 3 bebidas e 4 embalagens. Carga ensaiada duas vezes com rollback e idempotência comprovada. |
| Testes pendentes | Troco, suprimento, sangria, fechamento, pagamentos múltiplos/parciais, compatibilidade com a aplicação anterior, integridade financeira e regressões concluídos. |
| Invariantes | Hashes de pedidos, itens, pagamentos, reservas, caixa, contas, ledger, produtos e sabores iguais aos da restauração integral. |
| Publicação | Plano, ordem, validação, inventário assistido, ativação controlada e reversão preparados; nada executado. |
| Bloqueio real | Aprovação do proprietário sobre as dez reservas, o destino dos pedidos #1018–#1022, o saldo do #1022 e o caso #1023. |

## 2. Reconciliação dos pedidos #1013–#1022

Todos os dez pertencem à conta do proprietário `8a788a93-0ecf-483e-a402-cc09f84fcd9c` (`luiz988061337@gmail.com`). Os nomes registram “teste fase 1” (#1013) e “teste homologação …” (#1018–#1022); #1016 está documentado como teste manual do PDV; #1014/#1015 foram confirmados como testes; #1017 segue o mesmo padrão de PDV balcão/Pix. Ainda assim, **não se presume que todos sejam testes**: a decisão sobre cada pedido é do proprietário.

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

O pedido #1023, de 03/12 às 21:30, tem total **R$ 0,85**, produto real `0d365131-59f4-49a6-a384-ddccb2f4f43d` (“bolinho de milho com queijo”) e reserva ativa. Ele está **fora dos dez**, não foi alterado e não pode ser encerrado pela 0151. O valor de R$ 0,85 é vedado como preço comercial. A decisão sobre esse pedido é separada.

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
| Catálogo | 0 vínculos, 0 combos, 0 bebidas e 0 embalagens antes da carga; 21 sabores sem produto |

As três funções com hash alterado (`criar_pedido_com_reserva`, `reservar_pedido_atomico`, `liberar_pedido_atomico`) mantêm a mesma assinatura e ganharam apenas o tratamento de kits. O caminho legado foi exercitado com pedido sem `kit_chave`: status `criado`, total R$ 3,80, pagamento imediato `pago`, reserva de 2 unidades, sem multiplicação por kit e sem campos de kit no item.

## 5. Catálogo comercial

O detalhamento está em [catalogo-e02-10-4.md](catalogo-e02-10-4.md). Resumo:

- **5 vínculos aprovados:** Bolinha de queijo, Bolinho de calabresa, Bolinho de milho com queijo, Coxinha de frango e Risoles de presunto e queijo, com os UUIDs conferidos;
- **21 sabores sem vínculo:** 4 fritos, 4 mini pastéis, 8 assados, 2 mini empadas e 3 mini pizzas; nenhum produto foi inventado;
- **15 preços de categoria**, de R$ 42,50 a R$ 54,00 no monte combo/sabor 50 e de R$ 0,75 a R$ 0,98 no congelado;
- **25 combos fixos** e **7 kits promocionais**, todos inativos;
- **3 bebidas** e **4 embalagens**, sem estoque inventado;
- os cinco produtos históricos mantêm o campo `preco = 0,85` do dump; a comercialização usa os preços de categoria e nenhum preço novo de R$ 0,85 é criado.

A carga `scripts/homologacao-pg17/carga-catalogo-e02-10-4.sql` foi executada **duas vezes na mesma transação** e terminou com `ROLLBACK`. Marcador: `E02104_CARGA_CATALOGO_IDEMPOTENTE_COM_ROLLBACK_OK`. A repetição não duplicou vínculos, preços, combos, bebidas ou embalagens; nenhum pedido, pagamento, ledger, reserva ou movimento foi alterado.

## 6. Testes concluídos

### 6.1 Ensaios SQL na cópia restaurada integral

| Fluxo | Roteiro | Resultado |
| --- | --- | --- |
| Troco positivo, suprimento e sangria | `ensaio-caixa-e02-10-3.test.sql` | `E02103_TROCO_SUPRIMENTO_SANGRIA_COM_ROLLBACK_OK` |
| Fechamento de caixa (exato e com diferença justificada) | `ensaiar-fechamento-e02-10-4.test.sql` | `E02104_FECHAMENTO_COM_ROLLBACK_OK` (SQL; a conferência autenticada da tela fica para a janela) |
| Reconciliação das dez reservas | `ensaiar-reconciliacao-e02-10-4.test.sql` | `E02104_RECONCILIACAO_COM_ROLLBACK_OK` |
| Compatibilidade do contrato de banco da aplicação anterior | `ensaiar-compatibilidade-e02-10-4.test.sql` | `E02104_COMPATIBILIDADE_ANTERIOR_COM_ROLLBACK_OK` |
| Pagamentos múltiplos e parciais (0145) | `scripts/central-pg17/ensaio-0145.test.sql` | `E02104_0145_PAGAMENTOS_MULTIPLOS_OK` |
| Carga comercial idempotente | `carga-catalogo-e02-10-4.sql` | `E02104_CARGA_CATALOGO_IDEMPOTENTE_COM_ROLLBACK_OK` |
| RPC de vínculos (0129) | ensaio transacional | `E02104_0129_RPC_OK` |
| Recebimento parcial, troco, idempotência, duplicidade e retirada quitada | `scripts/homologacao-pg17/retirada-quitacao-balcao.test.sql` | 34 asserções, 0 erro, `exit=0` |

O ensaio `retirada-quitacao-balcao.test.sql` roda em cluster PostgreSQL 17 descartável próprio, porque o próprio roteiro exige `127.0.0.1` e cria o schema do zero. Ele foi executado em cluster temporário isolado (porta 55432, `initdb` novo, sem dados reais), não na cópia restaurada, e comprovou: saldo parcial vindo do ledger; Admin sem capacidade bloqueado; atendente com `receber_pagamento` autorizada; recebimento parcial em produção; mesma chave não duplica; chave reutilizada em outro pedido recusada; valor acima do saldo recusado; troco não vira receita; pedido quitado pelo devido; auditoria de observações; retirada com saldo parcial bloqueada; retirada quitada sem novo pagamento. O cluster temporário foi encerrado e o banco descartado depois do ensaio.

### 6.2 Suítes locais já aprovadas

`financeiro-operacoes-atomicas` (1), `pdv-pagamento-posterior` (38), `pdv-0144-integracao` (28), `pdv-atomico-adaptador` (30), `pdv-correcoes-p0` (35), `recebimento-balcao` (14), `correcoes-homologacao` (19), `criacao` (203), `criacao-wrapper`, `integracao`, `fases` (134) e `pdv-estado-interface` (11).

### 6.3 Compatibilidade com a aplicação anterior

- 100% das colunas consumidas pela aplicação anterior continuam presentes;
- as únicas quatro colunas novas em tabelas existentes (`pedido_item_componentes.nome_snapshot`, `pedido_item_componentes.tipo_comercial`, `pedido_itens.kit_chave`, `pedido_itens.kit_unidades_por_combo`) são opcionais;
- as assinaturas das RPCs anteriores permanecem iguais;
- a RPC financeira 0145 está inalterada;
- o caminho legado de criação de pedido foi executado com sucesso no clone.

## 7. Publicação preparada, não executada

O [plano de publicação](plano-publicacao-e02-10-4.md) define:

1. destino único de homologação, branch oficial e flags obrigatórias;
2. ordem `0129 → 0146 → 0147 → 0148 → 0149 → 0150 → 0151`, com executor `postgres`;
3. reconciliação do histórico sem reaplicar DDL;
4. reconciliação das dez reservas com motivo, responsável, evidência e chave idempotente;
5. carga comercial idempotente;
6. validação de contagens, hashes, permissões e smoke test;
7. inventário físico assistido antes de qualquer ativação;
8. ativação controlada por item;
9. reversão por etapa, com preservação de histórico.

Nenhuma etapa remota foi executada. Não houve push, deploy, migration remota, alteração de flags, permissões ou produção.

## 8. Aprovação consolidada solicitada

Para destravar a E02.10, o proprietário precisa decidir de forma objetiva:

1. **Reservas #1013–#1022:** aprovar o encerramento administrativo das dez reservas históricas pela 0151, sem movimentação física e sem alteração de pedidos, pagamentos ou ledger.
2. **Pedidos #1018–#1022:** definir o destino de cada um — cancelar como teste, manter como histórico ou manter aberto. Para o #1022, definir o saldo pendente de R$ 54,90 (permanece pendente, será recebido ou será baixado com justificativa). Nenhum estorno automático será feito.
3. **Catálogo:** aprovar a carga dos 5 vínculos, 15 preços, 25 combos fixos, 3 bebidas e 4 embalagens, mantendo os 7 kits inativos e os 21 sabores sem vínculo até decisão específica.
4. **Publicação:** autorizar a janela de homologação somente depois do inventário físico assistido e da conferência de que o executor é `postgres`; a ativação comercial será uma decisão posterior por item.
5. **#1023:** decidir separadamente o destino do pedido de R$ 0,85 com produto real e reserva ativa.

Enquanto essas decisões não forem registradas, a E02.10 permanece **aberta**. A entrega atual é um checkpoint local auditável, não uma declaração de conclusão.

## 9. Arquivos e estado do Git

Novos arquivos desta etapa:

- `drizzle/migrations/0129_vinculos_operacionais_salgados.sql`
- `drizzle/migrations/0151_reconciliacao_reservas_historicas.sql`
- `scripts/homologacao-pg17/reverter-0129-vinculos-e02-10-4.sql`
- `scripts/homologacao-pg17/reverter-0151-reconciliacao-reservas.sql`
- `scripts/homologacao-pg17/ensaiar-reconciliacao-e02-10-4.test.sql`
- `scripts/homologacao-pg17/ensaiar-fechamento-e02-10-4.test.sql`
- `scripts/homologacao-pg17/ensaiar-compatibilidade-e02-10-4.test.sql`
- `scripts/homologacao-pg17/carga-catalogo-e02-10-4.sql`
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/relatorio-e02-10-4.md`
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/plano-publicacao-e02-10-4.md`
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/catalogo-e02-10-4.md`

A cópia integral original `neia-e02103-7ace7f6ec7a6438488feefc36b1f3e0f` permanece preservada. O clone `neia_e02104_ensaio` é descartável e não deve ser promovido.

## 10. Próximo passo

1. Registrar o checkpoint local com commit e tag.
2. Apresentar a aprovação consolidada da seção 8.
3. Após a aprovação, executar a janela de homologação conforme o plano, começando pelo backup e pela restauração de prova.
4. Não iniciar a E03 antes do fechamento da E02.10.
