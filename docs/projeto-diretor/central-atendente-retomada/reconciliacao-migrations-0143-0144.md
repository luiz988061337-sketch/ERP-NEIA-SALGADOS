# Reconciliação definitiva das migrations 0143/0144

Data: 28/11/2026
Destino: homologação `lflzlcqinarrcgncafol`
Estado: **procedimento definitivo preparado; não executado nesta rodada**.

## Situação já registrada

As minutas `0143_pdv_retirada_sem_telefone.sql` e
`0144_pdv_atomico_contrato_0142.sql` foram aplicadas em homologação por SQL
direto, com destino explícito e autorização registrada em
[publicação controlada](publicacao-fase1-homologacao-0143-0144.md). A execução
foi estrutural e de integridade; nenhum pedido de teste foi criado no banco
operacional.

| Item | Situação conferida |
| --- | --- |
| `0143` | regra de retirada sem telefone presente em `criar_pedido_com_reserva` |
| `0144` | colunas `origem`/`caixa_sessao_id`, constraint, FK, índice e as duas RPCs presentes |
| RPC de venda | `registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)` |
| Consulta por chave | `verificar_recebimento_por_chave(text)` com `origem`/sessão |
| Grants | venda para `authenticated`, não para `anon`; consulta negada a `service_role` |
| Ledger | 3 eventos / 17.470 centavos preservados; 0 chaves duplicadas |
| Histórico | 15 versões, última `20261128071000` |
| 0142 | preservada; **não reaplicada** |

## Conferência remota somente leitura desta rodada

Executado `scripts/central-pg17/verificar-historico-0143-0144.sql` com destino
declarado e barreira de ambiente:

| Campo | Resultado |
| --- | --- |
| `total_versoes` | 15 |
| `ultima_versao` | `20261128071000` |
| `versao_0142` | 1 |
| `versao_0143` | 0 |
| `versao_0144` | 0 |
| `rpc_0144` | `registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)` |
| `colunas_0144` | `caixa_sessao_id`, `origem` |

Portanto o DDL está aplicado, mas o histórico oficial ainda não registra 0143 e
0144. A documentação anterior não substitui esse registro; a regularização
continua dependendo de autorização específica para escrever em
`supabase_migrations.schema_migrations`.

## Procedimento definitivo preparado

Arquivo:
`scripts/central-pg17/reconciliar-historico-0143-0144.sql`.

Ele registra exatamente duas versões já definidas como candidatas oficiais no
preflight `scripts/central-pg17/preflight-publicacao-homolog.sql`:

| Versão | Nome | Conteúdo |
| --- | --- | --- |
| `20261128071001` | `pdv_retirada_sem_telefone_0143` | corpo integral da minuta 0143 |
| `20261128071002` | `pdv_atomico_contrato_0142_0144` | corpo integral da minuta 0144 |

Hashes curtos do conteúdo incorporado: `0143=82303e16897b14e9`,
`0144=0ea1cec1aee05402`. O SQL usa um único `INSERT` com `ON CONFLICT (version)
DO NOTHING`, `lock_timeout` e transação. Não há `UPDATE`, `DELETE`, DDL,
backfill, reaplicação, exclusão ou reescrita de versão anterior.

Validação local do arquivo: simulação com
`npm run sql:homolog -- --arquivo scripts/central-pg17/reconciliar-historico-0143-0144.sql --project-ref lflzlcqinarrcgncafol`
retornou exit 0 e não executou nada. **Não foi usado `--confirmar` neste SQL.**

## Quando autorizado

Somente com autorização expressa e específica do proprietário:

1. executar a verificação somente leitura novamente;
2. repetir a simulação sem `--confirmar`;
3. aplicar o arquivo com `--confirmar`, destino declarado e variáveis
   sanitizadas;
4. executar a verificação somente leitura e conferir `versao_0143 = 1`,
   `versao_0144 = 1` e a última versão `20261128071002`;
5. registrar a saída em nova ata versionada.

Nenhuma dessas etapas de escrita foi executada.

## Reversão — somente com autorização

`scripts/central-pg17/reverter-0144.sql` foi ensaiado em clone local e remove
apenas as adições da 0144, preservando 0142, eventos, grants e a versão
`20261128071000`. Nenhuma reversão foi executada em homologação. A 0142 nunca
deve ser reaplicada nem usada como rollback.

## Resultado desta retomada

Nenhuma migration foi aplicada, simulada remotamente com escrita, reaplicada ou
revertida. O procedimento definitivo está pronto e documentado; sua execução
depende de decisão explícita do proprietário.
