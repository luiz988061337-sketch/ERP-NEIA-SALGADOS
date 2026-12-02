# E02.7.2 — correções pontuais nas 17 abas e formulários (checkpoint local)

Data: 02/12/2026

Worktree: `C:\workspace\neia-consolidacao-visual-funcional-v01`

Branch local: `consolidacao-visual-funcional-v01`

Base: `b656be8` (E02.7.1 — layout das 17 abas)

Destino remoto: **nenhuma escrita, migration, deploy ou push executado**.

Ambiente de referência: homologação `lflzlcqinarrcgncafol`, `VITE_DEMO_PREVIEW=0`.
Produção `ruioyioynwwwiqbjznoa` não foi tocada.

## Objetivo

Corrigir pontualmente legibilidade, alinhamento, filtros e coerência dos dados
nas 17 abas após a conferência visual do proprietário, preservando a estrutura
visual da E02.7.1 (grafite/dourado, menu lateral de 224 px, paleta
`.e02-7-paleta`, componentes compartilhados). Nenhum painel aprovado foi
reconstruído e nenhuma funcionalidade fora do escopo foi adicionada.

## Matriz ajuste → resultado

### Grupo A — Cadastro de Produtos

| Ajuste pedido | Resultado |
| --- | --- |
| "Disponíveis" = disponibilidade efetiva | KPI usa ativo + ao menos um canal liberado (`disponivelEfetivo`) |
| "Em múltiplos de 50" = modalidades configuradas | Deriva de `monteCombo`/`vendaSabor50`, sem depender de `tipo_venda` legado |
| Diferenciar ativo, indisponível, sem preço, sem vínculo e sem estoque | KPIs e selos separados; painel "Conferência do catálogo" |
| Preço por modalidade | Tabela e detalhe mostram Monte 50, Venda por sabor 50 e Congelado unitário |
| Nunca exibir R$ 0,85 como preço unitário de salgado preparado | `precoComercial` de salgado usa referência por por 50; R$ 0,85 não é preço comercial |
| Nomes padronizados e ações alinhadas | `nomeExibicao` e coluna de ações com botões padronizados |
| Dados fiscais recolhidos | Fiscal em `<details>` recolhido, campos preservados sem preencher códigos |
| Painel coerente com estoque compartilhado | "Compartilhado no Estoque de Salgados" × "Sem vínculo confirmado", sem fallback legado |

Formulário de produto reorganizado em janela compacta: foto + nome/categoria/
vínculo no topo; Modalidades, Preços, Canais em seções; descrição, estoque/
embalagens, custos/produção e dados fiscais recolhidos; rodapé fixo à direita
com Salvar/Cancelar. Tempo operacional coerente com categoria/modalidade (sem
fritura para assados/congelados). Literais testados preservados.

### Grupo B — Estoque de Salgados

| Ajuste pedido | Resultado |
| --- | --- |
| Desconhecido ≠ zero confirmado | Visão geral separa "não cadastrado" de saldo zerado nos KPIs e detalhes |
| Sem cadastro ≠ saudável | Pendências e detalhes indicam ausência de cadastro |
| KPIs coerentes com tabelas | Totais sinalizam linhas sem cadastro como incompletos |
| Físico atual, reservas do período, saldo do período, reservas futuras, disponibilidade real, fabricação | Colunas e detalhes distintos em "Por período"; projeção não é apresentada como estoque físico |
| Lotes com fabricação/validade/saldo/reservado/disponível, FEFO e bloqueio de vencidos | Fabricação lida de `produzido_em`, FEFO e vencidos bloqueados |
| Reservas separando hoje/futuras com pedido/sabor/quantidade/data/modalidade | Agrupamento por hoje/futura/passada/sem data e alerta de venda acima do disponível |
| Reposição prioritária | Classificação desconhecido/zerado/saudável/precisa fabricar, margem 100 configurável, fórmula `máx(0, reservas ativas + margem − físico conhecido)`, totalizador, filtros e ordenação por necessidade |

### Grupo C — Perdas, Inventário e Histórico

