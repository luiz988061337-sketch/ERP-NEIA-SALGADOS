# E02.10 — Backup, restauração e homologação controlada

**04/12/2026 · Entrega parcial · Publicação bloqueada**

A worktree `C:\workspace\neia-consolidacao-visual-funcional-v01` permanece na branch `consolidacao-visual-funcional-v01`, a partir de `8c74bb5` com a tag `checkpoint-e02-9-2-conclusao-operacional`. A leitura do preflight, a exportação do catálogo preparado e o ensaio isolado do FEFO passaram. A conclusão exige um backup nativo atualizado, uma pasta de restauração cuja ACL protegida possa ser verificada e os ensaios transacionais na cópia restaurada.

## A — Preflight e backup

A identidade fornecida pelo serviço foi conferida antes da leitura do ledger. Projeto `lflzlcqinarrcgncafol`, banco `db.lflzlcqinarrcgncafol.supabase.co`, API `https://lflzlcqinarrcgncafol.supabase.co`, PostgreSQL 17.6. O inventário retornou 18 migrations e três objetos de Storage em um bucket. O regime controlado de reservas com proveniência estava inativo. Nenhuma alteração ou chamada de escrita foi feita.

O conector autorizado ofereceu somente leitura de metadados e SQL para esta etapa. A exportação nativa requer a sessão de manutenção com acesso direto ao host e autenticação no prompt PostgreSQL. A origem de qualquer credencial herdada ficou sem confirmação. O procedimento Windows existente passou no modo `-ValidarPreparacao`, que não extrai dados.

| Evidência | Local ou SHA-256 |
| --- | --- |
| Pacotes anteriores, preservados | `C:\Users\User\ERP-NEIA-BACKUPS\LFL-NATIVO-20261118-071451-1e866d18` e `C:\Users\User\ERP-NEIA-BACKUPS\LFL-NATIVO-20261128-120749-2b67a29e` |
| Dump custom de 28/11 | `4731F65E8F035C643438BAF0D25C66068E4BD3C64FDDCD3F9DFD1EFD7CDC186B` |
| Exportação de papéis sem senhas de 28/11 | `360AE080F7F992133F71FC81BD408A5471E7EAF902CB4650C7F6CF857183C2DC` |
| Manifesto de Storage de 28/11 | `0E233F52FEA46F3CB651637D8425A1F502E14762B9B55AA757920D08F8F33500` |
| Ledger atual exportado em leitura, `.vercel/e02-10-lab/ledger-homologacao.json` | `142B5CD806AE98B3A8D81104E6A7F99CC1BF669AB1E42426F7789D944E44E0A7` |
| Definições e ACL das quatro funções que 0149/0150 alteram, `.vercel/e02-10-lab/reversao/manifesto.json` | `37DEEC92A7796E02F11D23DF1DA75E9F40AFA1B314FA6EFE0646D8066F7A832B` |

Os seis arquivos do manifesto principal do pacote de 28/11 e os três objetos de Storage conferiram por tamanho e hash conforme seus manifestos. A coleta é anterior à 0143–0145. As definições de reversão foram extraídas do catálogo atual em leitura verificada e seus MD5 foram conferidos. O manifesto privado preserva a assinatura, a ACL e os hashes de cada SQL. A suficiência do backup para esta janela exige o novo pacote completo e um teste de restauração.

### Exportação no Windows

Execute no PowerShell 7 de manutenção com acesso verificado ao projeto. A senha fica exclusivamente no prompt nativo. O exportador de Storage existente valida o ref, usa download sem redirecionamento e aceita somente a topologia pública prevista. Divergência de inventário, objeto privado ou objeto com verificação incompleta exige procedimento autorizado de download específico antes de aceitar o pacote.

```powershell
$exportadores = 'C:\Users\User\Documents\Codex\2026-11-16\code-review-guidelines-coordinate-a-private\outputs'
& (Join-Path $exportadores 'backup-lfl-cliente-postgres.ps1') -ValidarPreparacao
& (Join-Path $exportadores 'backup-lfl-cliente-postgres.ps1') -ExecutarBackup
node (Join-Path $exportadores 'exportar-storage-lfl.cjs') --executar-exportacao
```

