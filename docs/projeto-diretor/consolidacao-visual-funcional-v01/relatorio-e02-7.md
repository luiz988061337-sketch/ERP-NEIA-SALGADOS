# E02.7 — Integração definitiva comercial e operacional (checkpoint local)

Data: 01/12/2026

Worktree: `C:\workspace\neia-consolidacao-visual-funcional-v01`

Branch local: `consolidacao-visual-funcional-v01`

Base: `d68702b` + tag `checkpoint-e02-5-pdv-estoque-cardapio-2026-12-01`

Destino remoto: **nenhuma escrita remota executada** neste checkpoint.

Publicação/deploy/migrations remotas: **não executados**.

## Resultado resumido

A E02.7 fechou a integração funcional entre Cadastro, Estoque, PDV e Cardápio
Digital sem reconstruir painéis aprovados:

- O cardápio digital passou a usar o preço oficial **por porção de 50** em vez
  do preço unitário legado (R$ 0,85), inclusive quando não há vínculo local no
  navegador do visitante.
- A venda avulsa de salgado preparado passou a falhar fechado no checkout,
  bloqueando também itens legados sem composição.
- O cadastro de produtos ganhou janela compacta com as 7 abas, canais reais de
  venda (PDV/cardápio) e modalidades derivadas da configuração comercial.
- A paleta aprovada da E02.7 foi aplicada de forma escopada (`.e02-7-paleta`)
  apenas nas raízes do Cadastro e do Estoque de Salgados.
- A suíte direcionada `e02-7` cobre 15 verificações locais, sem rede.

## Commits deste ciclo

| Commit | Conteúdo |
| --- | --- |
| `f7ea044` | Ajustes admin pontuais, paleta visual aprovada e referências E02.7 |
| `184c7e7` | Cardápio digital: preços por unidade, disponibilidade e venda avulsa bloqueada |
| `ce1efd8` | Suíte de testes direcionados e correção do CSS da paleta |
| `44817d2` | Vitrine usa referência oficial por porção de 50 por categoria de sabor |

Tag de checkpoint prevista: `checkpoint-e02-7-integracao-comercial-2026-12-01`.

## Correção do cardápio digital

| Bug relatado | Correção |
| --- | --- |
| Só 5 produtos na vitrine | A vitrine continua lendo o catálogo real; o preço de venda por sabor passou a ser resolvido pela categoria oficial do cadastro, sem depender de vínculo local do visitante |
| 4 salgados a R$ 0,85 | O cardápio exibe `${brl(preco50)} / 50 un.` a partir da referência oficial por categoria; R$ 0,85 deixa de ser preço de venda |
| Monte seu Combo com R$ 1,60/2,30 | `COMBO_CATEGORIAS_FALLBACK` foi reescrito com as descrições oficiais e preço por porção dividido por 50; nenhuma constante antiga permanece |
| “R$ 42,50/un” em Mini Fritos | Preço unitário = porção ÷ 50; o total do combo é preço unitário × 50 = R$ 42,50 |
| Nenhum sabor disponível | A montagem resolve categoria por slug do cadastro e aceita saldo não controlado; estoque canônico, quando existe, continua bloqueando |
| Descrições “quibe assado”/“pastel de frango” | Descrições substituídas pelos nomes oficiais do catálogo de sabores |

Garantias preservadas:

- Carrinho antigo é normalizado (`restaurarCarrinho`) e revalidado no checkout.
- Itens sem `produtoId` e sem composição são recusados com mensagem clara.
- Preço continua sendo revalidado no servidor no checkout.
- O pedido #1022 não foi alterado.

## Cadastro de Produtos e Combos

- Formulário em janela compacta (`Dialog`), com informações técnicas recolhidas.
- Aba Produtos diferencia **ativo** de **efetivamente disponível** por canal:
  `PDV sim/não · Cardápio sim/não` e aviso de indisponibilidade nos dois canais.
- Modalidade exibida deriva das modalidades reais configuradas
  (Monte seu Combo, Venda por sabor (50), Congelado), com fallback legado.
- Montar Combo usa as 5 categorias oficiais com preço por 50 e estado de
  configuração; Combos Prontos têm filtro por categoria e composição
  consultável; Promoções distinguem “Ativa”, “Configurada — fora do período”,
  “Sem preço promocional”, “Promoção inativa” e “Produto indisponível”.

## Estoque de Salgados

- 4 indicadores distribuídos na largura (`auto-fit`, mínimo 215 px).
- Botão “Detalhes” alinhado e altura mínima consistente.
- “Não cadastrado” (azul) separado de “zerado” (0 real).
- Aba “Por período” com 4 totalizadores (saldo do período, reservas do período,
  disponível real, precisa fabricar) e filtro “Só quem precisa fabricar”.
- Saldo do período continua explicitamente diferente de disponibilidade real.

## Catálogo e preços de referência

Estrutura preparada (sem escrita remota):

