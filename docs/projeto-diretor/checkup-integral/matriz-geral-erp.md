# Check-up integral do ERP Néia Salgados — matriz geral

Data: 29/11/2026. Rodada de **diagnóstico somente**, sem push, deploy, merge
oficial, migration, alteração de flags, escrita remota ou acesso à produção.

## Base examinada

| Item | Valor |
| --- | --- |
| Worktree | `C:\workspace\neia-consolidacao-visual-funcional-v01` |
| Branch local | `consolidacao-visual-funcional-v01` |
| HEAD | `330fcdd` (`checkpoint-fase1-navegacao-alertas-2026-11-29`) |
| `git status` no início | limpo |
| Servidor local | `http://127.0.0.1:8172` |
| Homologação oficial | alias fixo `erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app` |
| Branch oficial | `resgate-visual-h01-h07-codex` |
| Supabase de homologação | `lflzlcqinarrcgncafol` |
| Supabase de produção | `ruioyioynwwwiqbjznoa` — não acessado |
| Checkpoint funcional publicado | `ab76528` (`checkpoint-classificacao-fluxo-financeiro-2026-11-28`) |
| HEAD da branch oficial remota | `65ee2cf` (registro documental `[skip vercel]`) |

Não foi possível comparar visualmente o alias oficial por navegador: ele responde
com a tela de autenticação do Vercel. A comparação publicada/reportada abaixo usa
registros versionados, hash de assets e o histórico da branch oficial.

## Metodologia e limites

- Inventário estático de `src/routeTree.gen.ts`, `src/routes/**`,
  `src/components/**`, contratos em `src/lib/**`, testes em `scripts/**` e
  documentação aprovada.
- Conferência de referências aprovadas: 28 PNGs, galeria, índice de propostas,
  matriz v01, A01, A02, H02, Estoque, Menu e Central da Atendente.
- Inspeção do bundle/servidor local e de prévias em 1920 × 1080 quando já
  existia evidência; nenhuma nova captura autenticada foi produzida nesta rodada.
- Classificação de funcionalidade por ligação efetiva a dados/regras canônicas,
  não pela presença de botões.
- A suíte legada `correcoes-homologacao.test.mjs` foi tratada como fonte de
  hipóteses, não como gate: parte de suas asserções descreve layout já
  substituído por aprovações posteriores.

## Atualização E01 — 30/11/2026

A etapa E01 foi executada localmente a partir de `04023b7`, sem push, deploy,
merge, migration, escrita remota, alteração de flags, permissões ou regras
financeiras. O relatório completo está em
`docs/projeto-diretor/checkup-integral/consolidacao-visual-e01.md`. Os itens
abaixo prevalecem sobre as linhas de diagnóstico que ainda descrevem a base
`330fcdd`.

| Achado | Situação após E01 |
| --- | --- |
| VIS-01/02/07 — tema legado âmbar sobre A01 | Corrigido na camada compartilhada: `erp-dark.css` é a fonte canônica `--neia-*`, com aliases `--erp-*`; fundo `#0a1015`, painéis `#10171d` e amarelo `#ffd252` |
| VIS-03/04 — degradês e fundos amarronzados em prévias | Corrigido por overrides de alta especificidade em `erp-dark.css`; CSS original de C2–C5/estoque preservado; receita dourada e margem verde mantidas |
| VIS-05 — tokens A01 duplicados | `visual-v01.css`, `dashboard-a01.css` e `premium.css` agora usam aliases com fallback literal |
| VIS-06 — `:root` duplicado | `styles-preview.css` escopado em `html:not(.erp-admin)`; `:root` público inalterado |
| VIS-08 — capturas autenticadas | Ainda pendente; exige sessão manual do proprietário |
| VIS-09 — modo demo no código | Fora do escopo; homologação segue com `VITE_DEMO_PREVIEW=0` |
| INT-05 — capacidades financeiras | Corrigido: consulta somente leitura confirmou `conferir_caixa`, `executar_financeiro`, `receber_pagamento` e os quatro booleanos `true` na conta admin de homologação; nenhuma permissão alterada |
| Suíte legada | Corrigida: as cinco asserções textuais foram substituídas por verificações semânticas; `correcoes-homologacao` passa 19/19 |

Validação local: `tsc` sem erros; consolidação 5/5; grupo1 7/7; PDV 35 + 38
asserções; `teste:fases` OK; `build:homolog` limpo (401 arquivos, zero
referências a produção) com `NEIA_EXCECAO_0144=2026-11-28-autorizada`, sem
alterar flags. Pendem apenas conferência manual no servidor local/alias oficial,
capturas 1920 × 1080 e autorização de publicação.

## Grupo 0 — Comparação local × homologação

| Aspecto | Resultado |
| --- | --- |
| Diferença de código | 128 arquivos entre `ab76528` e `330fcdd`; 6.268 inserções e 686 remoções |
| Natureza das mudanças | 21 commits visuais/F1, 3 PDV, 4 Financeiro/Caixa, 2 P0 financeiro, 1 navegação/alertas, 5 documentação/infra |
| Funcionalidades somente locais | confirmação independente de pagamentos múltiplos, adiantamento vazio, preservação de recebido/saldo, PDV compacto, Financeiro/Caixa A01, navegação canônica, tipografia uniforme do menu, alertas 100%/30 s/toque+voz |
| Já publicado | contrato atômico 0144/0145, aceite operacional do PDV, separação do fluxo financeiro, correção de autenticação, layouts v01 anteriores |
| Configuração efetiva local | `VITE_DEMO_PREVIEW=0`, `VITE_NEIA_AMBIENTE=homologacao`, `VITE_FF_PDV_CONTRATO_0144=on`, `VITE_FF_RETIRADA=on`, `VITE_FF_ACEITE_ATENDENTE=on` |
| Configuração publicada documentada | `VITE_DEMO_PREVIEW=0`, `NEIA_AMBIENTE=homologacao`, flag 0144 ligada por exceção autorizada |
| Banco | homologação `lflzlcqinarrcgncafol`; RPC 0144 preservada; 0145 registrada como `20261128071003`, sem reaplicação |

## Grupo 1 — Referências visuais aprovadas

### Integridade das 28 referências

Todos os 28 PNGs existem fisicamente em `docs/referencias-visuais/v01/**`,
medem 1920 × 1080 e estão presentes em `indice-propostas.md`, `matriz-v01.md`,
`catalogo.json` e `galeria.html`. O SHA-256 de cada arquivo confere com a imagem
embutida na galeria. A aprovação está registrada em
`docs/projeto-diretor/aprovacao-visual-v01/README.md:3-11`, no commit `62e9660`
e na tag `checkpoint-aprovacao-visual-geral-v01-2026-11-28`.

| ID | Referência | Situação visual declarada | Validação autenticada |
| --- | --- | --- | --- |
| F1-01 | `v01/Fase-1/01-extrato-detalhado-da-sessao.png` | Implementado visualmente | Pendente |
| F1-02 | `v01/Fase-1/02-abertura-de-caixa.png` | Implementado visualmente | Pendente |
| F1-03 | `v01/Fase-1/03-fechamento-de-caixa.png` | Implementado visualmente | Pendente |
| F1-04 | `v01/Fase-1/04-suprimentos-e-sangrias.png` | Parcialmente implementado | Pendente |
| F1-05 | `v01/Fase-1/05-recebimento-no-pdv.png` | Implementado visualmente | Pendente |
| F1-06 | `v01/Fase-1/06-troco-destacado.png` | Implementado visualmente | Pendente |
| F1-07 | `v01/Fase-1/07-pagamentos-multiplos.png` | Implementado visualmente | Pendente |
| F1-08 | `v01/Fase-1/08-pagamentos-parciais.png` | Implementado visualmente | Pendente |
| F1-09 | `v01/Fase-1/09-confirmacao-da-retirada.png` | Implementado visualmente | Pendente |
| F1-10 | `v01/Fase-1/10-detalhes-financeiros-do-pedido.png` | Implementado visualmente | Pendente |
| A02.2-01 | `v01/A02.2/previsoes.png` | Implementado visualmente | Pendente |
| A02.3-01 | `v01/A02.3/consulta-inteligente.png` | Implementado visualmente | Pendente |
| A05-01 | `v01/A05/produtos-e-combos.png` | Parcialmente implementado | Pendente |
| A06-01 | `v01/A06/lotes-e-validade.png` | Implementado visualmente | Pendente |
| A06-02 | `v01/A06/reservas.png` | Parcialmente implementado | Pendente |
| A06-03 | `v01/A06/movimentacoes.png` | Parcialmente implementado | Pendente |
| A06-04 | `v01/A06/perdas.png` | Parcialmente implementado | Pendente |
| A06-05 | `v01/A06/inventario.png` | Parcialmente implementado | Pendente |
| A06-06 | `v01/A06/historico.png` | Implementado visualmente | Pendente |
| A06-07 | `v01/A06/reposicao.png` | Parcialmente implementado | Pendente |
| A06-08 | `v01/A06/vinculos-operacionais.png` | Parcialmente implementado | Pendente |
| A09-01 | `v01/A09/motoboys-turnos-e-acertos.png` | Parcialmente implementado | Pendente |
| A11-01 | `v01/A11/fiscal-e-contador.png` | Parcialmente implementado | Pendente |
| A12-01 | `v01/A12/compras-fornecedores-e-insumos.png` | Parcialmente implementado | Pendente |
| A13-01 | `v01/A13/precificacao-cupons-e-orcamentos.png` | Parcialmente implementado | Pendente |
| A14-01 | `v01/A14/clientes-e-comercial.png` | Parcialmente implementado | Pendente |
| A15-01 | `v01/A15/funcionarios-permissoes-e-auditoria.png` | Parcialmente implementado | Pendente |
| A16-01 | `v01/A16/configuracoes-impressao-e-loja.png` | Parcialmente implementado | Pendente |