Conferir o ref, host e TLS `verify-full`, formato do dump, schemas e dados, funções, gatilhos, papéis sem senhas, ACL e RLS, inventário de migrations e os objetos de Storage com tamanho e SHA-256. Guardar os quatro SQL da reversão e o manifesto integral no mesmo pacote privado. Calcular o manifesto final após os downloads. A janela só aceita um pacote atual e restaurável que corresponda ao estado aprovado de corte.

## B — Restauração em PostgreSQL 17

A execução do restaurador com o pacote histórico parou em `New-NeiaPrivateDirectory` com `Protecao local nao confirmada.` A leitura de volta de `AreAccessRulesProtected` continuou falsa mesmo em pasta temporária vazia. A barreira interrompeu o procedimento antes de copiar dados ou iniciar a restauração. O pacote histórico foi preservado.

Use o novo pacote e uma pasta existente fora dos repositórios que permita aplicar e verificar a ACL privada. A porta precisa estar livre e deve corresponder ao cluster PostgreSQL 17 local criado pelo restaurador. Preserve o resultado e os logs somente na área privada.

```powershell
Set-Location 'C:\workspace\neia-consolidacao-visual-funcional-v01'
.\scripts\homologacao-pg17\restaurar-backup-local.ps1 `
  -BackupDirectory '<novo-pacote-privado>' -Scratch '<pasta-privada>' `
  -Port 55491 -ExecutarRestauracao
```

Antes de inserir fixtures, comparar a linha de base do pacote com a restauração. Conferir contagens por tabela e relações de pedidos, componentes, lotes, movimentos, reservas, caixa, pagamentos e ledger. Registrar índices inválidos ou restrições não validadas e a diferença em relação à origem. Comparar assinaturas, hashes, owners, grants, RLS e gatilhos. Conferir o manifesto do Storage e recuperar uma amostra por hash. Serviços gerenciados como Auth, Storage HTTP e Realtime exigem evidência separada, mesmo quando o schema local confere.

## C — Reconciliação das migrations

| Migration | Estado observado e tratamento |
| --- | --- |
| 0129 | Ausente do ledger e sem `sabores_estoque_vinculos`. A 0146 exige a tabela. A proposta em `estoque-operacional-vinculos` (`ffd6265`, blob `f9eb3bddb35912201d574f4505d8dd82ef26c165`) inclui views e caminhos de reserva por `sabor_chave`. Delimitar os objetos necessários e ensaiar a coerência com a reserva atual por `produto_id`. A versão `20261126190000` é anterior às já instaladas e requer reconciliação explícita no ledger. |
| 0133 | Ausente. A proposta reconcilia o `EXECUTE` direto em duas RPCs. A autorização direta de `authenticated` para `reservar_pedido_atomico(uuid)` estava ausente. Manter a ACL instalada. Só reavaliar com necessidade comprovada, verificação de dependências e autorização específica. |
| 0143 | Instalada em `20261128071001`. Preservar. |
| 0144 | Instalada em `20261128071002`. Preservar. |
| 0145 | Instalada em `20261128071003`. MD5 de `registrar_venda_pdv_atomica` igual a `811ecf6606108cbea0c7c42e5da36fff`. Preservar. |
| 0146 | Catálogo comercial ausente. Ensaiar após a 0129 reconciliada. |
| 0147 | Persistência comercial ausente. Ensaiar sobre o catálogo estruturado da 0146. |
| 0148 | Contrato de fabricação múltipla ausente. Ensaiar criação de lotes e reexecução com os contratos existentes. |
| 0149 | Reserva de kits ausente. As duas substituições nas rotinas de reserva/liberação e os sete trechos da criação do pedido tiveram uma ocorrência exata em cada definição correspondente. |
| 0150 | Baixa de embalagens ausente. O trecho que exclui embalagens da baixa automática da ficha teve uma ocorrência exata na definição vigente. |

