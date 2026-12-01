# E02.1 — integração Cadastro/Combos × Estoque × PDV × Produção (checkpoint local)

Data: 30/11/2026

Worktree: `C:\workspace\neia-consolidacao-visual-funcional-v01`

Branch local: `consolidacao-visual-funcional-v01`

Base congelada: `c78c99ce7f964850662c28b000221c6e43bc0c12`

Destino remoto autorizado: somente leitura em `lflzlcqinarrcgncafol`

Publicação: **não executada**; depende de aprovação manual do proprietário.

## Resultado resumido

A cadeia quebrada não era conversão de nome comercial em 50 unidades. A
interface da aba **Combos** era apenas um filtro de `tipo_venda=combo_50`, com
um único botão genérico (`Cadastrar produto`); não existia composição por sabor,
nem vínculo operacional confirmado entre os 26 sabores canônicos e os produtos
comerciais. Sem `pedido_item_componentes`, a Cozinha somava a quantidade
comercial do item (`Kit Reunião 50 Mini` = 1) e a Retirada lia o nome do produto
em `reservas_estoque`. Nada autorizava inventar 50 salgados a partir do rótulo.

Nesta etapa a superfície operacional foi recuperada **sem gravação remota**: o
cadastro de combos voltou a existir na aba correta, com composição por sabor,
totalizador validado e rascunhos apenas em memória; a Produção passou a ler a
composição gravada e a falhar fechado quando ela não existe ou não fecha. Os
contratos `0144`/`0145`, o menu lateral aprovado e os 28 layouts aprovados foram
preservados.

## Causa técnica confirmada

- Diagnóstico remoto somente leitura, atrás de
  `npm run seguranca:destino -- --project-ref lflzlcqinarrcgncafol`, com
  `.vercel/.env.preview.local` e sem conexão com produção.
- `sabores_estoque`: 26 sabores canônicos, **todos** com `produto_id = null`;
  `sabores_vinculados = 0` e `sabores_pendentes = 26`. O indicador anterior
  “0 confirmados / 26 pendentes” vinha exatamente dessa coluna.
- `produtos_total = 5`. A tabela canônica de histórico é
  `supabase_migrations.schema_migrations`; em homologação havia 18 migrations, a
  mais recente `20261128071003`. A `0129` **não** estava aplicada.
- Pedido #1022: item `Kit Reunião 50 Mini`, `quantidade = 1`,
  `preco_unitario = 94.90`, sem composição gravada; reserva `quantidade = 1`,
  `status = ativa`; nenhuma movimentação física. Não foi criada composição
  retroativa.
- Integridade agregada preservada: 14 pedidos / total `5857.50`, 14 itens, 0
  componentes, 10 reservas, 0 consumos, 0 lotes, 0 movimentações, 0 fichas
  técnicas, 3 sessões de caixa, 13 eventos de pagamento, 2 contas, 2 eventos de
  conta e 0 extratos.
- `admin-nav.ts` continuava removendo `/preview/combos` fora do modo
  demonstração; a prova funcional precisava voltar para a rota administrativa
  real, não para uma prévia paralela.

Scripts de diagnóstico mantidos como evidência:

- `scripts/diagnostico-e02-1-esquema.sql`
- `scripts/diagnostico-e02-1-dados.sql`
- `scripts/diagnostico-e02-1-resumo.sql`

## Funcionalidades recuperadas

### Cadastro de produtos/combos

- Botão **Cadastrar combo** exclusivo da aba **Combos**.
- Formulário específico com nome, categoria comercial, descrição, preço,
  disponibilidade, tipo de composição (fixa/personalizada aprovada) e
  quantidade individual por sabor oficial.
- Os 26 sabores oficiais são apresentados por categoria; a origem é o catálogo
  canônico `catalogo-sabores-estoque.ts`, não nomes de produtos comerciais.
- Totalizador em salgados e em combos de 50, com bloqueio quando a soma não é
  múltipla de 50, quando o sabor não pertence ao catálogo ou quando a
  quantidade não é inteira positiva.
- Disponibilidade operacional permanece bloqueada: o rascunho é salvo com
  `disponivel = false` e a ativação exige vínculo confirmado + contrato
  autorizado.
- Trocar de aba limpa `novo`, `editando` e `movDe`; o formulário genérico de
  produto só aparece em **Produtos**, eliminando o vazamento entre abas.
- A aba **Sabores e categorias** agora separa “sabores no catálogo canônico” de
  “vínculos confirmados”, sem afirmar que os 26 sabores estão registrados no
  banco.

### Combos de teste preparados para conferência manual

Somente em memória; nenhum `INSERT`, `UPDATE`, `DELETE` ou RPC foi executado.

| Combo | Preço | Composição |
| --- | --- | --- |
| `TESTE 50 FRITOS` | R$ 42,50 | 10 coxinhas de frango, 10 bolinhas de queijo, 10 risoles de presunto e queijo, 10 croquetes, 10 kibes |
| `TESTE 50 VARIADOS` | R$ 50,00 | 10 coxinhas de frango, 10 bolinhas de queijo, 10 mini pastéis de carne, 10 esfirras de carne, 10 enroladinhos de presunto e queijo |

