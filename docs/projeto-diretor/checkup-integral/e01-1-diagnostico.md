# E01.1 — diagnóstico somente leitura das divergências de dados

Data: 30/11/2026. Worktree
`C:\workspace\neia-consolidacao-visual-funcional-v01`, base `11c4dd8` e, após o
checkpoint visual local, `26677f0`, e do checkpoint PDV `fa044b1`. Nenhuma
escrita remota, migration, permissão, flag, dado comercial ou produção foi
alterada.

## Barreira de destino

A primeira tentativa de leitura remota foi bloqueada antes de abrir conexão,
porque o ambiente efetivo herdado apontava para produção. A operação só foi
autorizada depois de carregar `.vercel/.env.preview.local` e declarar
explicitamente `--project-ref lflzlcqinarrcgncafol`, com
`npm run seguranca:destino` e `npm run sql:homolog`. Todos os arquivos SQL usados
contêm apenas `SELECT`. Produção `ruioyioynwwwiqbjznoa` não foi acessada.

## Evidências remotas

| Consulta | Resultado |
| --- | --- |
| `sabores_estoque` | 26 linhas, 26 chaves únicas, 26 nomes únicos, `ordem` 1–26, **0 com `produto_id`** |
| `produtos` | 31 linhas |
| `fichas_tecnicas` | 0 linhas |
| `ficha_itens` | 0 linhas |
| `pedido_item_componentes` | 0 linhas |
| `precificacao_config` | **tabela ausente** (`42P01`) |
| `config_entrega` | tabela existe, **0 linhas** |
| `loja_config` | 1 linha; retirada 40–60 e entrega 60–90 presentes |
| `schema_migrations` | 18 versões, a mais recente `20261128071003` |
| RLS | leitura de `sabores_estoque` para `authenticated`; leitura pública de `config_entrega`/`loja_config`; `fichas_tecnicas`/`ficha_itens` com política `staff` |

## Causas por divergência

### 26 sabores oficiais × 0 cadastrados × “0 de 26”

Os 26 registros canônicos existem em homologação. O contador exibido como
“cadastrados” não conta registros: ele conta **vínculos confirmados** entre
`sabores_estoque.produto_id` e um produto comercial. Como os 26 registros têm
`produto_id = null`, o painel mostra 0 cadastrados e o rótulo “0 de 26 sabores
registrados no banco” induz a erro. RLS não é a causa: a política cobre
`authenticated`. Corrigir o rótulo e decidir os vínculos dependem de autorização;
nesta etapa nada foi cadastrado nem vinculado.

### Precificação presa em “Carregando dados de precificação”

`public.precificacao_config` não existe no banco atualmente servido, embora o
baseline documentado registre a tabela e a linha `id = true`. Essa é uma
divergência real entre documentação/histórico e o estado remoto atual. A tela
faz três consultas e só sai de “Carregando…” quando todas terminam; a ausência
da tabela explica a falha de configuração, mas o estado exato exibido também
pode depender do bundle publicado. **Não reaplicar a migration** para “consertar”
o histórico: é necessária reconciliação documentada e autorização do
proprietário.

### Fichas Técnicas vazias

As tabelas existem e têm RLS/grants, mas estão vazias. A falha de carregamento
não é ausência de tabela nem erro de permissão para perfil com papel de staff;
é ausência real de composição cadastrada. A interface também não distingue bem
“sem ficha” de “falha”, o que será tratado na etapa de Estoque/Produção. A
consulta de catálogo mostrou ainda grants amplos de `anon` em `ficha_itens`
(SELECT/INSERT/DELETE/REFERENCES); a política RLS `staff` precisa ser conferida
em conjunto com esses grants antes de qualquer conclusão de segurança. Nada foi
alterado.

### Taxa por km, mínima R$ 6,00 e prazos

`loja_config` contém `retirada_prazo_min=40`, `retirada_prazo_max=60`,
`entrega_prazo_min=60` e `entrega_prazo_max=90`; portanto os prazos aprovados
já estão no banco. `config_entrega` está sem linha, então o default de
`valor_por_km = 1.50` e a mínima não estão ativos na prática. Além disso, o
resumo esconde a taxa quando não há origem georreferenciada e mostra a mínima
somente se `taxa_minima_ativa`. A referência “+10 min com assados” não está
implementada no resumo e o motor atual não aplica acréscimo automático. Esses
pontos dependem de decisão comercial; nenhuma regra foi alterada.

## Arquivos SQL de leitura

- `scripts/diagnostico-e01-1-tabelas.sql`
- `scripts/diagnostico-e01-1-dados.sql`
- `scripts/diagnostico-e01-1-config-entrega.sql`
- `scripts/diagnostico-e01-1-config-loja.sql`
- `scripts/diagnostico-e01-1-rls.sql`
- `scripts/diagnostico-e01-1-migrations.sql`

## Pendências para E02–E08

- Regularizar/reconciliar `precificacao_config` e a linha de `config_entrega`
  somente com autorização expressa; nunca reaplicar migration por conveniência.
- Definir os vínculos oficiais dos 26 sabores aos 31 produtos e o rótulo da
  interface, incluindo embalagens 15-20-25.
- Carregar composição de fichas técnicas e o caso `3x Mini Esfiha de Carne 20un`
  exibido como `Total: 3 salgados`.
- Decidir a ativação da taxa mínima R$ 6,00, da origem por km e do acréscimo de
  10 min com assados, preservando 40–60/60–90 min.
- Conferir dados fiscais/RH/insumos/fornecedores/configurações, fila com 22
  trabalhos, TANCA TP-550 USB e HP Smart Tank 584, e Néia Inteligência com 24
  sabores sem lote.
- Validar pagamentos/fechamento, Central da Atendente e entregas em sessão
  autenticada, com capturas 1920 × 1080.
