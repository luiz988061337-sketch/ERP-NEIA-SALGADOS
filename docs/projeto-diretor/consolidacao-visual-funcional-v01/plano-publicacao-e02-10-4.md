# E02.10.4 — Plano definitivo de publicação e reversão

**Preparado localmente · não executado · depende de aprovação expressa**

Base `b9f0007`, branch de trabalho `consolidacao-visual-funcional-v01`, 04/12/2026. Este plano substitui, para a janela da E02.10.4, a sequência provisória do [plano E02.8.A](plano-e02-8a-contratos-migrations.md). Nenhuma etapa abaixo foi executada em homologação ou produção.

## 1. Destino e barreiras

| Item | Valor obrigatório |
| --- | --- |
| Ambiente | Homologação |
| Endereço único | `https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app` |
| Supabase | `lflzlcqinarrcgncafol` |
| Branch oficial | `resgate-visual-h01-h07-codex` |
| Flags | `VITE_DEMO_PREVIEW=0`, `NEIA_AMBIENTE=homologacao` |
| Produção | `ruioyioynwwwiqbjznoa` — proibida, somente leitura |

Toda escrita remota deve declarar `--project-ref lflzlcqinarrcgncafol` ou `NEIA_PROJETO_ALVO` e passar por `scripts/ambiente-seguro.mjs`. `supabase --linked`, `.env` e variáveis herdadas não são autoridade de destino. Divergência, produção ou dúvida bloqueiam antes de qualquer conexão.

**Não reaplicar 0143, 0144 ou 0145.** Elas já estão instaladas no backup e permanecem intactas. A 0133 continua fora da sequência.

## 2. Pré-condições de abertura

1. Aprovação consolidada do proprietário (seção 10).
2. Backup novo e verificável de homologação, com restauração de prova em cópia isolada.
3. Janela sem escrita concorrente de outro agente ou worktree.
4. Branch oficial sincronizada com o remoto e sem conflito conhecido.
5. Confirmação de que o executor das migrations é `postgres` (proprietário histórico da RPC `criar_pedido_com_reserva`). A 0129 recusa outro executor.
6. Nenhuma migration em andamento no mesmo banco.

**Parar imediatamente** se: o destino divergir; houver referência a produção; a demo estiver ativa; o backup não restaurar; o executor não for o proprietário esperado; ou qualquer contagem/hash divergir do ensaio.

## 3. Ordem definitiva das migrations

| Ordem | Migration | Efeito | Executor |
| ---: | --- | --- | --- |
| 1 | `0129_vinculos_operacionais_salgados.sql` | Tabela `sabores_estoque_vinculos` + RPC administrativa; zero vínculos na instalação | `postgres` |
| 2 | `0146_e02_5_catalogo_comercial.sql` | Tabelas comerciais (config, preços, combos, bebidas, embalagens, operações) | `postgres` |
| 3 | `0147_e02_8_escrita_catalogo_comercial.sql` | RPCs idempotentes de escrita do catálogo | `postgres` |
| 4 | `0148_e02_8_fabricacao_multipla.sql` | RPC de fabricação múltipla | `postgres` |
| 5 | `0149_e02_9_2_reserva_kits.sql` | Reserva e conferência de kits | `postgres` |
| 6 | `0150_e02_9_2_baixa_embalagens.sql` | Baixa de embalagens | `postgres` |
| 7 | `0151_reconciliacao_reservas_historicas.sql` | Trilha e RPC de encerramento administrativo de reservas históricas | `postgres` |

Cada arquivo já contém `BEGIN`/`COMMIT`, preflight e falha fechada. Aplicar um por vez, conferindo o marcador de sucesso e o estado logo após cada um. Não agrupar em um único comando e não pular etapas.

### 3.1 Histórico de migrations

A aplicação direta por `npm run sql:homolog` não registra `supabase_migrations.schema_migrations`. Depois de cada DDL, o histórico deve ser reconciliado com a versão e o nome aprovados, **sem reaplicar a DDL**. Modelo: `scripts/central-pg17/reconhecer-historico-0145.sql`.