Ambos fecham exatamente em 50 salgados e five sabores oficiais. O botão de
preenchimento apenas carrega o rascunho no formulário.

### Estoque e vínculos

- A aba **Vínculos** deixa claro que nenhum vínculo é criado automaticamente.
- A ação **Localizar produto comercial** navega para o cadastro comercial com
  o nome do sabor como filtro; não chama RPC e não confirma vínculo.
- Estoque físico por sabor, disponível = físico − reservado, reserva na
  confirmação e baixa somente na retirada do freezer permanecem com as regras
  aprovadas. FEFO e margem de segurança não foram alterados.

### Produção

- Leitura defensiva de `pedido_itens → pedido_item_componentes → produtos`.
- Combos/kits só entram no motor quando a composição gravada fecha com a
  quantidade comercial informada em unidades ou com o número de combos × 50.
- Sem composição, com composição inconsistente, com produto faltando ou com
  quantidade fora do múltiplo de 50, o item é sinalizado na tela e **não** é
  contado como salgado físico (falha fechada).
- O painel agora mostra **Total físico** e um aviso explícito dos itens sem
  composição válida; o pedido #1022 continua sem composição inventada.
- A separação existente entre fritura, pastel e assado foi preservada e passou
  a receber itens físicos reais quando a composição existe.

### PDV e contratos financeiros

- Nenhuma regra do PDV, do aceite, do caixa ou dos contratos `0144`/`0145` foi
  alterada.
- O bundle local foi gerado com `VITE_FF_PDV_CONTRATO_0144=off`, estado atual de
  homologação, e com `VITE_DEMO_PREVIEW=0`.
- A criação atômica existente (`criar_pedido_com_reserva`) continua sendo o
  caminho autorizado para gravar componentes e reservar por sabor quando a
  composição é enviada pelo chamador; este checkpoint não cria mecanismo
  paralelo.

## Validação executada

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | passou |
| `npm run teste:combo-cadastro-e02-1` | 11 verificações passaram |
| `node scripts/combos-preview.test.mjs` | passou |
| `node scripts/fases.test.mjs` | passou |
| `npm run teste:producao` | passou |
| `npm run teste:central` | passou |
| `npm run teste:seguranca` | passou |
| `npm run teste:consolidacao-visual` | 8 testes passaram |
| `npm run teste:pdv-estado-interface` | 11 cenários passaram |
| `npm run teste:integracao` | passou |
| `npm run teste:pdv-0144-integracao` | 25 asserções passaram |
| `npm run verificar:flags` | 6 testes passaram |
| `npm run verificar:auth` | 3 testes passaram |
| `node scripts/verificar-publicacao-homolog.mjs --env=<temporário 0144 off> --dir=.vercel/output` | 4 barreiras passaram; **não publicou** |
| `node scripts/verificar-bundle-pdv-0144.mjs --esperar=corte-off --dir=.vercel/output` | bundle sem legado e sem contrato atômico |
| `npm run seguranca:destino -- --project-ref lflzlcqinarrcgncafol` | destino autorizado |
| `npm run build:homolog` | passou; 0 referências de produção |
| Build local `node-server` com flags de homologação | passou; 0 referências de produção |
| Servidor local em `127.0.0.1:8172` | `/api/versao` e `/admin` responderam 200 |

O modo `provar` do script de homologação visual local validou `/api/versao`,
`/admin` e `/clientes` e foi interrompido por timeout no carregamento SSR
seguinte. O servidor foi reiniciado diretamente da saída `node-server` e as
rotas críticas responderam 200. Nenhuma publicação foi feita.

### Conferência manual

Endereço local: **http://127.0.0.1:8172/**

1. Entrar com conta administrativa de homologação.
2. Abrir **Produtos** → aba **Combos**.
3. Conferir **Cadastrar combo**, os dois botões de preenchimento dos combos de
   teste, o totalizador e a mensagem de ativação bloqueada.
4. Abrir **Estoque de Salgados** → **Vínculos** e conferir a explicação e a ação
   **Localizar produto comercial**.
5. Abrir **Produção** e conferir o aviso de item sem composição válida no pedido
   #1022, sem contagem como 1 salgado.

## Arquivos alterados

