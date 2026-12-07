# E02.10.4 — Plano definitivo de publicação e reversão

**Preparado localmente · não executado · depende de aprovação expressa**

Base `b9f0007`, complemento sobre `cc8785a`, branch de trabalho `consolidacao-visual-funcional-v01`, 05/12/2026. Este plano substitui, para a janela da E02.10.4, a sequência provisória do [plano E02.8.A](plano-e02-8a-contratos-migrations.md). Nenhuma etapa abaixo foi executada em homologação ou produção. O complemento aprovado pelo proprietário em 05/12/2026 está incorporado (dez reservas, pedidos de teste, catálogo de 26 vínculos e separação de registros de teste). A revisão E02.10.5 acrescenta o encerramento do #1023 pela 0153, a RPC de IDs de teste da 0154 e o filtro dos indicadores de negócio.

## Procedimento final da E02 para homologação

A janela exige autorização expressa e um ponto de recuperação que corresponda ao estado afetado. O [roteiro de homologação](../../../scripts/homologacao-e02-10-7/publicar.mjs) fixa a API de gestão do Supabase em HTTPS e o projeto `lflzlcqinarrcgncafol`. No PostgreSQL, exige banco e executor `postgres`, o responsável explícito, os UUIDs autorizados e a assinatura da 0145. A simulação valida o manifesto e os artefatos e calcula o hash do SQL.

1. Fixar a revisão da branch oficial, confirmar o bloqueio do deploy automático e o alias existente, e suspender escritas concorrentes enquanto durar a janela.
2. Comparar o estado afetado com a cópia íntegra e verificada do backup nativo de 04/12, incluindo dados, definições, ACL, RLS, dependências, auditoria e histórico. A prova JSON sai da restauração via `sqlProvaDoBackup`. Conferir as 15 identidades, 11 reservas iniciais, três sessões de caixa, 14 eventos no ledger e zero lotes. Havendo divergência que invalide o ponto de recuperação, obter e validar um backup atualizado antes da escrita.
3. Executar `preflight → 0129 → 0146 → 0147 → 0148 → 0149 → 0150 → 0151 → 0152 → 0153 → 0154 → 0155 → marcar → reservas → regularizar → encerrar → catalogo → integridade`. Enviar uma única transação, com locks de escrita nas tabelas afetadas e registro atômico da operação, do histórico e do diário. Guardar os 18 registros e os hashes dos arquivos executados.
4. Após interrupção, consultar o diário com uma nova leitura. Retomar com o mesmo manifesto, commit e responsável. A janela confirmada devolve os registros gravados sem repetir as operações de negócio. Se houver divergência de histórico ou de hash, interromper e reconciliar com a auditoria.
5. Antes de associar o candidato ao alias, conferir `NEIA_AMBIENTE=homologacao`, `VITE_DEMO_PREVIEW=0` e os contratos atômicos de criação e financeiro do PDV no build. Testar histórico e extrato, indicadores durante falha, produção, cardápio e PDV. A carga mantém os canais desativados. Inventário e autorização comercial pertencem à etapa posterior.

O manifesto JSON inclui `projeto`, `host: "api.supabase.com"`, `commit` completo, `janela` e `responsavel` como UUIDs, `inicio` em ISO 8601, a referência `autorizacao` e `etapas` na ordem acima. Incluir `backup` com `projeto`, `concluidoEm`, `manifestoArquivo` e `sha256`, `restauracao` com `projeto`, `resultado`, `concluidaEm`, `backupSha256`, `relatorioArquivo` e `sha256`, e `snapshot` com `arquivo`, `sha256`, `pedidos: 15`, `reservasAtivas: 11`, `sessoes: 3`, `ledger: 14` e `lotes: 0`. Os caminhos das evidências são absolutos. O manifesto de exportação vincula os hashes dos componentes à prova da restauração.

