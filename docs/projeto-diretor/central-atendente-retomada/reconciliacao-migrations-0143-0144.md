# Reconciliação documentada das migrations 0143/0144

Data: 28/11/2026
Destino: homologação `lflzlcqinarrcgncafol`
Estado: **preparação local concluída; nenhuma reaplicação executada nesta retomada**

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

## Reconciliação adotada

A aplicação por SQL direto não inseriu versão nova em
`supabase_migrations.schema_migrations`. O histórico não foi reescrito e nenhuma
DDL foi reaplicada para “consertar” a aparência do histórico. A ata de
publicação indicada acima é a reconciliação documentada exigida pela norma.

Para futuras conferências, a checagem deve ser **somente leitura**: comparar
objetos, grants e integridade com a tabela acima. Se houver divergência, o
procedimento é investigar e documentar; **não** executar `INSERT` de versão nem
reexecutar 0143/0144 para mascarar a divergência.

## Reversão — somente com autorização

`scripts/central-pg17/reverter-0144.sql` foi ensaiado em clone local e remove
apenas as adições da 0144, preservando 0142, eventos, grants e a versão
`20261128071000`. Nenhuma reversão foi executada em homologação. A 0142 nunca
deve ser reaplicada nem usada como rollback.

## Resultado desta retomada

Nenhuma migration foi aplicada, simulada remotamente, reaplicada ou revertida.
Esta etapa apenas conclui a documentação da reconciliação já realizada e a
referencia ao plano de validação funcional da Fase 1.
