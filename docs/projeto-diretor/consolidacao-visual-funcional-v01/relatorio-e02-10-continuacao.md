# E02.10 — Validação do pacote de 04/12/2026

**Backup verificado · Restauração parcial comprovada · Publicação bloqueada**

Base `4301da6`, tag `checkpoint-e02-10-parcial-fefo`, branch `consolidacao-visual-funcional-v01`. Este registro complementa o [relatório do preflight e do ensaio anterior](relatorio-e02-10.md).

## Backup

O pacote `C:\Users\User\ERP-NEIA-BACKUPS\LFL-NATIVO-20261204-071018-921f915f` identifica a homologação `lflzlcqinarrcgncafol`, conexão TLS e inventário de leitura. Os cinco arquivos do manifesto passaram em SHA-256 e tamanho. O dump custom de 1.344.481 bytes veio de PostgreSQL 17.6 e foi lido com `pg_restore` 17.11. O arquivo de papéis tem 16 criações, 31 alterações e 23 concessões, sem cláusulas de senha. O TOC contém 147 tabelas de dados, 393 entradas de ACL, 157 políticas, 122 entradas de RLS, 60 gatilhos de tabela e 190 chaves estrangeiras.

Três objetos, totalizando 2.455.829 bytes, foram baixados por GET do Storage do projeto autorizado. Cada objeto conferiu com o tamanho e o ETag do inventário de 04/12 e com o SHA-256 previamente verificado. O manifesto integra os dois locais do backup. Os pacotes originais de 18/11, 28/11 e 04/12 foram preservados.

| Artefato | SHA-256 |
| --- | --- |
| `database-full.dump` | `29ED0FF329AEC63A65449D5FA438C5115FABC59513029AA754AD05875E2319C6` |
| `roles-no-passwords.sql` | `2A39539BDBD6AF48F3BBC166A0822C8265658E620D05D08D9C03E45B66E0A64D` |
| `SHA256-initial.json` | `DE97837AF9BB99ED8B951A732DE303150224E48438BEBAE3E95A755B867B28E4` |
| `storage-manifest-private.json` | `95D98B3177BEB7F47CF39CB0AEF400FA40A57785910E118A80910A620F1B326E` |
| `sha256-pacote-integrado.json` | `227E5D94A0974FB8F20FE93D741251B413507372E21DFB079F0D1FF2F220F715` |

O complemento e os dois manifestos estão na pasta privada ignorada pelo Git `.vercel/e02-10-lab/storage-1204-7e24e6981f5641c5b930d9c1923d1f02`. A recuperação da amostra foi verificada por leitura de volta e SHA-256 dos três arquivos locais.

## Restauração e barreiras

O restaurador Windows agora cria a pasta já com a ACL privada. Antes de qualquer gravação, a leitura de volta verifica o proprietário, a proteção contra herança e exatamente duas regras de controle total para o proprietário e o sistema. A sondagem de porta usa um listener TCP exclusivo em loopback. O teste com uma porta ocupada recusou o início e a sessão comprovou o `data_directory` da cópia criada.

O procedimento integral parou antes da restauração porque o PostgreSQL 17 nativo não fornece `pg_cron` e `supabase_vault`. O proprietário ativou o Docker Desktop. Nesta sessão, o Windows negou acesso aos dois nós locais `docker_engine` e `dockerDesktopLinuxEngine`. A alternativa com a imagem PostgreSQL 17.11 do Supabase continua dependente de um contexto autorizado a usar esse motor.

O [ensaio de 28/11](../central-atendente-retomada/validacao-final-fase1-local.md) identificou a imagem `public.ecr.aws/supabase/postgres:17.11.0.006` com as extensões exigidas. No PowerShell autorizado do Windows, `docker --context desktop-linux version --format '{{.Server.Os}} {{.Server.Version}}'` confirma o acesso ao motor antes de iniciar o contêiner descartável.

A cópia parcial utilizou PostgreSQL 17.11 em loopback e 144 de 147 tabelas de dados, todas com contagem e hash de conteúdo iguais ao dump. A seleção excluiu 33 entradas gerenciadas do TOC, incluindo as duas extensões, três tabelas de Cron/Vault e gatilhos de evento gerenciados. As concessões de membership foram reproduzidas com os mesmos papéis e opções, com grantor local, porque o PostgreSQL padrão recusou a origem `supabase_admin` sem o estado de administração de papéis do ambiente gerenciado. A restauração preservou as 18 migrations, MD5 da venda atômica 0145 `811ecf6606108cbea0c7c42e5da36fff`, 157 políticas, 122 tabelas com RLS, 60 gatilhos de tabela, 190 chaves estrangeiras, três registros de Storage e 26 sabores. Registrou zero índices inválidos e uma restrição já não validada no arquivo de origem. Esses resultados cobrem o recorte ensaiado, enquanto a recuperação integral mantém seu próprio critério de aceite.

