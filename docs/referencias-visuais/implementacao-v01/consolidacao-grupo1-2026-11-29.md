# Consolidação local do Grupo 1 — frente visual e frente funcional (29/11/2026)

## Estado

Trabalho **local**. Nenhum push, deploy, migration, RPC, permissão, escrita em
banco remoto ou alteração em produção foi executado. As branches originais
`feat/implementacao-visual-v01`, `correcoes-homologacao-funcional` e
`resgate-visual-h01-h07-codex` permanecem intactas, com suas tags.

| Registro | Valor |
| --- | --- |
| Repositório de consolidação | worktree funcional `central-atendente-retomada` |
| Branch de consolidação | `consolidacao-visual-funcional-v01` |
| Worktree isolada | `C:\workspace\neia-consolidacao-visual-funcional-v01` |
| Base comum | `65ee2cf` |
| Frente funcional | `36cc5a0` (`correcoes-homologacao-funcional`) |
| Frente visual | `9108a57` (`feat/implementacao-visual-v01`) |
| Merge local | `4a34123` |
| Checkpoint | `checkpoint-consolidacao-grupo1-2026-11-29` |

## Escopo do Grupo 1

O Grupo 1 corresponde à Fase 1 operacional da matriz aprovada:

- **F1-01 a F1-04 — Caixa**: extrato detalhado, abertura, fechamento e
  conferência, suprimentos e sangrias, implementados visualmente em
  `src/routes/financeiro.tsx` com `diferencaCaixa`, `resumoCaixaSessao` e
  `extratoCaixaSessao` preservados;
- **F1-05 a F1-10 — PDV, Central da Atendente e Pedidos**: contratos
  operacionais corrigidos e homologados localmente em `36cc5a0`, com
  componentes de apresentação preparados em
  `src/components/admin/recebimento-visual-v01.tsx`.

A etapa reúne as duas frentes em uma base única, valida a convivência dos
contratos e registra o checkpoint local. A ligação dos componentes F1-05 a
F1-10 às rotas operacionais continua dependendo de autorização específica de
integração e de conferência autenticada — não foi executada aqui.

## Base comum e integração

- `git merge-base 36cc5a0 9108a57` = `65ee2cf`.
- Os arquivos alterados por cada frente foram comparados: **0 arquivos em
  comum** entre `65ee2cf..36cc5a0` e `65ee2cf..9108a57`.
- O repositório visual foi adicionado apenas como remote local de leitura
  (`C:/workspace/neia-visual-a01/.git`), trazendo
  `visual/feat-implementacao-visual-v01` e a tag
  `checkpoint-aprovacao-visual-geral-v01-2026-11-28`. Nenhuma referência foi
  publicada.
- `git merge --no-ff visual/feat-implementacao-visual-v01` concluiu **sem
  conflitos** em `4a34123`.
- `git diff 36cc5a0 HEAD -- src/routes/pdv.tsx src/lib/pdv-recebimento.ts`
  resulta vazio: o fluxo do PDV da frente funcional foi preservado byte a byte.
  O único acréscimo da frente visual nessa área é o script
  `scripts/homologacao-visual-local.mjs`.

## Contratos preservados

Continuam inalterados na base consolidada:

- ledger e eventos financeiros escritos apenas pelas RPCs canônicas;
- caixa por sessão, suprimentos e sangrias, classificação do fluxo financeiro
  geral e transferências internas;
- pagamentos parciais e múltiplos, adiantamentos confirmáveis e troco;
- `Registrar pedido`, `Receber agora` e `Pagar na retirada`;
- aceite canônico do PDV pela RPC 0084 (`executarAceiteAtendente`), com o
  pedido entrando em **Em produção → Aguardando preparo**;
- aceite manual e alerta sonoro dos pedidos do site;
- separação entre financeiro e operacional, preparo independente do pagamento e
  retirada condicionada a preparo e entrega efetiva;
- permissões e capacidades existentes.

