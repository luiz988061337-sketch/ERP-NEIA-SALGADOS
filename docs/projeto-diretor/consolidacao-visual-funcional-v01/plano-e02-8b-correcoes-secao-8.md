# E02.8.B1 — correções dos 8 itens da seção 8 (checkpoint local)

Data: 03/12/2026 · Branch local `consolidacao-visual-funcional-v01` ·
Somente preparação e testes locais: **sem push, deploy, migration aplicada ou
gravação remota**. Servidor dev de preview em `http://127.0.0.1:8172`.

## 1. Escopo

Correção pontual dos 8 itens apontados na seção 8 do
`requisito-e02-8-fabricacao-multipla.md`, sem reconstruir layouts e sem tocar
PDV, financeiro ou o menu lateral aprovado.

## 2. Itens → causa → correção

| # | Item relatado | Causa-raiz | Correção (arquivo) |
| --- | --- | --- | --- |
| 1 | Cadastro indica produto disponível sem vínculo persistido e estoque zero | `disponivelVendaEfetivo` aceitava vínculo local como suficiente e só checava estoque próprio de não-salgados | `src/routes/admin.tsx`: `vinculadoPersistido()` (somente `situacaoSabores === "persistido"`) + estoque conhecido do Estoque de Salgados via query compartilhada `admin-estoque-salgados` (`consultarSalgados` exportada de `salgados-admin.tsx`) e `lerSituacaoSalgado`; desconhecido não bloqueia |
| 2 | Produtos sem vínculo exibem "Disponível para venda" na tabela | Tabela, detalhe e textos usavam `disponivelEfetivo` (só ativo × canal) | `admin.tsx`: linha usa `disponivelVendaEfetivo` + `motivoVenda()` (primeiro impedimento: fora dos canais / sem preço / sem vínculo persistido / sem estoque); selo do detalhe na mesma regra; filtros e KPIs já canônicos |
| 3 | Promoções apresentam todos os produtos como disponíveis | Mapeamento passava `disponivel: produto.disponivel ?? null` (bruto) | `admin.tsx`: `disponivel: disponivelVendaEfetivo(produto)` |
| 4 | Bolinho de calabresa tem apenas confirmação local | Classificação do vínculo não aparecia no catálogo | `admin.tsx`: na tabela "Vínculo local, não persistido", no detalhe selo "Vínculo local" e linha de estoque "Vínculo confirmado localmente, sem persistir" |
| 5 | Visão geral do estoque apresenta zero nos totais com sabores sem cadastro | `resumo()` somava só conhecidos sem anunciar parcialidade | `salgados-categorias.tsx`: `parcialTexto()` → "… · X sem cadastro" nos KPIs Físico/Reservado/Disponível |
| 6 | Estoque por período apresenta zero para Bolinho de calabresa | `avaliar`/`detalhes` liam o bruto `produto.fisico` (0 sem lotes) em vez da situação canônica | `salgados-visual-v01.tsx`: `saldoCanonico()` (situação prevalece, inclusive `null`) em `avaliar`, `detalhes` e saldos da visão Lotes |
| 7 | Preços por 50 aparecem sem modalidade comercial definitiva | Fallback `referenciasModalidades` alimentava a exibição | `admin.tsx`: célula da tabela e linhas do detalhe mostram "Modalidade não configurada" sem config; "50 un. não configurado" sem preço de 50 configurado |
| 8 | Alinhamento das quantidades nas tabelas | Coluna Preço sem `num`; tabela genérica do estoque aplicava `num` só no cabeçalho | `admin.tsx` (`th`/`td` da coluna Preço) e `salgados-visual-v01.tsx` (`colunaQuantitativa()` no mesmo critério para `th` e `td`) |

Nenhuma mudança de regra financeira: R$ 0,85 continua vedado, estoque
desconhecido continua ≠ zero, nenhum vínculo é inferido por nome.

## 3. Testes

| Suíte | Resultado |
| --- | --- |
| `npm run typecheck` | verde |
| `npm run teste:e02-8b` (nova, 9 verificações dos 8 itens) | verde |
| `npm run teste:e02-7-3` (10) | verde |
| `npm run teste:e02-7` (15) | verde |
| `npm run teste:e02-7-2` (10) | verde |
| `npm run teste:e02-5` (18) | verde |
| `npm run teste:pdv-modalidades-e02-2` (24) | verde |
| `npm run teste:cadastro-comercial-e02-3` (9) | verde |
| `npm run teste:combo-cadastro-e02-1` (11) | verde |
| `scripts/sabores-estoque-ordem.test.mjs` (5) | verde |
| `scripts/estoque-operacao-atomica.test.mjs` | verde |
| `npm run teste:fases` (134) | verde |
| Módulos alterados compilados no dev server (`/src/...` → 200, sem erro de transform) | verde |

## 4. Arquivos alterados

- `src/routes/admin.tsx` — regra canônica, motivo de venda, classificação de
  vínculo, promoções, preços por 50, coluna Preço
- `src/components/admin/estoque/salgados-admin.tsx` — `consultarSalgados` exportada
- `src/components/admin/estoque/salgados-visual-v01.tsx` — `saldoCanonico`, `colunaQuantitativa`
- `src/components/admin/estoque/salgados-categorias.tsx` — `parcialTexto` nos KPIs
- `scripts/e02-8b.test.mjs` (nova) e `package.json` (`teste:e02-8b`)

## 5. Pendências reais

1. **B2** — minuta `0147` (RPCs `salvar_configuracao_comercial`,
   `salvar_combo_comercial`, `salvar_cadastro_embalagem` + tabela
   `commercial_embalagens`) e documento das 5 correspondências + preços de
   referência para aprovação explícita do proprietário.
2. Conferência visual manual dos 8 itens no preview local antes da publicação.
3. Aplicação em homologação (`resgate-visual-h01-h07-codex`,
   `lflzlcqinarrcgncafol`, `VITE_DEMO_PREVIEW=0`) somente com autorização
   expressa; ordem `0129 → 0133 → 0146 → 0147 → 0148` conforme
   `plano-e02-8a-contratos-migrations.md`.
4. Até a aplicação da `0129`, salgados sem vínculo **persistido** aparecem
   corretamente como indisponíveis para venda — comportamento esperado do item 1.