- `src/lib/combo-cadastro.ts` (novo)
- `src/components/admin/cadastro-combos-admin.tsx` (novo)
- `src/lib/producao-composicao.ts` (novo)
- `scripts/combo-cadastro-e02-1.test.mjs` (novo)
- `scripts/diagnostico-e02-1-esquema.sql` (novo)
- `scripts/diagnostico-e02-1-dados.sql` (novo)
- `scripts/diagnostico-e02-1-resumo.sql` (novo)
- `src/routes/admin.tsx`
- `src/routes/producao.tsx`
- `src/components/admin/estoque/salgados-visual-v01.tsx`
- `src/components/admin/estoque/salgados-admin.tsx`
- `src/components/admin/estoque/salgados-categorias.tsx`
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/relatorio-checkpoint.md` (novo)

## Dependências e pendências reais

1. **Migration `0129` não aplicada** em homologação: tabelas/RPCs de vínculos
   operacionais e identidade por `sabor_chave` dependem de autorização
   específica. Não existe SQL compensatório aprovado e a migração não deve ser
   reaplicada para “consertar” histórico.
2. **Migration `0133` não aplicada**: divergência de ACL das RPCs de reserva
   depende de autorização específica.
3. A branch `estoque-operacional-vinculos` (`ffd6265`) contém contratos
   relacionados, mas não é ancestral de `c78c99c`. Integração/cherry-pick
   depende de autorização e conferência de conflitos.
4. Não foram criados vínculos, produtos comerciais, composições remotas nem
   reservas. Os combos de teste continuam apenas no formulário local.
5. O pedido #1022 e qualquer pedido antigo permanecem sem composição
   retroativa inventada.
6. A aprovação visual anterior cobre somente layout; **não** autoriza
   funcionalidade, migrations, banco, produção ou deployments.
7. Publicação em homologação e homologação integral continuam dependentes de
   aprovação manual do proprietário. Produção (`ruioyioynwwwiqbjznoa`) foi
   mantida intocada.

## Git

- Nenhum `push`, `deploy`, `migration`, escrita remota, force push, reset ou
  limpeza destrutiva foi executado.
- O checkpoint foi registrado em commit local na branch isolada. A branch
  oficial `resgate-visual-h01-h07-codex` e a tag/base congelada foram
  preservadas.

---

# E02.2 — modalidades A–E, vínculos manuais e estoque único (checkpoint local)

Data: 30/11/2026
Base deste checkpoint: `b3dcf65` (E02.1), sem publicação e sem push.

## Premissas preservadas

- Os 26 sabores canônicos e os 5 produtos existentes em homologação não foram
  alterados; nenhum produto, vínculo, lote, reserva ou composição foi gravado
  remotamente.
- Nenhuma inferência automática por nome foi acrescentada. As cinco sugestões
  nominais conferidas (`bolinho de calabresa`, `bolinho de milho com queijo`,
  `bolinho de queijo`, `coxinha` e `risolis`) exigem confirmação explícita.
- Contratos `0144`/`0145`, sessão de caixa, ledger, pagamentos múltiplos/
  parciais, troco e fontes canônicas de resumo/extrato permanecem intactos.
- Produção (`ruioyioynwwwiqbjznoa`) não foi acessada.

## Revisão de migrations

A revisão consolidada de `0129` e `0133` está registrada em
`docs/projeto-diretor/consolidacao-visual-funcional-v01/revisao-0129-0133.md`.
Ambas permanecem **não aplicadas**; não há SQL compensatório aprovado e não
houve reconciliação de histórico nesta etapa.

## Resultado funcional local

- Modalidade A: Monte seu Combo com mínimo 50, múltiplos de 50 sem teto
  artificial, escolha individual com `[ − ] [ quantidade ] [ + ]`, total e
  faltantes exibidos, bloqueio de incompletos e de mistura de categorias.
- Modalidade B: venda por sabor com mínimo 50, passo 50, digitação direta de
  múltiplos e vários sabores na mesma comanda sem cadastro duplicado.
- Modalidade C: congelados com mínimo 1, passo 1, digitação de qualquer inteiro
  válido e preço próprio configurável, sem fritura ou forno.
- Modalidade D: combos prontos só com composição cadastrada e confirmada; a
  quantidade física enviada ao checkout permanece múltipla de 50.
- Modalidade E: refrigerantes por unidade, estoque próprio e sem consumo de
  salgados.
- Estoque único por sabor: o consumo de todas as modalidades é somado antes da
  finalização; indisponibilidade conhecida bloqueia a venda.
- Falha fechada preservada: sem composição válida, nenhum item é contado como
  salgado físico; o pedido `#1022` não recebe composição retroativa.

## Seletor universal e comanda

O componente `src/components/pdv/seletor-quantidade.tsx` é usado nas cinco
modalidades e na edição da comanda: inteiros digitáveis com substituição por
teclado/toque, `[ − ] [ quantidade ] [ + ]` com passo por modalidade, sem
arredondamento silencioso e com saldo disponível. A edição preserva múltiplos
de 50, remove quantidade `0` e reescreve o rótulo do combo conforme a
quantidade física vendida.

## Interface local (sem banco e sem rede)

- Banco de ensaio: `src/isolated-e02-2/index.html` + `main.tsx` (PDV A–E) e
  `src/isolated-e02-2-vinculos/index.html` + `main.tsx` (visão Vínculos real do
  estoque, com dublês em memória).
- Capturas em
  `docs/projeto-diretor/consolidacao-visual-funcional-v01/capturas/`:
  `e02-2-modalidade-a-monte-combo.png`, `e02-2-modalidade-b-sabor-50.png`,
  `e02-2-modalidade-c-congelados.png`, `e02-2-modalidade-d-combo-pronto.png`,
  `e02-2-modalidade-e-refrigerantes.png`, `e02-2-modalidade-a-mobile.png`,
  `e02-2-modalidade-e-mobile.png` e `e02-2-vinculacao-manual.png`.
- Nenhuma captura usa o alias oficial, dados remotos ou modo demonstração.

