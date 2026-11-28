# Consolidação operacional da Fase 1 — Central da Atendente

Data: 28/11/2026  
Branch isolada: `central-atendente-retomada-opencode` @ `04fcb30`  
Checkpoint anterior: `checkpoint-central-correcoes-validacao-local-01`  
Homologação: `lflzlcqinarrcgncafol`, alias fixo
<https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app>,
`VITE_DEMO_PREVIEW=0` e `NEIA_AMBIENTE=homologacao`  
Produção `ruioyioynwwwiqbjznoa`: somente leitura, sem alteração nesta rodada.

> **Estado:** consolidação local, sem push, sem deploy, sem migration remota,
> sem concessão de capacidade e sem criação de usuário. A Fase 1 continua
> dependendo de validação manual do proprietário no alias oficial.

## 1. Patrimônio preservado

Nenhuma funcionalidade aprovada foi substituída. Foram preservados:

- menu lateral aprovado (`AdminShell`/`MenuLateral`, 224 px, paleta, grupos,
  item ativo, logo e rodapé);
- layout em três colunas da Central e o diálogo H02 com as cinco abas;
- ledger canônico `pedido_pagamento_eventos` com idempotência, travamento por
  chave, autoria e data/hora;
- distribuição de pagamentos, pagamento parcial, Pix/cartão com confirmação
  efetiva, troco registrado e `sem_saldo` como guarda contra duplicidade;
- abertura/conferência/fechamento de caixa, sangria e suprimento com
  `executar_financeiro`, sem transformar suprimento em receita nem sangria em
  despesa automática;
- conciliação e distinção entre contas financeiras e pedidos a receber;
- edição restrita a observações, com motivo, auditoria e guarda de estágio;
- alertas operacionais com padrão aprovado (ativo, 75%, 30 s) e
  reconhecimento individual persistido;
- histórico sem reescrita: eventos antigos sem forma efetiva/troco continuam
  representados como “não registrado”.

Referências: [correções da validação](correcoes-validacao-fase1.md),
[Fase 1](fase1-forma-efetiva.md) e
[homologação da Fase 1](homologacao-fase1.md).

## 2. Matriz de permissões

### Capacidades conhecidas

`conferir_caixa`, `executar_financeiro` e `receber_pagamento`.

Situação real em homologação: a conta administrativa
`8a788a93-0ecf-483e-a402-cc09f84fcd9c` possui **somente**
`receber_pagamento`. `executar_financeiro` está ausente. Não existe papel
`app_role = atendente` em homologação. “Caixa” não é um papel: é uma
combinação de papel e capacidades.

| Perfil operacional | Combinação necessária | Pode fazer | Não pode fazer | Situação / decisão |
| --- | --- | --- | --- | --- |
| Administrador (atual) | `admin` + `receber_pagamento` | Criar pedido no PDV, registrar recebimento na Central, editar observações nos estágios permitidos, consultar ledger | Abrir/fechar caixa, sangria e suprimento: falta `executar_financeiro`; conferência: falta `conferir_caixa` | Corresponde à conta de homologação. Proposta mínima: conceder `executar_financeiro` a esta conta, sem criar usuário nem papel. |
| Responsável financeiro (alvo) | `financeiro` + `executar_financeiro` + `conferir_caixa`; `receber_pagamento` apenas se concedido explicitamente | Abrir/fechar e conferir caixa, sangria, suprimento, conciliação; receber pedido somente com `receber_pagamento` | Criar pedido no PDV (a criação exige `admin` ou `atendente`); editar pedidos | Não criado nesta rodada. Nenhuma capacidade foi concedida. |
| Caixa operacional (alvo) | `admin` **ou** `financeiro` + `executar_financeiro`; para PDV também `admin`/`atendente` | Movimentar caixa e vincular dinheiro à sessão aberta | Registrar recebimento sem `receber_pagamento`; operar caixa se for somente `atendente` | `registrar_movimento_caixa` exige papel `admin`/`financeiro` **e** `executar_financeiro`. Dar `executar_financeiro` a um atendente não basta. |
| Atendente (alvo) | `atendente` + `receber_pagamento` | Montar pedido no PDV, registrar recebimento pela Central, editar observações em `recebido`/`em_producao`; `pronto`/`aguardando_motoboy` exigem `admin` | Movimentar caixa (guarda de papel da RPC), alterar itens/valores/prazo/entrega, editar após retirada ou estágio terminal | Perfil inexistente em homologação. Testes com admin **não** substituem a validação com conta real de atendente. |