Ordem proposta para o ensaio na restauração atual `0129 revisada e dependências comprovadas → 0146 → 0147 → 0148 → 0149 → 0150`. A checagem dos trechos da 0149 e 0150 foi estática, sem aplicação das migrations desta etapa. A 0129 amplia o modelo de identidade dos lotes e reservas. O ensaio deve provar que um sabor vinculado tem uma fonte coerente de saldo entre Cadastro, Estoque, PDV e Cardápio, sem dupla baixa. A ordem executável para publicação depende dessa prova, dos testes de compatibilidade com a aplicação anterior e da reversão no PostgreSQL 17 restaurado. Registrar para cada migration o hash do arquivo, a entrada de ledger, as mudanças de ACL/RLS e os contratos financeiros que permaneceram idênticos.

## D — Catálogo assistido

O exportador versionado conferiu 26 sabores, cinco vínculos, 15 regras de preço, três bebidas, 25 combos fixos, sete kits inativos e quatro embalagens. Os preços coincidem com a aprovação comercial. O JSON está em `.vercel/e02-10-lab/cadastro-comercial-e02-10.json`, SHA-256 `39BDBBF38BE4C51CB875901A4005155908DFE1543E8FAC4730F7995B32EC454D`.

| Categoria | Monte seu Combo / 50 | Venda por sabor / 50 | Congelado / un. |
| --- | ---: | ---: | ---: |
| Fritos | R$ 42,50 | R$ 42,50 | R$ 0,75 |
| Mini Pastéis | R$ 45,00 | R$ 45,00 | R$ 0,80 |
| Assados | R$ 50,00 | R$ 50,00 | R$ 0,90 |
| Mini Empadas | R$ 54,00 | R$ 54,00 | R$ 0,98 |
| Mini Pizzas | R$ 54,00 | R$ 54,00 | R$ 0,98 |

Coca-Cola 2L a R$ 18,00, Fanta Laranja 2L a R$ 15,00 e Vedete Taubaína 2L a R$ 12,00. Os quatro tipos são caixa de 50, caixa de 100, saquinho pequeno e saquinho grande. Os saquinhos têm capacidade variável.

| Chave de sabor | Produto existente conferido | UUID |
| --- | --- | --- |
| `bolinho-calabresa` | Bolinho de calabresa | `bb7a2821-ddd8-496f-ba9f-bd6a8de66b74` |
| `bolinho-milho-queijo` | Bolinho de milho com queijo | `0d365131-59f4-49a6-a384-ddccb2f4f43d` |
| `bolinha-queijo` | Bolinha de queijo | `ec11f2c4-996c-4f0b-b6f2-440091f879e6` |
| `coxinha-frango` | Coxinha de frango | `3b1119dd-93c3-49ee-99d3-327baed0438c` |
| `risoles-presunto-queijo` | Risoles de presunto e queijo | `5d25d634-ec6a-467d-b3ad-b85a7760c3d7` |

A leitura verificou 26 sabores oficiais com `produto_id` nulo. Nenhum dos três nomes aprovados de refrigerante foi encontrado e o catálogo de embalagens estava ausente. Na restauração, comparar os cinco UUIDs e aplicar somente os vínculos assistidos. Revisar os outros 21 sabores pelo contrato de cadastro, preservando a chave e sem inferir vínculo por nome. Criar os cadastros ausentes de três bebidas e quatro embalagens conforme o pacote. Comparar IDs, composições e preços dos 25 combos e manter os sete kits inativos. Repetir a carga para conferir idempotência e ausência de duplicatas. O ensaio de carga permanece pendente.

As 1.100 unidades de movimentos históricos sem lote e as 1.200 unidades do saldo comercial antigo devem permanecer separadas do físico confirmado. Um inventário inicial assistido pelo proprietário é pré-requisito da liberação comercial. Capacidade variável, custos e saldos sem confirmação ficam sem estimativa.

## E — Evidências da validação

