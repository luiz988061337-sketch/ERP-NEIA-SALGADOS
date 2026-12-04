# E02.9.2 — Conclusão operacional e preparação para homologação

03/12/2026 · Worktree `C:\workspace\neia-consolidacao-visual-funcional-v01` ·
Branch `consolidacao-visual-funcional-v01` · Base `4aa49e8`.

## Entrega local

- A minuta 0149 resolve as composições pelo cadastro, ignora preço enviado pelo cliente para kits e registra nome, tipo, quantidade e preço no pedido. Valida o saldo dos lotes depois de adquirir os bloqueios de produto existentes. A soma da demanda engloba outras linhas do carrinho com o mesmo produto. As RPCs de reserva e liberação continuam responsáveis pelo ledger. A conferência chama o consumo físico existente para as bebidas do kit. Os sete rascunhos E02.9.1 continuam bloqueados. O transporte do kit pelo adaptador financeiro usa a chave do catálogo e preserva os pagamentos 0144/0145.
- A minuta 0150 usa o cadastro e o estoque dos mesmos insumos. Na Produção, a sugestão de caixas fica separada dos campos usados para registrar as caixas e os saquinhos efetivos. A baixa registra pedido, funcionário, saldo, movimento e lotes. Uma correção exige administrador, motivo e referência à baixa anterior. Cancelamento não devolve embalagem utilizada. Só uma correção auditada devolve material aos lotes de origem. As embalagens cadastradas nesse fluxo saem do consumo automático de ficha técnica.
- Movimentações e Histórico mostra entradas físicas por lote e entradas históricas sem lote em valores diferentes. Os 1.100 movimentos antigos continuam consultáveis. As 1.200 unidades do saldo comercial legado continuam fora da disponibilidade canônica. O inventário inicial depende da conferência física do proprietário.
- O servidor existente na 8172 respondeu HTTP 200 em `/api/versao`, `/admin`, `/pdv` e `/auth`. A rota JavaScript do histórico inclui a correção. O cliente Supabase aponta ao projeto de homologação e expõe `VITE_DEMO_PREVIEW=0`. O processo foi identificado como Vite pela resposta de `/@vite/client`. A inspeção de PID no Windows foi negada. Nenhum processo foi encerrado.

## Ledger de homologação conferido em leitura

O serviço de metadados do Supabase confirmou a referência, o host do banco e a URL do projeto `lflzlcqinarrcgncafol` antes da consulta SQL. O ambiente de produção ficou fora do trabalho.

| Migration | Estado observado |
| --- | --- |
| 0129 | Sem registro no recorte do ledger. A tabela `sabores_estoque_vinculos` está ausente. O arquivo está na branch `estoque-operacional-vinculos`. |
| 0133 | Sem registro no recorte. A leitura confirmou que `authenticated` não tem EXECUTE direto nas duas RPCs. Reconciliar a exposição somente se houver dependência de chamada direta e autorização. |
| 0143 | Instalada no registro `20261128071001`. |
| 0144 | Instalada no registro `20261128071002`. |
| 0145 | Instalada no registro `20261128071003`. A definição vigente de venda atômica tem hash `811ecf6606108cbea0c7c42e5da36fff`. |
| 0146 | Sem registro observado, com `comercial_combos` ausente. |
| 0147 | Sem registro observado, com `comercial_embalagens` ausente. |
| 0148 | Sem registro observado, com a rotina de preflight da fabricação ausente. |
| 0149 e 0150 | Minutas locais da E02.9.2. |

## Procedimento para a janela autorizada