## Testes e validações executados

| Verificação | Resultado |
| --- | --- |
| `npm run teste:pdv-modalidades-e02-2` | 21 verificações (15 regras + 6 de interface), incluindo `13, 12, 9, 8 e 8`, 49 bloqueado, mistura de categorias, 50/100/150/1000, congelados 1 e 17, comanda mista, estoque compartilhado, indisponibilidade, digitação, edição, produção e contratos `0144`/`0145` |
| `npm run teste:combo-cadastro-e02-1` | 11/11; composição e falha fechada preservadas |
| `npm run teste:producao` / `teste:central` / `teste:integracao` | aprovados; filas, avisos e reservas sem regressão |
| `npx tsc --noEmit -p tsconfig.json` | aprovado |
| ESLint nos arquivos novos/formatados | 0 erros (2 avisos `react-refresh/only-export-components`, não bloqueantes) |
| ESLint em `pdv.tsx` / `admin.tsx` | somente desvio de formatação Prettier já presente em `HEAD b3dcf65` (confirmado por verificação do conteúdo versionado); nenhum erro semântico novo |
| `npm run build:homolog` com `VITE_FF_PDV_CONTRATO_0144=off` | aprovado; bundle com 402 arquivos, 12 referências a homologação, 0 a produção, chave publishable íntegra e igual à oficial |
| `npm run verificar:flags` / `verificar:auth` / `teste:seguranca` | aprovados |
| `npm run verificar:publicacao` com env temporário `0144=off` | destino, flags, `/auth/v1/settings` HTTP 200 e bundle aprovados; 408 arquivos, 0 referências a produção |

A variável herdada do terminal apontava para produção e foi **descartada** pela
barreira; nenhum arquivo de ambiente versionado foi alterado. O env temporário
usado na verificação foi removido ao final.

## Implementado / testado / dependente de migration

| Classe | Conteúdo |
| --- | --- |
| Implementado e testado localmente | regras A–E, categorias compactas, seletor universal, vínculos manuais com `sabor_chave`, combos prontos com composição confirmada, comanda editável, estoque compartilhado, rótulos por quantidade física, capturas e banco de ensaio |
| Implementado e preservado | contratos `0144`/`0145`, pagamentos múltiplos/parciais, troco, ledger, sessão de caixa e fontes canônicas; nenhuma regra financeira alterada |
| Dependente de migration autorizada | persistência canônica dos vínculos (`0129`), identidade por `sabor_chave` em RPCs/views, reconciliação de ACL (`0133`) e transporte de componentes no contrato `0144`/`pdv-venda-atomica.ts` |

## Arquivos alterados nesta etapa

Novos: `src/lib/pdv-modalidades.ts`, `src/lib/vinculos-operacionais.ts`,
`src/components/pdv/seletor-quantidade.tsx`, `src/isolated-e02-2/index.html`,
`src/isolated-e02-2/main.tsx`, `src/isolated-e02-2-vinculos/index.html`,
`src/isolated-e02-2-vinculos/main.tsx`, `scripts/pdv-modalidades-e02-2.test.mjs`,
`scripts/capturas-e02-2.mjs`,
`docs/projeto-diretor/consolidacao-visual-funcional-v01/revisao-0129-0133.md`,
pasta `capturas/`.

Modificados: `src/routes/pdv.tsx`, `src/routes/admin.tsx`,
`src/components/admin/estoque/salgados-admin.tsx`,
`src/components/admin/estoque/salgados-visual-v01.tsx`, `package.json` e este
relatório.

## Git

- Base: `b3dcf65` (E02.1); branch isolada
  `consolidacao-visual-funcional-v01`; worktree
  `C:\workspace\neia-consolidacao-visual-funcional-v01`.
- Checkpoint local registrado na tag
  `checkpoint-e02-2-modalidades-vinculos-2026-11-30`.
- Nenhum `push`, `deploy`, `migration`, escrita remota, force push, reset ou
  limpeza destrutiva foi executado. A branch oficial
  `resgate-visual-h01-h07-codex` e `origin` permanecem em `c78c99c`.

## Pendências reais

1. `0129` e `0133` continuam **não aplicadas** em homologação; a persistência
   operacional dos vínculos depende de autorização e de reconciliação
   documentada de histórico, sem reaplicação.
2. `estoque-operacional-vinculos` contém as migrations, mas não é ancestral de
   `c78c99c`; integração depende de autorização.
3. A configuração remota autorizada da flag `0144` ainda precisa ser confirmada;
   a divergência local (`on`) não foi alterada.
4. Publicação em homologação e homologação integral dependem de conferência
   manual e aprovação do proprietário. Produção `ruioyioynwwwiqbjznoa` foi
   mantida intocada.

---

# E02.3 — Cadastro Comercial, Combos, Modalidades e PDV (checkpoint local)

Data: 30/11/2026
Base: `66b67861c0b95a13f8d4af868ceb72add6ddb657` (E02.2)
Branch/worktree preservadas: `consolidacao-visual-funcional-v01` /
`C:\workspace\neia-consolidacao-visual-funcional-v01`.

## Resultado implementado