## Migrations e catálogo

A 0129 integral abortou transacionalmente em `reservas_identidade_sabor_ou_produto`. O dump contém dez reservas ativas sem produto nem chave de sabor, em cinco pedidos entregues, quatro recebidos e um pronto. A cópia restaurada também não contém uma linha de configuração do regime de proveniência. Atualizar uma linha presumida retornou zero alterações. O contrato real de consumo então respondeu `reconciliacao_pendente`. A preparação para ativação deve incluir provisionamento explícito da configuração, conferência dos dez casos e validação separada dos marcadores, com tratamento assistido dos pedidos atuais e históricos.

Em uma segunda execução na mesma cópia, uma ponte experimental restrita à tabela e RPC de vínculos permitiu aplicar `0146 → 0147 → 0148 → 0149 → 0150` com sucesso. Ela preservou as dez reservas ativas, não alterou suas chaves e não registrou a 0129 no ledger. A definição e a ACL das quatro funções financeiras conferidas ficaram idênticas. A ponte é evidência de dependência mínima, sujeita a revisão antes de se tornar uma migration de publicação. As migrations 0143, 0144 e 0145 já estavam instaladas no backup e foram preservadas.

A carga assistida passou e a repetição manteve as mesmas contagens. Foram confirmados os cinco vínculos aprovados, os outros 21 sabores sem vínculo, 15 preços, três bebidas, 25 combos fixos, sete kits inativos e quatro embalagens. Houve projeção controlada dos cinco vínculos no campo lido por Fabricação e Kits. As rotinas de catalogação não deram disponibilidade comercial a saldos ou a movimentos históricos.

## Ensaios operacionais na cópia restaurada

| Fluxo | Resultado em PostgreSQL 17.11 |
| --- | --- |
| Fabricação múltipla e FEFO | Passou. Dois lotes do mesmo sabor com validades distintas, repetição sem duplicar, rollback de lote inválido, reserva sem baixa física, consumo distribuído pela validade e repetição sem nova baixa. O cancelamento após consumo parcial devolveu apenas a reserva remanescente. |
| Concorrência | Passou em duas sessões PostgreSQL disputando 50 unidades. Uma criou o pedido, a outra recebeu `estoque_insuficiente`. Ao final havia saldo comercial zero, uma reserva ativa e 50 unidades físicas intactas no lote. |
| Kits, bebidas e cancelamentos | Passou após as correções descritas abaixo. Bebida sem lote bloqueou a criação, os dois componentes foram reservados, a composição ficou preservada e a repetição não duplicou o pedido. A conferência retirou só a bebida, a produção continuou bloqueada até a retirada dos salgados e o cancelamento devolveu as reservas ainda não consumidas. |
| Embalagens | Passou. O ensaio registrou consumo dos quatro tipos. O replay manteve uma baixa, o cancelamento preservou a baixa já feita e a correção com motivo recompôs o material nos lotes. |
| PDV e financeiro | Passou nos cenários direcionados da 0145. Pedido pendente sem evento, pagamento parcial por Pix e crédito com dois eventos e saldo confirmado, replay sem evento duplicado e recusa de dinheiro sem sessão sem deixar pedido, reserva ou lançamento no ledger. |

A primeira execução do kit mostrou duas incompatibilidades reais. A RPC de pedido não podia chamar os dois auxiliares privados quando a 0149 era executada por um proprietário diferente. A 0149 agora recusa esse executor antes de modificar o schema. O ensaio de autorização confirmou a recusa com a identidade diferente e o sucesso com o proprietário. No ensaio funcional, a identidade das novas rotinas e tabelas foi alinhada ao proprietário da RPC restaurada na transação local, sem conceder `EXECUTE` a papéis de aplicação.