A ligação das referências F1 ao código existe:
`src/routes/financeiro.tsx:1631` (F1-01..F1-04), `src/routes/pdv.tsx:57,980-986`
(F1-05..F1-08) e `src/components/central-pedidos.tsx:24,912-915,970-994,1254`
(F1-09/F1-10). A matriz anterior contradiz o código ao afirmar que F1-05..F1-10
dependem de autorização para integração; ela foi integrada nos checkpoints
`fc29bf8` a `f70b2bf`.

### Achados estruturais da auditoria visual

| ID | Achado | Evidência | Prioridade |
| --- | --- | --- | --- |
| VIS-01 | Tema legado escuro carregado globalmente depois de `styles.css` | `src/routes/__root.tsx:358-362`; `src/erp-dark.css:13-24` | P1 |
| VIS-02 | Paleta oficial e legada convivem no mesmo escopo `html.erp-admin`; `#0b0a08`/`#151412` contra `#0a1015` aprovado | `src/erp-dark.css:17-24`; `src/components/admin/visual-v01.css:1-33` | P1 |
| VIS-03 | Degradês dourados antigos em estoque e prévias comerciais | `src/erp-dark.css:268-286`; `src/components/estoque-preview/estoques.css:105`; `src/components/comercial-preview/resultados.css:91,98` | P1 |
| VIS-04 | Fundos amarronzados/preto incompatíveis em prévias comerciais | `resultados.css:7,15`; `pesquisas-reclamacoes.css:8,17,21,53,122`; `sugestoes.css:32` | P1 |
| VIS-05 | Tokens e estilos A01 duplicados entre `visual-v01.css` e `dashboard-a01.css` | `visual-v01.css:1-45`; `dashboard-a01.css:1-14,186` | P1 |
| VIS-06 | `:root` operacional e de preview duplicados com valores distintos | `src/styles.css:61-83`; `src/styles-preview.css:61-83`; `src/routes/preview.tsx:13,21-28` | P1 |
| VIS-07 | Remapeamento amplo de utilitários Tailwind dentro de `html.erp-admin` | `src/erp-dark.css:115-230` | P1 |
| VIS-08 | Captura 1920 × 1080 e validação em rota autenticada pendentes nas 28 referências | `matriz-v01.md:5,13-40` | P1 |
| VIS-09 | Modo demo ausente na homologação, mas mecanismo permanece no código | `src/lib/demo-preview.ts:4-10,34-43`; `src/routes/__root.tsx:299-305` | P2 |

A identidade aprovada não pode ser inferida da tela atual: galeria e PNGs são
propostas estáticas com dados ilustrativos. A aprovação visual de Estoque e H02
não cobre homologação operacional.

## Grupo 2 — Inventário estrutural completo

Fonte: `src/routeTree.gen.ts:569-658` — 88 `fullPaths` mais um layout sem path
(`/preview/_estoques`). Nas tabelas, “shell” denota Interface administrativa
completa; “global” denota `AdminTopbar` mais menu global; “prévia” denota dados
ilustrativos sem backend real.

### Administrativo

| Código / módulo | Rota(s) | Arquivo principal | Componentes e contratos | Permissões | Situação |
| --- | --- | --- | --- | --- | --- |
| MENU | `/admin` e demais rotas staff | `src/routes/admin.tsx:141,170,812,832` | `admin-shell.tsx`, `admin-nav.ts:74-227`, `use-navegacao-administrativa.ts:11-24`, `session.ts:40-82` | admin; exceções em `admin.tsx:803,809-810` | Shell próprio, 224 px, 14 px |
| A01 | `/admin#dashboard` | `admin.tsx:847` | `DashboardOperacional`, `PainelDashboardL2`, `lib/dashboard-a01*.ts` | admin | Aba com shell |
| A01.1 | `/admin#minhas-tarefas` | `admin.tsx:843,826` | `PainelEquipeTarefasA01`, `lib/tarefas-a01.ts` | admin, atendente, produção, financeiro, motoboy | Aba com shell |
| A02.1/.2/.3 | `/admin#neia-inteligencia` | `admin.tsx:876` | `NeiaInteligencia`, visual v01, `lib/neia-inteligencia.ts`, `neia-recomendacoes.ts` | admin | Aba com shell |
| H02/F1-10 | `/admin#pedidos` | `admin.tsx:880-896` | `PedidosH02`, detalhe financeiro, `lib/pedidos-h02.ts`, `pedido-pagamento-ledger.ts` | admin | Aba com shell |
| F1-09 | `/admin#central-atendente` | `admin.tsx:900-904` | `CentralPedidos`, `CentralAtendenteL2`, `lib/central-pedidos.ts` | admin ou atendente | Aba com shell |
| A05 | `/admin#produtos` | `admin.tsx:906-920` | `ProdutosAdmin`, `CategoriasAdmin`, `lib/catalog.ts` | admin | Aba com shell |
| A09 | `/admin#motoboys` | `admin.tsx:930-1069` | `EmRotaAdmin`, `RotasBairro`, `lib/entrega.ts`, `central-atribuicao.ts` | admin | Aba com shell |
| A13 | `/admin#cupons` | `admin.tsx:1071` | `CuponsPremium`, `lib/cupons.ts` | admin | Aba com shell |
| DONO | `/admin#dono` | `admin.tsx:1075` | `DonoPremium`, `lib/financeiro.ts` | admin | Aba com shell |
| METAS | `/admin#metas` | `admin.tsx:1079` | `MetasPremium`, `lib/operacao.ts` | admin | Aba com shell |
| FIN-RES | `/admin#financeiro` | `admin.tsx:1083` | `FinanceiroAdmin`, `lib/financeiro.ts` | admin | Aba resumo |
| IMP-RES | `/admin#impressao` | `admin.tsx:1087` | `ImpressaoAdmin`, `lib/impressao.ts` | admin | Aba resumo |
| H06/C1-C5 | `/admin#comercial` | `admin.tsx:1091` | `ComercialAdmin`, `SuiteComercialDemo`, `lib/crm.ts` | admin | Aba com shell |
| A15-USR | `/admin#usuarios` | `admin.tsx:1141` | `UsuariosAdmin`, `lib/session.ts` | admin | Aba com shell |
| A15-LOG | `/admin#logs` | `admin.tsx:1150` | `LogsAdmin`, `lib/operacao.ts` | admin | Aba com shell |
| HERO | `/admin#hero` | `admin.tsx:1154-1242` | `SlideAdmin`, `lib/upload-imagem.ts` | admin | Aba com shell |
| A13-CALC | `/admin#calculadora` | `admin.tsx:1243-1390` | `CalculadoraPremium`, `lib/calculadora-salgados.ts` | admin | Aba com shell |
| A16-LOJA | `/admin#loja` | `admin.tsx:1391-1411` | `ResumoLojaV01`, `LojaPanel`, `lib/loja.ts` | admin | Aba com shell |
| A16-ENT | `/admin#entregas` | `admin.tsx:1412` | `EntregasConfigPanel`, `lib/config-entrega.ts` | admin | Aba com shell |
| AVAL | `/admin#avaliacoes` | `admin.tsx:1415` | `AvaliacoesResumo`, `lib/catalog.ts` | admin | Aba com shell |
| A14-CRM | `/crm-config` | `src/routes/crm-config.tsx:14` | `AdminTopbar`, `lib/crm.ts` | admin | Menu global |
| A15-EQP | `/equipe` | `src/routes/equipe.tsx:20` | `AdminTopbar`, `lib/operacao.ts`, `competencia.ts` | admin/financeiro; ações admin | Menu global |
| OPS | `/operacao` | `src/routes/operacao.tsx:16` | `AdminTopbar`, `lib/dashboard.ts`, `lembretes.ts` | admin | Menu global |
| GESTAO | `/gestao` | `src/routes/gestao.tsx:33` | redireciona para `/admin` | admin | Sem UI efetiva |

### Operacional e financeiro

| Código / módulo | Rota(s) | Arquivo principal | Componentes e contratos | Permissões | Situação |
| --- | --- | --- | --- | --- | --- |
| H02-AT | `/atendente` | `src/routes/atendente.tsx:56` | `CentralPedidos`, `criacao-atomica.ts`, `corte.ts` | admin ou atendente | Menu global |
| F1-05..08 | `/pdv` | `src/routes/pdv.tsx:59` | `AdminShell`, `RecebimentoPdvVisualV01`, `pdv-venda-atomica.ts`, `pdv-recebimento.ts`, `atendente-aceite.ts` | admin ou atendente | Shell próprio |
| H03/E6 | `/producao` | `src/routes/producao.tsx:205` | `AdminShell`, motor de produção, reservas, impressão direta | produção ou admin | Shell próprio |
| FIN | `/financeiro` | `src/routes/financeiro.tsx:65,1268` | `FinanceiroAbas`, `lib/financeiro.ts`, `ofx.ts`, `financeiro-pagamentos.ts` | admin ou financeiro | Menu global |
| F1-01..04 | `/financeiro#caixa` | `financeiro.tsx:1631` | `caixa-a01`, `visual-v01` | admin/financeiro | Abas do Caixa |
| FIN-OUTROS | `/financeiro#lancamentos,#custos,#contas-financeiro,#equilibrio,#simulacoes,#relatorios` | `financeiro.tsx:1270,1460,1463,1935-1949` | `CustosOperacionais`, `SimuladorFinanceiro`, `ChartCard` | admin/financeiro | Abas |
| A09-ACERTO | `/financeiro#caixa` → Acertos | `financeiro.tsx:1930` | `AcertosMotoboyFinanceiro`, `lib/entrega.ts` | admin/financeiro | Aba |
| A11-FISC | `/fiscal` | `src/routes/fiscal.tsx:18` | `FiscalPremium`, `lib/fiscal.ts` | admin ou financeiro | Menu global |
| A11-CONT | `/contador` | `src/routes/contador.tsx:22` | `ContadorPremium`, `lib/financeiro.ts`, `competencia.ts` | admin/financeiro/contador | Menu global |
| A16-IMP | `/impressao` | `src/routes/impressao.tsx:12` | `AdminTopbar`, `lib/impressao.ts` | admin/produção/atendente | Menu global |
| J1-PIX | `/api/public/pix/event` | `src/routes/api/public/pix/event.ts:12` | `lib/pix-reader.ts`, token SHA-256 | dispositivo + token | Endpoint, sem UI |

