# E02.10.3 — Restauração integral e reservas históricas

Base confirmada `d647c15`, tag `checkpoint-e02-10-restauracao-parcial`, branch `consolidacao-visual-funcional-v01`. Este documento registra apenas o avanço posterior ao [relatório da restauração parcial](relatorio-e02-10-continuacao.md).

## Comando reproduzível

```powershell
& 'C:\workspace\neia-consolidacao-visual-funcional-v01\scripts\homologacao-pg17\restaurar-e02-10-3.ps1' -ManterCopia
```

O comando usa o pacote de 04/12 e o complemento privado de Storage pelos caminhos já verificados. Cria um contêiner novo com nome aleatório, imagem local fixada pelo ID, rede `none`, root filesystem somente leitura, tmpfs e nenhuma porta publicada. Os dados ficam em diretório privado no tmpfs, e os artefatos de prova ficam sob ACL privada no Windows. O banco só aceita autenticação peer pelo socket interno. A identidade inicial `supabase_admin` reproduz o grantor do backup. A restauração recria o banco a partir da instrução contida no próprio dump e verifica que `cron.launch_active_jobs` está desligado na configuração de partida antes e depois do replay. O contêiner existente do Supabase fica fora do procedimento.

A execução integral só imprime `RESTAURACAO_INTEGRAL_VERIFICADA` após comparar as 147 tabelas por contagem e hash de conteúdo, sequências, definições de funções, triggers, ACL, RLS, papéis, memberships, grantors, ledger e inventário de integridade. O dump contém um registro em `cron.job`, 60 em `cron.job_run_details` e zero em `vault.secrets`. O Storage foi conferido separadamente pelos três arquivos e seus hashes.

Com `-ManterCopia`, o novo contêiner permanece disponível para o próximo ensaio. Em falha, o script recolhe os logs para inspeção privada e encerra apenas a cópia criada.

## Resultado da restauração integral — 04/12/2026

A execução local terminou com `RESTAURACAO_INTEGRAL_VERIFICADA`:

| Prova | Resultado |
| --- | --- |
| Tabelas de dados | 147 de 147, com contagem e SHA-256 de conteúdo iguais aos do dump |
| Seções de schema | 1.869 de 1.869 idênticas, após normalizar somente a ordem de papéis em políticas e de linhas de privilégios padrão |
| Sequências | 7 de 7 com `setval` idêntico |
| Papéis | 70 de 70 instruções, com opções, memberships e grantors iguais |
| Catálogo | 190 FKs, 159 políticas, 18 migrations (última `20261128071003`), 0 índices inválidos, RPC 0145 `811ecf6606108cbea0c7c42e5da36fff` |
| Cron e Vault | 1 job, 60 execuções, 0 segredos; `cron.launch_active_jobs=off` |
| Storage | 3 objetos conferidos por hash |
| Isolamento | contêiner novo, rede `none`, sem portas, root somente leitura, apenas tmpfs |

O contêiner `supabase_db_lflzlcqinarrcgncafol` permaneceu `Up (healthy)` e não foi alterado. A cópia aprovada é o contêiner `neia-e02103-7ace7f6ec7a6438488feefc36b1f3e0f` (ID `23db1aa4270f70574c45921449acea9f6872a34f3f7ccbab806c701069b54436`). A pasta privada da execução é `C:\Users\User\AppData\Local\Temp\neia-e02103-408d16997ca34f8886e9e89aabccab0b`, fora do versionamento.

### Causa e correção das barreiras