1. **Preflight em leitura.** Conferir novamente projeto, host e destino pela barreira do ERP. Executar `scripts/central-pg17/preflight-e02-9.sql` e registrar o inventário do schema, RLS, ACL e hashes. Comparar principalmente criação, reserva, consumo físico, liberação e conferência de produção. O consumo físico vigente usa lotes FEFO e depende do regime controlado de proveniência. A leitura encontrou a configuração sem linha ativa. A minuta bloqueia a venda de kits nesse estado. A ativação do regime depende de ensaio, reconciliação e autorização separada.
2. **Backup completo.** Em pasta privada, usar as credenciais de manutenção já autorizadas pelo proprietário e o destino verificado. Gerar dump nativo com `pg_dump --format=custom --file=<backup.dump>` e exportar os objetos do Storage com seus caminhos e checksums. Incluir a configuração de papéis, ACL e políticas do projeto. Registrar horários, inventário, arquivos, hashes SHA-256 e hash das rotinas substituídas. Preservar definições SQL e grants anteriores para a reversão. Se a conta não puder exportar alguma parte, a janela fica bloqueada até obter o backup correspondente.
3. **Restaurar em PostgreSQL 17 isolado.** Usar `scripts/homologacao-pg17/restaurar-backup-local.ps1 -BackupDirectory <pasta> -Scratch <pasta-temporaria> -ExecutarRestauracao` para o pacote no formato aceito pelo script. Conferir contagens, ACL e amostras de pedido, componentes, lotes, caixa e ledger no banco restaurado. Validar o manifesto do Storage e recuperar uma amostra. Ensaiar todas as etapas seguintes na restauração antes da janela remota.
4. **Sequência.** Integrar o conteúdo da 0129 revisada da branch de estoque e verificar as dependências declaradas. Aplicar a 0133 somente se o preflight demonstrar necessidade e houver autorização para o ajuste de ACL. Manter 0143, 0144 e 0145 instaladas. Na restauração, ensaiar `0146 → 0147 → 0148 → 0149 → 0150` sobre os contratos realmente presentes. Divergência de assinatura, definição ou âncora exige revisão da minuta antes de aplicar.
5. **Carga assistida.** Exportar `node --experimental-transform-types scripts/exportar-pacote-e02-9.mjs --json`. Confirmar os UUIDs dos cinco produtos existentes. Reutilizar os sabores pela chave canônica, preservar os IDs dos 25 combos e ligar as três bebidas e quatro embalagens aos produtos ou insumos reais. Registrar somente as modalidades e preços aprovados. Manter os sete kits inativos. Conferir ausência de duplicidades, custo inventado e saldo inicial presumido.
6. **Publicação e ativação.** Após autorização, reconciliar o ledger uma vez para cada migration executada. Publicar o commit conferido na branch `resgate-visual-h01-h07-codex`, no alias de homologação já usado pelo ERP. Conferir a rota, o build e os papéis, mantendo as flags atuais. A ativação comercial exige revisão de preço, composição, estoque, vínculos e canal. Ela é uma operação separada da publicação.
7. **Pós-publicação.** Em homologação autorizada, conferir fabricação com validade individual e lotes do mesmo sabor. Exercitar kit com dois tipos de produto, falta de componente, pedidos concorrentes, replay, conferência de bebidas e cancelamento após consumo. Registrar saquinhos e caixas efetivas, testar correções e conferir o ledger de insumos. Cruzar Cadastro, Estoque, PDV, Cardápio e Produção. Conferir pagamentos múltiplos, parciais, troco, caixa e fechamento.
8. **Reversão.** Suspender a ativação do catálogo, voltar o build anterior e restaurar as definições e ACL guardadas. Antes de remover schema aditivo, confirmar que não existem pedidos com snapshots e usos de embalagem dependentes. Se já houver dados, preservar o histórico e usar correção compensatória. Restaurar o backup inteiro somente com autorização e um plano para preservar as operações posteriores.

## Versionamento

O teste de escrita no diretório Git retornou `EPERM`. A branch continua em
`4aa49e8`, com alterações locais na worktree designada. A tag final pedida
depende de um ambiente que possa escrever nesses metadados.

## Validação

- Typecheck, build client/SSR e barreira do bundle de homologação passaram.
- Testes estáticos e unitários do histórico, fabricação, cadastro de combos,
  embalagens, produção e remessas, integração 0144 e pagamento posterior passaram.
  O teste de reserva em PGlite executou os contratos antigos 0089/0091/0093,
  com alcance separado do ensaio PostgreSQL 17.
- Os ensaios 0148 e E02.9.2 passaram no PostgreSQL 17 descartável. Foram
  conferidos lotes distintos e validade, kit com bebida, rejeição por estoque
  ausente ou insuficiente, agregação no carrinho, disputa de saldo entre duas
  sessões, replay, cancelamento antes e depois da conferência e correção
  auditada de embalagens. Para repetir apenas o ensaio novo, usar
  `pwsh -NoProfile -File scripts/central-pg17/ensaio-final-0148.ps1 -Scratch $env:TEMP -SomenteE0292`.
  O ensaio usa as funções de criação, reserva e liberação das migrations do ERP.
  A rotina física instalada de retirada é representada por um adaptador de
  teste. O FEFO real foi identificado no contrato lido em homologação e
  aguarda validação operacional na base restaurada.
- A navegação anônima HTTP respondeu na 8172. A sessão disponível não conseguiu
  acessar o histórico autenticado durante a tentativa de captura em leitura.
  As três capturas aprovadas da E02.9 foram preservadas.
- Nenhuma das duas novas migrations foi executada em homologação. A exposição
  e a ativação comercial de kits dependem do catálogo assistido e da
  autorização do proprietário após a validação dos contratos.