### Comercial, estoque e entregas

| Código / módulo | Rota(s) | Arquivo principal | Componentes e contratos | Permissões | Situação |
| --- | --- | --- | --- | --- | --- |
| A14-CLI | `/clientes` | `src/routes/clientes.tsx:40` | `SuiteComercialDemo`, `lib/crm.ts`, `export.ts` | admin | Menu global |
| C3 | `/campanhas` | `src/routes/campanhas.tsx:26` | `PainelCampanhas`, `crm-fidelidade.ts` | admin | Menu global |
| A13-PUB | `/calculadora` | `src/routes/calculadora.tsx:49` | `calculadora-salgados.ts`, `catalog.ts` | pública | Site público |
| A13-ORC | `/orcamentos` | `src/routes/orcamentos.tsx:26` | `lib/orcamentos.ts` | admin ou atendente | Menu global |
| REC | `/recorrentes` | `src/routes/recorrentes.tsx:23` | `lib/recorrencia.ts`, `criacao-atomica.ts` | admin ou atendente | Menu global |
| PARC | `/parceiros` | `src/routes/parceiros.tsx:28` | formulário local, `lib/loja.ts` | pública | Site público |
| A06 | `/admin#estoque-salgados` (8 estados) | `admin.tsx:1095` | `SalgadosAdmin`, visuais v01, `lib/estoque.ts`, `reserva-integracao.ts` | admin | Aba com shell |
| A12-INS | `/admin#insumos,#embalagens,#fichas,#fornecedores,#compras` | `admin.tsx:1102-1118` | `InsumosAdmin`, `FichasAdmin`, `FornecedoresAdmin`, `ComprasAdmin`, `lib/insumos.ts` | admin | Abas com shell |
| E4 | `/central-entregas` | `src/routes/central-entregas.tsx:78` | `CentralEntregasPremium`, `MapView`, `central-atribuicao.ts` | admin/produção | Menu global |
| MOTO | `/motoboy` | `src/routes/motoboy.tsx:25` | `PainelMotoboyRpc`, GPS, `lib/entrega.ts` | motoboy ou admin | App staff, menu global |

### Público, infraestrutura e previews

| Código / módulo | Rota(s) | Situação |
| --- | --- | --- |
| SITE | `/`, `/carrinho`, `/checkout`, `/conta`, `/combo`, `/calculadora`, `/ajuda`, `/historia`, `/pedido/$id` | Funcionais com `SiteHeader`; `staffOnly` bloqueia staff na loja |
| AUTH | `/auth`, `/redefinir-senha`, `/.lovable/oauth/consent` | Públicas/autenticadas; redirecionamento por papel |
| INFRA | `/mcp`, `/.well-known/oauth-protected-resource`, `/api/versao`, `/api/public/pix/event`, `/gestao`, `/preview/checkout` | Handlers, metadados ou redirecionamentos; sem UI |
| PREV-ADM | `/preview/central-entregas-v2`, `/preview/financeiro-premium`, `/preview/reembolsos-estornos`, `/preview/reembolsos-estornos-origens`, `/preview/comercial/*`, `/preview/cadastro-produtos`, `/preview/combos`, `/preview/estoque-*` | `AdminShell` ou shell de estoque com dados ilustrativos |
| PREV-NAV | `/preview/l1-*`, `/preview/producao-painel`, `/preview/pedidos-atendente-v2` | Navegação própria, sem menu global duplicado |
| PREV-PUB | `/preview/`, `/preview/cardapio`, `/preview/carrinho`, `/preview/checkout`, `/preview/calculadora`, `/preview/combo`, `/preview/simulador-cardapio`, `/preview/pedidos`, `/preview/pedido/$id`, `/preview/cozinha-inteligente`, `/preview/operacao-integrada`, `/preview/planejamento`, `/preview/prioridade-manual`, `/preview/producao-nova`, `/preview/reembolsos-estornos-cliente/*`, `/preview/admin/*` | Prévias isoladas ou públicas; sem backend real |
| PREV-L2 | `/preview-l2-gestao`, `/preview-l2-atendente`, `/preview-l2-pdv`, `/preview-l2-producao` | Componentes reais com fixtures locais; `AdminShell` |

## Grupo 3 — Integrações operacionais

Legenda: **implementado** = ligado a dados reais e RPCs canônicas; **parcial** =
há núcleo real, mas depende de flag, validação operacional ou etapa pendente;
**prévia** = fixture/demo; **dependente de autorização** = bloqueio documentado
de migration, flag, cutover ou capacidade.

| Fluxo | Situação | Elo implementado | Elo crítico pendente |
| --- | --- | --- | --- |
| Pedidos | Parcial | criação atômica 0095, aceite 0084, remessas de produção, conferência e retirada com quitação | validação operacional da Central; criação PDV 0144 depende de flag autorizada |
| Financeiro | Parcial | ledger `pedido_pagamento_eventos` (0106/0139/0142), recebimento efetivo idempotente, apuração de fluxo | capacidades `executar_financeiro` e `conferir_caixa`; fechamento/relatórios e exportações |
| Estoque | Parcial | saldo real de lotes/reservas/consumo/movimentações; consumo atômico na produção | fichas técnicas/composição vazias em homologação; `movimentar_lote_salgado` sem migration canônica; 0129 pendente |
| Entregas | Dependente de autorização | RPCs E4/E5 e acertos preparadas em `src/lib` | `VITE_NEIA_MOTOBOY_RPC=1`, `VITE_FF_ATRIBUICAO_TX`, cutover e migração da rota legada que ainda grava em `pedidos` |
| Néia Inteligência | Parcial | dados reais e motores de indicadores em `lib/dashboard-a01*.ts` e `neia-inteligencia.ts` | A02.1.2 sem aprovação manual; A02.2/A02.3 bloqueadas; atribuição de responsável/prioridade em tarefas |

### Dependências bloqueantes

| ID | Dependência | Evidência | Prioridade |
| --- | --- | --- | --- |
| INT-01 | Gates de criação/reserva/consumo/cancelamento com dependências `false` | `src/lib/corte.ts:50-57,71-85`; `src/lib/reserva-integracao.ts:83-94,168-177` | P0 |
| INT-02 | Contrato PDV 0144 preparado e desativado por padrão | `src/lib/pdv-venda-atomica.ts:1-14,57-62`; `scripts/verificar-flags-publicacao.mjs:16-27,77-91` | P0 |
| INT-03 | RPC de lote sem migration canônica | chamada em `salgados-admin.tsx:472`; SQL apenas em `scripts/preparar-operacoes-lotes-salgados.sql:16` | P0 |
| INT-04 | Composição operacional e migration 0129 pendentes | tabelas `fichas_tecnicas`, `ficha_itens`, `pedido_item_componentes` vazias em homologação; `central-atendente/status.md:30` | P0 |
| INT-05 | Admin de homologação sem `executar_financeiro`/`conferir_caixa` — **corrigido em E01**: capacidades já confirmadas por consulta somente leitura; permanece a validação operacional do Caixa | `consolidacao-operacional-fase1.md:47-58`; relatório E01 | P1 (validação operacional) |
| INT-06 | Cutover do App Motoboy pendente | `src/lib/localizacao-entrega.ts:4`; `src/routes/motoboy.tsx:173-231`; `CONTINUACAO-ERP-NEIA.md:293` | P0 |
| INT-07 | Sincronização entre painéis incompleta | `src/lib/sincronizacao-paineis.ts:9-16` — Central sem polling; Atendente sem subscription | P1 |
| INT-08 | A02.1.2 publicada sem aprovação manual; A02.2/A02.3 bloqueadas | `docs/projeto-diretor/A02-neia-inteligencia/status.md:12-17,111-112,151-155` | P1 |
| INT-09 | Relatórios/exportações H02 e homologação operacional da Central pendentes | `H02-central-pedidos/status.md:33-41`; `central-atendente/status.md:27-32` | P1 |

Conclusão: os núcleos canônicos de Pedidos, Financeiro, Estoque e Néia já
estão separados em `src/lib`. As lacunas são de cutover, migrations/RLS,
capacidades, composição operacional e conferência manual em homologação — não
de ausência total de código.

## Grupo 4 — Suíte de testes e risco remoto

Execução diagnóstica de `node --test scripts/correcoes-homologacao.test.mjs`:
**14 passaram / 5 falharam**. Todas as cinco falhas eram asserções textuais ou
de markup que não acompanharam mudanças aprovadas. **Após E01 a suíte passa
19/19**: as cinco verificações foram reescritas semanticamente, sem remover ou
flexibilizar regra alguma.

| Teste | Asserção antiga | Classificação | Evidência da mudança aprovada |
| --- | --- | --- | --- |
| P0.02 | presença do identificador `presetPagamento` | **Obsoleta** | removido no PDV compacto `e6c8aab`; distribuição agora direta por linha |
| P0.04 | `composição operacional não cadastrada` em minúsculas | **Obsoleta** | redação atual `"Composição operacional não cadastrada."` em `central-pedidos.tsx:1240`, de `3422932` |
| P0.07 | template literal `Troco ${brl(trocoLinha(p))}` | **Obsoleta** | troco exibido como rótulo + valor em `pdv.tsx:1331-1332`, de `e6c8aab`; `trocoLinha` preservado |
| P0.08 | `brutas ${brl(entradasBrutasCaixa)}`, `brutas ${brl(saidasBrutasCaixa)}` e `não descontado duas vezes` | **Obsoleta** | valores brutos e nota preservados em `financeiro.tsx:1659-1664,1691` com outro markup, de `5620ab0`/`f70b2bf` |
| P0.11 | `Troco previsto: {brl(resumoPagamentoCartao.data.eventos...)}` | **Obsoleta** | troco previsto agora vem de `valoresRecebidos.troco` em `central-pedidos.tsx:396,1298`, de `3422932`/`67b1a83` |

Não foi identificada regressão funcional real nessas cinco falhas. O risco era
a suíte legada ter deixado de proteger semanticamente essas regras. Em E01 as
asserções passaram a verificar os conceitos — distribuição por linha, aviso de
composição, troco por linha, valores brutos e troco previsto — sem depender de
nomes de variáveis ou markup antigo.