1. **Sessão do agendador impedia `DROP DATABASE postgres`.** O `pg_cron` abria sessão no banco `postgres` já no primeiro arranque. A correção encerra apenas essa sessão local e descartável com `DROP DATABASE postgres WITH (FORCE)`, mantendo `cron.database_name=postgres` e `cron.launch_active_jobs=off` durante todo o ensaio.
2. **Entradas de banco não eram reaplicadas na segunda passagem.** O `pg_restore` só aplica `DATABASE`, `DATABASE PROPERTIES`, comentário e ACL do banco com `--create`. A correção extrai essas instruções do próprio dump e as reaplica no banco recriado.
3. **Proveniência das extensões divergia.** Extensões criadas por `supabase_admin` deixavam donos e privilégios iniciais diferentes dos da origem. A correção cria `extensions` e `vault` antes do replay e instala `pgcrypto`, `uuid-ossp` e `pg_stat_statements` como `postgres`, e `pg_cron` e `supabase_vault` como `supabase_admin`, exatamente como na origem. A elevação temporária de `postgres` a superusuário existe apenas dentro da cópia descartável e é revertida antes da conferência de papéis.
4. **Ordem textual não é conteúdo.** A comparação normaliza apenas a ordem da lista de papéis em `CREATE POLICY` e a ordem das linhas `ALTER DEFAULT PRIVILEGES`; nenhum privilégio, papel ou definição é ignorado.

## Dez reservas para aprovação individual

O diagnóstico individual está no relatório privado `.vercel/e02-10-lab/diagnostico-e02103-2b0c0d0105a14246b0c5e346ae627740/reservas-e02-10-3.md`, SHA-256 `4002BD5036FF6E38F0E39353A2AAD9BCC5C42AE822782A58D393CBD1E8007D15`. O JSON ao lado permite revisar o mesmo conjunto e evita expor nomes, contatos ou endereços de clientes. O extrator `scripts/homologacao-pg17/diagnosticar-e02-10-3.mjs` refaz o diagnóstico do arquivo nativo, com hash fixo e saída destinada a uma pasta local privada.

| Pedido | Data | Status | Qtde | Composição histórica | Evidências | Tratamento recomendado |
| ---: | --- | --- | ---: | --- | --- | --- |
| 1013 | 28/11 07:32 | entregue | 1 | Kit Reunião 50 Mini; 0 componentes | Retirada 17:44:09 e conferência 17:44:02; sem lote, movimento ou consumo | Conferir registro físico da época e decidir o destino; preservar saldo e ledger |
| 1014 | 28/11 17:09 | entregue | 1 | Kit Reunião 50 Mini; 0 componentes | Retirada 17:41:31 e conferência 17:35:02; sem lote, movimento ou consumo | Idem |
| 1015 | 28/11 17:11 | entregue | 1 | Kit Reunião 50 Mini; 0 componentes | Retirada 17:43:49 e conferência 17:43:30; sem lote, movimento ou consumo | Idem |
| 1016 | 30/11 08:52 | entregue | 1 | Kit Reunião 50 Mini; 0 componentes | Retirada 09:58:11 e conferência 09:56:24; sem lote, movimento ou consumo | Idem |
| 1017 | 30/11 08:56 | entregue | 1 | Kit Reunião 50 Mini; 0 componentes | Retirada 10:00:03 e conferência 09:58:27; sem lote, movimento ou consumo | Idem |
| 1018 | 30/11 10:06 | pronto | 1 | Kit Festa 100 Mini Salgados; 0 componentes | Conferência 03/12 21:31:20; sem retirada, lote ou consumo | Conferir saída efetiva e composição; manter pendente até comprovação |
| 1019 | 30/11 10:13 | recebido | 1 | Kit Reunião 50 Mini; 0 componentes | Sem conferência, retirada ou composição | Confirmar se segue aberto e recuperar composição original |
| 1020 | 30/11 10:18 | recebido | 1 | Kit Festa 100 Mini Salgados; 0 componentes | Sem conferência, retirada ou composição | Idem |
| 1021 | 30/11 10:24 | recebido | 1 | Kit Festa 100 Mini Salgados; 0 componentes | Sem conferência, retirada ou composição; 2 eventos financeiros | Idem |
| 1022 | 30/11 10:29 | recebido | 1 | Kit Reunião 50 Mini; 0 componentes | Sem conferência, retirada ou composição; recebido R$ 40,00 de R$ 94,90 | Idem, preservando o saldo pendente |

