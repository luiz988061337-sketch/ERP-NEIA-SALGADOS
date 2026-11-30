# E01 — Consolidação visual e funcional (A01)

Data: 30/11/2026. Etapa local, sem push, deploy, merge, migration, escrita
remota, alteração de flags, permissões ou regras financeiras.

## Base e preservação

| Item | Valor |
| --- | --- |
| Worktree | `C:\workspace\neia-consolidacao-visual-funcional-v01` |
| Branch local | `consolidacao-visual-funcional-v01` |
| Base | `04023b7` (`Registra check-up integral visual, funcional e operacional`) |
| Checkpoints preservados | `9108a57`, `36cc5a0`, `45bec98`, `fc29bf8`, `4898df0`, `3422932`, `8677566`, `e6c8aab`, `f70b2bf`, `330fcdd`, `04023b7` |
| Referências preservadas | 28 PNGs originais, galeria, índice e aprovações históricas |
| Menu/pedidos/navegação | `AdminShell`/`MenuLateral`, 224 px, ordem de `330fcdd`, item ativo e `use-navegacao-administrativa.ts` intactos |

## Causa estrutural corrigida

`erp-dark.css` era carregado depois de `styles.css` em `html.erp-admin` e
mantinha uma paleta âmbar (`#0b0a08`, `#151412`, `#d4a94a`), enquanto o A01
aprovado usa `#0a1015`, `#10171d` e `#ffd252`. A correção foi feita na camada
compartilhada, sem ajustes pontuais por módulo:

- `src/erp-dark.css`: passou a ser a fonte canônica dos tokens `--neia-*`, com
  aliases `--erp-*` para compatibilidade; fundo sólido `#0a1015`, sem vinheta;
  utilitários, foco, barras de rolagem, seleção e estados remapeados para A01.
- `src/styles.css`: apenas o fallback `html.erp-admin` foi alinhado ao A01. O
  `:root` público (`styles.css:61-97`) permanece intacto.
- `src/styles-preview.css`: o `:root` duplicado passou a `html:not(.erp-admin)`,
  eliminando a disputa com a identidade administrativa.
- `src/components/admin/visual-v01.css`, `dashboard-a01.css` e
  `src/components/financeiro-premium/premium.css`: tokens duplicados viraram
  aliases `var(--neia-*, literal)`, preservando o fallback de entradas isoladas.
- Compatibilidade das prévias históricas: overrides de alta especificidade em
  `erp-dark.css` redirecionam apenas fundos amarronzados e dourados antigos das
  famílias C2–C5, estoque e abas. Nenhum CSS de componente foi apagado ou
  substituído; estrutura, textos, densidade e comportamentos permanecem.
  Receita continua dourada (`#ffd252`) e margem continua verde (`#63eb9e`).

| ID | Achado | Situação após E01 |
| --- | --- | --- |
| VIS-01 | Tema legado carregado depois de `styles.css` | Corrigido na camada canônica; A01 passa a ser a única paleta staff |
| VIS-02 | Paleta oficial e legada no mesmo escopo | Corrigido; aliases `--erp-*` consomem `--neia-*` |
| VIS-03 | Degradês dourados antigos em estoque/comercial | Corrigido por compatibilidade isolada; margem verde preservada |
| VIS-04 | Fundos amarronzados em prévias comerciais | Corrigido por overrides de alta especificidade |
| VIS-05 | Tokens A01 duplicados | Corrigido; duplicatas viraram aliases com fallback literal |
| VIS-06 | `:root` duplicado | Corrigido; preview escopado e `:root` público preservado |
| VIS-07 | Remapeamento amplo de utilitários | Mantido, mas agora alinhado ao A01 e sem resíduo âmbar |
| VIS-08 | Captura autenticada 1920 × 1080 | Pendente; depende de sessão manual do proprietário |
| VIS-09 | Mecanismo demo no código | Fora do escopo E01; homologação permanece com `VITE_DEMO_PREVIEW=0` |

## Capacidades financeiras

Consulta somente leitura autorizada em homologação (`lflzlcqinarrcgncafol`,
`--project-ref` explícito e barreira de destino) confirmou a conta
`8a788a93-0ecf-483e-a402-cc09f84fcd9c`:

- `papeis = ["admin"]`
- `capacidades = ["conferir_caixa", "executar_financeiro", "receber_pagamento"]`
- os quatro booleanos de conferência/financeiro estão `true`.

Nenhuma permissão foi alterada. O item INT-05 do diagnóstico estava desatualizado:
as capacidades já estão presentes; permanece a validação operacional do Caixa.

## Validação executada

| Verificação | Resultado |
| --- | --- |
| `npx tsc --noEmit` | sem erros |
| `npm run teste:consolidacao-visual` | 5/5 |
| `npm run teste:correcoes-homologacao` | 19/19 (as cinco asserções obsoletas viraram verificações semânticas) |
| `node --test scripts/grupo1-integracao-visual.test.mjs` | 7/7 |
| `npm run teste:pdv-correcoes-p0` | 35 asserções OK |
| `npm run teste:pdv-pagamento-posterior` | 38 asserções OK |
| `npm run teste:fases` | todas as verificações locais OK |
| `npm run build:homolog` com `.vercel/.env.preview.local` | concluído; 401 arquivos verificados, 0 referências a produção, chave publishable oficial, bundle limpo |
| Servidor local | `http://127.0.0.1:8172` ativo com `NEIA_AMBIENTE=homologacao`, `VITE_DEMO_PREVIEW=0`; `/`, `/preview/comercial/resultados`, `/preview/estoque-salgados` e `/admin` responderam 200; CSS servido contém 12 referências A01 e zero resíduos da paleta âmbar |

O build exigiu o marcador já documentado `NEIA_EXCECAO_0144=2026-11-28-autorizada`
porque o arquivo local de homologação mantém `VITE_FF_PDV_CONTRATO_0144=on`.
Nenhuma flag foi alterada.

## Arquivos alterados

- `package.json`
- `scripts/consolidacao-visual-e01.test.mjs` (novo)
- `scripts/correcoes-homologacao.test.mjs`
- `scripts/grupo1-integracao-visual.test.mjs`
- `src/erp-dark.css`
- `src/styles.css`
- `src/styles-preview.css`
- `src/components/admin/visual-v01.css`
- `src/components/admin/dashboard-a01.css`
- `src/components/financeiro-premium/premium.css`
- `docs/projeto-diretor/checkup-integral/matriz-geral-erp.md`
- `docs/projeto-diretor/checkup-integral/consolidacao-visual-e01.md` (este arquivo)

## Pendências reais

1. Conferência manual do proprietário em `http://127.0.0.1:8172` e no alias
   oficial de homologação, em 1920 × 1080, cobrindo admin e atendente em F5,
   acesso direto, logout/login e carregamento da sessão.
2. Registro das capturas autenticadas e do aceite das telas A01, PDV, Caixa,
   Central, Estoque e prévias C2–C5.
3. Autorização expressa para publicar na branch oficial e no endereço fixo de
   homologação. Nada foi publicado nesta etapa.
4. F1-09 continua dependente de pedido controlado autorizado; nenhum dado remoto
   foi criado.
5. Produção `ruioyioynwwwiqbjznoa` permanece protegida e intocada.

**Estado:** E01 concluído localmente, aguardando conferência e aprovação manual.
Uma demonstração ou teste local não substitui a homologação operacional.