- Matriz de quantidade corrigida no catálogo e na comanda: Monte seu Combo
  passo 1/digitação sim; Venda por sabor passo 50/digitação não; Congelados
  passo 1/digitação sim; Combos prontos e Refrigerantes passo 1/digitação não.
- Venda por sabor com cartões por categoria, preço por 50, foto individual
  quando existe, disponibilidade real e motivo explícito de bloqueio. Salgados
  preparados não podem mais ser vendidos avulsos pela aba Todos nem pelos
  atalhos genéricos.
- Monte seu Combo com os cinco grupos oficiais, escolha individual, combos
  inteiros, faltantes, progresso do próximo e preço configurado. O estado vazio
  é neutro, não há rótulo fracionado `1.02 combo(s)` e a troca de categoria
  permite preservar ou confirmar o descarte do rascunho.
- Comanda detalha modalidade, categoria, combos, físico, composição e preço.
  Montados têm **Editar composição** e **Remover**. Combos prontos são editados
  em número de combos, não em físico genérico. Edição revalida cadastro,
  categoria, vínculos, preço, quantidade e estoque agregado.
- Congelados usa os mesmos 26 sabores canônicos, filtros por categoria, estoque
  por sabor e preço próprio por unidade congelada. Não há cadastro/estoque
  duplicado nem fallback do preço preparado para congelado. O motor de produção
  deixou de classificar congelado como fritura e a tela indica
  separação/embalagem.
- Cadastro de Produtos mantém um único formulário por sabor e vínculo manual;
  participação e exceções de preço por modalidade são locais explícitas. Para
  salgados, o estoque físico fica somente no Estoque de Salgados; o estoque
  próprio de não salgados permanece. O painel lateral acompanha o item editado.
- Combos fixos têm componentes e quantidades físicas. Personalizados têm preço
  por 50, categoria, sabores permitidos e quantidade total, sem quantidades
  fixas por sabor e sem mistura de categorias. Rascunho/ativo/indisponível são
  diferenciados, há um único CTA principal e os botões TESTE saíram da UI.
- Aba Modalidades tem as cinco regras comerciais e preços separados para Monte
  seu Combo, Venda por sabor e Congelados. As referências R$ 42,50 / 45,00 /
  50,00 / 54,00 / 54,00 não são gravadas automaticamente e não sobrescrevem
  preços existentes. Exceções ficam no produto.
- Pagamentos preservam contratos e cálculos. Foram removidas apenas descrições
  redundantes; confirmação verde, saldo positivo vermelho e identificação de
  parcial foram mantidos/adicionados. O alerta operacional foi reposicionado no
  PDV sem desativar som ou reconhecimento.

## Persistência e integração

`src/lib/configuracao-comercial.ts` guarda participação, exceções e preços
padrão somente no `localStorage`, após ação explícita do operador. Não houve
`INSERT`, `UPDATE`, `DELETE`, RPC, migration ou alteração de flag remota. A
persistência canônica continua dependente de autorização de contrato/migration.

O caminho `0095` continua sendo o único autorizado para itens com componentes.
Esses itens continuam fora do contrato `0144` e nunca caem no caminho legado.
`pdv-venda-atomica.ts` e os contratos financeiros não foram alterados. O pedido
`#1022` permanece sem composição retroativa inventada.

## Validação executada

| Verificação | Resultado |
| --- | --- |
| `npm run teste:pdv-modalidades-e02-2` | **24/24** — 17 regras + 7 interface; matriz E02.3, 26 congelados, rascunho, edição, Todos, fritura e contratos |
| `npm run teste:cadastro-comercial-e02-3` | **9/9** — configuração local, formulários, modalidades, painel, pagamento e alertas |
| `npm run teste:combo-cadastro-e02-1` | 11/11 |
| `node scripts/fases.test.mjs` | 134/134 |
| `npm run teste:producao` / `teste:central` / `teste:integracao` | aprovados; reserva/consumo/cancelamento preservados |
| `npm run teste:pdv-0144-integracao` | 25 asserções |
| `npm run teste:pdv-estado-interface` | 11 cenários |
| `npm run teste:pdv-pagamento-posterior` | 38 asserções |
| `npm run teste:pdv-correcoes-p0` | 35 asserções; somente expectativa textual redundante atualizada |
| `npm run teste:consolidacao-visual` | 8/8; menu e layouts aprovados preservados |
| `npm run verificar:flags` / `verificar:auth` / `teste:seguranca` | 6 + 3 + 32 testes aprovados |
| `npm run typecheck` | aprovado |
| Build local `node-server` com `0144=off` | aprovado; 406 arquivos, 12 referências à homologação, **0 produção** |

ESLint sem Prettier não apresentou erros nos módulos novos. Os arquivos grandes
legados continuam com desvios preexistentes de `any`/formatação; não foram
formatados integralmente para evitar diff fora do escopo.

A chamada direta de `seguranca:destino` com o ambiente herdado foi bloqueada
antes de qualquer conexão porque a variável herdada apontava para produção. O
script local descartou esse ambiente e validou o arquivo temporário exclusivo de
homologação. Nenhuma conexão de escrita foi aberta.

## Servidor e conferência manual