| Item | Quantidade | Observação |
| --- | --- | --- |
| Sabores canônicos | 26 | `saboresEstoque`; nenhum duplicado criado |
| Combos prontos | 25 | 5 por categoria, composição sujeita a aprovação |
| Refrigerantes | 3 | Coca-Cola 2L R$ 18,00 · Fanta Laranja 2L R$ 15,00 · Vedete 2L R$ 12,00 |
| Produtos existentes | 5 | Preservados; preços remotos R$ 0,85 intocados |

Preços de referência por porção de 50 (exibição, sem sobrescrever banco):

| Categoria | Porção de 50 |
| --- | --- |
| Fritos | R$ 42,50 |
| Mini Pastéis | R$ 45,00 |
| Assados | R$ 50,00 |
| Mini Empadas | R$ 54,00 |
| Mini Pizzas | R$ 54,00 |

Fonte única: `PRECOS_REFERENCIA_POR_CATEGORIA_SABOR` (`src/lib/pdv-modalidades.ts`).

## Vínculos operacionais

- Identidade sempre por `sabor_chave`; nenhum vínculo automático.
- 5 sugestões nominais conferidas permanecem em
  `SUGESTOES_CONFIRMADAS` (`src/lib/vinculos-operacionais.ts`):
  `bolinho de calabresa`, `bolinho de milho com queijo`, `bolinho de queijo`,
  `coxinha`, `risolis`.
- A confirmação explícita do proprietário continua pendente.
- Combos de teste anteriores identificados separadamente (`COMBOS_TESTE` em
  `src/lib/combo-cadastro.ts`): `combo-teste-fritos` e `combo-teste-variados`.

## Migrations e persistência

Ordem obrigatória (nenhuma aplicada neste checkpoint):

1. `0129` — vínculos operacionais/identidade por `sabor_chave`.
2. `0133` — ACL das RPCs de reserva.
3. `0146` — catálogo comercial preparado (`comercial_produto_config`), que
   declara dependência de `0129` e nasce com `disponivel = false`.
4. RPCs de escrita + componentes (bloqueadas pelo `0144`/`0143`).

Plano detalhado, backup e reversão: `plano-migrations-e02-5.md`.

## Testes executados (local, sem rede)

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | passou |
| `npm run teste:e02-7` | 15/15 verificações |
| `npm run teste:e02-5` | 18/18 verificações |
| `npm run teste:pdv-modalidades-e02-2` | 24 verificações |
| `npm run teste:combo-cadastro-e02-1` | 11 verificações |
| `npm run teste:cadastro-comercial-e02-3` | 9 verificações |
| `npm run build` | passou (0 referências de produção) |
| Servidor local `127.0.0.1:8172` | `/` e `/api/versao` responderam 200 |

## Rotas reais para conferência

Base local: **http://127.0.0.1:8172/**

- `/` — cardápio digital (preços por 50, combos, montagem).
- `/admin` — Cadastro de Produtos e Combos (7 abas).
- `/admin` → Estoque de Salgados (10 abas, incluindo Por período).
- `/pdv` — PDV preservado.
- `/checkout` — revalidação de carrinho e bloqueio de venda avulsa.

## Plano objetivo de aplicação em homologação (para autorização)

1. Conferir árvore limpa e checkpoint/tag locais.
2. Validar destino com `npm run seguranca:destino -- --project-ref lflzlcqinarrcgncafol`.
3. Backup lógico das tabelas afetadas (`categorias`, `produtos`,
   `sabores_estoque`, `reservas_estoque`, `pedido_itens`,
   `pedido_item_componentes`).
4. Aplicar `0129` → `0133` → `0146`, com reconciliação de histórico
   documentada (SQL direto exige registro; nunca reaplicar para “consertar”).
5. Conferir catálogo/preços e confirmar os 5 vínculos com o proprietário.
6. Liberar RPCs de escrita/componentes somente após migration posterior à
   `0145` + attestation + ponte `produto_id`↔`sabor_chave`.
7. Rodar as suítes e conferência manual; só então avaliar publicação.

Reversão: restaurar backup lógico e reverter objetos criados pela `0146`;
`0129`/`0133` revertidas somente com plano específico e autorização.

## Bloqueios e pendências reais

- `0129`, `0133` e `0146` **não aplicadas**; componentes seguem bloqueados.
- Confirmação explícita dos 5 vínculos pendente.
- Capturas autenticadas e aprovação manual dos 25 combos pendentes.
- Push, deploy, migrations remotas e produção proibidos sem autorização.
- A integração **não é declarada concluída** enquanto depender de migrations
  não aplicadas.

## E02.7.1 — aplicação efetiva das referências visuais (checkpoint local)

Branch `consolidacao-visual-funcional-v01`. Commits locais `c499874` (sistema
visual + Cadastro) e `c686a06` (Estoque). Nada foi enviado ao remoto.

### Sistema visual compartilhado