### Classificação dos scripts quanto a acesso remoto

| Categoria | Scripts | Interpretação |
| --- | --- | --- |
| Puramente locais | `correcoes-homologacao`, `ambiente-seguro`, `verificar-bundle-homolog`, `verificar-flags-publicacao`, `verificar-auth-publicacao`, `proteger-dev`, `corte-build`, `isolamento-local`, `pdv-correcoes-p0`, `grupo1-integracao-visual`, `central-pedidos`, `pedidos-h02`, `dashboard-a01`, modelos `financeiro-*`, `aceite-atendente-local` | Seguros para repetir sem destino remoto |
| Indeterminados — exigem inspeção antes de executar | `pdv-venda-atomica`, `pdv-0144-integracao`, `pdv-pagamento-posterior`, `pdv-atomico-proposta`, `pdv-estado-pagamento-interface`, `criacao-atomica*`, `estoque-*`, `reserva-integracao`, `e2-e10*`, `fases`, `financeiro-operacoes-atomicas` | Podem mockar RPC; não executar contra homologação sem confirmar mocks e destino |
| Remoto/homologação — alto risco | `homologar-auth-staging`, `homologacao-complemento`, `homo-cliente-02-carrinho`, `homologacao-pg17/**`, `testar-protocolo-versao`, `executar-sql-homolog`, `validar-destino`, `ambiente-seguro`, `verificar-banco`, `auditoria-rls` | Somente com destino declarado, barreira `scripts/ambiente-seguro.mjs` e autorização expressa; nunca produção |

Os testes classificados como indeterminados não foram executados nesta rodada.
`ambiente-seguro.test.mjs` é local; `ambiente-seguro.mjs`, sem extensão `.test`,
é a barreira de destino remoto.

## Grupo 5 — Matriz geral por módulo

Legenda visual: **FI** = fiel ao aprovado na estrutura, com captura autenticada
pendente; **PI** = parcialmente implementado; **DE** = desatualizado; **SR** =
sem referência localizada; **PV** = pendente de validação.

Legenda funcional: **VF** = verificado e funcionando nos testes locais;
**PF** = parcialmente funcional; **NT** = não testado; **DI** = dependente de
integração; **AU** = aguardando autorização. Nenhum módulo foi marcado como
“não funcional” sem evidência de falha; isso não significa aprovação operacional.

| Código | Nome | Rota | Ref. aprovada | Vis. | Func. | Integrações | Testes/evidências | Problemas | Prioridade |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| MENU | Menu lateral canônico | `/admin` e staff | `menu-lateral/status.md`, `07b96de` | FI | PF | sessão, papéis, `use-navegacao-administrativa` | `grupo1` 7/7; DOM 9 prévias a 14 px | validação por perfil autenticado pendente; estados de carregamento sem sidebar | P1 |
| A01 | Dashboard | `/admin#dashboard` | `A01-dashboard/referencia-visual.png` | FI | PF | dados reais de dashboard | `dashboard-a01`, `teste:fases` | captura autenticada pendente | P1 |
| A01.1 | Minhas tarefas | `/admin#minhas-tarefas` | `A01.1.md` | PI | PF | `tarefas-a01`, staff | `teste:fases` | captura e responsáveis pendentes | P1 |
| A02 | Néia Inteligência | `/admin#neia-inteligencia` | A02.2/A02.3 PNGs | PI | AU | dados reais, motores e recomendações | `teste:neia` | A02.1.2 sem aprovação; A02.2/A02.3 bloqueadas | P1 |
| H02 | Pedidos e detalhe financeiro | `/admin#pedidos` | H02, F1-10 | PI | PF | pedidos reais, ledger | `teste:central`, `pedidos-h02` | relatórios/exportações pendentes | P1 |
| F1-09 | Central da Atendente | `/admin#central-atendente` | F1-09, H02 | PI | PF | aceite, remessas, retirada | `teste:recebimento-balcao`, `teste:fases` | homologação operacional da retirada pendente | P1 |
| A05 | Produtos e combos | `/admin#produtos` | A05 PNG | PI | PF | catálogo real | `teste:fases` | divergências de catálogo comercial | P1 |
| A09 | Motoboys | `/admin#motoboys` | A09 PNG | PI | PF | entregas, rotas, acertos | `teste:fases` | acerto depende de capacidades financeiras | P1 |
| A13 | Cupons | `/admin#cupons` | A13 PNG | PI | PF | `cupons`, cálculo | `teste:precificacao` | captura autenticada pendente | P2 |
| DONO | Relatório do dono | `/admin#dono` | tema A01 | SR | PF | financeiro, inteligência | `teste:fases` | sem referência específica localizada | P2 |
| METAS | Metas | `/admin#metas` | tema A01 | SR | PF | `operacao` | `teste:fases` | sem referência específica localizada | P2 |
| FIN-RES | Resumo financeiro | `/admin#financeiro` | A01/F1 | PI | PF | `financeiro` | `teste:fases` | duplicação funcional em relação a `/financeiro` | P1 |
| IMP-RES | Resumo de impressão | `/admin#impressao` | A16 PNG | PI | PF | fila de impressão | `teste:fases` | duplicação funcional em relação a `/impressao` | P1 |
| H06 | Comercial C1–C5 | `/admin#comercial` | A14 PNG | DE | PF | CRM, fidelidade, campanhas | `teste:fases` | fundos/preview legados; C2–C5 sem validação | P1 |
| A15-USR | Usuários | `/admin#usuarios` | A15 PNG | PI | PF | sessão, papéis | `teste:seguranca` | captura autenticada pendente | P1 |
| A15-LOG | Logs e auditoria | `/admin#logs` | A15 PNG | PI | PF | `operacao` | `teste:fases` | captura autenticada pendente | P2 |
| HERO | Vitrine administrativa | `/admin#hero` | sem referência | SR | NT | upload de imagem | nenhum dirigido | sem referência e sem teste | P2 |
| A13-CALC | Calculadora administrativa | `/admin#calculadora` | A13 PNG | PI | PF | `calculadora-salgados` | `teste:precificacao` | captura autenticada pendente | P2 |
| A16-LOJA | Parâmetros da loja | `/admin#loja` | A16 PNG | PI | PF | `loja`, `cep` | `teste:fases` | captura autenticada pendente | P2 |
| A16-ENT | Configuração de entregas | `/admin#entregas` | A16 PNG | PI | DI | `config-entrega` | `teste:fases` | depende do cutover E4 | P1 |
| AVAL | Avaliações | `/admin#avaliacoes` | sem referência | SR | NT | catálogo | nenhum dirigido | sem referência e sem teste | P3 |
| A14-CRM | Configuração de CRM | `/crm-config` | A14 PNG | PI | PF | `crm` | `teste:fases` | captura autenticada pendente | P2 |
| A15-EQP | Equipe | `/equipe` | A15 PNG | PI | PF | operação, competências | `teste:fases` | captura autenticada pendente | P2 |
| OPS | Operação | `/operacao` | sem referência | SR | PF | dashboard, lembretes | `teste:fases` | sem referência específica | P2 |
| GESTAO | Gestão legada | `/gestao` | L1 histórico | DE | NT | redireciona para `/admin` | nenhum | interface antiga sem uso efetivo | P3 |
| H02-AT | Central da Atendente (rota) | `/atendente` | H02, F1-09 | PI | PF | pedidos reais | `teste:central`, `teste:aceite-local` | validação operacional pendente | P1 |
| F1-05..08 | PDV e recebimento | `/pdv` | F1-05 a F1-08, `e6c8aab` | FI | VF | 0144/0145, ledger, troco | `pdv-correcoes-p0` 35, pagamento posterior 38 | homologação pendente; bloqueios INT-01/INT-02 | P0 |
| H03/E6 | Produção | `/producao` | H03, E6 | PI | PF | remessas, reserva, impressão | `teste:producao`, `producao-remessas` | composição operacional vazia | P1 |
| FIN | Financeiro Premium | `/financeiro` | H07, A01 | PI | PF | financeiro, OFX, pagamentos | `financeiro-*`, `teste:fases` | capacidades e conferência pendentes | P0 |
| F1-01..04 | Caixa | `/financeiro#caixa` | F1-01 a F1-04, `f70b2bf` | PI | PF | sessões, ledger, RPCs | `teste:correcoes-homologacao` 19/19; capacidades confirmadas | capacidades presentes; F1-04 parcial e validação operacional pendente | P0 |
| FIN-OUTROS | Lançamentos, custos, contas, relatórios | `/financeiro#...` | sem referência específica | PI | PF | `financeiro`, `ofx` | `teste:fases` | captura e regras de relatório pendentes | P1 |
| A09-ACERTO | Acertos de motoboys | `/financeiro#caixa` | A09 PNG | PI | PF | `entrega`, RPCs de acerto | `teste:fases` | depende de capacidades financeiras | P1 |
| A11-FISC | Fiscal | `/fiscal` | A11 PNG | PI | PF | `fiscal` | `teste:fases` | captura autenticada pendente | P2 |
| A11-CONT | Contador | `/contador` | A11 PNG | PI | PF | financeiro, competência | `teste:fases` | captura autenticada pendente | P2 |
| A16-IMP | Fila de impressão | `/impressao` | A16 PNG | PI | PF | `impressao`, `impressao-etapas` | `teste:fases` | captura autenticada pendente | P2 |
| J1-PIX | Leitor PIX | `/api/public/pix/event` | auditoria J.1 | SR | DI | `pix-reader`, token | `verificar:auth` | candidato único ainda depende de homologação | P0 |
| A14-CLI | Clientes e CRM | `/clientes` | A14 PNG | PI | PF | `crm`, exportação | `teste:fases` | captura autenticada pendente | P2 |
| C3 | Campanhas | `/campanhas` | A14/C3 | PI | PF | `crm-fidelidade` | `teste:fases` | C2–C5 pendentes de validação | P2 |
| A13-PUB | Calculadora pública | `/calculadora` | A13 PNG | PI | PF | catálogo, loja | `teste:precificacao` | sem captura autenticada | P2 |
| A13-ORC | Orçamentos | `/orcamentos` | A13 PNG | PI | PF | `orcamentos` | `teste:fases` | sem captura autenticada | P2 |
| REC | Recorrentes | `/recorrentes` | sem referência | SR | PF | recorrência, criação atômica | `teste:fases` | sem referência específica | P2 |
| PARC | Parceiros | `/parceiros` | sem referência | SR | NT | formulário local | nenhum | sem referência e sem integração | P3 |
| A06 | Estoque de salgados | `/admin#estoque-salgados` | A06-01..08 | PI | DI | reserva, consumo, lotes | `teste:integracao`, `estoque-*` | INT-03, INT-04, flags de corte | P0 |
| A12-INS | Insumos, embalagens, fichas, fornecedores e compras | `/admin#...` | A12 PNG | PI | DI | `insumos`, fichas técnicas | `teste:insumos` | tabelas de composição vazias em homologação | P0 |
| E4 | Central de entregas | `/central-entregas` | relatório E4 | PI | AU | atribuição, rotas, localização | `teste:fases` | flag e cutover pendentes | P0 |
| MOTO | App Motoboy | `/motoboy` | A09, referência oficial | PI | AU | GPS, RPCs E5, notificações | `teste:fases`, testes E4/E5 fora do npm | rota legada ainda grava direto em `pedidos` | P0 |
| SITE | Vitrine, carrinho, checkout e conta | `/`, `/carrinho`, `/checkout`, `/conta`, `/combo`, `/pedido/$id` | identidade pública aprovada | PV | PF | criação atômica, PIX, fidelidade | `homo-cliente-02`, `teste:criacao` | validação autenticada e PIX pendente | P1 |
| AUTH | Login e recuperação | `/auth`, `/redefinir-senha` | incidente 348fd86 | PV | PF | Supabase Auth, redirecionamento por papel | `verificar:auth`, `teste:seguranca` | validação final no alias oficial pendente | P0 |
| INFRA | MCP, versão, OAuth, PIX webhook | `/mcp`, `/api/versao`, `/.well-known/*` | protocolos aprovados | SR | PF | handlers server-only | `verificar:flags`, `verificar:auth` | sem UI; acesso ao alias exige login Vercel | P1 |
| PREV-ADM | Prévias com AdminShell | `/preview/comercial/*`, `/preview/estoque-*`, outros | C1–C5, A05/A06, H07 | DE | NT | dados ilustrativos | DOM 1920 × 1080 | paleta legada em prévias comerciais; não são evidência operacional | P2 |
| PREV-NAV | Prévias com navegação própria | `/preview/l1-*`, `/preview/producao-painel`, `/preview/pedidos-atendente-v2` | L1/H01 histórico | DE | NT | fixtures locais | DOM sem menu duplicado | tema antigo preservado; fora do padrão A01 | P2 |
| PREV-PUB | Prévias públicas isoladas | `/preview/*` demais | R2-B e propostas antigas | DE | NT | memória/localStorage | nenhum dirigido | exemplos ilustrativos; não representam ERP operacional | P3 |
| PREV-L2 | Prévias L2 | `/preview-l2-*` | H01/H02/H07 | PI | NT | componentes reais com fixtures | DOM 14 px e alertas 100%/30 s | não substituem validação autenticada | P2 |

