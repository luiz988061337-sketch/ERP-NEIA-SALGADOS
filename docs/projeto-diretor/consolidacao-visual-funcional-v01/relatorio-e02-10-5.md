# E02.10.5 — Encerramento do #1023 e filtro dos indicadores

**Checkpoint local `checkpoint-e02-10-5-encerramento-local` · nenhuma ação remota · E02.10 ainda não concluída**

Base `4e1a92a` (tag `checkpoint-e02-10-4-fechamento-local`), branch `consolidacao-visual-funcional-v01`, 05/12/2026. Esta etapa encerra localmente o pedido de teste #1023 por procedimento restrito e separa os registros de teste dos indicadores de negócio. O plano definitivo está em [plano-publicacao-e02-10-4.md](plano-publicacao-e02-10-4.md) e o histórico da etapa anterior em [relatorio-e02-10-4.md](relatorio-e02-10-4.md).

## 1. Resultado em uma página

| Frente | Resultado |
| --- | --- |
| #1023 | Encerrado no clone como `cancelado` + `reembolsado`, com estorno de R$ 0,85 pela RPC oficial, ledger líquido zero, reserva `cancelada`, trilha e auditoria. Nenhum movimento físico de estoque. |
| Via de encerramento | Migration 0153: whitelist imutável, trilha `encerramentos_teste_reserva` e RPC `encerrar_pedido_teste_reserva_sem_proveniencia`, restrita a `admin`, idempotente e transacional. Não amplia a 0151 nem os caminhos legados. |
| Reservas ativas de teste | Zero. Total de reservas ativas no clone também zero. |
| Indicadores | 0154 expõe somente os IDs de teste (`pedidos_teste_ids`); filtro aplicado a Dashboard, Financeiro Premium, Faturamento, ticket, vendas por hora, relatórios, contas a receber, rankings, CRM, produção e Néia Inteligência. |
| Auditoria financeira | Ledger de pedidos, extrato de caixa, fechamento de sessão e histórico de status permanecem íntegros e sem filtro. |
| Integridade | `verificar-integridade-e02-10-5.sql` aprovado com `E02105_INTEGRIDADE_OK`; estoque original intacto (`estoque_mov=2`, `estoque_movimentacoes=3`, `reserva_consumos=0`). |
| Publicação | Plano atualizado com as migrations 0153/0154, validação e reversão; nada executado em homologação ou produção. |
| Bloqueio real | Autorização expressa da janela de publicação; inventário físico antes de ativar vendas. |

## 2. Encerramento do #1023 (0153)

O #1023 tem produto identificado, reserva ativa, **sem lote e sem proveniência**, pagamento de teste de R$ 0,85 e nenhum consumo físico. O fluxo operacional normal continua bloqueado, como comprovado na etapa anterior: `cancelar_pedido_atomico` recusa pedido pago (`pagamento_nao_elegivel`) e `liberar_pedido_atomico` recusa a reserva (`reconciliacao_pendente`).

A 0153 resolve o caso por uma via separada:

1. `encerramentos_teste_autorizados` é uma whitelist imutável, semeada apenas com o #1023 e o valor de 85 centavos.
2. `encerramentos_teste_reserva` registra uma linha por pedido: reserva, produto, status anterior, total, valor estornado, motivo, evidência, responsável, chave idempotente e data.
3. A RPC `encerrar_pedido_teste_reserva_sem_proveniencia(uuid,text,text,uuid)` exige `admin`, pedido marcado na 0152, whitelist ativa, valor idêntico, estado `recebido`/`pronto`/`entregue` e `pago`, exatamente uma reserva ativa com produto, sem lote, sem proveniência, sem consumo e sem movimento físico de consumo, e pagamento líquido igual ao total.
4. O estorno usa exclusivamente `estornar_pagamento_pedido`, com chave idempotente e sem transação externa real.
5. O pedido vira `cancelado` + `reembolsado`, a reserva vira `cancelada`, o histórico e o `admin_logs` são gravados e **nenhum movimento de estoque é criado**.
6. Tabelas e RPC são inacessíveis a `anon` e `authenticated` fora da RPC autorizada.

### 2.1 Ensaios e execução local

| Etapa | Roteiro | Resultado |
| --- | --- | --- |
| Ensaio com rollback | `ensaiar-0153-encerramento-1023.test.sql` | Permissão, whitelist, marca de teste, valor divergente, encerramento e idempotência: `E02105_0153_ENSAIO_COM_ROLLBACK_OK` |
| Execução definitiva local | `encerrar-pedido-1023-e02-10-5.sql` | `E02105_1023_ENCERRADO_OK`; reexecução idempotente |
| Reversão | `reverter-0153-encerramento-1023.sql` | Bloqueia se houver trilha; preserva o encerramento |
| Integridade | `verificar-integridade-e02-10-5.sql` | `E02105_INTEGRIDADE_OK` |

Estado do #1023 no clone: `cancelado` / `reembolsado`, 85 centavos estornados, ledger líquido zero, uma linha de trilha, um log `pedido_teste_reserva_sem_proveniencia_encerrado`, reserva cancelada, estoque intacto.

## 3. Filtro dos indicadores (0154)

A tabela `registros_teste` continua ilegível pelo cliente. A 0154 cria `public.pedidos_teste_ids()` (`SECURITY DEFINER`), que devolve apenas os IDs marcados. O cliente centraliza a regra em `src/lib/registros-teste.ts`, com cache de 60 s e **falha aberta** se a RPC ainda não existir no ambiente — durante a janela, o filtro passa a valer assim que a função é publicada.

### 3.1 Matriz dos indicadores