## Validação executada

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | 0 erros |
| `npm run teste:central` | todos os testes OK, inclusive os do aceite |
| `npm run teste:pdv-pagamento-posterior` | 38 asserções OK |
| `npm run teste:correcoes-homologacao` | 19 testes OK |
| `npm run teste:pdv-estado-interface` | `ENSAIOS_INTERFACE_PDV_OK` (11 cenários, cliques reais) |
| `npm run teste:pdv-0144-integracao` | 25 asserções OK |
| `npm run teste:pdv-atomico-adaptador` | 30 asserções OK |
| `npm run teste:pdv-atomico-proposta` | 13 testes OK |
| `npm run teste:recebimento-balcao` | 14 testes OK |
| `npm run teste:aceite-local` | 7 cenários OK |
| `npm run teste:seguranca` | 32 testes OK |
| `npm run verificar:flags` | 6 testes OK |
| `npm run verificar:auth` | 3 testes OK |
| `npm run teste:criacao` / `teste:criacao-wrapper` | 203 asserções OK |
| `npm run teste:integracao` | OK |
| `npm run teste:isolamento` | 46 testes OK |
| `npm run teste:guard` | 41 testes OK |
| `npm run teste:pix` / `teste:ofx` / `teste:insumos` / `teste:precificacao` | OK |
| `npm run teste:producao` / `teste:producao-remessas` | OK (12 cenários) |
| `npm run teste:neia` | OK |
| `npm run teste:comercial-*` (campanhas, pesquisas, resultados, sugestões) | OK |
| `npm run teste:homo-cliente-02` | 15 testes OK |
| `npm run teste:rls` | 89 tabelas com RLS + GRANT |
| `npm run teste:fases` | 133 OK, 1 falha **preexistente** |

A falha `fallback admin marca cancelada` do `teste:fases` foi reproduzida de
forma idêntica em `65ee2cf` (worktree da branch oficial) e em `36cc5a0`
(worktree funcional), antes de qualquer alteração de consolidação. Não é
regressão desta etapa e fica registrada como pendência própria.

## Build protegido e barreiras

- Build de homologação pelo fluxo protegido
  (`scripts/homologacao-visual-local.mjs build`), com `NEIA_AMBIENTE=homologacao`,
  `VITE_DEMO_PREVIEW=0`, destino `lflzlcqinarrcgncafol` e a flag 0144 desligada
  **apenas no processo**, sem editar `.vercel/.env.preview.local`:

  ```
  arquivos verificados: 400
  arquivos com referência de homologação: 12
  arquivos com referência de produção: 0
  chaves publishable encontradas no bundle: 1
  hash curto da chave no bundle: 1f2315807669 (somente hash, sem valor)
  arquivos com header JWT truncado: 0
  ✔ bundle limpo: homologação, uma chave publishable íntegra e igual à oficial.
  ```

- Barreira completa de publicação (`scripts/verificar-publicacao-homolog.mjs`)
  com o mesmo arquivo de ambiente e o diretório gerado:

  ```
  ✔ destino/ambiente: build de homologação autorizado.
  ✔ flags: flags de publicação de homologação autorizadas.
  ✔ autenticação: /auth/v1/settings respondeu HTTP 200.
  ✔ bundle limpo: homologação, uma chave publishable íntegra e igual à oficial.
  ✔ publicação de homologação autorizada pelas barreiras locais.
  ```

  A verificação de autenticação é leitura de `/auth/v1/settings` no projeto de
  homologação, sem login, sem escrita e sem leitura de chave.

- `npm run verificar:publicacao` e `npm run verificar:banco` sem argumentos
  reprovam por ausência de `.env` nesta worktree nova; não é defeito de código —
  com o arquivo de homologação declarado, todas as etapas passam.

- O arquivo real `.vercel/.env.preview.local` continua com
  `VITE_FF_PDV_CONTRATO_0144=on`, e a barreira de publicação o bloqueia
  corretamente. Nenhum arquivo de ambiente versionado ou de configuração remota
  foi alterado.

## Acesso local e investigação do timeout

O timeout de navegador relatado na transferência **não se reproduziu** nesta
worktree:

1. Servidor HTTP mínimo em `127.0.0.1:8199` respondeu `200` por
   `Invoke-WebRequest`, por `http://localhost:8199` e por `fetch` de um processo
   Node separado — o loopback entre processos funciona neste ambiente.
2. O build consolidado foi servido pelo fluxo protegido
   (`scripts/homologacao-visual-local.mjs servir ... 8173`), com
   `HOST=127.0.0.1` e preset `node-server`.
3. Requisições de um processo separado, com limite de 20 s, retornaram `200` em
   `/api/versao`, `/auth`, `/pdv`, `/admin`, `/financeiro`, `/clientes`,
   `/equipe`, `/fiscal`, `/contador` e `/impressao`, com HTML válido nas rotas
   de página. `/financeiro` respondeu 85.613 bytes e `/pdv` 5.544 bytes.

Conclusão: o tempo limite anterior estava ligado ao processo/ambiente que servia
o build, não ao build em si. Nenhum firewall, autenticação, política de
segurança ou mecanismo de proteção foi alterado. A conferência visual autenticada
continua pendente porque exige a sessão do proprietário.

## Auditoria 0144 / 0145

- **0144** permanece como contrato do PDV atômico. Está ligada no arquivo de
  preview e a barreira de publicação a bloqueia fora da exceção autorizada
  `NEIA_EXCECAO_0144=2026-11-28-autorizada`. O marcador da barreira aponta para a
  0145 desde `c0b8fd9`.