### Matriz de ação, arquivos e autorização

| Código | Arquivos envolvidos | Dependências/permissões | Correção recomendada | Autorização | Checkpoint |
| --- | --- | --- | --- | --- | --- |
| MENU | `admin-shell.tsx`, `admin-shell.css`, `use-navegacao-administrativa.ts`, `__root.tsx` | sessão, `admin`/`atendente` | manter fonte única; validar admin/atendente em F5, direto e logout/login | sem alteração de layout; apenas conferência | `330fcdd` |
| A01/A01.1 | `admin.tsx`, `dashboard-a01.css`, `lib/dashboard-a01*.ts`, `tarefas-a01.ts` | admin e staff listado | captura autenticada e conferência de responsáveis | conferência do proprietário | `45bec98`, `fc29bf8` |
| A02 | `neia-inteligencia.tsx`, `lib/neia-inteligencia.ts`, `neia-recomendacoes*.ts` | A02.1.2 publicada; A02.2/A02.3 bloqueadas | aprovar A02.1.2 e decidir A02.2/A02.3 | decisão do proprietário para novas fases | `1a83c38`, `ab76528` |
| H02/F1-09/H02-AT | `central-pedidos.tsx`, `pedidos-h02.ts`, `recebimento-retirada.ts` | admin/atendente; homologação operacional | validar fluxo real e relatórios/exportações | homologação manual | `3422932`, `330fcdd` |
| A05/A06/A12 | `admin.tsx`, `salgados-admin.tsx`, `lib/estoque.ts`, `reserva-integracao.ts` | flags de corte, migration 0129, RPC de lotes, fichas técnicas | consolidar migration/RPC e carregar composição operacional | autorização expressa de banco | `36cc5a0`, `fc29bf8` |
| F1-05..08 | `pdv.tsx`, `pdv-recebimento.ts`, `pdv-venda-atomica.ts` | 0144 ligada por exceção; gates de criação | homologar os checkpoints locais P0 e compactação | publicação autorizada | `8677566`, `e6c8aab` |
| FIN/F1-01..04 | `financeiro.tsx`, `premium.css`, `lib/financeiro.ts` | capacidades confirmadas, ledger | validar quatro telas do Caixa; F1-04 permanece parcial | conferência operacional autorizada | `f70b2bf`, `ab76528`, E01 |
| A09/A09-ACERTO/E4/MOTO | `acertos-motoboy.tsx`, `central-entregas.tsx`, `motoboy.tsx`, `central-atribuicao.ts` | `VITE_NEIA_MOTOBOY_RPC`, `VITE_FF_ATRIBUICAO_TX`, cutover | migrar rota legada para RPCs E5 e validar acerto | janela de cutover autorizada | `65ee2cf` |
| A11/A16 | `fiscal.tsx`, `contador.tsx`, `impressao.tsx`, `admin.tsx` | admin/financeiro/contador/produção | captura autenticada e conferência de identidade | conferência do proprietário | `fc29bf8` |
| J1-PIX/SITE/AUTH | `pix-reader.ts`, `checkout.tsx`, `session.ts`, `api/public/pix/event.ts` | token de dispositivo, Supabase Auth, PIX real | homologar leitura PIX e login no alias oficial | homologação manual; nada em produção | `cd2bf59`, `ab76528` |
| H06/C3/PREV-ADM | `preview/comercial/*`, `resultados.css`, `pesquisas-reclamacoes.css`, `sugestoes.css` | prévia com dados ilustrativos | substituir paleta legada e validar C2–C5 como um grupo | nova aprovação de layout | `fc29bf8` |
| PREV-NAV/PREV-PUB/GESTAO | `preview/l1-*`, `preview.tsx`, `styles-preview.css`, `gestao.tsx` | páginas históricas | manter fora da homologação ou redesenhar com aprovação | decisão do proprietário | `fc29bf8` |
| Suíte legada | `scripts/correcoes-homologacao.test.mjs` | somente leitura local | 5 asserções textuais trocadas por asserções semânticas | mudança de teste local autorizada | E01 |

## Grupo 6 — Plano definitivo de conclusão

### 1. O que está realmente concluído

- Os 28 PNGs originais, a galeria e a aprovação `62e9660` estão íntegros e
  versionados; nenhuma referência foi substituída pela tela atual.
- O menu lateral aprovado em `07b96de` está preservado; a decisão de
  visibilidade tem fonte única em `use-navegacao-administrativa.ts`, sem
  habilitação manual por rota.
- A tipografia do menu é definida em um único arquivo
  (`admin-shell.css`) e medida em 14 px nas rotas com `AdminShell`.
- Os menus duplicados nos previews com navegação própria foram eliminados.
- O P0 financeiro local está corrigido e verificado por 35 + 38 asserções:
  confirmação independente, adiantamento vazio, valor recebido e saldo
  preservados.
- O PDV compacto e o Financeiro/Caixa A01 estão implementados localmente nos
  checkpoints `e6c8aab` e `f70b2bf`.
- O padrão de alertas aprovado (ativo, 100%, 30 s, toque seguido de voz) está
  implementado e preserva preferências individuais.
- Os núcleos canônicos de Pedidos, Financeiro, Estoque e Néia estão separados
  em `src/lib`; RPCs, ledger e contratos atômicos foram preservados.

### 2. O que está implementado parcialmente

- Integrações de Pedidos, Financeiro, Estoque e Néia: núcleos reais existem,
  mas dependem de cutover, capacidades ou validação operacional.
- H02/Central, Caixa F1-01 a F1-04, Estoque A06, A12, A09 e App Motoboy.
- A ligação das referências F1 ao código está feita, mas nenhuma captura em
  1920 × 1080 de rota autenticada foi registrada.
- A suíte `correcoes-homologacao.test.mjs` passa 19/19 após E01; as cinco
  asserções obsoletas foram convertidas em verificações semânticas.

### 3. O que está incorreto

- ~~Tema legado `erp-dark.css` com `#0b0a08`/`#151412`/`#d4a94a` convivendo com
  A01~~ — **corrigido em E01**: `erp-dark.css` é a camada canônica A01.
- ~~`:root` duplicado entre `styles.css` e `styles-preview.css`~~ — **corrigido
  em E01**: preview escopado em `html:not(.erp-admin)`.
- ~~Fundos amarronzados e degradês dourados em prévias~~ — **corrigido em E01**
  por compatibilidade de alta especificidade, preservando receita dourada e
  margem verde.
- ~~Tokens A01 duplicados entre `visual-v01.css` e `dashboard-a01.css`~~ —
  **corrigido em E01**: aliases com fallback literal.
- Matriz v01 anterior contradiz o código ao dizer que F1-05..F1-10 dependem de
  autorização para integração; a integração já existe nos checkpoints locais.
