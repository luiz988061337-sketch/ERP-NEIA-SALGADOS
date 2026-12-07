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

## Publicação executada em 07/12/2026

### Ponto de recuperação

- Backup nativo de 04/12 (`database-full.dump`, SHA-256 `de97837af9bb99ed8b951a732de303150224e48438bebae3e95a755b867b28e4`) restaurado integralmente: `RESTAURACAO_INTEGRAL_VERIFICADA`, 147 tabelas, 1.869 seções de esquema, RPC 0145 preservada (relatório SHA-256 `e8d1b14c3450bca8f3a7a57a1fc7aa16be103aaecb6d2234fb6a318a42cc499d`).
- Equivalência com o estado afetado fechada em 07/12/2026 por restauração fiel em PostgreSQL 17.11 isolado (porta 55432, `neia_restore_full`, com os papéis do dump): 99/99 tabelas, 1.117 colunas, 463 restrições, 258 índices, 48 gatilhos, 65 enums, 3 sequências, 150 políticas RLS e 121 rotinas idênticas. 121/121 definições de função iguais; donos iguais; diferenças apenas em 4 ACL, no atributo superusuário do papel bootstrap `postgres` e nos grantors de membership — artefatos do ambiente de restauração, sem relação com dados de negócio.
- A assinatura remota do estado afetado é `52fcd5c47eb24cdb14de8afc5513217e` (UTC); a assinatura dos dados de negócio é `a4b8fdcfe7fbd447f57ecc434a217bb2`. As diferenças de assinatura completa ficaram restritas a esquema/permissões de ambiente, comprovadas pela comparação por categoria.

### Janela

- Manifesto validado em simulação; roteiro emitido com SHA-256 `1ddffc94216d2742273382fcd50a094206119882ef2fdf0c74a31e8bb966785d`; janela `24883b27-a97c-46b6-a665-c95c1887c6d0`; execução única via canal de gestão autenticado.
- Diário `neia_operacao.e02107_publicacao`: 18/18 etapas registradas no commit `8604c19fe9ee9ff78fdfeb9600b8f31a17e3d423`.
- Migrations aplicadas na ordem prevista: 0129 → 0146 → 0147 → 0148 → 0149 → 0150 → 0151 → 0152 → 0153 → 0154 → 0155 (11 novas; histórico com 29). 0143/0144/0145 não reaplicadas.
- Pós-janela: pedidos 15 (todos de teste), reservas ativas 0, canceladas 11, lotes 0, sessões 3, ledger 14, 26 vínculos ativos, disponibilidade PDV/cardápio 0, RPC 0145 `811ecf6606108cbea0c7c42e5da36fff`. Evidência em `LFL-E02-JANELA-20261207/verificacao-pos-janela.json` e `diario-etapas.json`.

### Git e Preview

- Fast-forward `c78c99c → 8604c19` na branch oficial `resgate-visual-h01-h07-codex` (sem force). Tag `checkpoint-e02-executor-gestao-validado` publicada.
- `vercel.json` mantém o deployment Git desativado para a branch oficial.
- Build local com `VITE_DEMO_PREVIEW=0`, `NEIA_AMBIENTE=homologacao` e corte aprovado `VITE_FF_PDV_CONTRATO_0144=off`; barreiras locais aprovaram: destino/ambiente, flags, `/auth/v1/settings` HTTP 200 e bundle (526 arquivos, 13 referências de homologação, 0 de produção, uma chave publishable íntegra, hash curto `1f2315807669`).
- Deployment Preview `dpl_EVnrKKKUyumszZ7CDfm9pntSVgPj` com as variáveis de homologação fixadas no próprio deployment; alias `erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app` apontando para ele.
- O projeto mantém a proteção de deployment da Vercel: o acesso não autenticado redireciona para o login da Vercel, como já ocorria antes desta publicação. O smoke operacional de interface depende da sessão do proprietário.

### Pendências reais

- Smoke operacional autenticado (login/permissões, Dashboard, Néia Inteligência, Atendente, Pedidos, Entregas, PDV/Caixa, Cardápio, Produtos/Combos, Estoque/reservas, Produção, Financeiro/ledger e venda bloqueada por estoque) na URL oficial, com a sessão do proprietário.
- O ambiente de Preview da branch ainda guarda `VITE_FF_PDV_CONTRATO_0144=on`; esta publicação foi gerada com `off`, conforme o corte aprovado. As flags são compile-time, mas convém alinhar o valor do projeto para evitar divergência em futuros builds.
- Nenhuma escrita em produção foi feita; produção permanece intocada.