| Cenário | Tipo e resultado |
| --- | --- |
| Reserva agendada sem retirada antecipada | PostgreSQL 17 isolado com dados sintéticos. Passou. Debitou o contador comercial, preservou todos os lotes na reserva. |
| FEFO por validade, consumo parcial e entre lotes | PostgreSQL 17 isolado com as definições exatas de `registrar_consumo_reserva` e `registrar_mov_estoque` de homologação. Passou. Primeiro consumiu 15 do lote com validade mais próxima. A retirada seguinte consumiu 15 desse lote e 20 do seguinte. |
| Lote vencido, retirada insuficiente e replay | Mesmo ensaio. Passou. Lote vencido intacto, bloqueio sem consumo parcial e sem nova baixa em repetição. O lote sem data permaneceu atrás dos lotes datados elegíveis. |
| Liberação após retirada parcial | Mesmo ensaio. Passou. Devolveu 40 das 90 unidades reservadas, após consumo de 50. A segunda liberação ficou sem efeito. O ensaio chamou a função de liberação após marcar o pedido cancelado. |
| Fabricação múltipla e dois lotes de um sabor | Há evidência isolada no checkpoint E02.9.2. Pendentes confirmação única, rollback e replay na restauração com 0148, com lotes de validade diferente. |
| Cancelamento antes da retirada, concorrência, saldo desconhecido e estoque insuficiente | Ausentes da matriz nova na restauração. Ensaiar dois pedidos em sessões concorrentes, reservas consumidas e remanescentes, saldo nulo, zero físico e erros intermediários. |
| PDV e Cardápio | Houve conferência estática de preços e flags do pacote. Pendentes testes transacionais de Monte seu Combo, venda por sabor, congelado, combos fixos, bebida, kit, soma de quantidades, vínculo ausente, validação no servidor e composição histórica. |
| Produção e embalagens | Pendentes, na restauração, separação de fritos, assados, congelados e bebidas, conferência de bebida, sugestão de caixas e opção de tudo em 50, baixa real de caixas 50/100 e dos dois saquinhos, replay, correção com motivo e trilha por pedido, funcionário e lote. |
| Financeiro | Hash da 0145 conferido em leitura. Pendentes ensaios na restauração de falhas de venda com rollback integral, pagamentos múltiplos e parciais, recebimento efetivo, troco, suprimento, sangria, fechamento, históricos e conciliação pelo ledger canônico. |
| Operações remotas | Somente leitura verificada. |

O ensaio rodou com `0089`, `0090` e `0092` numa base sintética descartável. O runner `.vercel/e02-10-lab/ensaio-fefo.ps1` verificou o destino loopback e as duas definições instaladas antes do teste. MD5 de consumo `bc836cacb111d22ed17dd612f390ec05` e de gravação do movimento `4c0a5654c14b38234f4371313b5586b8`. O SQL versionável está em `scripts/central-pg17/ensaio-e02-10-fefo.test.sql`. A execução terminou em `ENSAIO_FEFO_EXATO_OK`. A base sintética comprova o comportamento dessas rotinas e a coexistência com a reserva controlada no cenário exercitado. RLS, autenticação, dados históricos e integração de aplicação exigem a matriz da restauração.

### Servidor local