Regras:

1. A linha de histórico entra somente depois de a DDL estar comprovadamente aplicada.
2. O SQL integral da migration é preservado em `statements`.
3. Nunca “consertar” o histórico reaplicando a migration.
4. Se a janela usar o runner oficial do Supabase, o registro é automático; nesse caso, não inserir a linha manualmente.
5. A versão da 0129 deve ser registrada de forma explícita; não renumerar migrations já publicadas.

## 4. Reconciliação das dez reservas

Executar somente depois da 0151 instalada e da aprovação da seção 10. Para cada pedido #1013–#1022:

1. Conferir que a reserva está `ativa`, com `produto_id` e `lote_id` nulos, sem `reserva_consumos` e sem movimento físico.
2. Chamar `public.reconciliar_reserva_historica(reserva_id, motivo, chave_idempotencia, evidencia)` com:
   - motivo contendo o número do pedido e a decisão aprovada;
   - chave idempotente estável, derivada da reserva;
   - evidência textual da conferência;
   - responsável = administrador autenticado.
3. Conferir o retorno `reconciliada` e a linha na trilha.
4. Repetir a mesma chamada e exigir `ja_reconciliada` (nenhuma escrita nova).
5. Conferir que pedidos, itens, pagamentos, ledger, contas, caixa e estoque não mudaram.

A RPC recusa: reserva com produto ou lote; reserva com consumo; reserva com movimento físico; pedido fora de `entregue`/`pronto`/`recebido`; usuário sem `admin`; e reserva já cancelada. **#1023 não pode ser reconciliada por essa via** e permanece intocada.

Antes da execução, registrar os hashes de `pedidos`, `pedido_itens`, `pedido_pagamento_eventos`, `reservas_estoque`, `estoque_mov`, `estoque_movimentacoes`, `caixa_sessoes`, `contas` e `conta_pagamento_eventos`. Repetir depois e comparar.

## 5. Carga comercial

Executar `scripts/homologacao-pg17/carga-catalogo-e02-10-4.sql` na cópia restaurada e, depois, em homologação, na janela autorizada.

A carga:

- grava os 5 vínculos aprovados;
- grava os 15 preços de categoria;
- grava os 32 combos (25 fixos + 7 kits), todos inativos;
- cria as 3 bebidas e as 4 embalagens;
- confere 5 vínculos ativos, 21 sabores sem produto, 15 preços, 32 combos, 7 kits com bebida, 3 bebidas, 4 embalagens e zero disponibilidade;
- não cria lote, não movimenta estoque e não altera pedidos, pagamentos, ledger ou reservas.

A carga é idempotente. Executar duas vezes e conferir que as contagens não dobram. O ensaio local terminou com `E02104_CARGA_CATALOGO_IDEMPOTENTE_COM_ROLLBACK_OK`.

## 6. Validação após a carga

| Prova | Critério |
| --- | --- |
| Vínculos | 5 ativos, nenhum produto repetido, projeção `sabores_estoque.produto_id` sincronizada |
| Sabores | 26 no total, 21 sem produto, nenhum vínculo inferido por nome |
| Preços | 15 linhas, nenhum valor zero ou negativo, nenhum R$ 0,85 comercial |
| Combos | 32 no total, 25 sem bebida, 7 com bebida, todos inativos |
| Bebidas e embalagens | 3 e 4, sem estoque inventado |
| Estoque | nenhum lote, movimento ou reserva novo pela carga |
| Financeiro | hashes de pedidos, pagamentos, ledger, contas e caixa iguais aos do backup |
| Permissões | RPCs administrativas restritas; leitura de equipe conforme a 0129; `anon` sem escrita |
| Histórico | migrations registradas sem reaplicação |
| Aplicação | rotas principais e RPCs anteriores respondendo contra o schema aditivo |

## 7. Integração da branch e publicação