- Rota legada do App Motoboy ainda grava diretamente em `pedidos`.
- Sem sincronização automática entre Central e Atendente
  (`sincronizacao-paineis.ts:9-16`).

### 4. O que ainda não foi implementado

- Carregamento da composição operacional de fichas técnicas em homologação.
- Cutover completo do App Motoboy para as RPCs E4/E5.
- Relatórios e exportações finais da H02.
- Atribuição dedicada de responsável e prioridade nas recomendações da Néia.
- Capturas autenticadas da matriz completa de perfis e rotas reais.
- ~~Asserções semânticas substituindo as cinco verificações textuais antigas~~ —
  **concluído em E01**; permanece a conferência operacional autenticada.

### 5. O que depende de decisão do proprietário

- Aprovação expressa dos checkpoints locais de 29/11 (`8677566`, `e6c8aab`,
  `f70b2bf`, `330fcdd`) e da Fase 1 como um todo.
- Conferência manual de admin e atendente em navegação, F5, acesso direto,
  logout/login e carregamento da sessão.
- Aceite de C2–C5, A02.1.2/A02.2/A02.3 e do destino das prévias L1 antigas.
- Definição sobre divergências do catálogo comercial e sobre a retirada
  homologada em F1-09.
- Autorização de publicação na branch e no alias oficiais.

### 6. O que depende de alteração autorizada no banco

- Migration 0129 e histórico canônico da RPC `movimentar_lote_salgado`.
- Carregamento de `fichas_tecnicas`, `ficha_itens` e
  `pedido_item_componentes`.
- Capacidades `executar_financeiro` e `conferir_caixa` no usuário admin de
  homologação — **já confirmadas em E01**; nenhuma alteração foi necessária.
- Cutover de flags `VITE_NEIA_MOTOBOY_RPC`, `VITE_FF_ATRIBUICAO_TX`,
  `VITE_FF_RESERVA_ATOMICA` e `VITE_FF_CONSUMO_RESERVA`.
- Nenhuma alteração em produção; nenhuma reaplicação de `20261128071003`.

### 7. O que impede a utilização real do ERP

1. Os quatro checkpoints locais não estão publicados no alias oficial.
2. Capacidades financeiras confirmadas; falta a conferência operacional do
   fechamento de caixa e a validação da F1-04.
3. Estoque não tem composição operacional carregada em homologação.
4. Entregas dependem de cutover e ainda possuem rota legada com escrita direta.
5. Não há validação autenticada de admin/atendente nem capturas das rotas reais.
6. O alias oficial exige login do Vercel para conferência; o proprietário
   precisa abrir a sessão manualmente, sem compartilhar credenciais no chat.

### 8. Ordem recomendada de correções

1. **P0 — segurança e integridade:** capacidades financeiras, RPC/migration de
   lotes, composição operacional e publicação dos 35 + 38 asserções do P0 PDV.
2. **P0 — operação crítica:** cutover do App Motoboy e unificação da escrita em
   RPCs E4/E5.
3. **P1 — estrutura visual única:** concluído em E01; resta apenas a conferência
   manual das telas e prévias após a publicação autorizada.
4. **P1 — navegação e perfis:** validar menu, F5, acesso direto, logout/login e
   persistência para admin e atendente; corrigir apenas a causa estrutural
   encontrada.
5. **P1 — homologação funcional:** Central, Caixa, Estoque e Néia em rotas
   reais, com capturas 1920 × 1080 e matriz por perfil.
6. **P2 — limpeza e testes:** prévias L1/R2-B, suíte legada e documentação de
   aprovação.

### 9. Dependências entre etapas

- A publicação dos checkpoints locais depende de autorização, build limpo com
  `.vercel/.env.preview.local`, marcador `0144` autorizado e barreiras locais.
- A homologação financeira depende das capacidades de caixa e do ledger
  preservado; não depende de nova regra financeira.
- A homologação de estoque depende de migration/RPC e da carga de composição.
- A homologação de entregas depende do cutover do App Motoboy e da sincronização
  entre painéis.
- A aprovação final depende da conferência manual do proprietário no alias
  oficial; nenhum teste local a substitui.

### 10. Estratégia de homologação e publicação

1. Base local congelada em `04023b7`; E01 registrou o diagnóstico e a
   consolidação em checkpoint documental próprio.
2. Integrar os quatro checkpoints na branch oficial `resgate-visual-h01-h07-codex`
   somente após conferir a base remota e coordenar com Codex; sem force push.
3. Aplicar alterações de banco/capacidades em homologação
   `lflzlcqinarrcgncafol` com destino declarado e barreira
   `scripts/ambiente-seguro.mjs`; nunca em `ruioyioynwwwiqbjznoa`.
4. Refazer build local com `NEIA_AMBIENTE=homologacao`, `VITE_DEMO_PREVIEW=0` e
   marcador `0144` autorizado; rodar testes dirigidos e barreiras de bundle.
5. Publicar somente no endereço oficial já existente, com janela combinada e
   registro documental; não criar novo projeto nem endereço.
6. Conferir com o proprietário, em sessão manual, a matriz autenticada e os
   cenários P0; registrar capturas, commits, tags e checkpoint de aprovação.
7. Manter produção protegida; qualquer publicação em produção exige
   autorização expressa e janela própria.

## Resultado do check-up

Este diagnóstico não declara aprovação definitiva. Ele estabelece a situação
real: existe um único ERP, com núcleos canônicos preservados e correções locais
prontas, mas ainda com bloqueios de homologação, integração, identidade visual
e validação autenticada. Nenhuma correção de código, flag, banco, push, deploy
ou merge foi executada nesta rodada do check-up.

A seção abaixo registra a continuação E01.1, já com correções locais e
checkpoints versionados.

## Atualização E01.1 — 30/11/2026

Base congelada `11c4dd8` (`checkpoint-consolidacao-visual-e01-2026-11-30`),
worktree `C:\workspace\neia-consolidacao-visual-funcional-v01`, branch local
`consolidacao-visual-funcional-v01`, servidor `http://127.0.0.1:8172`.
Checkpoints locais, sem push/deploy/merge:

| Checkpoint | Commit | Tag | Escopo |
| --- | --- | --- | --- |
| E01.1-VISUAL | `26677f0` | `checkpoint-e01-1-visual-2026-11-30` | remapeamento A01 em `html.erp-admin`, âncoras com `scroll-margin-top`, cores compartilhadas, rótulos do Caixa |
| E01.1-PDV | `fa044b1` | `checkpoint-e01-1-pdv-2026-11-30` | altura fixa dos cartões, rolagem independente, rodapé com total/resumo/botão, aviso único, ensaios de interface |
| E01.1-DIAGNÓSTICO | `cea0b60` | `checkpoint-e01-1-diagnostico-2026-11-30` | leitura somente SELECT em homologação e registro das divergências |
| E01.1-ROLAGEM | ver tag | `checkpoint-e01-1-rolagem-2026-11-30` | cadeia de altura do AdminShell travada ao viewport, painel da comanda crescendo com o conteúdo, rolagem real por mouse em 1755 × 831 e 1920 × 1080, `+ Dividir pagamento` em A01 |

O commit do checkpoint E01.1-ROLAGEM é o apontado pela tag
`checkpoint-e01-1-rolagem-2026-11-30` (`git rev-parse
checkpoint-e01-1-rolagem-2026-11-30`); nenhuma tag foi enviada.

### Evidências e causas corrigidas

- **PDV/catálogo:** `grid-auto-rows: auto` + `align-content: normal` esticavam a
  única linha da grade até o fundo da coluna. Agora `grid-auto-rows:
  minmax(186px, auto)`, `align-content: start` e botão com `justify-content:
  flex-start`. Ensaio em 1440 × 1000: 186 px por cartão e 96 px de foto em
  `Todos` (8), `Fritos` (2), `Assados` (3), `Pastéis` (1), `Congelados` (1),
  `Combos` (1) e nas pesquisas de um/dois produtos; quatro colunas em desktop,
  duas no mobile, tipografia inalterada (14 px nos botões, conforme
  `l1-a-legibilidade.css:95`).
- **PDV/rolagem:** `.pdv-grade` passou a `grid-template-rows: minmax(0, 1fr)` e o
  painel interno recebeu altura útil. `Total do pedido`, resumo financeiro e
  `Registrar pedido` saíram do painel rolável e ficaram no rodapé sticky da
  comanda. Ensaio com 8 itens: a coluna chega ao fim do scroll e os três blocos
  permanecem dentro da viewport no topo e no fim; foco por teclado e toque no
  cartão confirmados; alvos de 44 px preservados.
- **Mensagem duplicada:** removido o `<li>` repeating; resta apenas o aviso no
  cabeçalho da comanda.
- **Pagamentos:** 11 cenários reais passaram (retirada sem pagamento, Pix,
  dinheiro, crédito/débito como forma prevista, parcial, múltiplo, troco R$
  5,10, caixa fechado e falha de aceite) com payload da RPC atômica conferido.
  As asserções antigas, escritas para atalhos que não existem mais e para o
  rótulo `Saldo restante` em retirada sem adiantamento, foram atualizadas para
  os controles e rótulos canônicos atuais.
- **Visual:** resíduos âmbar/marrom convertidos aos tokens A01 somente dentro de
  `html.erp-admin`; `ERP_COLORS` usa `#ffd252`; âncoras de Fiscal e de outras
  rotas com `scroll-margin-top: 104px` para não ficarem sob o cabeçalho sticky.
  Menu aprovado, 224 px, ordem, item ativo e identidades públicas intactos.
- **Caixa:** fundo contínuo e entradas/saídas preservados; rótulo `Caixa aberto`
  quando há sessão; botões `Registrar sangria` e `Registrar suprimento`.

### Bloqueio de rolagem — conferência autenticada do proprietário

O proprietário confirmou como corrigidos cartões uniformes, compactação por
categoria, ausência de espaços vazios e de mensagem duplicada e menu lateral
consistente. Permaneceu o bloqueio da coluna direita na captura real de
aproximadamente 1755 × 831: resumo financeiro cortado e `Registrar pedido` fora
da área visível.