### Regras que não mudaram

- `receber_pagamento` é autoridade para **todos** os papéis, inclusive Admin.
- `executar_financeiro` é exigido por `registrar_movimento_caixa` e por
  operações financeiras; a guarda de papel `admin`/`financeiro` continua ativa.
- Pix/cartão só entram no ledger com confirmação efetiva; dinheiro exige valor
  entregue e registra troco.
- Nenhuma capacidade ampla, papel novo ou usuário novo foi criado.

### Decisão pendente sobre caixa

A proposta operacional é manter a guarda atual e conceder
`executar_financeiro` somente à conta administrativa já usada na homologação,
pela barreira oficial com `--project-ref lflzlcqinarrcgncafol`. Se o proprietário
quiser que um atendente opere caixa, será necessária uma migration específica
para alterar a guarda de papel de `registrar_movimento_caixa`; isso **não** foi
feito e depende de autorização expressa.

## 3. Inventário de composição operacional

Fontes consultadas em `lflzlcqinarrcgncafol` (somente leitura):

| Fonte | Resultado |
| --- | --- |
| `fichas_tecnicas` | vazia |
| `ficha_itens` | vazia |
| `pedido_item_componentes` | vazio em todo o banco |
| `producao_remessas` | 4 registros gerais; nenhum para o pedido #1013 |
| Catálogo | 31 produtos: 21 `combo_50` e 10 `unidade` |

Não existe fonte canônico de composição para nenhum dos 31 produtos. Portanto
todos os produtos abaixo estão sem composição operacional cadastrada. Isso não
autoriza inferir quantidade pelo nome: “Kit Reunião 50 Mini” está cadastrado
como `unidade` em `kits-para-festa`, e converter o nome em 50 unidades/1 combo
seria uma regra comercial inventada.

| Categoria | Produto | tipo_venda | unidade | estoque |
| --- | --- | --- | --- | ---: |
| Bebidas | Água Mineral 500ml | unidade | un | 100 |
| Bebidas | Coca-Cola 2L | unidade | un | 100 |
| Bebidas | Guaraná 2L | unidade | un | 100 |
| Bebidas | Suco Natural 500ml | unidade | un | 100 |
| Kits para Festa | Kit Aniversário 200 Mini | unidade | un | 100 |
| Kits para Festa | Kit Festa 100 Mini Salgados | unidade | un | 100 |
| Kits para Festa | Kit Reunião 50 Mini | unidade | un | 99 |
| Mini Assados | Mini Enroladinho de Salsicha 20un | combo_50 | un | 100 |
| Mini Assados | Mini Esfiha de Carne 20un | combo_50 | un | 100 |
| Mini Assados | Mini Quibe Assado 20un | combo_50 | un | 100 |
| Mini Assados | Mini Trouxinha de Frango 20un | combo_50 | un | 100 |
| Mini Congelados | Mini Coxinha Congelada 100un | unidade | un | 100 |
| Mini Congelados | Mini Mix Congelado 100un | unidade | un | 100 |
| Mini Congelados | Mini Pastel Congelado 50un | unidade | un | 100 |
| Mini Empadinhas | Mini Empadinha de Carne 20un | combo_50 | un | 100 |
| Mini Empadinhas | Mini Empadinha de Frango 20un | combo_50 | un | 100 |
| Mini Empadinhas | Mini Empadinha de Palmito 20un | combo_50 | un | 100 |
| Mini Empadinhas | Mini Empadinha de Queijo 20un | combo_50 | un | 100 |
| Mini Fritos | Mini Bolinha de Queijo 25un | combo_50 | un | 100 |
| Mini Fritos | Mini Coxinha 25un | combo_50 | un | 100 |
| Mini Fritos | Mini Croquete 25un | combo_50 | un | 100 |
| Mini Fritos | Mini Kibe Frito 25un | combo_50 | un | 100 |
| Mini Fritos | Mini Risole de Carne 25un | combo_50 | un | 100 |
| Mini Pastéis | Mini Pastel de Carne 20un | combo_50 | un | 100 |
| Mini Pastéis | Mini Pastel de Frango 20un | combo_50 | un | 100 |
| Mini Pastéis | Mini Pastel de Pizza 20un | combo_50 | un | 100 |
| Mini Pastéis | Mini Pastel de Queijo 20un | combo_50 | un | 100 |
| Mini Pizzas | Mini Pizza de Calabresa 15un | combo_50 | un | 100 |
| Mini Pizzas | Mini Pizza de Frango 15un | combo_50 | un | 100 |
| Mini Pizzas | Mini Pizza de Mussarela 15un | combo_50 | un | 100 |
| Mini Pizzas | Mini Pizza Portuguesa 15un | combo_50 | un | 100 |