| Indicador / tela | Fonte ajustada | Pedidos de teste |
| --- | --- | --- |
| Dashboard Administrativo — faturamento, ticket médio, vendas por hora, mais vendidos, operacionais | `dashboard-admin.tsx`, `dashboard-a01-dados.ts` | Excluídos |
| Dashboard A01 / clientes | `useClientesDashboard` | Compras excluídas |
| CRM e campanhas | `crm.ts`, `campanhas.tsx`, `admin.tsx` | Excluídos |
| Financeiro Premium — DRE, conciliação, contas a receber, fluxo do mês, projeção 90 dias | `financeiro.tsx` | Excluídos |
| Faturamento, ticket médio e vendas por hora em Gestão | `gestao.tsx` | Excluídos |
| Relatórios diário/semanal/mensal e apuração do contador | `contador.tsx` | Excluídos |
| Ranking de produtos e itens do mês | `admin.tsx`, `inteligencia.ts` | Excluídos |
| Ranking de clientes | `clientes.tsx` | Excluídos |
| Ranking de motoboys e acerto de entregas | `admin.tsx`, `equipe.tsx` | Excluídos |
| Produção — previsão de demanda histórica | `producao.tsx` | Excluídos |
| Néia Inteligência — sugestões e coocorrência | `inteligencia.ts` | Itens excluídos |
| Estoque do Dashboard — reservas e consumos | `dashboard-a01-dados.ts` | Reservas/consumos de teste excluídos |
| Ledger `pedido_pagamento_eventos` | — | **Íntegros** |
| Extrato de caixa e fechamento de sessão | `financeiro.tsx` | **Íntegros** |
| Histórico de status e listas de pedidos | `admin.tsx` | **Íntegros e consultáveis** |

O filtro é aplicado aos indicadores, não à auditoria. Nenhum evento, linha de extrato ou registro histórico é apagado ou ocultado.

### 3.2 Verificação no clone

- `pedidos_teste_ids()` devolve 15 IDs.
- `registros_teste` tem 15 marcações; todos os pedidos existentes estão marcados como teste.
- Zero reservas ativas de teste (e zero no total).
- Zero consumos e zero contas vinculadas a pedido de teste.
- Três sessões de caixa preservadas: duas fechadas sem eventos e uma aberta com seis eventos, todos de pedidos de teste. Há 15 eventos sem sessão, também todos de teste. Eles permanecem no ledger e no extrato para conciliação, mas não entram nos indicadores de negócio.
- Os dois lançamentos de `estoque_mov` e as duas entradas manuais correspondentes em `estoque_movimentacoes`, anteriores a esta etapa e sem associação a pedidos, foram conferidos e preservados. O terceiro registro é a criação original da reserva do #1023. Nenhum movimento físico novo foi criado.
- Ledger do #1023 em zero; extrato e sessões de caixa preservados.

## 4. Testes e build

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | Aprovado |
| `npm run build` | Aprovado |
| `npm run teste:seguranca` | 32 testes aprovados |
| `verificar-integridade-e02-10-5.sql` | `E02105_INTEGRIDADE_OK` |
| `ensaiar-0153-encerramento-1023.test.sql` | `E02105_0153_ENSAIO_COM_ROLLBACK_OK` |
| Execução do #1023 + reexecução | `E02105_1023_ENCERRADO_OK` |
| `npm run teste:neia` | 33 testes aprovados |
| `npm run teste:comercial-campanhas` | Aprovado |
| `npm run teste:comercial-sugestoes` | Aprovado |
| `npm run teste:pdv-0144-integracao` | 28 asserções aprovadas |
| `npm run teste:recebimento-balcao` | 14 testes aprovados |
| `npm run teste:pdv-estado-interface` | 11 cenários aprovados na repetição isolada |
| Suítes anteriores | Preservadas |

Observação: o `eslint` acusa erros de formatação `prettier` preexistentes em arquivos grandes já existentes; não foram introduzidos por esta etapa e não foram corrigidos em massa para não gerar diff amplo fora do escopo.

## 5. Arquivos desta etapa

- `drizzle/migrations/0153_e02_10_5_encerramento_1023.sql`
- `drizzle/migrations/0154_e02_10_5_pedidos_teste_ids.sql`
- `scripts/homologacao-pg17/ensaiar-0153-encerramento-1023.test.sql`
- `scripts/homologacao-pg17/encerrar-pedido-1023-e02-10-5.sql`
- `scripts/homologacao-pg17/reverter-0153-encerramento-1023.sql`
- `scripts/homologacao-pg17/verificar-integridade-e02-10-5.sql`
- `src/lib/registros-teste.ts`
- `src/lib/dashboard-a01-dados.ts`, `src/components/admin/dashboard-admin.tsx`
- `src/lib/crm.ts`, `src/lib/inteligencia.ts`
- `src/routes/admin.tsx`, `financeiro.tsx`, `gestao.tsx`, `clientes.tsx`, `contador.tsx`, `campanhas.tsx`, `equipe.tsx`, `producao.tsx`
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/plano-publicacao-e02-10-4.md`
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/relatorio-e02-10-5.md`

## 6. Pendências reais do proprietário

1. **Autorização expressa da janela de publicação em homologação**, com backup e restauração de prova.
2. **Inventário físico assistido** dos 26 sabores antes de qualquer ativação comercial.
3. **Ativação controlada** por item ou grupo, incluindo combos, kits e bebidas.
4. Confirmação de que os 15 pedidos marcados continuam sendo o conjunto completo de registros de teste.

Nenhuma ação remota foi executada nesta etapa: sem push, deploy, migration remota, alteração de flags, permissões, produção ou início da E03.