[Servidor local](http://127.0.0.1:8172) ativo com o bundle de homologação existente e sem demonstração. `/api/versao`, `/admin`, `/pdv` e `/auth` retornaram HTTP 200. O endpoint de versão respondeu com a regra de corte `cutover-2026-10-19-a1`, que identifica a política cliente e não o SHA Git. O bundle não foi recompilado nesta etapa. A conferência autenticada de Estoque, Fabricação, Histórico, Cadastro, Combos, PDV e Produção ficou pendente. Nenhuma nova captura.

## F — Sequência da janela de publicação

A branch oficial `resgate-visual-h01-h07-codex` estava em `c78c99ce7f964850662c28b000221c6e43bc0c12` no GitHub. Era ancestral do checkpoint local, com `0 34` na contagem esquerda/direita e 165 arquivos no diff. A cópia local da branch oficial estava em `65ee2cf`. O `vercel.json` de ambas as pontas mantém o deployment Git desabilitado para a branch oficial. Conferir novamente no início da janela a revisão, o status do deploy automático e o destino do projeto.

1. **Preflight final, antes de pedir a janela.** Fechar A–E. Confirmar projeto, host, URL, identidade, ACL, RLS, ledger, hashes e backups. Guardar a definição e a ACL vigentes das rotinas alteradas e os limites da reversão. No PostgreSQL restaurado, reexecutar os casos de falha com transações observáveis, comparar com a linha de base e validar a versão anterior contra o schema novo. Se a compatibilidade falhar, requerer janela coordenada antes de qualquer escrita.
2. **Migrations, após autorização própria.** Ensaiar exatamente a sequência reconciliada da seção C, incluindo o registro correto da 0129 no ledger. Aplicar cada etapa somente após a anterior ser confirmada. Preservar 0143–0145 sem reaplicação. Comparar assinaturas, hashes, ACL/RLS e ledger; abortar diante de drift. Uma alteração de permissões, se comprovadamente necessária, exige aprovação específica.
3. **Cadastros, após autorização própria.** Executar o roteiro de carga aprovado em D, auditar contagens e IDs e comparar antes/depois. Manter canais e sete kits promocionais inativos. Qualquer falha de vínculo, divergência de composição ou carga não idempotente interrompe o avanço.
4. **Integração, após autorização de envio.** Revisar as 165 diferenças e limitar a integração ao checkpoint testado. Comparar o SHA oficial novamente. Usar fast-forward somente se a ponta oficial continuar ancestral. Se houver avanço divergente, preparar combinação local, revisar conflitos de layout, migrations, configuração de homologação e contratos financeiros e reensaiar os fluxos afetados antes de enviar. Sem force-push.
5. **Publicação, após autorização própria.** Registrar o deployment anterior e o vínculo do alias. Publicar manualmente o commit aprovado no alias oficial existente, sem abrir outro Preview. Confirmar SHA do artefato, destino do Supabase, política de versão, modo demonstração desativado e proteções. [Alias oficial](https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app)
6. **Inventário e ativação, após autorizações próprias.** Fazer conferência física assistida, registrar lotes e responsáveis e comparar o físico com a reserva canônica. Ativar proveniência e flags somente mediante aprovação das respectivas mudanças e após a reconciliação das reservas já existentes. Liberar os itens comerciais de forma controlada, com disponibilidade conhecida. Manter os sete kits promocionais inativos até o proprietário aprovar os preços.
7. **Validação pós-publicação.** Conferir autenticação, versão, permissões e as rotas essenciais. Após autorização dos testes que gravam dados, usar transações identificadas para validar fabricação múltipla, FEFO, reservas, cancelamento, embalagens e PDV. Conciliar troco, recebimentos, livro de caixa e ledger antes da abertura. Preservar a trilha dos pedidos de teste.
8. **Reversão coordenada.** Parar a janela se houver divergência de destino, esquema, financeiro, integridade, estoque ou permissões. Antes de qualquer nova ativação, avaliar a compatibilidade do deployment anterior e restaurar o alias quando autorizado. Se houver reservas e pedidos novos, reconciliar o saldo, documentar o tratamento de cada registro e bloquear novas ativações enquanto se decide a compensação. As definições e ACL prévias das quatro funções só podem ser restauradas mediante o SQL compensatório ensaiado, autorização específica e checagem dos pedidos novos que dependam dos contratos atuais. Preservar tabelas, pedidos, lotes e ledger durante a reversão funcional. Uma restauração integral para recuperação de desastre exige plano separado, corte e reconciliação dos dados posteriores ao backup.

## Estado do checkpoint

O teste de escrita da metadata do Git falhou com `EPERM` no repositório vinculado em `C:\Users\User\ERP-NEIA-SALGADOS\.git`. O commit `8c74bb5` e sua tag foram confirmados. A tag `checkpoint-e02-10-preflight-restauracao-validada` depende da restauração atual e da matriz de testes completa. Os arquivos novos preserváveis em um commit parcial são apenas este relatório e o SQL de ensaio.

```powershell
Set-Location 'C:\workspace\neia-consolidacao-visual-funcional-v01'
git branch --show-current
git add -- 'docs/projeto-diretor/consolidacao-visual-funcional-v01/relatorio-e02-10.md' 'scripts/central-pg17/ensaio-e02-10-fefo.test.sql'
git diff --cached --check
git commit -m "E02.10: registra preflight e ensaio isolado de FEFO"
git log -1 --oneline consolidacao-visual-funcional-v01
```

Nenhum push, deployment, alteração remota ou acesso à produção ocorreu. A janela depende do fechamento dos bloqueios registrados e de autorização expressa do proprietário.
