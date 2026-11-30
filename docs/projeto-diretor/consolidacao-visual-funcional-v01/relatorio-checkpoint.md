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