A segunda incompatibilidade era a conferência de bebidas restrita ao pedido em produção ou pronto, enquanto o gatilho de produção só deixava o pedido avançar após a retirada física. A 0149 e a tela de Produção passaram a permitir a conferência já em `recebido`, mantendo a barreira de retirada. O teste confirmou que a retirada dos salgados continua exigida para entrar em produção. Os cenários operacionais usaram fixtures locais com rollback e os sete kits de catálogo permaneceram inativos.

Continuam pendentes a matriz completa na restauração integral, a verificação autenticada do Cardápio e da Produção no ambiente de aplicação, e a conciliação operacional de troco positivo, suprimento, sangria e fechamento na janela autorizada.

`npm run typecheck` e `npm run build:homolog` passaram. A verificação do bundle examinou 407 arquivos, com 12 referências de homologação e zero de produção. Há avisos de tamanho de chunks e de uma rota de prévia já existente. Os ensaios da cópia usam os roteiros privados em `.vercel/e02-10-lab`; a cópia de dados descartável está desligada sob ACL privada, fora do repositório.

[Servidor local](http://127.0.0.1:8172) ativo em modo de desenvolvimento, com destino de homologação e o corte de versão aprovado ativo. `/api/versao`, `/admin`, `/pdv`, `/auth` e `/producao` responderam HTTP 200. A conferência de interface autenticada ficou pendente.

## Integração e janela

O GitHub respondeu com `c78c99ce7f964850662c28b000221c6e43bc0c12` na branch oficial `resgate-visual-h01-h07-codex`. O checkpoint local diverge em `0 / 35` commits à frente da base oficial, com 167 arquivos no diff. O plano de janela do relatório anterior continua aplicável, condicionado aos seguintes resultados:

1. Restaurar integralmente o pacote de 04/12 no PostgreSQL 17 da imagem Supabase compatível, em contêiner descartável sem rede, sem publicar portas e com agendamentos inativos. Conferir 147 tabelas, papéis e identidade dos grantors, funções, RLS, histórico e os dois manifestos. Registrar os efeitos gerenciados omitidos na restauração nativa e os resultados de recuperação no ambiente compatível.
2. Reconciliar as dez reservas ativas sem identidade a partir de evidência de pedidos e movimentos. Manter a proveniência e o estoque legado fora da disponibilidade até essa conferência. Decidir com evidência entre uma 0129 revisada e uma migration própria apenas para a ponte. Ensaiar a decisão e verificar revertibilidade. A 0133 continua fora da sequência enquanto não houver necessidade comprovada de ampliar `EXECUTE`.
3. Aplicar à cópia restaurada a sequência revisada com a identidade proprietária da RPC de pedidos e dos objetos comerciais, conforme o preflight. Repetir as provas de catálogo, integridade, concorrência, cancelamento, embalagem, PDV e ledger. Conferir compatibilidade da aplicação anterior com o novo schema e preparar as definições SQL e ACL de reversão. Aprovar a tag definitiva depois de fechar a matriz de testes.
4. Revalidar a ponta oficial e o bloqueio de deploy Git. Com autorizações separadas, aplicar as migrations aprovadas e a carga assistida, integrar o commit e publicar manualmente no alias existente. Ativar proveniência e vendas somente após o inventário físico assistido e testes pós-publicação. Manter os sete kits promocionais inativos.
5. Em falha, interromper a janela e aplicar o roteiro de reversão previamente ensaiado. Preservar pedidos, caixa, ledger, lotes e reservas criados após o corte. A reversão via alias depende da compatibilidade da versão anterior com o schema. As rotinas e ACL anteriores dependem do plano compensatório aprovado.

Nenhuma migration remota, gravação, alteração de flags/permissões, integração remota ou publicação foi executada. O teste de escrita da metadata do Git retornou acesso negado. A tag `checkpoint-e02-10-preflight-restauracao-validada` fica pendente da restauração integral e dos testes correspondentes. Para preservar somente os arquivos desta continuação em um checkpoint parcial pelo PowerShell com acesso ao Git:

```powershell
Set-Location 'C:\workspace\neia-consolidacao-visual-funcional-v01'
git branch --show-current
git add -- 'docs/projeto-diretor/consolidacao-visual-funcional-v01/relatorio-e02-10-continuacao.md' 'drizzle/migrations/0149_e02_9_2_reserva_kits.sql' 'scripts/homologacao-pg17/restaurar-backup-local.ps1' 'src/routes/producao.tsx'
git diff --cached --check
git commit -m "E02.10: restauração parcial de 04/12 e correções de conferência"
git log -1 --oneline consolidacao-visual-funcional-v01
```
