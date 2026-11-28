# Reconciliação executada das migrations 0143/0144

Data: 28/11/2026
Destino: homologação `lflzlcqinarrcgncafol`
Estado: **executada e verificada**. Autorização expressa do proprietário recebida nesta rodada.

## Versões canônicas confirmadas

As versões usadas são as já definidas como candidatas oficiais no preflight
`scripts/central-pg17/preflight-publicacao-homolog.sql`; nenhuma versão foi inventada.

| Migration | Versão registrada | Nome |
| --- | --- | --- |
| 0143 | `20261128071001` | `pdv_retirada_sem_telefone_0143` |
| 0144 | `20261128071002` | `pdv_atomico_contrato_0142_0144` |

Hashes curtos do conteúdo incorporado: `0143=82303e16897b14e9`,
`0144=0ea1cec1aee05402`. A 0142 (`20261128071000`) permanece preservada e não
foi reaplicada.

## Pré-checagens antes da escrita

Todas passaram, com destino declarado e variáveis de terminal sanitizadas:

1. `npm run seguranca:destino -- --project-ref lflzlcqinarrcgncafol` → ✔;
2. `scripts/central-pg17/verificar-correspondencia-0143-0144.sql`, somente leitura → ✔:

| Objeto | Resultado |
| --- | --- |
| Conflito de versão 0143/0144 | 0 / 0 |
| Nomes conflitantes no histórico | nenhum |
| `criar_pedido_com_reserva(uuid,text,jsonb,jsonb)` | presente, com a regra de retirada PDV sem telefone |
| `registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)` | presente, chama a RPC canônica 0142 e deriva a chave `pdv:` |
| Colunas 0144 | `caixa_sessao_id`, `origem` |
| Constraints 0144 | `pedido_pagamento_eventos_origem_check`, `pedido_pagamento_eventos_caixa_sessao_fk` |
| Índice 0144 | presente |
| Grants da venda | `authenticated=true`, `anon=false` |
| Grants da consulta por chave | `authenticated=true`, `service_role=false` |

3. Backup lógico da tabela que seria escrita, capturado fora do repositório por
   `scripts/central-pg17/backup-historico-0143-0144.sql` antes de qualquer
   `INSERT`: 89.279 bytes, `sha256=594873d460a00d03` (hash curto);
4. simulação local em cluster PostgreSQL 17 isolado, semeado com as 15 versões reais
   do backup: antes `15/20261128071000`; primeira aplicação `17/20261128071002`;
   segunda aplicação `17/20261128071002/2` (idempotente); remoção apenas das duas
   versões voltou a `15/20261128071000`. O cluster foi encerrado ao final;
5. simulação remota sem `--confirmar` → nada executado;
6. aplicação com `--confirmar`, um único arquivo SQL, exit 0.

## Escrita executada

Arquivo: `scripts/central-pg17/reconciliar-historico-0143-0144.sql`.
Conteúdo: somente um `INSERT` com `ON CONFLICT (version) DO NOTHING`, `lock_timeout`
e transação. Não houve DDL, `UPDATE`, `DELETE`, backfill, reaplicação,
reescrita de versão anterior ou alteração de dado operacional.

## Verificação pós-execução

`scripts/central-pg17/verificar-historico-0143-0144.sql` retornou:

| Campo | Resultado |
| --- | --- |
| `total_versoes` | 17 |
| `ultima_versao` | `20261128071002` |
| `versao_0142` | 1 |
| `versao_0143` | 1 |
| `versao_0144` | 1 |
| `rpc_0144` | `registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)` |
| `colunas_0144` | `caixa_sessao_id`, `origem` |

As capacidades administrativas também foram relidas depois da escrita:
`admin`, `receber_pagamento`, `executar_financeiro` e `conferir_caixa` presentes,
sem alteração de papel ou de outra conta.

## Reversão

`scripts/central-pg17/reverter-0144.sql` continua ensaiado somente em clone local
e não foi executado em homologação. Se alguma reversão for necessária, ela exige
autorização e janela coordenada, preservando 0142, eventos e grants. A remoção
das duas linhas de histórico foi validada na simulação local acima.

## Limites

Nenhuma migration foi reaplicada remotamente. Nenhuma escrita foi feita em
produção `ruioyioynwwwiqbjznoa`. Nenhum dado operacional foi alterado.