Criado `src/components/admin/e02-7-layout.tsx` + `e02-7-layout.css`, escopado por
`.e02-7-paleta`, com: cabeçalho com ícone/título/subtítulo/CTA; barra de abas em
pílulas; indicadores com ícone, número grande, ícone fantasma e tom por papel;
painéis com cabeçalho; barra de filtros; tabela com seleção e rodapé de
paginação; painel de detalhe (hero, seções, lista de informações); selos,
avisos, mini indicadores, categorias, trilha, donut e estado vazio de gráfico.

### Matriz das 17 abas

| # | Módulo | Aba | Layout aplicado | Situação |
|---|---|---|---|---|
| 1 | Cadastro | Produtos | KPIs, filtros, tabela paginada, painel de detalhe, Dialog em seções | Implementado |
| 2 | Cadastro | Montar Combo | KPIs, cards das 5 categorias, tabela de modelos, resumo lateral | Implementado |
| 3 | Cadastro | Combos Prontos | KPIs, filtros (categoria/status/PDV/cardápio), tabela larga com switches, paginação | Implementado |
| 4 | Cadastro | Promoções | KPIs, busca, filtro de situação, tabela paginada, edição lateral | Implementado |
| 5 | Cadastro | Sabores e Categorias | KPIs, busca, filtro, tabela paginada, sugestões e categorias laterais | Implementado |
| 6 | Cadastro | Modalidades | KPIs, cards das 5 regras, referências por 50, formulário em seções | Implementado |
| 7 | Cadastro | Embalagens | Cabeçalho, KPIs, busca, tabela e status no padrão aprovado (Insumos preservado) | Implementado |
| 8 | Estoque | Visão geral | 4 KPIs, pendências expansíveis, filtros, acordeões por categoria e tabela | Implementado |
| 9 | Estoque | Por período | KPIs, filtros, aviso de saldo, tabela + compromissos laterais | Implementado |
| 10 | Estoque | Lotes | KPIs (inclui vencidos), tabela FEFO + detalhe do lote | Implementado |
| 11 | Estoque | Reservas | KPIs, tabela + detalhe da reserva | Implementado |
| 12 | Estoque | Movimentações | KPIs, filtros, tabela + detalhe do evento | Implementado |
| 13 | Estoque | Perdas | Mesmo padrão de Movimentações, com total de perdas | Implementado |
| 14 | Estoque | Inventário | Mesmo padrão de Movimentações | Implementado |
| 15 | Estoque | Histórico | Mesmo padrão de Movimentações | Implementado |
| 16 | Estoque | Reposição | KPIs, tabela + detalhe do sabor | Implementado |
| 17 | Estoque | Vínculos | KPIs, aviso de vínculo manual, tabela + confirmação lateral | Implementado |

As 6 abas do Estoque sem imagem individual (Movimentações, Perdas, Inventário,
Histórico, Reposição, Vínculos) reutilizam o padrão dos componentes aprovados.

### Preservação funcional

- Nenhuma regra de negócio, preço, permissão ou migration foi alterada.
- E02.7 mantida: catálogo preparado, preços por 50, disponibilidade por canal,
  estoque único de salgados e ativação inicial de combos pelo PDV.
- PDV, cardápio, menu lateral, financeiro e produção não foram tocados.
- Dados das imagens de referência (números, clientes, valores fictícios) não
  foram reproduzidos.

### Verificação executada

| Verificação | Resultado |
|---|---|
| `npx tsc --noEmit` | limpo |
| `npm run teste:e02-7` | 15/15 |
| `npm run teste:e02-5` | 18/18 |
| `npm run teste:pdv-modalidades-e02-2` | 24/24 |
| `npm run teste:combo-cadastro-e02-1` | 11/11 |
| `npm run teste:cadastro-comercial-e02-3` | 9/9 |
| `build:homolog` | 408 arquivos, 0 referências de produção |
| Preview local `127.0.0.1:8172/admin` | HTTP 200 |

### Pendências reais da E02.7.1

- Capturas autenticadas das 17 abas: dependem de sessão real do proprietário;
  o ambiente local não possui credenciais e o modo demonstração é proibido.
  Preparado `scripts/capturas-e02-7-1.mjs`, que usa apenas o servidor local
  `127.0.0.1:8172` e o perfil já autenticado. Para desbloquear: subir o preview
  local e executar `NEIA_LOGIN_MANUAL=1 node scripts/capturas-e02-7-1.mjs`,
  fazendo o login na janela aberta; as imagens vão para
  `docs/projeto-diretor/consolidacao-visual-funcional-v01/capturas-e02-7-1/`.
- Aprovação visual é do proprietário, aba por aba; nenhuma aba é considerada
  aprovada apenas por compilar ou passar nos testes.
- `0129`, `0133` e `0146` continuam não aplicadas; sem escrita remota.
- Push, deploy, migrations remotas e produção proibidos sem autorização.