1. Integrar o commit/tag aprovados na branch oficial `resgate-visual-h01-h07-codex`, sem force push e sem reescrever histórico publicado.
2. Conferir o diff e repetir os testes de regressão pertinentes.
3. Publicar no endereço único de homologação com `VITE_DEMO_PREVIEW=0` e `NEIA_AMBIENTE=homologacao`.
4. Conferir a versão publicada, as flags e a ausência de referências ao banco de produção.
5. Executar o smoke test autenticado: login, painel, PDV, produção, financeiro, estoque e cardápio.
6. Aguardar a aprovação manual do proprietário antes de qualquer ativação comercial.

Não criar novo projeto, novo endereço ou branch paralela de homologação.

## 8. Inventário físico assistido

A carga não cria estoque. Antes de ativar qualquer venda, o proprietário ou responsável designado deve, com o agente:

1. contar fisicamente cada sabor com vínculo aprovado;
2. conferir validade e integridade dos lotes;
3. registrar os lotes pelo fluxo assistido existente, com quantidade contada e validade;
4. confirmar que o saldo comercial passa a refletir apenas o que foi contado;
5. registrar a ata da contagem com data, responsável e evidência.

Nenhum saldo, custo ou validade pode ser estimado. Sabor sem contagem permanece com saldo desconhecido e não deve ser ativado.

## 9. Ativação controlada

A ativação é uma etapa separada da carga e do inventário. Só pode ocorrer com:

- inventário conferido para o item;
- vínculo e preço aprovados;
- embalagem e bebida conferidas, quando aplicável;
- decisão expressa do proprietário por item ou grupo;
- registro de auditoria da ativação.

Os 7 kits promocionais permanecem inativos até decisão específica. Os 21 sabores sem vínculo não podem ser ativados.

## 10. Reversão

### 10.1 Antes de qualquer dado

| Objeto | Procedimento |
| --- | --- |
| 0151 | `scripts/homologacao-pg17/reverter-0151-reconciliacao-reservas.sql`; bloqueia se houver trilha |
| 0150–0146 | Reversões documentadas no cabeçalho de cada migration; remover RPCs/tabelas na ordem inversa, com `RESTRICT` |
| 0129 | `scripts/homologacao-pg17/reverter-0129-vinculos-e02-10-4.sql`; bloqueia se houver vínculo, projeção ou dependente |

Os dois roteiros foram ensaiados no clone com `ROLLBACK`. A reversão da 0151 executou a remoção completa em transação (`E02104_REVERSAO_0151_COM_ROLLBACK_OK`). A reversão da 0129 recusou corretamente enquanto a 0146 estava instalada (`reversao_bloqueada: migrations 0146+ dependentes instaladas; reverter na ordem inversa`), comprovando a ordem inversa obrigatória.

### 10.2 Depois de dados

1. **Nunca apagar histórico.** Se a 0151 já reconciliou reservas, preservar a trilha e reverter a aplicação; uma compensação que devolva a reserva a `ativa` exige nova decisão, nova evidência e novo registro auditável.
2. Se a carga comercial já ocorreu, não dropar as tabelas com dados. Reverter a aplicação e manter o contrato aditivo; uma limpeza exige inventário do que foi gravado e autorização específica.
3. Se a 0129 já tem vínculos, não dropar a tabela. Preservar vínculos e projeções; a remoção exige compensação documentada.
4. Restaurar o backup somente como último recurso, com autorização expressa, pois descarta escritas posteriores.

## 11. Evidências a arquivar

- backup, hash e prova de restauração;
- saída de cada migration e do histórico reconciliado;
- hashes antes/depois de pedidos, pagamentos, ledger, reservas, caixa e contas;
- retorno das dez reconciliações e da repetição idempotente;
- contagens do catálogo antes/depois e prova de idempotência;
- captura ou log do smoke test autenticado;
- ata do inventário físico;
- registro de ativação por item;
- confirmação de flags e endereço.

## 12. Fora de escopo

Este plano não autoriza: escrita remota, migration remota, push, deploy, alteração de flags, ativação comercial, alteração de permissões, produção, mudança visual ou início da E03. Cada uma dessas ações depende de autorização expressa e registro próprio.