Servidor local: **http://127.0.0.1:8172/**
Bundle verificado nas rotas: `assets/index-BZzHemtr.js`
`/api/versao` e `/pdv`: HTTP 200; `VITE_DEMO_PREVIEW=0`, `0144=off`.

A cópia de perfil usada nas capturas E02.2 teve a sessão expirada e foi
redirecionada para `/auth`. Nenhuma credencial foi solicitada, inserida ou
contornada; portanto as novas capturas autenticadas não foram produzidas e a
homologação manual **não está declarada concluída**. As oito capturas anteriores
foram preservadas, mas não são evidência das mudanças desta etapa.

Roteiro obrigatório após login do proprietário no endereço local:

1. `/admin#produtos`: formulário único, painel lateral e estoque por sabor.
2. Aba **Combos**: formulários fixo e personalizado, status e ausência de TESTE.
3. Aba **Modalidades**: cinco regras e três preços independentes por categoria.
4. `/admin#estoque-salgados` → **Vínculos**: confirmação manual preservada.
5. `/pdv`: Todos sem salgado avulso; Venda por sabor somente −/+ de 50.
6. Monte seu Combo: totalizador, preço, rascunho e edição da composição.
7. Congelados: 26 cartões, filtros, preço próprio e bloqueios reais.
8. Combos prontos e Refrigerantes: somente −/+ na tela e na comanda.
9. Comanda: composição, físico, preço, Editar composição e Remover.
10. Pagamento: múltiplos/parciais, verde/vermelho e alerta fora do botão.

`scripts/capturas-e02-3.mjs` ficou preparado para repetir as rotas reais com a
sessão local do proprietário, sem salvar produtos nem registrar pedidos.

## Arquivos desta etapa

Novos: `src/lib/configuracao-comercial.ts`,
`src/components/admin/modalidades-comerciais-admin.tsx`,
`scripts/cadastro-comercial-e02-3.test.mjs` e `scripts/capturas-e02-3.mjs`.

Modificados: `src/routes/pdv.tsx`, `src/routes/admin.tsx`,
`src/routes/__root.tsx`, `src/routes/producao.tsx`,
`src/components/admin/cadastro-combos-admin.tsx`,
`src/components/alertas-operacionais.tsx`,
`src/components/pdv/seletor-quantidade.tsx`,
`src/lib/pdv-modalidades.ts`, `src/lib/combo-cadastro.ts`,
`src/lib/motor-producao.ts`, `src/isolated-e02-2/main.tsx`,
`scripts/pdv-modalidades-e02-2.test.mjs`, `scripts/pdv-correcoes-p0.test.mjs`,
`package.json`, este relatório e a matriz geral.

## Pendências reais

1. Conferência manual autenticada das telas finais e aprovação do proprietário.
2. `0129` e `0133` continuam não aplicadas; não houve reconciliação nem SQL
   compensatório. `estoque-operacional-vinculos` não foi integrada.
3. Persistência canônica de vínculos, componentes e configuração comercial;
   transporte de componentes pelo contrato `0144`/`pdv-venda-atomica.ts`.
4. Preços remotos de R$ 0,85 não foram alterados. Configurações novas são locais
   até autorização explícita de migration/contrato.
5. Push, deploy, publicação e produção permanecem proibidos. Nenhuma alteração
   foi feita no pedido `#1022` ou em Production.

Checkpoint previsto: `checkpoint-e02-3-cadastro-comercial-pdv-2026-11-30`.

---

# E02.5 — Regras do PDV aprovado, porções de 50, Estoque de Salgados e cardápio digital (checkpoint local)

Data: 01/12/2026

Base: `1999c4151acba6f8a248ca6fb8d4296573455925` (E02.3)

Branch/worktree preservadas: `consolidacao-visual-funcional-v01` /
`C:\workspace\neia-consolidacao-visual-funcional-v01`.

Publicação: **não executada**; sem push, deploy, migration remota ou produção.

## Resultado implementado

### Regras do PDV aprovado (E02.4 preservado)

- Layout do PDV **não reconstruído**; a aprovação visual de 01/12/2026 foi
  preservada. Rolagem independente do cardápio mantida, com busca, categorias,
  comanda, total e `Registrar pedido` sempre acessíveis.
- Bloqueio antecipado por consumo agregado: mensagens de saldo **atual**,
  **solicitado** e **restante** em todas as modalidades; sabores sem vínculo
  permanecem bloqueados; totalizador do Monte seu Combo acessível e em verde
  quando a composição completa.
- Totalizador do Monte seu Combo acessível e em verde quando completo.

### Regra de porções (1 comercial = 50 físicos)

- 1 comercial = 50 físicos do mesmo sabor (20 = 1.000); seletor
  `[ − ] [ 1 ] [ + ]` com centro não digitável nas modalidades de porção;
  física exibida de forma discreta; comanda agrupada (`2 × 50 un.`), nunca 20
  linhas; reservas e movimentações de 1.000 unidades; conversão aplicada em
  estoque, cozinha, conferência, impressão e relatórios.