Comportamento aprovado na Central: mostrar `composição operacional não
cadastrada` e `combos não registrados na produção`. Nenhum estoque foi baixado
nem quantidade inferida para o pedido #1013.

## 4. Situação e procedimento de backup

### Pacotes localizados

- `C:\Users\User\ERP-NEIA-BACKUPS\LFL-NATIVO-20261118-071451-1e866d18`
- Cópia em `E:\NEIA-SALGADOS-BACKUP-LFL-20261118-8e8a0d6a`
- Também existe `LFL-Fase-L-.../staging.dump`, com SHA-256 conferido em rodada
  anterior.

Validação refeita nesta rodada: **12/12 arquivos** com bytes e SHA-256
coincidentes em cada uma das duas cópias, sem divergência.

### Abrangência

O pacote contém dump completo do banco, inventário somente leitura, papéis sem
senhas e três objetos públicos de Storage com tamanho/ETag conferidos. O
procedimento canônico `backup-lfl-cliente-postgres.ps1` foi conferido pelo
hash aprovado `9299A98100B2E655AD6B88AFB4E55D2AA86A560D07D58F21C81996CD786B9BAB`.
A janela `abrir-backup-lfl.ps1` usa sessão `default_transaction_read_only=on`,
não recebe senha por argumento e não executa escrita/migration remota.

### Limitações reais

- O pacote é de **18/11/2026**, anterior à 0142 (28/11/2026). Restaurá-lo como
  rollback apagaria trabalho posterior; não é backup atual do estado homologado.
- `RESULT.json` registra `restore: BLOQUEADA_EXTENSOES_PG_CRON_VAULT`.
  `COMPARACAO-EXPORTACAO.json` registra recusa de restauração local antes de
  criar cluster, porque PostgreSQL 17 nativo não fornece `pg_cron` nem
  `supabase_vault`. Houve restauração parcial comprovada; **restauração
  integral não foi aprovada nem demonstrada**.
- `inventorySharesDumpSnapshot: false`: inventário e dump não são o mesmo
  snapshot.
- Não há confirmação de backup completo e recuperável depois da 0142.

### Barreira antes de qualquer escrita remota

1. Abrir a janela canônica de backup e digitar a senha somente no prompt
   nativo; não registrar credenciais em chat, arquivo ou comando.
2. Conferir o hash do procedimento, o manifesto SHA-256 do novo pacote e a
   cópia em disco separado.
3. Demonstrar recuperabilidade em destino isolado e aprovado, com as
   extensões necessárias, ou obter confirmação documentada do proprietário.
4. Registrar data/hora, projeto `lflzlcqinarrcgncafol`, caminho, hashes e
   limitações antes de rodar qualquer migration/concessão com
   `npm run seguranca:destino -- --project-ref lflzlcqinarrcgncafol`.

Enquanto o item 3 não estiver satisfeito, qualquer escrita remota permanece
bloqueada.

## 5. Integração proposta do PDV (minuta local, não aplicada)

Arquivos locais:

- `drizzle/migrations/0144_pdv_atomico_contrato_0142.sql`;
- `scripts/central-pg17/reverter-0144.sql`.

Fluxo proposto para **vendas novas**:

1. `registrar_venda_pdv_atomica` força `pagamento_imediato = false` na criação,
   mantendo a preferência original em `forma_pagamento`.
2. Cada linha de pagamento chama exatamente uma vez
   `registrar_pagamento_pedido_efetivo` (0142), com forma efetiva, valor
   líquido, valor entregue/troco, confirmação, responsável (`actor`), data/hora
   e origem.
3. As chaves são `pdv:<pedido_id>:<linha>`, distintas por linha e estáveis em
   nova tentativa. A trigger da 0106 encontra o ledger já quitado e não cria
   evento suplementar.
4. Dinheiro exige sessão de caixa aberta e grava `caixa_sessao_id`; Pix/crédito/
   débito exigem confirmação efetiva e não dependem do caixa físico.
5. A soma das linhas precisa fechar com o total; qualquer recusa desfaz
   criação, reservas, histórico e ledger na mesma transação.