`node scripts/homologacao-e02-10-7/publicar.mjs <manifesto.json>` simula localmente. `--emitir` entrega o SQL puro para o canal autenticado verificado de gestão. `--executar` usa a API fixa com `SUPABASE_ACCESS_TOKEN` fornecido pela sessão. O SQL emitido para a janela deve permanecer fora do Git.

Após carga, marcações ou estornos, a reversão preserva migrations, dados e auditoria. Suspender entrada de pedidos e indicadores comerciais se for necessário retomar o build anterior no alias. Manter a autoridade do banco sobre criação, valores e estoque durante a reversão. Conferir o histórico e o extrato antes de retomar. Restauração ou compensação exige autorização própria.

## 1. Destino e barreiras

| Item | Valor obrigatório |
| --- | --- |
| Ambiente | Homologação |
| Endereço único | `https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app` |
| Supabase | `lflzlcqinarrcgncafol` |
| Branch oficial | `resgate-visual-h01-h07-codex` |
| Flags | `VITE_DEMO_PREVIEW=0`, `NEIA_AMBIENTE=homologacao` |
| Produção | `ruioyioynwwwiqbjznoa` — acesso proibido nesta etapa |

Toda escrita remota deve declarar `--project-ref lflzlcqinarrcgncafol` ou `NEIA_PROJETO_ALVO` e passar por `scripts/ambiente-seguro.mjs`. `supabase --linked`, `.env` e variáveis herdadas não são autoridade de destino. Divergência, produção ou dúvida bloqueiam antes de qualquer conexão.

**Não reaplicar 0143, 0144 ou 0145.** Elas já estão instaladas no backup e permanecem intactas. A 0133 continua fora da sequência.

## 2. Pré-condições de abertura

1. Autorização expressa do proprietário para a janela de homologação (seção 12).
2. Backup verificável de homologação, com prova de restauração e equivalência ao estado afetado na janela.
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
| 8 | `0152_e02_10_4_registros_teste.sql` | Tabela e RPC de marcação auditável de pedidos de teste; helper para indicadores | `postgres` |
| 9 | `0153_e02_10_5_encerramento_1023.sql` | Trilha, auditoria e RPC restrita de encerramento do #1023 sem lote/proveniência, com estorno oficial e sem movimento físico | `postgres` |
| 10 | `0154_e02_10_5_pedidos_teste_ids.sql` | RPC `pedidos_teste_ids()` que expõe somente IDs de teste ao cliente, para o filtro dos indicadores | `postgres` |
| 11 | 0155_e02_10_7_autoridade_comercial.sql | Catálogo, preço, lotes, canais, reservas e validação de venda no servidor | postgres |

Cada arquivo já contém `BEGIN`/`COMMIT`, preflight e falha fechada. Aplicar um por vez, conferindo o marcador de sucesso e o estado logo após cada um. Não agrupar em um único comando e não pular etapas.

### 3.1 Histórico de migrations

O executor da E02 registra cada migration em `supabase_migrations.schema_migrations` dentro da mesma transação da DDL e do diário. O histórico anterior, reconciliado conforme `scripts/central-pg17/reconhecer-historico-0145.sql`, deve ser preservado.

Regras:

1. A linha de histórico entra somente depois de a DDL estar comprovadamente aplicada.
2. O SQL integral da migration é preservado em `statements`.
3. Nunca “consertar” o histórico reaplicando a migration.
4. Se a janela usar o runner oficial do Supabase, o registro é automático; nesse caso, não inserir a linha manualmente.
5. A versão da 0129 deve ser registrada de forma explícita; não renumerar migrations já publicadas.

## 4. Encerramento das dez reservas

Executar somente depois da 0151 instalada e da aprovação registrada. O roteiro definitivo é `scripts/homologacao-pg17/encerrar-dez-reservas-e02-10-4.sql`. Para cada pedido #1013–#1022 ele:

1. confere que a reserva é `ativa` (ou já `cancelada` pela própria 0151), com `produto_id` e `lote_id` nulos, sem `reserva_consumos` e sem movimento físico;
2. chama `public.reconciliar_reserva_historica(reserva_id, motivo, chave_idempotencia, evidencia)` com motivo contendo o número do pedido, chave estável derivada da reserva e evidência da conferência;
3. exige retorno `reconciliada` (ou `ja_reconciliada` na repetição);
4. confere dez linhas de trilha e zero reserva ativa nos dez pedidos;
5. compara hashes de pedidos, itens, pagamentos, caixa, contas, ledger e identidade das reservas;
6. grava `dez_reservas_historicas_encerradas` em `admin_logs`.

A RPC recusa: reserva com produto ou lote; reserva com consumo; reserva com movimento físico; pedido fora de `entregue`/`pronto`/`recebido`; usuário sem `admin`; e reserva já cancelada. **#1023 não pode ser reconciliada por essa via.**

Ensaio local: duas execuções com `COMMIT` e marcador `E02104_DEZ_RESERVAS_ENCERRADAS_OK`; antes 11 reservas ativas, depois 1 (apenas #1023); dez linhas de trilha; nenhum movimento ou consumo novo.

### 4.1 Guardas da 0151

O ensaio `scripts/homologacao-pg17/ensaiar-0151-nao-encerra-abertos-e02-10-4.test.sql` comprova, com `ROLLBACK`: pedido em estado não reconciliável é recusado e a reserva permanece ativa; reserva com identidade física (#1023) é recusada; usuário sem `admin` é recusado; o encerramento válido grava trilha e é idempotente; nenhum pagamento, ledger, caixa, consumo ou movimento é criado. Marcador: `E02104_0151_GUARDAS_COM_ROLLBACK_OK`.

## 5. Carga comercial de 26 vínculos

Executar `scripts/homologacao-pg17/carga-catalogo-26-e02-10-4.sql` na cópia restaurada e, depois, em homologação, na janela autorizada.

A carga:

- preserva os 5 UUIDs aprovados e cria os 21 produtos deterministas restantes, com nome canônico, categoria comercial, preço unitário derivado de `sabor_50`, `estoque=0`, `disponivel=false` e `custo=NULL`;
- vincula os 26 sabores por `vincular_sabor_estoque_produto`, sem inferência por nome;
- grava a configuração comercial dos 26 produtos com os 15 preços de categoria e disponibilidade PDV/cardápio bloqueada;
- grava os 32 combos (25 fixos + 7 kits), todos inativos;
- cria as 3 bebidas e as 4 embalagens;
- confere 26 vínculos ativos, 29 produtos, 15 preços, 32 combos, 7 kits com bebida, 3 bebidas, 4 embalagens, zero lote e zero disponibilidade;
- falha fechada em produto estranho, nome duplicado com UUID divergente, preço divergente, ativação indevida, lote criado ou contagem final diferente.

A carga é idempotente. Foi executada com `COMMIT` na cópia local e o ensaio `scripts/homologacao-pg17/ensaiar-catalogo-26-e02-10-4.test.sql` a executou duas vezes na mesma transação, terminando com `ROLLBACK`. Marcador: `E02104_CATALOGO_26_COM_ROLLBACK_OK`.

### 5.1 Encerramento dos pedidos de teste #1018–#1022

Executar `scripts/homologacao-pg17/regularizar-pedidos-teste-e02-10-4.sql` **depois** do encerramento das dez reservas. O roteiro:

1. exige ausência de reserva ativa nos cinco pedidos e trilha da 0151 nas reservas canceladas;
2. estorna integralmente cada pagamento ainda não estornado pela RPC `estornar_pagamento_pedido`, com motivo e chave idempotente;
3. marca `pagamento_status='reembolsado'` (saída sancionada pela 0094);
4. encerra o pedido como `cancelado`, grava `pedido_status_historico` e só chama `liberar_pedido_atomico` se houver reserva ativa remanescente;
5. exige ledger zero por pedido e confere hashes de itens, caixa, contas, estoque e reservas.

Ensaio local: duas execuções com `COMMIT`; 6 pagamentos e 6 estornos; R$ 614,60 estornados; saldo zero nos cinco pedidos; marcador `E02104_PEDIDOS_TESTE_1018_1022_ENCERRADOS_OK`.

### 5.2 Separação dos registros de teste (0152)

Aplicar a `0152_e02_10_4_registros_teste.sql` e executar `scripts/homologacao-pg17/marcar-pedidos-teste-e02-10-4.sql`. O roteiro marca os 15 pedidos existentes (#1013–#1023 e os quatro de homologação central) via RPC administrativa idempotente, sem alterar pedidos, itens, pagamentos, ledger, caixa, contas, estoque ou reservas.

Indicadores futuros devem excluir pedidos marcados:

```sql
NOT public.pedido_e_registro_teste(p.id)
-- ou
NOT EXISTS (SELECT 1 FROM public.registros_teste rt WHERE rt.pedido_id = p.id)
```

Ensaio local: 15 marcações, reexecução sem duplicidade, marcador `E02104_REGISTROS_TESTE_MARCADOS_OK`. A reversão bloqueia enquanto houver marcação.

## 5.3 Pedido #1023 — encerramento específico (0153)

O #1023 é registro de teste declarado pelo proprietário, com produto real, reserva ativa, **sem lote e sem proveniência**, pagamento de teste de R$ 0,85 e nenhum consumo físico. A via operacional normal está bloqueada: `cancelar_pedido_atomico` recusa pedido pago (`pagamento_nao_elegivel`) e `liberar_pedido_atomico` recusa a reserva (`reconciliacao_pendente`, `reserva_proveniencia` vazia). Os caminhos legados creditariam `produtos.estoque` e criariam movimento físico fictício, o que é proibido.

Por isso a 0153 cria uma via **separada e restrita**, sem ampliar a 0151:

1. tabela imutável `encerramentos_teste_autorizados`, semeada com os UUIDs exatos do pedido #1023 e da reserva, e o valor de 85 centavos;
2. tabela de trilha `encerramentos_teste_reserva`, uma linha por pedido, com motivo, evidência, responsável, valores e chave idempotente;
3. RPC `encerrar_pedido_teste_reserva_sem_proveniencia(pedido_id, motivo, evidencia, chave)`, restrita a `admin`, que exige: pedido marcado na 0152, whitelist ativa, valor idêntico ao autorizado, estado `recebido`/`pronto`/`entregue` e `pago`, uma única reserva ativa com produto, sem lote, sem proveniência, sem consumo, sem movimento físico de consumo e pagamento líquido igual ao total;
4. estorno integral pela RPC oficial `estornar_pagamento_pedido`, com chave idempotente, sem transação externa;
5. pedido `cancelado` + `reembolsado`, reserva `cancelada`, histórico de status e `admin_logs`, **sem criar movimento de estoque**.

Ensaio local com `ROLLBACK`: `scripts/homologacao-pg17/ensaiar-0153-encerramento-1023.test.sql` cobre permissão, whitelist, marca de teste, valor divergente, encerramento e idempotência. Marcador `E02105_0153_ENSAIO_COM_ROLLBACK_OK`.

Execução local definitiva: `scripts/homologacao-pg17/encerrar-pedido-1023-e02-10-5.sql` encerrou o #1023 com estorno de 85 centavos, ledger líquido zero, uma trilha, um log de auditoria, estoque intacto e reexecução idempotente. Marcador `E02105_1023_ENCERRADO_OK`. Nenhum dado foi apagado.

Reversão: `scripts/homologacao-pg17/reverter-0153-encerramento-1023.sql` remove a RPC e as tabelas, mas **bloqueia** se houver trilha de encerramento — nesse caso a trilha é preservada e somente a aplicação deve ser revertida.

## 5.4 Filtro dos indicadores de negócio (0154)

A 0154 cria `public.pedidos_teste_ids()` (`SECURITY DEFINER`), que devolve **somente os IDs** dos pedidos marcados na 0152. A tabela `registros_teste` continua sem leitura pelo cliente, com RLS sem políticas e privilégios revogados.

O cliente aguarda a classificação e exibe indisponibilidade com nova tentativa em caso de falha. Uma mudança na lista altera a chave das consultas dependentes.

| Área | Tratamento |
| --- | --- |
| Dashboard Administrativo (faturamento, ticket médio, vendas por hora, mais vendidos, indicadores operacionais) | Pedidos de teste excluídos |
| Dashboard A01 e CRM de clientes | Compras de teste excluídas |
| Financeiro Premium (DRE, conciliação, contas a receber, fluxo do mês, projeção 90 dias) | Pedidos e contas de teste excluídos |
| Relatórios diário/semanal/mensal e Gestão | Pedidos de teste excluídos |
| Rankings de produtos, clientes, motoboys e campanhas | Pedidos de teste excluídos |
| Contador (apuração do período) | Pedidos de teste excluídos |
| Produção (previsão de demanda histórica) | Pedidos de teste excluídos |
| Néia Inteligência (sugestões e coocorrência) | Itens de pedidos de teste excluídos |
| Ledger `pedido_pagamento_eventos`, extrato de caixa, fechamento de sessão e histórico de status | **Íntegros** — auditoria financeira não é filtrada |
| Listas e históricos de pedidos | **Íntegros e consultáveis** — registros de teste permanecem identificados |

O filtro é de indicador, não de histórico: nenhum evento de ledger, linha de extrato ou registro de auditoria é apagado ou ocultado.

## 5.5 Verificação de integridade

`scripts/homologacao-pg17/verificar-integridade-e02-10-5.sql` é somente leitura e falha fechada se: #1023 não estiver `cancelado`/`reembolsado`; houver reserva ativa de teste; houver consumo; houver movimento físico ligado a pedido; houver conta de pedido de teste; o ledger do #1023 não fechar em zero; faltar trilha ou log; ou a RPC não devolver exatamente 15 IDs. Marcador `E02105_INTEGRIDADE_OK`.

## 6. Validação após a carga e os encerramentos

| Prova | Critério |
| --- | --- |
| Vínculos | 26 ativos, 26 chaves e 26 produtos distintos, projeção `sabores_estoque.produto_id` sincronizada |
| Sabores | 26 no total, nenhum sem produto, nenhum vínculo inferido por nome |
| Produtos | 29 no total (5 históricos + 21 novos + 3 bebidas), sem nome duplicado |
| Preços | 15 linhas de categoria e 26 configurações com os valores aprovados |
| Combos | 32 no total, 25 sem bebida, 7 com bebida, todos inativos |
| Bebidas e embalagens | 3 e 4, sem estoque inventado |
| Estoque | nenhum lote, movimento, consumo ou reserva novo; 2 movimentos físicos e 3 movimentações originais intactos |
| Reservas | 11 canceladas com trilha (10 pela 0151, #1023 pela 0153); zero reserva ativa |
| Pedidos #1018–#1022 | `cancelado` + `reembolsado`, ledger zero, histórico de status |
| Pedido #1023 | `cancelado` + `reembolsado`, estorno de 85 centavos, ledger zero, trilha e log, sem movimento físico |
| Pedidos de teste | 15 marcados na 0152; helper retorna verdadeiro; `pedidos_teste_ids()` devolve 15 IDs |
| Indicadores | filtro de teste aplicado ao negócio; ledger, extrato e históricos íntegros |
| Financeiro | R$ 615,45 estornados no total (R$ 614,60 na E02.10.4 + R$ 0,85 do #1023); caixa, contas e ledger de contas inalterados |
| Permissões | RPCs administrativas restritas; `anon` sem escrita; leitura de vínculos conforme a 0129 |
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

Os 7 kits promocionais permanecem inativos até decisão específica. Nenhum dos 26 sabores pode ser ativado antes do inventário físico do item, mesmo com vínculo e preço já gravados; a configuração nasce com `disponivel_pdv=false` e `disponivel_cardapio=false`.

## 10. Reversão

### 10.1 Antes de qualquer dado

| Objeto | Procedimento |
| --- | --- |
| 0151 | `scripts/homologacao-pg17/reverter-0151-reconciliacao-reservas.sql`; bloqueia se houver trilha |
| 0152 | `scripts/homologacao-pg17/reverter-0152-registros-teste.sql`; bloqueia se houver pedido marcado — preservar a trilha de teste |
| 0153 | `scripts/homologacao-pg17/reverter-0153-encerramento-1023.sql`; bloqueia se houver trilha — preservar o encerramento |
| 0154 | Reversão somente após verificar as dependências e o registro da janela. Sem a classificação, os indicadores ficam indisponíveis. |
| 0150–0146 | Reversões documentadas no cabeçalho de cada migration; remover RPCs/tabelas na ordem inversa, com `RESTRICT` |
| 0129 | `scripts/homologacao-pg17/reverter-0129-vinculos-e02-10-4.sql`; bloqueia se houver vínculo, projeção ou dependente |

Os dois roteiros foram ensaiados no clone com `ROLLBACK`. A reversão da 0151 executou a remoção completa em transação (`E02104_REVERSAO_0151_COM_ROLLBACK_OK`). A reversão da 0129 recusou corretamente enquanto a 0146 estava instalada (`reversao_bloqueada: migrations 0146+ dependentes instaladas; reverter na ordem inversa`), comprovando a ordem inversa obrigatória.

### 10.2 Depois de dados

1. **Nunca apagar histórico.** Se a 0151 já reconciliou reservas, preservar a trilha e reverter a aplicação; uma compensação que devolva a reserva a `ativa` exige nova decisão, nova evidência e novo registro auditável.
2. Se a 0152 já marcou pedidos, não dropar a tabela de registros de teste: preservar a marcação e reverter a aplicação; manter os indicadores comerciais indisponíveis até comprovar o filtro.
3. Se a carga comercial já ocorreu, não dropar as tabelas com dados. Reverter a aplicação e manter o contrato aditivo; uma limpeza exige inventário do que foi gravado e autorização específica.
4. Se a 0129 já tem vínculos, não dropar a tabela. Preservar vínculos e projeções; a remoção exige compensação documentada.
5. Restaurar o backup somente como último recurso, com autorização expressa, pois descarta escritas posteriores.

## 11. Evidências a arquivar

- backup, hash e prova de restauração;
- saída de cada migration e do histórico reconciliado;
- hashes antes/depois de pedidos, pagamentos, ledger, reservas, caixa e contas;
- retorno das dez reconciliações e da repetição idempotente;
- retorno do encerramento dos cinco pedidos, com os seis estornos e o ledger zero;
- retorno da marcação dos 15 registros de teste e o marcador da 0152;
- retorno do encerramento do #1023, trilha, log e marcador `E02105_1023_ENCERRADO_OK`;
- saída de `verificar-integridade-e02-10-5.sql` (`E02105_INTEGRIDADE_OK`);
- matriz dos indicadores com filtro aplicado e prova de que ledger/extrato permanecem íntegros;
- contagens do catálogo antes/depois e prova de idempotência;
- captura ou log do smoke test autenticado;
- ata do inventário físico;
- registro de ativação por item;
- confirmação de flags e endereço.

## 12. Fora de escopo

Este plano não autoriza: escrita remota, migration remota, push, deploy, alteração de flags, ativação comercial, alteração de permissões, produção, mudança visual ou início da E03. Cada uma dessas ações depende de autorização expressa e registro próprio.