Antes de alterar o código foram conferidos commit servido (`cea0b60`),
correspondência do bundle executado com `fa044b1`, inexistência de servidor
antigo e as dimensões reais do viewport. O ensaio anterior usava um dublê do
`AdminShell` e 1440 × 1000, por isso não reproduziu a falha.

Causas encontradas na cadeia real do `/pdv`:

1. `html.erp-admin` e `body.erp-admin` recebem a classe, mas a regra de altura
   era aplicada apenas a `body.erp-admin`; o `SidebarProvider` (`min-h-svh`) e o
   `SidebarInset` cresciam para 1296 px dentro de um `<main>` de 831 px com
   `overflow: hidden`, empurrando o rodapé para fora da viewport.
2. O painel interno da comanda usava `flex: 1 1 auto; min-height: 0`, encolhendo
   para a altura da coluna. Assim, o `position: sticky` do rodapé ficava preso
   ao fim da caixa do painel e subia junto com a rolagem: com pagamentos
   múltiplos o total chegava a `top: -116px`.

Correção restrita ao PDV: o `<main>` da moldura, o `SidebarProvider` e o
`SidebarInset` passaram a `flex` + `height: 100%` + `min-height: 0` + `overflow:
hidden`; o painel da comanda passou a `flex: none; min-height: 100%`, preservando
o rodapé sticky no fim do conteúdo rolável. `+ Dividir pagamento` passou de azul
para o dourado A01 `#ffd252`. Nenhuma regra financeira, flag, permissão ou dado
remoto foi alterado.

O ensaio `e01-1-pdv-layout-interface.test.mjs` agora usa o `AdminShell` real, a
cadeia de `src/routes/__root.tsx` e as duas dimensões observadas. A rolagem é
feita com `mouse.wheel` sobre a coluna direita, comprovando alteração efetiva de
`scrollTop` e acesso ao último campo; o teste cobre comanda vazia, um e vários
produtos, dinheiro, Pix, pagamentos múltiplos e retirada, com `Registrar pedido`
visível antes, durante e depois da rolagem e desabilitado com a comanda vazia.
Nenhum pedido real foi registrado.

### Diagnóstico remoto (somente leitura)

Homologação `lflzlcqinarrcgncafol`, sempre com `--project-ref` explícito atrás
da barreira. Produção não foi acessada. Resultado: 26 sabores canônicos com
`produto_id = null` (o “0 cadastrados” conta vínculos, não registros), 31
produtos, `fichas_tecnicas`/`ficha_itens`/`pedido_item_componentes` vazias,
`precificacao_config` ausente (`42P01`), `config_entrega` sem linha e
`loja_config` com retirada 40–60 e entrega 60–90. A mínima R$ 6,00 e o acréscimo
de 10 min com assados não estão comprovadamente ativos no resumo. Detalhes e
SQLs de leitura em `e01-1-diagnostico.md`.

### Pendências E02–E08

Numeração proposta para as frentes seguintes, sujeita a confirmação do
proprietário; nenhuma foi iniciada nesta etapa.

| Etapa | Pendência | Dependência |
| --- | --- | --- |
| E02 | Pagamentos e fechamento de caixa, contratos 0144/0145 e F1-04 | sessão autenticada; sem nova regra financeira |
| E03 | Central da Atendente, aceite/recebimento e sincronização com o PDV | homologação manual; F1-09 depende de pedido controlado autorizado |
| E04 | Entregas e App Motoboy: cutover E4/E5 e fila/rota/mapa | janela combinada; rota legada ainda grava em `pedidos` |
| E05 | Estoque e produção: 26 sabores × 31 produtos, embalagens 15-20-25, vínculos oficiais, fichas técnicas e o caso `3x Mini Esfiha de Carne 20un` exibido como `Total: 3 salgados` | decisão comercial e carga autorizada; nunca reaplicar 0128 |
| E06 | Fiscal, Contador, Impressão e RH; insumos, fornecedores e configurações; sobreposição de cabeçalho | conferência autenticada das rotas |
| E07 | Fila de produção com 22 trabalhos, TANCA TP-550 USB e HP Smart Tank 584 | conferência operacional e impressão autorizada |
| E08 | Néia Inteligência: 24 sabores sem lote, responsável/prioridade das recomendações | decisão do proprietário |

Permanecem bloqueantes: publicação autorizada na branch/alias oficiais,
conferência manual de admin/atendente em F5, acesso direto, logout/login e
capturas 1920 × 1080. Capacidades `executar_financeiro`, `conferir_caixa` e
`receber_pagamento` continuam confirmadas e não foram concedidas novamente.

### Validação E01.1

`npx tsc --noEmit` limpo; consolidação visual 8/8; grupo 1 7/7;
`teste:correcoes-homologacao` 19/19; `teste:fases` 134/134;
`teste:pdv-0144-integracao` 25 asserções; `teste:pdv-correcoes-p0` 35 asserções;
`teste:pdv-estado-interface` 11 cenários; `teste:e01-1-layout-pdv` 5 cenários com
estilos computados e interação real, incluindo a matriz operacional de 14
combinações (7 em 1755 × 831 e 7 em 1920 × 1080) com rolagem por mouse.
`npx tsc --noEmit` segue limpo. `npm run build:homolog` concluído com
`.vercel/.env.preview.local`, `VITE_DEMO_PREVIEW=0`, `NEIA_AMBIENTE=homologacao`
e `NEIA_EXCECAO_0144=2026-11-28-autorizada`: 401 arquivos verificados, 12
referências a homologação, 0 a produção, chave publishable oficial íntegra e
bundle limpo. O artefato local `node-server` foi reconstruído com o mesmo
arquivo de homologação (400 arquivos verificados) e o servidor em
`http://127.0.0.1:8172` permanece ativo; `/api/versao`, `/admin`, `/pdv` e
`/auth` responderam 200 e o CSS servido contém as duas regras da correção.
Nenhuma publicação foi feita. Aguarda-se conferência manual autenticada do
proprietário nas duas dimensões antes de qualquer publicação.

### Atualização H02 — modal “Detalhes do pedido” (30/11/2026)

Escopo exclusivo do modal de detalhes da Central de Pedidos. A causa era a largura
fixa de 52 rem compartilhada com os diálogos de aceite/cancelamento: em 1920 ×
1080 o modal media 832 px, enquanto a tabela do ledger com nove colunas e
`min-width: 560px` + `overflow-x: auto` chegava a `scrollWidth` 970 px. A aba
Pagamento, portanto, exigia rolagem lateral.

A correção aplica a classe `h02-dialogo-detalhes` somente à ação `detalhes`,
amplia o modal para `min(calc(100vw - 3rem), 80rem)` e remove a rolagem lateral
do painel. Os cards usam `auto-fit`/`minmax`, com 190 px no resumo, 200 px nos
campos financeiros e 170 px no resumo do ledger; a tabela passa a
`table-layout: fixed`, `min-width: 0` e quebra de palavras nas 9 colunas. As
cinco abas e os três botões permanecem intactos. Nenhum cálculo, ledger,
permissão, flag ou dado remoto foi alterado.

Arquivos alterados: `src/components/admin/pedidos-h02.tsx`,
`src/components/admin/pedidos-h02-detalhes.tsx`,
`src/components/admin/pedidos-h02.css`, `package.json`,
`scripts/h02-detalhes-modal-interface.test.mjs`, três dublês em
`scripts/fixtures/` e o banco isolado em `src/isolated-h02-detalhes/`.

Validação: `npm run teste:h02-modal-detalhes` passou em 1920 × 1080 e 1366 ×
768, nas cinco abas, com modal de 1280 px, `scrollWidth <= clientWidth`,
rolagem vertical disponível e 9 colunas do ledger preservadas; `npx tsc
--noEmit`, `node --test scripts/pedidos-h02.test.mjs`, `teste:central` e
`teste:pdv-estado-interface` passaram; `npm run build:homolog` verificou 401
arquivos, 12 referências a homologação, 0 a produção e chave publishable íntegra.

Checkpoint local: tag `checkpoint-h02-detalhes-modal-2026-11-30` (commit
apontado pela tag, consultável com `git rev-parse
checkpoint-h02-detalhes-modal-2026-11-30`). Nenhuma tag foi enviada, nem houve
push, deploy, merge, migration ou escrita remota. Pendem a conferência manual e
a autorização expressa para publicação.

### Publicação controlada em homologação — 30/11/2026

O proprietário autorizou a publicação exclusiva em homologação após conferência
manual autenticada. Evidências registradas:

- rolagem independente do PDV, cartões compactos e `Registrar pedido` acessível;
- modal “Detalhes do pedido” expandido, sem rolagem horizontal;
- pedido nº 1016 registrado pelo PDV e aceito automaticamente na Central;
- pagamento em dinheiro de R$ 94,90, dinheiro entregue de R$ 100,00 e troco de
  R$ 5,10;
- ledger e extrato do Caixa conferidos; saldo anterior de R$ 319,80 atualizado
  para R$ 414,70.

Estas evidências não declaram homologação integral do PDV nem da E01.1. A
pendência de nomenclatura “Pagamento online (confirmação)” em pagamento
presencial em dinheiro continua registrada para investigação posterior, sem
alteração de registros históricos nesta publicação.

Verificações pré-publicação:

| Verificação | Resultado |
| --- | --- |
| HEAD/árvore | base de código `a22fcce`, árvore limpa; checkpoints anteriores preservados |
| Comparação com a oficial | `merge-base` igual a `65ee2cf`; a branch oficial é ancestral da consolidada; sem alterações concorrentes ou conflitos |
| Commit publicado anterior | `65ee2cf` (`Registra publicação da classificação do fluxo financeiro [skip vercel]`) |
| 28 layouts originais | `catalogo.json` com 28 entradas, 28 índices e 28 IDs únicos; 28 PNGs presentes no `HEAD` |
| Barreiras | `teste:seguranca` 32/32; `seguranca:destino --project-ref lflzlcqinarrcgncafol` autorizado; `verificar:publicacao` aprovou destino, flags, `/auth/v1/settings` HTTP 200 e bundle limpo (401 arquivos, 12 referências a homologação, 0 a produção, chave publishable íntegra) |
| Contratos 0144/0145 | 0144 permanece ligada no env oficial sob a exceção já autorizada em 28/11/2026 (`NEIA_EXCECAO_0144=2026-11-28-autorizada`); nenhuma flag ou exceção nova foi criada. A 0145 canônica `20261128071003` já está no histórico remoto e não foi reaplicada |
| Migrations | nenhum arquivo em `supabase/migrations` ou `drizzle/migrations` mudou entre `65ee2cf` e a base consolidada; leitura somente leitura em `lflzlcqinarrcgncafol` confirmou a versão mais recente `20261128071003`; nenhuma migration adicional é necessária para esta publicação |
| Reversão | preparada como commit de árvore idêntica a `65ee2cf`, com pai no commit publicado, sem `force push` |