O ledger contém R$ 1.089,10 em recebimentos registrados nos dez pedidos. O 1022 tem R$ 40,00 recebidos e continua pendente. A revisão de estoque preserva todos os eventos financeiros. Nenhum dos dez casos autoriza hoje crédito, débito ou disponibilidade por sabor. Cada decisão precisa indicar evidência, responsável, impacto e autorização, mantendo os pedidos e registros históricos intactos. Nenhuma reserva foi cancelada, consumida ou vinculada nesta etapa.

## Escolha proposta para o contrato da 0129

| Alternativa | Consequência |
| --- | --- |
| A — Revisar a 0129 integral | Amplia a identidade operacional em lotes, reservas e movimentos. O CHECK `reservas_identidade_sabor_ou_produto` falha nos dez registros ativos sem identidade. Exige decidir e comprovar a destinação de cada reserva e ensaiar o modelo ampliado. Tornar o CHECK `NOT VALID` deixaria registros vigentes sem identidade e não resolveria sua cobertura operacional. |
| B — Migration própria de vínculo comercial | Entrega a tabela exigida pela 0146 e a RPC auditável que grava, em uma transação, o vínculo e a projeção `sabores_estoque.produto_id` usada por Estoque, Fabricação e Kits. Restringe o vínculo a uma unidade por sabor e produto, bloqueia substituição e mantém as reservas, os movimentos e o financeiro intocados. |

A proposta definitiva de desenho é **B**. O SQL está em `scripts/homologacao-pg17/proposta-e02-10-3-vinculos.sql`, fora das migrations aplicáveis automaticamente. Ele exige a identidade proprietária da RPC de pedidos, cria os contratos com RLS, concede somente leitura de equipe e limita a escrita à RPC administrativa. Instalação e carga são etapas distintas. A instalação cria zero vínculos e recusa coexistir com uma ponte de teste.

Em uma cópia descartável derivada da restauração parcial, a proposta passou com a identidade proprietária original. Foram verificados o bloqueio sem autorização, a sincronização da projeção comercial, a rejeição de reutilizar o produto em outro sabor, a repetição idempotente e a recusa de sobrescrita. Os hashes de reservas, pedidos, itens, movimentos e ledger e da RPC financeira 0145 permaneceram iguais.

A sequência a homologar fica **B → 0146 → 0147 → 0148 → 0149 → 0150**, após a aprovação das decisões sobre as reservas e a restauração integral. A versão definitiva no ledger depende da revisão de publicação. A proposta não deve receber a identidade histórica da 0129. A 0133 continua fora da sequência. As 0143–0145 permanecem instaladas.

Para reversão antes da carga, com a tabela vazia e as dependências posteriores ausentes, verificar o estado e remover a RPC e a tabela em transação com `RESTRICT`. Depois da carga ou de pedidos que leiam os vínculos, reverter a aplicação e manter o contrato aditivo até ensaiar a compensação, preservando vínculos documentados, projeções e trilha de auditoria. A reversão nunca converte as dez reservas em estoque.

## Proveniência e os 21 sabores

No dump, a tabela de configuração está vazia. `scripts/homologacao-pg17/provisionar-proveniencia-e02-10-3-local.sql` valida a identidade local da cópia e insere uma única linha com `controlado=false`. O clone confirmou duas execuções com uma única linha inativa, com os mesmos hashes históricos e financeiros. Caso haja um registro ativo, o roteiro aborta em vez de mudar seu estado. A decisão de ativação fica para uma janela própria após a reconciliação.

