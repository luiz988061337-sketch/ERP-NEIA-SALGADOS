# Backup, restauração e publicação da homologação

Este procedimento vale para Codex e OpenCode. O único alvo autorizado é `lflzlcqinarrcgncafol`. O projeto `ruioyioynwwwiqbjznoa` é produção protegida.

## Backup nativo

- Iniciar em PowerShell 7, com terminal interativo. O lançador é `C:\Users\User\ERP-NEIA-BACKUPS\procedimento-backup-lfl\abrir-backup-lfl.ps1`. A partir do Windows PowerShell 5.1, invocar com `pwsh.exe -NoProfile -File`.
- O lançador confere o hash do script canônico. Este reutiliza os clientes de `C:\Program Files\PostgreSQL\17\bin`, o inventário SQL e a CA com hash fixado. A conexão direta é `db.lflzlcqinarrcgncafol.supabase.co:5432`, usuário e banco `postgres`, TLS `verify-full` e sessão somente leitura.
- Introduzir a credencial somente no prompt nativo com `-W`. `pg_dump`, `psql` e `pg_dumpall` são processos independentes. Cada etapa pode pedir a credencial novamente. O inventário e os papéis são coletados depois do snapshot do dump.
- A gestão autenticada permite inventário, catálogo e listagem de backups. Se a lista estiver vazia ou contiver apenas backups físicos sem download, usar o dump nativo. Consultas pela gestão não substituem a exportação.
- Em falha de DNS, IPv6 ou TCP direto, confirmar o hostname exato do **Session Pooler** na tela **Connect** do projeto autorizado. Verificar DNS e TCP 5432, usar o usuário no formato `postgres.lflzlcqinarrcgncafol`, banco `postgres` e manter TLS `verify-full` com CA verificada. A conectividade TCP de um pooler regional não confirma que ele atende esse projeto. O modo transacional não é o procedimento de backup.

## Retomada e integridade

- Consultar o estado `native-lfl-state.json` no diretório privado do procedimento canônico e o `RESULT.json` do pacote. Conferir projeto, etapa, manifesto SHA-256, tamanhos e legibilidade integral do dump com `pg_restore` sem conexão ao servidor.
- Para `FAILED_PSQL` com dump íntegro, usar o modelo comprovado `retomar-exportacao-lfl.ps1` da pasta do lançador. Ele tem a origem fixada na tentativa de 28/11. Usar uma cópia específica para a tentativa atual, validada com `-ValidarPreparacao`, e executá-la em terminal interativo com `-ExecutarRetomada`. A cópia de 10/12 chama-se `retomar-exportacao-lfl-20261210.ps1`. O script confere o estado e copia o dump e a listagem para uma pasta privada nova, então executa apenas `psql` e `pg_dumpall --roles-only --no-role-passwords`.
- Se só faltarem os papéis, verificar a origem fixada no modelo `retomar-papeis-lfl.ps1` antes de reutilizá-lo. Preservar o pacote original em qualquer retomada. `EXPORTS_READY` comprova a exportação. A restauração isolada comprova a recuperação.
- Em caso de `no password supplied`, a etapa atual não recebeu uma senha. O DNS e o TCP já podem ter funcionado. Em `password authentication failed`, houve recusa da autenticação. Parar nesse ponto e preservar os artefatos.

## Restauração e ensaio

Usar como referência `scripts/homologacao-pg17/restaurar-e02-10-3.ps1`, que restaurou o pacote `LFL-NATIVO-20261204-071018-921f915f`. A referência tem pacote, hashes e complemento privado de Storage fixados na prova de 04/12. Para novo pacote, vincular os manifestos do novo snapshot e usar uma instância nova, descartável e sem rede, com imagem Supabase PostgreSQL 17 por ID, sem publicar portas e com agendador desativado. Preservar a instância operacional.

Comparar schema, dados, papéis, grantor e proprietários, ACLs, RLS, funções, gatilhos, extensões, catálogo comercial e histórico até a 0155. Depois aplicar 0156–0162 como transação única na cópia, preservando as definições publicadas das RPCs 0144/0145. O ensaio com emulação pode servir de regressão local, mas a prova definitiva exige a restauração atualizada.

## Publicação

Após aceite e autorização expressa do proprietário, usar a gestão autenticada do Supabase para a janela exclusiva de homologação. Validar destino, versão 0155, backup, hashes e permissões. Seguir o plano E02.12.4.3 para a transação, o Preview manual na branch `resgate-visual-h01-h07-codex`, a preservação do alias e o retorno ao Preview anterior em caso de falha. As correções de banco devem preservar históricos, custos, movimentos e eventos de CMV.