6. Pedido pré-existente do fluxo antigo retorna `ja_criado_legado`, sem novo
   pagamento. Nenhum evento histórico é alterado; não há backfill.

Ordem de aplicação, se autorizada: `0143` (telefone de retirada no PDV) e depois
`0144`. A `0142` já está aplicada e **não deve ser reaplicada**. Nenhuma dessas
minutas foi aplicada nesta rodada.

## 6. Roteiro de validação manual da Central

Pré-condições: alias fixo conferido, `VITE_DEMO_PREVIEW=0`, backup atual
recuperável, autorização expressa, migrations autorizadas aplicadas e perfil
real de atendente criado pelo proprietário. **Não gerar cobrança, QR Code ou
captura real de Pix/cartão.** Os testes usam pedido de homologação não pago e
somente o ledger interno.

| # | Cenário | Resultado esperado |
| --- | --- | --- |
| 1 | Montar pedido no PDV com caixa fechado | Pedido criado `pendente`; nenhum evento de pagamento; nenhuma cobrança gerada. |
| 2 | Tentar receber dinheiro com caixa fechado | `caixa_fechado`; nenhum evento; pedido continua pendente. |
| 3 | Abrir caixa com Admin sem `executar_financeiro` | `nao_autorizado`; nenhuma sessão nova. |
| 4 | Abrir caixa com perfil autorizado | Sessão `aberta`, responsável e data/hora legíveis na interface. |
| 5 | Receber dinheiro com R$ 100,00 entregues para R$ 94,90 | Ledger com `9490`, `valor_entregue=10000`, `troco=510`, `origem=pdv`, `caixa_sessao_id` da sessão aberta; pedido `pago`; sem segundo evento. |
| 6 | Repetir a mesma venda/chaves | `repetido` por linha; contagem de eventos inalterada; nenhuma nova reserva. |
| 7 | Pix sem confirmação | `confirmacao_efetiva_requerida`; nenhum evento. |
| 8 | Pix, crédito e débito confirmados, sem caixa físico | Evento com forma efetiva, `confirmado=true`, sem troco; sessão opcional não inventada. |
| 9 | Pagamento dividido/parcial | Um evento por linha, chaves distintas; saldo intermediário `pendente`; última linha quita; retirada bloqueada até quitação. |
| 10 | Mesma chave com valor/forma divergentes | `chave_idempotencia_conflitante`; nenhuma alteração no ledger. |
| 11 | Resposta inconclusiva e consulta por chave | `verificar_recebimento_por_chave` informa registrado ou `nao_registrado`; nunca informa sucesso sem evento; sem nova cobrança. |
| 12 | Suprimento de R$ 100,00 e repetição da chave | Movimento registrado uma vez; repetição `repetido`; DRE/receita não incluem suprimento. |
| 13 | Sangria com caixa fechado ou sem capacidade | Recusada; saldo inalterado; não é despesa automática. |
| 14 | Fechamento de caixa | Saldo coerente com sessão, sem duplicidade e sem perda de histórico. |
| 15 | Pedido #1013 na Central | Um único evento antigo; forma efetiva/troco exibidos como não registrados; composição ausente explícita; nenhuma conversão do nome do kit. |
| 16 | Pedido #2147000302, aba Histórico | Edição de observações com autor, data/hora, motivo, anterior/posterior; recarregar mantém a entrada. |
| 17 | Perfil de atendente real | Cria PDV e recebe com `receber_pagamento`; não executa caixa; não altera valores/itens. |
| 18 | Regressão visual | Menu aprovado, três colunas, cinco abas, alertas e Financeiro Premium preservados. |
| 19 | Regressão técnica | `typecheck`, suítes locais, destino autorizado e `build:homolog` com 0 referência de produção. |

## 7. Pendências que bloqueiam aprovação

1. Backup atual e recuperável de `lflzlcqinarrcgncafol` não confirmado.
2. Autorização expressa para conceder `executar_financeiro` (e eventualmente
   `conferir_caixa`) à conta administrativa, sem criação de usuário/papel.
3. Autorização expressa para aplicar `0143`, `0144` e publicar; nenhuma
   publicação foi feita nesta rodada.
4. Perfil real de atendente em homologação para validar a matriz.
5. Decisão do proprietário sobre dinheiro com caixa fechado e sobre a mudança
   do PDV para nascer pendente, a fim de não duplicar recebimento.
6. Cadastro canônico da composição dos produtos e asset aprovado da
   Coca-Cola 2L; nenhum valor, imagem ou quantidade foi inventado.