| Ajuste pedido | Resultado |
| --- | --- |
| Perda mostra físico e reservado após escolher lote | Diálogo exibe físico/reservado/disponível; impede perda acima do físico |
| Alerta ao comprometer reservas | Aviso explícito antes de confirmar |
| "Confirmar perda" e botões à direita | Rótulo corrigido; `.est-dialog-acoes` alinhado à direita |
| Inventário com saldo registrado/contado/diferença/reservado e antes/depois | Exibe todos os saldos; justificativa exigida em divergência |
| "Confirmar ajuste" | Rótulo corrigido; autorização e histórico mantidos |
| Histórico: botão superior abre a aba (não dialog) | Botão superior seleciona a aba Histórico |
| Filtros rápidos hoje/7/30/personalizado | `e02-7-atalhos-periodo` implementado |
| "Página consultada" → indicador útil | Substituído por "Responsáveis nesta página" |
| Identificar entradas/saídas/perdas/ajustes | Selos coloridos por tipo |

### Grupo D — Embalagens, Promoções e Vínculos

| Ajuste pedido | Resultado |
| --- | --- |
| Separar Cadastro de Estoque de Embalagens | Abas "Cadastro" e "Estoque" em `InsumosAdmin`, cadastro único integrado |
| Cadastro: capacidade, categorias, regras 50/100, congelados | `CadastroEmbalagem` local com tipo, capacidade, categorias, pedido em caixas de 50 e aceita congelados |
| Estoque: saldo, mínimo, compras, consumo, custo médio, histórico | Mantido no Estoque de Embalagens (mesmo insumo, sem cadastro paralelo) |
| Formulário em janela compacta | `Dialog` `max-w-xl` com rodapé fixo |
| Preservar pedido em caixas de 50 | Regra preservada por interruptor |
| Não inventar custos nem cadastrar sem autorização | Nenhum custo é criado; cadastro só por ação explícita |
| Promoções sem preço promocional válido | `isPromoAtiva`/`precoFinal` rejeitam promoção ≤ 0 ou sem desconto; situação "Preço promocional inválido" e validação no salvamento |
| Vínculos: filtros e local × persistido | Filtros por categoria/situação; selos "Persistido no banco", "Confirmado localmente", "Pendente" |
| Correspondências preparadas dependentes de confirmação | Sugestões conferidas exibidas para confirmação explícita por `sabor_chave`; nenhum vínculo automático |

## Testes executados

| Suíte | Resultado |
| --- | --- |
| `npm run typecheck` | limpo |
| `npm run teste:e02-7` | 15/15 |
| `npm run teste:e02-5` | 18/18 |
| `npm run teste:pdv-modalidades-e02-2` | 24/24 |
| `npm run teste:combo-cadastro-e02-1` | 11/11 |
| `npm run teste:cadastro-comercial-e02-3` | 9/9 |
| `npm run teste:insumos` | todas as regras K passando |
| `npm run build:homolog` | 409 arquivos, 0 referências de produção, 1 chave publishable íntegra |

## Arquivos alterados

- `src/routes/admin.tsx`
- `src/components/admin/estoque/insumos-admin.tsx`
- `src/components/admin/estoque/salgados-admin.tsx`
- `src/components/admin/estoque/salgados-admin.css`
- `src/components/admin/estoque/salgados-categorias.tsx`
- `src/components/admin/estoque/salgados-historico.tsx`
- `src/components/admin/estoque/salgados-visual-v01.tsx`
- `src/components/admin/promocoes-comerciais-admin.tsx`
- `src/components/admin/e02-7-layout.tsx`
- `src/components/admin/e02-7-layout.css`
- `src/lib/catalog.ts`
- `src/lib/configuracao-comercial.ts`
- `src/lib/estoque-periodo.ts`
- `src/lib/cadastro-embalagens.ts` (novo)
- `src/isolated-e02-2/main.tsx`

## Pendências reais (E02.8)

- Migrations 0129/0133/0146 continuam não aplicadas; contrato 0144 bloqueado.
  Não houve contorno: vínculos e persistência definitiva seguem pendentes.
- Capturas autenticadas das telas modificadas dependem de sessão real e ainda
  precisam ser refeitas; as capturas atuais são as da E02.7.1.
- Persistência definitiva de vínculos, embalagens e preços por modalidade no
  banco continua dependente das migrations e da aprovação do proprietário.
- Nenhuma funcionalidade é declarada operacional apenas por esta entrega local.

## Segurança

Sem push, sem deploy, sem migration e sem escrita remota. Branch oficial e
menus aprovados preservados. Produção permanece protegida.
