# E02.7.3 — correções críticas de consistência (checkpoint local)

Data: 02/12/2026

Worktree: `C:\workspace\neia-consolidacao-visual-funcional-v01`

Branch local: `consolidacao-visual-funcional-v01`

Base: `3217ef7` (E02.7.2 — capturas reais das 17 abas)

Destino remoto: **nenhuma escrita, migration, deploy ou push executado**.

Ambiente de referência: homologação `lflzlcqinarrcgncafol`, `VITE_DEMO_PREVIEW=0`.
Produção `ruioyioynwwwiqbjznoa` não foi tocada.

## Objetivo

Corrigir as inconsistências críticas apontadas após a conferência da E02.7.2
(vínculos, disponibilidade comercial, estoque desconhecido × zerado, preços e
promoções por modalidade) e compactar o painel "Conferência do catálogo",
preservando os layouts conferidos. O formulário de cadastro de produtos foi
conferido e mantido como está: **não foi reconstruído**.

## Causas-raiz e correções

| # | Causa-raiz encontrada | Correção |
| --- | --- | --- |
| 1 | O estoque considerava "persistido" qualquer linha de `sabores_estoque`, mesmo sem `produto_id` efetivo | `saboresEstoque` só entra como persistido quando `chave` + `produto_id` válidos; `persistidos` do Estoque de Salgados passa a usar o mesmo mapa (`salgados-admin.tsx`) |
| 2 | Não havia uma fonte única de classificação de vínculo | `situacaoVinculo()` em `src/lib/vinculos-operacionais.ts` → `"persistido" \| "local" \| "pendente"`; `admin.tsx` classifica `saboresVinculosPersistidosMap` × `vinculosLocais` e repassa `situacaoSabores` ao catálogo |
| 3 | KPI "Disponíveis" usava só flag + canal, ignorando preço, vínculo e estoque | `disponivelVendaEfetivo` = ativo × canal × preço comercial válido × vínculo efetivo (salgados) × estoque (demais); alimenta KPIs, detalhe e o filtro "ativo/indisponível" |
| 4 | O "somar" do painel Por período convertia `null` em `0` | Só soma valores conhecidos; sem nenhum conhecido o total fica `null` e é exibido como `—` (Saldo do período, Disponível real, Reservas futuras, Precisa fabricar) |
| 5 | Promoções validavam contra `preco` bruto (legado) | Cheio = preço comercial da modalidade **sem** o promocional (`precoCheioComercial`); sem preço comercial válido a promoção é inválida e o salvamento é bloqueado |
| 6 | Exibição da aba Promoções usava `brl(produto.preco)` (R$ 0,85 no salgado) | Coluna "Preço cheio", coluna "Promocional" e painel de edição usam `precoCheioExibicao()`/`precoPromocionalTexto()` com unidade (`/ 50 un.` no salgado, sem sufixo nos demais); desconto calculado sobre o cheio comercial; sem preço → `—` |

Regra mantida: **nenhum fallback de preço ou estoque legado libera venda,
promoção ou total.** Reservas futuras continuam protegidas (cálculo de período
inalterado; somente a exibição do total mudou).

## Compactação do painel "Conferência do catálogo"

- `PainelE02` recebe `className="e02-7-painel-compacto"`: cabeçalho de uma
  linha (15 px), sem parágrafo de descrição, corpo com menos respiro.
- O aviso "Cada situação é contada separadamente; não são a mesma pendência."
  foi movido para a área de ações do cabeçalho (`e02-7-nota-conferencia`),
  preservando a informação em uma linha.
- Minis com padding/fonte reduzidos (`.e02-7-painel-compacto .e02-7-mini`).
- `data-testid="produtos-pendencias"` e os 5 miniindicadores preservados;
  nenhum outro painel ou aba foi alterado (CSS escopado, sem regra global).

## Testes executados

| Suíte | Resultado |
| --- | --- |
| `npm run typecheck` | limpo |
| `npm run teste:e02-7-3` (nova) | 10/10 |
| `npm run teste:e02-7` | 15/15 |
| `npm run teste:e02-7-2` | 10/10 |
| `npm run teste:e02-5` | 18/18 |
| `npm run teste:pdv-modalidades-e02-2` | 24/24 |
| `npm run teste:combo-cadastro-e02-1` | 11/11 |
| `npm run teste:cadastro-comercial-e02-3` | 9/9 |
| `npm run teste:insumos` | todas as regras K passando |
| `npm run build:homolog` | 409 arquivos, 0 referências de produção, 1 chave publishable íntegra (`1f2315807669`) |

A primeira tentativa de build foi **bloqueada pela barreira P0**
(`proteger-build.mjs`) por herdar configuração de produção do terminal; o
build só rodou após carregar o ambiente local de homologação
(`neia-e02-2-local.env`, `NEIA_AMBIENTE=homologacao`, `VITE_DEMO_PREVIEW=0`).
Nenhuma barreira foi contornada.

Somente testes direcionados foram executados; nenhuma auditoria concluída foi
repetida. `npm run lint` segue com os problemas pré-existentes do repositório
(≈22 mil, fora do escopo) — nenhum lint novo foi introduzido nos trechos
alterados além do estilo local já usado no arquivo.

Servidor local confirmado em `http://127.0.0.1:8172` (HTTP 200); os módulos
alterados compilam no Vite sem erro (200 nas duas rotas testadas).

## Arquivos alterados

- `src/lib/vinculos-operacionais.ts` (fonte única de classificação)
- `src/routes/admin.tsx` (mapa persistido, `situacaoSabores`, `disponivelVendaEfetivo`, KPIs/filtro, `precoCheioComercial`, promoções, painel compacto)
- `src/components/admin/estoque/salgados-admin.tsx` (`vinculosPersistidos`, prop `persistidos`)
- `src/components/admin/estoque/salgados-visual-v01.tsx` (totais só conhecidos, fallback `—`)
- `src/components/admin/promocoes-comerciais-admin.tsx` (cheio comercial, exibição por modalidade, validação)
- `src/components/admin/e02-7-layout.css` (classes do painel compacto)
- `scripts/e02-7-2.test.mjs` (texto do toast atualizado)
- `scripts/e02-7-3.test.mjs` (nova suíte, 10 verificações)
- `package.json` (script `teste:e02-7-3`)
- `docs/projeto-diretor/consolidacao-visual-funcional-v01/requisito-e02-8-fabricacao-multipla.md` (novo)

## Requisito registrado (não implementado)

**E02.8 — lançamento múltiplo de fabricação dos 26 sabores**: quantidades
individuais por sabor, lotes separados e confirmação única. Registrado em
`requisito-e02-8-fabricacao-multipla.md` a pedido do proprietário; **nada foi
implementado nesta entrega**.

## Pendências reais

- Migrations 0129/0133/0146 continuam não aplicadas; contrato 0144 bloqueado.
  Vínculos e preços por modalidade persistem apenas localmente até autorização.
- Capturas autenticadas das telas alteradas dependem de sessão real e precisam
  ser refeitas; a conferência visual do painel compacto fica para o
  proprietário no servidor local ou na homologação.
- Nenhuma funcionalidade é declarada operacional apenas por esta entrega local.

## Segurança

Sem push, sem deploy, sem migration e sem escrita remota. Branch oficial,
menu lateral aprovado e layouts conferidos preservados. Produção permanece
protegida.