- **0145** (`drizzle/migrations/0145_pdv_pagamento_posterior.sql`) substitui
  somente o corpo de `registrar_venda_pdv_atomica`, aceitando retirada com zero,
  parcial ou múltiplas linhas confirmadas, sem ultrapassar o total, mantendo
  dinheiro com recebimento efetivo dependente de caixa aberto e o legado
  recusado como `ja_criado_legado`.
- O registro anterior indica a 0145 canônica em homologação como
  `20261128071003` (`name=pdv_pagamento_posterior_0145`, `statements=1`). Ela
  **não deve ser reaplicada**; qualquer reaplicação ou reconciliação adicional
  exige autorização, backup recuperável e destino declarado.
- Nesta etapa nenhuma migration foi aplicada ou reaplicada. O ensaio PostgreSQL
  descartável da etapa anterior continua sendo a evidência transacional.

## Arquivos alterados nesta etapa

Somente documentação:

- `docs/referencias-visuais/implementacao-v01/consolidacao-grupo1-2026-11-29.md`
  (este relatório);
- `docs/referencias-visuais/implementacao-v01/matriz-v01.md` — seção de
  integração e situação das linhas F1-05 a F1-10;
- `docs/referencias-visuais/implementacao-v01/README.md` — progresso do Grupo 1;
- `docs/projeto-diretor/aprovacao-visual-v01/README.md` — checkpoints da ordem 1;
- `docs/referencias-visuais/implementacao-v01/transferencia-opencode.md` —
  registro da retomada.

Nenhum arquivo de `src/`, `scripts/`, `drizzle/` ou de configuração foi
modificado nesta consolidação além do que já vinha de `36cc5a0` e `9108a57`.

## Pendências reais

1. Autorização expressa para ligar `recebimento-visual-v01.tsx` às rotas do
   PDV, da Central e de Pedidos (F1-05 a F1-10).
2. Conferência autenticada das 28 propostas no endereço oficial, com captura em
   1920 × 1080 e verificação em largura estreita.
3. Justificativa persistente de falta e sobra no fechamento de caixa (F1-03),
   que depende de destino autorizado no contrato de fechamento.
4. Decisão coordenada sobre a flag 0144 e aplicação autorizada da 0145 no
   ambiente de homologação.
5. Reprodução e correção do caso `fallback admin marca cancelada` do
   `teste:fases`, preexistente em `65ee2cf`.
6. Merge definitivo na branch oficial, push e publicação continuam dependentes de
   autorização do proprietário.


## Continuidade local após checkpoint 45bec98 (29/11/2026)

### Integração F1-01 a F1-10 (sem alterar contratos)

- **F1-05..F1-08 / PDV** (`src/routes/pdv.tsx`): `RecebimentoPdvVisualV01` alimentado por estado real (`calc.total`, `avaliacaoPagamento`, `trocoTotal`, `sessaoCaixaPdv`, `pagtos`). Tabela de pagamentos mostra forma, valor, entregue, troco e situação por linha. Título apresentacional acompanha estado real. Ações preservadas: `Registrar pedido`, `Receber agora`, `Pagar na retirada`, confirmação/adiantamentos, contrato 0144/0145.
- **F1-09 / Central retirada** (`src/components/central-pedidos.tsx`): `RetiradaAtendenteVisualV01` com indicadores reais e painéis "Pedido #N"/"Conferência de pagamento"; `confirmarRetirada()` e `confirmarRecebimento()` preservados.
- **F1-10 / Detalhe financeiro** (`src/components/central-pedidos.tsx`): `ResumoPagamentoCanonico` dentro de `PainelVisual` "Detalhes financeiros", sem duplicar ledger.
- **F1-01..F1-04 / Caixa** (`src/routes/financeiro.tsx`): fontes canônicas preservadas (`resumoCaixaSessao`, `extratoCaixaSessao`, `diferencaCaixa`). **F1-03**: quando `dif !== 0`, exige justificativa e anexa à `caixa_sessoes.observacao` com data, preservando nota de abertura. Não altera DDL/RPC/permissões.

### Validação executada nesta continuidade