A publicação usa somente `lflzlcqinarrcgncafol`, `VITE_DEMO_PREVIEW=0`,
`NEIA_AMBIENTE=homologacao` e o alias fixo
`https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app`.
Nenhum push, deploy, merge, migration ou escrita remota foi feito antes destas
verificações. Produção `ruioyioynwwwiqbjznoa` não foi alterada nem acessada para
escrita.

---

## Consolidação visual/funcional v01 — E02.1 e E02.2 (checkpoints locais)

Base congelada `c78c99c`; worktree
`C:\workspace\neia-consolidacao-visual-funcional-v01`; branch isolada
`consolidacao-visual-funcional-v01`. Nenhum checkpoint desta sequência foi
publicado ou enviado via `push`.

| Etapa | Commit/tag | Escopo local |
| --- | --- | --- |
| E02.1 | `b3dcf65` | integração Cadastro/Combos × Estoque × PDV × Produção; falha fechada sem composição; pedido `#1022` sem composição retroativa |
| E02.2 | tag `checkpoint-e02-2-modalidades-vinculos-2026-11-30` | modalidades A–E, seletor universal de quantidade, vínculos manuais por `sabor_chave`, estoque único e capturas locais |

Regras E02.2 verificadas: mínimo 50 e passo 50 em A/B, composição
`13, 12, 9, 8 e 8`, bloqueio de 49 e de mistura de categorias, múltiplos combos
de categorias distintas, congelados de 1 e 17 unidades, refrigerantes por
unidade, edição da comanda preservando quantidade física, consumo compartilhado
por sabor e indisponibilidade bloqueante. Sem inferência automática: as cinco
sugestões nominais exigem confirmação explícita.

Validações locais: `teste:pdv-modalidades-e02-2` 21/21,
`teste:combo-cadastro-e02-1` 11/11, regressões de produção/central/integração,
typecheck, ESLint sem erros nos arquivos novos/formatados,
`build:homolog` com `0144=off` e bundle limpo (402 arquivos, 0 referências a
produção), `verificar:publicacao` com env temporário `0144=off` aprovando
destino, flags, autenticação HTTP 200 e bundle. O desvio de formatação
preexistente em `pdv.tsx`/`admin.tsx` já estava presente em `b3dcf65`.

Bloqueios remanescentes: migrations `0129`/`0133` não aplicadas e sem
reconciliação de histórico; integração de `estoque-operacional-vinculos` sem
autorização; persistência de componentes depende de contrato autorizado;
configuração remota da flag `0144` pendente de confirmação. Publicação em
homologação e homologação integral dependem de conferência manual e aprovação
do proprietário. Produção `ruioyioynwwwiqbjznoa` permanece intocada.

---

## Consolidação visual/funcional v01 — E02.3 (checkpoint local)

Base `66b67861c0b95a13f8d4af868ceb72add6ddb657`; checkpoint previsto
`checkpoint-e02-3-cadastro-comercial-pdv-2026-11-30`. Escopo concluído em
código local, sem push, deploy, migration ou escrita remota:

| Área | Situação local |
| --- | --- |
| Seletores | matriz passo/digitação corrigida no catálogo e na comanda |
| Venda por sabor | preço por 50, foto, disponibilidade e bloqueios; sem avulso em Todos |
| Monte seu Combo | totalizador inteiro, progresso, preço e rascunho por categoria |
| Comanda | composição detalhada, edição específica e revalidação completa |
| Congelados | 26 sabores, filtros, preço próprio, mesmo estoque e sem fritura |
| Cadastro de Produtos | formulário único, vínculo manual, modalidades e estoque segregado |
| Combos | formulários fixo/personalizado distintos, status e sem botões TESTE |
| Modalidades | regras A–E e preços independentes por categoria/exceção |
| Pagamentos/alertas | contratos preservados; parcial e saldo vermelho; alerta reposicionado |

Validações: 24/24 PDV E02.3, 9/9 cadastro E02.3, 11/11 E02.1, 134/134 fases,
25 asserções 0144, 38 pagamento posterior, 35 P0, 11 interface financeira,
produção/central/integração, 8/8 consolidação visual, typecheck e barreiras de
segurança. Build local com `0144=off`: 406 arquivos, zero referência à produção;
bundle `index-BZzHemtr.js` em `http://127.0.0.1:8172/`.

A homologação manual continua **pendente**: a sessão da cópia local de perfil
expirou e novas capturas autenticadas não foram produzidas sem credenciais.
Também permanecem pendentes `0129`/`0133`, integração autorizada da branch de
vínculos, persistência canônica e transporte de componentes no contrato 0144.
O pedido `#1022`, os preços remotos e Production não foram alterados.

## Consolidação visual/funcional v01 — E02.5 (checkpoint local)

Base `1999c4151acba6f8a248ca6fb8d4296573455925`; checkpoint previsto
`checkpoint-e02-5-pdv-estoque-cardapio-2026-12-01`. Escopo concluído em código
local, sem push, deploy, migration ou escrita remota:

| Área | Situação local |
| --- | --- |
| PDV aprovado | layout E02.4 preservado; rolagem independente, bloqueio agregado, mensagens atual/solicitado/restante, totalizador verde |
| Porções de 50 | 1 comercial = 50 físicos; seletor com centro não digitável; comanda agrupada `2 × 50 un.`; reserva/movimentação de 1.000 |
| Seletores | matriz Monte/Venda/Congelados/Combos/Refrigerantes por passo e digitação |
| Admin | 7 abas com CTA único, formulário compacto com foto, dados técnicos secundários, promoções fora do formulário |
| Estoque de Salgados | 4 indicadores + pendências, tabela por sabor, visões diária/semanal/mensal/data (margem 100), sem liberar reservas futuras na diária |
| Estoque único | canônico lote/reserva com `comercialDisponivel`; não cadastrado ≠ zerado; FEFO/perdas/inventário/auditoria preservados |
| Combos prontos | 25 combos (5 por categoria), 50 físicos, preços de referência, `sabor_chave`, inativos até aprovação |
| Cardápio digital | mesma fonte canônica do Admin/PDV; disponibilidade por canal; estoque/reservas compartilhados; sem dados internos |
| Segurança | Admin não ativa combo na primeira vez; ativação inicial só no PDV com validação completa |

Validações: 18/18 E02.5 (inclui 7 testes de canais/permissões), 24/24 PDV
modalidades, 11/11 combos, 9/9 cadastro comercial, regressões financeiras
30+25+38+35+wrapper, typecheck limpo. Builds de homologação (406 arquivos, 0
produção) e local `node-server` (407 arquivos, 0 produção); servidor
`http://127.0.0.1:8172/` com bundle final `index-Cmkc0Q-E.js`, rotas
`/api/versao`, `/pdv`, `/admin` e `/` em 200. Lint: 3 erros novos
`no-explicit-any` corrigidos em `pdv.tsx`; 6 arquivos novos + `combo.tsx`
com `eslint` exit 0; débito `prettier` legado registrado no relatório (não
formatado por regra de preservação).

A homologação manual continua **pendente** (capturas autenticadas exigem
sessão do proprietário). `0146` está preparada e **não aplicada**, com plano em
`docs/projeto-diretor/consolidacao-visual-funcional-v01/plano-migrations-e02-5.md`;
`0129`/`0133` seguem não aplicadas e os componentes bloqueados no `0144`. Sem
alterações no pedido `#1022`, nos preços remotos ou em Production.

## Consolidação visual/funcional v01 — E02.7 (checkpoint local)

Base `d68702b`; commits locais `f7ea044`, `184c7e7`, `ce1efd8`, `44817d2`.
Relatório completo em
`docs/projeto-diretor/consolidacao-visual-funcional-v01/relatorio-e02-7.md`.

| Área | Situação local |
| --- | --- |
| Cardápio digital | preço oficial por porção de 50 (nunca R$ 0,85/un), combos com descrições oficiais, disponibilidade por categoria e estoque canônico |
| Checkout | venda avulsa de salgado preparado falha fechado, inclusive legado sem composição; preços revalidados no servidor |
| Cadastro | janela compacta, 7 abas, canais PDV/cardápio e modalidades reais na tabela |
| Combos prontos | filtro por categoria, composição consultável, estados claros |
| Promoções | “Ativa”, “Configurada — fora do período”, “Sem preço promocional”, “Promoção inativa”, “Produto indisponível” |
| Estoque | 4 indicadores na largura, Detalhes alinhado, não cadastrado ≠ zerado, totalizadores e filtro “Só quem precisa fabricar” |
| Paleta E02.7 | classe escopada `.e02-7-paleta` somente nas raízes do Cadastro e do Estoque |
| Preços de referência | fonte única `PRECOS_REFERENCIA_POR_CATEGORIA_SABOR` (42,50 / 45 / 50 / 54 / 54 por 50) |

Validações: 15/15 E02.7, 18/18 E02.5, 24/24 PDV modalidades, 11/11 combos,
9/9 cadastro comercial, typecheck limpo, `npm run build` limpo (0 referências
de produção) e servidor `http://127.0.0.1:8172/` com `/` e `/api/versao` em 200.

`0129`/`0133`/`0146` seguem **não aplicadas**; integração não declarada
concluída. Sem push, deploy, migration remota, escrita remota ou alteração em
Production.