O snapshot contém cinco produtos comerciais e os 26 sabores com projeção nula. Os únicos vínculos aprovados continuam sendo **Bolinha de queijo, Bolinho de calabresa, Bolinho de milho com queijo, Coxinha de frango e Risoles de presunto e queijo**, com os UUIDs já conferidos no [preflight anterior](relatorio-e02-10.md#d--catálogo-assistido). Os outros 21 são sabores cadastrados sem produto comercial identificado neste snapshot:

| Categoria | Sabores sem vínculo aprovado | Próximo registro comercial |
| --- | --- | --- |
| Fritos (4) | Croquete, Bolinho de azeitona, Trouxinha de milho com catupiry, Kibe | Criar o produto da categoria correspondente ou reconciliar um cadastro que o proprietário comprove. |
| Mini pastéis (4) | Carne, queijo, pizza, palmito | Criar ou reconciliar quatro produtos e registrar os respectivos vínculos por chave. |
| Assados (8) | Esfirra de carne, Esfirra de frango, Esfirra de brócolis, Enroladinho de presunto e queijo, Hamburguinho, Ricota com zaatar, Trouxinha de calabresa, Enroladinho de salsicha | Criar ou reconciliar oito produtos e registrar os vínculos por chave. |
| Mini empadas (2) | Palmito, frango | Criar ou reconciliar dois produtos e registrar os vínculos por chave. |
| Mini pizzas (3) | Calabresa, queijo, presunto e queijo | Criar ou reconciliar três produtos e registrar os vínculos por chave. |

A carga deve partir dos cinco UUIDs aprovados e das identidades novas comprovadas, sem associação por semelhança de nome. Os 15 preços, 25 combos fixos, três bebidas e quatro embalagens precisam ser persistidos pelo pacote comercial nas tabelas da sequência aprovada. Os três produtos de bebida e os quatro cadastros de embalagem exigem IDs de catálogo próprios. Os sete kits com bebidas permanecem inativos. Sem lote físico comprovado, o saldo continua desconhecido, inclusive para vínculos já aprovados.

## Matriz para fechar após os dois bloqueios

| Fluxo | Roteiro e prova exigida | Situação |
| --- | --- | --- |
| Troco positivo, suprimento e sangria | `ensaio-caixa-e02-10-3.test.sql` na cópia integral isolada. Venda de R$ 95,00 com R$ 100,00 entregues, troco de R$ 5,00, suprimento de R$ 10,00 e sangria de R$ 20,00, com repetição sem duplicidade. O delta líquido esperado da sessão é R$ 85,00. | Roteiro preparado; restauração integral concluída. Execução condicionada à aprovação individual das dez reservas. |
| Fechamento | Conferir o mesmo delta no extrato, resumo e formulário de fechamento. Validar fechamento com valor igual e com diferença justificada. O fechamento usa o fluxo de Financeiro existente. | Conferência autenticada em ambiente autorizado, sem ações de gravação no remoto durante esta etapa. |
| Compatibilidade da aplicação anterior | Comparar a versão anterior e a atual contra o schema aditivo isolado. Conferir as rotas principais, a 0145, permissões, pedidos históricos e preservação das colunas consumidas pela versão anterior. | Os hashes históricos e financeiros passaram no clone parcial e na restauração integral; aceitação da aplicação anterior pendente. |
| Cardápio e Produção | Conferir as modalidades com vínculo e lote comprovados, bloqueio dos itens sem disponibilidade, sete kits inativos e conferência separada de bebidas antes da produção. Reutilizar os ensaios privados de kits, catálogo, FEFO e concorrência. | A evidência anterior do clone parcial continua válida; o ensaio integral e a conferência autenticada estão pendentes. |
| Regressão da reconciliação | Após a decisão de cada reserva, conferir contagens, vínculos, lotes, marcador de proveniência, ledger e trilha. Repetir reserva, cancelamento, replay e concorrência sem novo débito/crédito dos casos históricos. | Aguardando as decisões. |

O comando de restauração e a proposta não autorizam janela de publicação. Nenhuma alteração remota ou mudança de layout foi executada. A aprovação individual das dez reservas e a tag definitiva continuam pendentes.