- Matriz de seletores: Monte 1/digitação sim; Venda por sabor 1 porção (passo
  50)/não; Congelados 1/unidade/sim; Combos prontos 1 combo/não;
  Refrigerantes 1/unidade/não.
- Comanda compacta: nome, quantidade comercial, física quando necessária,
  total, sabores e ações editar/remover; `2 × 50 un.`; sem título
  `Composição física`; `Editar composição` no painel central, revalidando sem
  duplicar; sabores visíveis ao adicionar.

### Admin reorganizado

- Abas `Produtos`, `Montar Combo`, `Combos Prontos`, `Promoções`,
  `Sabores e Categorias`, `Modalidades` e `Embalagens`, cada uma com um único
  CTA; formulário compacto com foto do computador; dados técnicos/fiscais em
  área secundária; promoções fora do formulário; estoque comercial próprio
  somente para não salgados.
- Módulo novo `src/components/admin/promocoes-comerciais-admin.tsx`.

### Estoque de Salgados com visões por período

- 4 indicadores + pendências expansíveis; tabela sabor/físico/reservado/
  disponível/detalhes; visões **diária, semanal, mensal e por data** com margem
  de 100 (`src/lib/estoque-periodo.ts`); a visão diária **não** libera reservas
  futuras; distingução entre sabor **não cadastrado** e **zerado**.
- Estoque único canônico por lote/reserva (`src/lib/estoque-canonico-sabores.ts`)
  com campo `comercialDisponivel`; reserva/baixa única, FEFO, perdas,
  inventário, auditoria e pedidos comprometentes preservados.

### Persistência preparada (não aplicada)

- Migration `drizzle/migrations/0146_e02_5_catalogo_comercial.sql` preparada e
  **não aplicada**; depende da `0129`; plano de aplicação e reversão em
  `docs/projeto-diretor/consolidacao-visual-funcional-v01/plano-migrations-e02-5.md`.
- Nenhuma migration, push, deploy, escrita remota ou alteração em produção.

### Complemento 1 — 25 combos prontos

- 5 por categoria, 50 físicos cada, preços de referência (42,50/45,00/50,00/
  54,00/54,00), sem mistura de categorias, componentes por `sabor_chave`, sem
  estoque próprio, **inativos até aprovação** (`disponivel=false`) e relação
  completa exportada em `cadastro-preparado-e02-5.md`/`.json` pelo script
  `scripts/exportar-cadastro-e02-5.mjs`.
- Fonte local versionada: `src/lib/catalogo-comercial-preparado.ts` (26 sabores
  oficiais, 3 refrigerantes — Coca 2L R$ 18, Fanta 2L R$ 15, Vedete 2L R$ 12 —
  e 25 combos). Os 5 produtos existentes foram preservados; vínculo apenas por
  `sabor_chave` com confirmação; sem fictícios remotos.

### Complemento 2 — cardápio digital integrado

- Mesma fonte canônica de produtos/sabores/categorias/preços/fotos/descrições/
  promoções/composições compartilhada entre Admin, PDV e cardápio via
  `src/lib/configuracao-comercial.ts` e `src/lib/use-catalogo-comercial-local.ts`
  (evento `EVENTO_CATALOGO_LOCAL`), com atualização automática dos canais.
- 26 sabores, 25 combos, 5 categorias Monte, congelados e refrigerantes;
  disponibilidade por canal (PDV/cardápio); estoque físico e reservas
  compartilhados; bloqueio de vendas acima do estoque; itens inválidos
  ocultos/identificados; layout público preservado; sem exposição de custos,
  margens ou dados internos.
- Componentes novos `src/components/combos-prontos-cardapio.tsx` e alterações em
  `src/routes/index.tsx`, `src/routes/combo.tsx` e
  `src/components/product-card.tsx`.

### Ativação de combos (revisão de segurança)

- O Admin **não** pode ativar combo na primeira vez (apenas desativar ou editar
  rascunho); a ativação inicial ocorre no PDV, que valida vínculos, preço,
  status e estoque canônico.

## Testes e validações executados

- `teste:e02-5` **18/18** (`scripts/e02-5.test.mjs`), incluindo os 7 testes
  obrigatórios de canais/permissões do cardápio digital.
- `teste:pdv-modalidades-e02-2` **24/24** (17 regras + 7 interface).
- `teste:combo-cadastro-e02-1` **11/11**; `teste:cadastro-comercial-e02-3`
  **9/9**.
- Regressões financeiras: `pdv-venda-atomica` 30, `pdv-0144-integracao` 25,
  `pdv-pagamento-posterior` 38, `pdv-correcoes-p0` 35 e `criacao-wrapper`
  completo — todas aprovadas.
