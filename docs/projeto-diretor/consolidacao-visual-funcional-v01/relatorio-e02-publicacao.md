# E02 — Adaptação para publicar em homologação

Base: `fddfbeaa5166867a5e2bc6b58d5af545103fe57f`. Destino: Supabase `lflzlcqinarrcgncafol`, branch oficial `resgate-visual-h01-h07-codex` e alias fixo de homologação.

O executor gera SQL puro para o canal de gestão do Supabase. A janela usa uma transação com bloqueio de escrita nas tabelas afetadas. Verifica a identidade do responsável, os UUIDs, o estado inicial, a sequência, o histórico e a RPC financeira. Operações de dados, migrations, histórico do Supabase e diário da janela confirmam juntos.

## Evidência local

- `E02107_PAGINACAO_FILTRO_ROTEIROS_OK`: checagens do gerador e regressão do filtro.
- `E02_GESTAO_SQL_PURO_ATOMICIDADE_INTERRUPCAO_REPLAY_OK`: PostgreSQL 17 em loopback, com a projeção do backup nativo já restaurado. Foram verificados estado inicial divergente, lock concorrente, erro após a operação e antes do commit, desconexão antes do commit, perda de resposta após o commit e reenvio idempotente.
- Após o commit local do ensaio, o diário tinha 18 etapas, o histórico recebeu as 11 versões previstas, as reservas ativas chegaram a zero, os 26 vínculos estavam presentes e o hash da RPC 0145 permaneceu `811ecf6606108cbea0c7c42e5da36fff`.

## Verificações da janela em 07/12/2026

- A gestão respondeu como `postgres`. O hash da RPC 0145 em homologação coincidiu com o esperado.
- A restauração integral do backup de 04/12 permanece comprovada pelos registros da E02.10.3. A equivalência integral com o estado afetado atual não foi comprovada. A assinatura pelo canal de gestão foi `52fcd5c47eb24cdb14de8afc5513217e`, enquanto a projeção Windows do backup retornou `7bf6cef84c7a336ad34751b7b4bd8448`. A comparação inclui esquema e permissões, portanto a diferença entre os ambientes de comparação não prova alteração dos dados de negócio. Conferir em uma cópia com o catálogo e os papéis originais ou criar e validar um ponto de recuperação atualizado.
- A branch oficial permanece em `c78c99ce7f964850662c28b000221c6e43bc0c12`, com deployment Git desativado no `vercel.json`. O alias segue no Preview `dpl_BsiD3xvhbdKqQRgR2crNWWQEobjf`. O Git pelo terminal falhou na resolução de `github.com`; a leitura pelo conector confirmou que o checkpoint base ainda é local.
- Nesta janela foram feitas somente leituras remotas. A aplicação das 11 migrations, o fast-forward, o Preview e a troca do alias continuam pendentes.