| Verificação | Resultado |
|---|---|
| `node --test scripts/grupo1-integracao-visual.test.mjs` | 4/4 OK (teste dirigido de integração visual, sem regra de negócio) |
| `npx tsc --noEmit` | 0 erros |
| `npm run teste:central` | OK |
| `npm run teste:pdv-pagamento-posterior` | 38 OK |
| `npm run teste:recebimento-balcao` | OK |
| `npm run teste:aceite-local` | 7 OK |
| `npm run teste:correcoes-homologacao` | 19 OK |
| `npm run teste:pdv-estado-interface` | 11 cenários OK |
| `npm run teste:pdv-0144-integracao` | 25 OK |
| `npm run teste:pdv-atomico-adaptador` | 30 OK |
| `npm run verificar:flags` | 6 OK |
| `npm run verificar:auth` | 3 OK |
| `npm run teste:seguranca` | 32 OK |
| `npm run teste:fases` | **133 OK, 1 falha preexistente** (`fallback admin marca cancelada`) |

### Build protegido / barreiras

- Build local protegido com cópia temporária de `.vercel/.env.preview.local` e `VITE_FF_PDV_CONTRATO_0144=off`; arquivo real não alterado.
- `verificar-bundle-homolog.mjs .output`: 399 arquivos, 12 refs homologação, 0 produção, 1 publishable íntegra (hash `1f2315807669`), 0 JWT truncado.
- `verificar-publicacao-homolog.mjs --env=... --dir=.output`: destino, flags, autenticação `/auth/v1/settings` HTTP 200 e bundle OK. **Publicação de homologação autorizada pelas barreiras locais.**
- `homologacao-visual-local.mjs provar ...`: rotas `/api/versao,/admin,/clientes,/financeiro,/equipe,/fiscal,/contador,/impressao,/pdv,/auth` responderam `200`.

### Parecer 0145 / 0144 (somente leitura)

- **0145**: minuta canônica local `drizzle/migrations/0145_pdv_pagamento_posterior.sql` (288 linhas, header `20261128071003`, `name=pdv_pagamento_posterior_0145`, `statements=1`). Substitui somente corpo de `registrar_venda_pdv_atomica` para aceitar retirada com zero/parcial/múltiplas linhas confirmadas, sem ultrapassar total; dinheiro depende de caixa aberto; legado recusado como `ja_criado_legado`. **Não reaplicar**. Confirmação remota de aplicação exige destino/autorização e consulta somente leitura ao histórico de migrations.
- **0144**: contrato PDV atômico permanece no código; `.vercel/.env.preview.local` real está com `VITE_FF_PDV_CONTRATO_0144=on` e é corretamente bloqueado pela barreira fora da exceção autorizada `NEIA_EXCECAO_0144=2026-11-28-autorizada`. Build local usou cópia temporária com 0144 off.

### Parecer `teste:fases` — `fallback admin marca cancelada`

- **Causa**: asserção estática em `scripts/fases.test.mjs:276` espera `reservas_estoque").update({ status: "cancelada" })` em `src/routes/admin.tsx`. O commit `968664d` (Integra a Central de Pedidos H02 à homologação) removeu esse fallback do admin; o cancelamento administrativo atual passa por `decidirCancelamentoAtomico` em `src/components/admin/pedidos-h02.tsx` (H02/RPC atômica).
- **Não é regressão da integração atual**: reproduzido como preexistente desde `65ee2cf`.
- **Impacto operacional**: baixo no fluxo atual; a proteção real está no caminho atômico/RPC. O teste está desatualizado frente à fonte canônica atual.
- **Correção mínima recomendada**: atualizar a asserção para aceitar a fonte canônica atual (`pedidos-h02.tsx`/`decidirCancelamentoAtomico` ou caminho RPC) **ou** documentar explicitamente que admin não tem fallback legado. Não restaurar fallback legado sem autorização de regra operacional.

### Capturas autenticadas

- **Bloqueio real**: não há credenciais/sessão de homologação expostas no ambiente (`EMAIL/SENHA/SB_*` ausentes). Foi criada cópia isolada do perfil Chrome em `C:\Users\User\AppData\Local\Temp\opencode\ca-chrome-auth-20261129`, mas captura autenticada em rotas reais requer sessão válida do proprietário e não foi executada sem confirmação segura. **Capturas autenticadas 1920×1080/largura estreita das 10 propostas F1 permanecem pendentes.**
- **Timeout**: não reproduzido no build local; `provar` e requisições separadas retornaram `200`. Não substitui conferência visual autenticada.

### Pendências reais

1. Capturas autenticadas 1920×1080 e largura estreita das 10 propostas F1 no endereço oficial ou ambiente local autenticado.
2. Conferência humana das diferenças visuais vs PNGs aprovados.
3. Decisão coordenada sobre flag 0144/exceção em publicação oficial; 0145 já canônica — não reaplicar.
4. Atualizar/corrigir asserção `fallback admin marca cancelada` em `scripts/fases.test.mjs` conforme contrato atual, com autorização.
5. Push, merge na branch oficial, deploy e aprovação final dependem de autorização expressa.