- `npm run typecheck` limpo.
- **Lint (`eslint`)**: a execução global `eslint .` estourou 900 s sem concluir
  (débito legado amplo). No escopo dos 22 arquivos alterados/novos da E02.5,
  2.042 apontamentos, majoritariamente `prettier/prettier`. Comparações com a
  base `1999c41` mostraram que os arquivos legados **já reprovavam** no HEAD e
  até arquivos não tocados (`src/lib/catalog.ts`, `src/routes/producao.tsx`)
  reprovam — o repositório não mantém lint limpo. Ações desta etapa, conforme a
  regra de não formatar legados:
  - 3 erros novos `@typescript-eslint/no-explicit-any` em `src/routes/pdv.tsx`
    **corrigidos** (casts `as any` redundantes removidos);
  - os 6 arquivos novos + `src/routes/combo.tsx` (limpo no HEAD) passaram por
    `prettier --write` e hoje reprovam **zero** (`eslint` exit 0);
  - erros `prettier` em linhas novas dentro de arquivos legados
    (`pdv.tsx`, `admin.tsx`, estoque) **permanecem registrados como débito
    pré-existente**: formatá-los exigiria reescrever milhares de linhas
    aprovadas, o que é proibido nesta etapa.
- 3 avisos `react-refresh/only-export-components` (pré-existentes em arquivos
  de componente com exports auxiliares).
- Exportação local do catálogo (26 sabores, 3 refrigerantes, 25 combos).
- Build de homologação (`build:homolog`): 406 arquivos, 12 referências de
  homologação, **0 de produção**, chave publishable íntegra.
- Build local do preview (`homologacao-visual-local.mjs build`, preset
  `node-server`): 407 arquivos, 0 de produção; servidor
  `http://127.0.0.1:8172/` reiniciado — `/api/versao`, `/pdv`, `/admin` e `/`
  responderam **200** com o bundle final `index-Cmkc0Q-E.js`
  (anterior `index-BZzHemtr.js`).

## Arquivos desta etapa

Novos: `drizzle/migrations/0146_e02_5_catalogo_comercial.sql`,
`src/lib/catalogo-comercial-preparado.ts`, `src/lib/estoque-canonico-sabores.ts`,
`src/lib/estoque-periodo.ts`, `src/lib/use-catalogo-comercial-local.ts`,
`src/components/admin/promocoes-comerciais-admin.tsx`,
`src/components/combos-prontos-cardapio.tsx`, `scripts/e02-5.test.mjs`,
`scripts/exportar-cadastro-e02-5.mjs`, `cadastro-preparado-e02-5.md`/`.json` e
`plano-migrations-e02-5.md`.

Modificados: `src/routes/pdv.tsx`, `src/routes/admin.tsx`,
`src/routes/index.tsx`, `src/routes/combo.tsx`,
`src/components/admin/cadastro-combos-admin.tsx`,
`src/components/admin/estoque/salgados-admin.tsx`,
`src/components/admin/estoque/salgados-categorias.tsx`,
`src/components/admin/estoque/salgados-visual-v01.tsx`,
`src/components/admin/visual-v01.css`, `src/components/product-card.tsx`,
`src/lib/combo-cadastro.ts`, `src/lib/configuracao-comercial.ts`,
`src/lib/criacao-atomica.ts`, `src/lib/pdv-modalidades.ts`,
`src/lib/pdv-venda-atomica.ts`, `src/lib/vinculos-operacionais.ts`,
`src/isolated-e02-2/main.tsx`, `scripts/combo-cadastro-e02-1.test.mjs`,
`scripts/pdv-modalidades-e02-2.test.mjs`, `package.json`, este relatório e a
matriz geral.

## Pendências reais

1. Conferência manual autenticada das telas finais e aprovação do proprietário
   dos 25 combos; capturas não substituem aprovação manual.
2. `0146` preparada e **não aplicada**; aplicação depende antes da `0129`, de
   autorização expressa e da barreira `scripts/ambiente-seguro.mjs` com
   `--project-ref lflzlcqinarrcgncafol`. Plano completo em
   `plano-migrations-e02-5.md`.
3. `0129`/`0133` continuam não aplicadas; branch `estoque-operacional-vinculos`
   (`ffd6265`) não ancestral de `1999c41`; integração depende de autorização.
4. Componentes permanecem bloqueados no `0144`
   (`DEPENDENCIAS_PDV_COMPONENTES_DESATIVADAS` falsa por padrão); liberação
   exige migration nova posterior à `0145` + attestation + ponte de reserva/
   cobertura por `sabor_chave`.
5. Preços remotos R$ 0,85 intocados; sem importação automática de
   `localStorage`; 25 combos inativos até aprovação.
6. Push, deploy, publicação e produção permanecem proibidos sem autorização
   expressa.

Checkpoint previsto: `checkpoint-e02-5-pdv-estoque-cardapio-2026-12-01`.

---

# E02.7 — integração definitiva comercial e operacional (checkpoint local)

Data: 01/12/2026

Base: `d68702b` / tag `checkpoint-e02-5-pdv-estoque-cardapio-2026-12-01`.

Commits locais: `f7ea044` (admin/paleta/referências), `184c7e7` (cardápio
digital), `ce1efd8` (suíte E02.7 e CSS da paleta), `44817d2` (referência
oficial por porção de 50 na vitrine).

Relatório completo, catálogo, preços, ordem de migrations, backup/reversão e
plano de aplicação em homologação: `relatorio-e02-7.md`.

Nenhum push, deploy, migration remota, escrita remota ou alteração em
produção foi executado. A integração permanece pendente de migrations não
aplicadas (`0129` → `0133` → `0146`) e de autorização expressa.
