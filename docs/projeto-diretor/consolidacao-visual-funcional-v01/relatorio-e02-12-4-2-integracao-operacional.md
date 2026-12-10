# E02.12.4.2 — integração operacional das telas com receitas, custos, fabricação e CMV

Data: 2026-12-09
Base: commit `bee6c33` (`checkpoint-e02-12-4-1-persistencia-integrada`)
Branch: `consolidacao-visual-funcional-v01`
Worktree: `C:\workspace\neia-consolidacao-visual-funcional-v01`

## 1. O que esta etapa entrega

A E02.12.4.1 entregou a **persistência** (migrations `0156`–`0160` + adaptadores
tipados). Esta etapa entrega a **integração efetiva**: as oito telas existentes
passam a gravar pelo banco, com confirmação do servidor, e a revisão de segurança
dessas migrations encontrou defeitos reais — corrigidos numa migration nova,
`0161`, que **preserva** `0156`–`0160`.

Entregas:

1. `0161_e02_12_4_2_seguranca_integracao.sql` — correções de segurança e de
   coexistência encontradas na revisão (detalhe na seção 3).
2. Integração das oito telas com `src/lib/persistencia-e02-12-4.ts`, sem
   reconstruir layout, sem fonte paralela no navegador e sem sucesso sem
   confirmação do banco.
3. Ensaio em PostgreSQL 17 **local descartável** (fora do repositório) aplicando
   a cadeia completa compatível com a publicação da E02 — **incluindo a `0150`**,
   antes impossível de reproduzir — e 111 asserções SQL.
4. Teste puro dos adaptadores (`scripts/persistencia-e02-12-4-2.test.mjs`,
   31 verificações) e regressões das camadas puras.
5. Matriz de telas, revisão de segurança, dados/decisões pendentes e plano
   definitivo de publicação/reversão.

Nada foi aplicado em homologação, produção ou qualquer banco remoto. Nenhum
push, nenhum deploy.

## 2. Matriz das oito telas

| # | Tela | Arquivo | Integração | Regra de confirmação |
| --- | --- | --- | --- | --- |
| 1 | Compras | `src/components/admin/estoque/compras-admin.tsx` | `receberCompraDetalhada` (0157): fator de conversão, desconto, despesas, documento e "custo confirmado na nota"; o lote nasce `estimado`/`confirmado` | sucesso só com `status`/`lote_id`/`custo_status` do banco; erro → "nada foi gravado" |
| 2 | Fichas técnicas | `src/components/admin/estoque/fichas-admin.tsx` | versionamento antes de alteração (`registrar_versao_ficha`), `status_rendimento`/`origem_consumo`, preview de necessidades expandidas (`ficha_necessidades`) e vínculo com receitas-base | versão gravada antes de salvar; preview vem do banco |
| 3 | Receitas-base (cadastro novo) | `src/components/admin/estoque/receitas-base-admin.tsx` | `receitas_base`/`receita_componentes` (0156) + needs por receita | gravação confirmada pelo servidor; ciclo recusado no banco |
| 4 | Salgados (fabricação/lotes) | `src/components/admin/estoque/salgados-admin.tsx` | `registrarFabricacaoComCusto` (0158) e coluna "Custo unitário" por lote (`lote_fabricado_custo`) | só exibe sucesso quando o banco devolveu **todos** os lotes |
| 5 | Insumos (perda/lotes) | `src/components/admin/estoque/insumos-admin.tsx` | perda por `consumirInsumoFefo` (FEFO com custo) e `custo_status` do lote | nada é gravado no navegador antes da resposta; erro não é sucesso |
| 6 | Precificação | `src/components/admin/precificacao-admin.tsx` | critério de custo explicitado (custo médio de reposição; custo histórico do lote alimenta o CMV e não altera preço) | nenhuma alteração de preço/PDV/Cardápio |
| 7 | Financeiro | `src/routes/financeiro.tsx` | painel de apuração de CMV (`cmv_apurado_periodo`) alimentando `montarDRE` com `cmvConsumo` | apurado `confirmado` entra na DRE; `parcial`/`desconhecido` fica **fora** do resultado e vira aviso |
| 8 | CMV/estoque (alocação e reconhecimento) | `src/lib/persistencia-e02-12-4.ts` (adaptadores) | `alocarReservaLote` (0159) e `reconhecerCmvPedido`/`cancelarCmvPedido` | evento de CMV com chave; um CMV ativo por pedido |

Regras comuns aplicadas nas oito telas:

- **Fallback explícito**: quando a RPC nova ainda não existe no banco publicado
  (`PGRST202`/`42883`/`42P01`), a tela **avisa** e mantém o fluxo legado — nunca
  finge gravação. O helper é `ehRpcAusente` (`src/lib/persistencia-e02-12-4.ts`).
- **Sem sucesso sem confirmação do banco**: nenhuma tela marca "gravado" antes
  da resposta `ok` do servidor; erro mostra a recusa do banco.
- **Sem fonte paralela**: os valores vêm dos adaptadores/RPCs; nenhum cálculo
  duplicado no navegador.
- **Sem duplicar custo**: CMV apurado e compras de insumos são mutuamente
  exclusivos na DRE (o proxy só aparece quando não há apurado).

## 3. Revisão de segurança de `0156`–`0160` e correção na `0161`

| # | Achado | Gravidade | Correção na `0161` |
| --- | --- | --- | --- |
| F1 | A GUC `neia.manutencao` era usada como autorização independente. Qualquer sessão pode definir `SET neia.manutencao = 'on'`; sozinha ela abria a manutenção de histórico (custo de lote, eventos de CMV) | alta | `manutencao_historico_autorizada()` exige **GUC +** `service_role` ou papel `admin`; os triggers `bloquear_alteracao_historico` e `insumo_lote_custo_guard` passam a usar o helper |
| F2 | `receita_componentes_guard` verificava ciclo sem serializar: duas inserções concorrentes A→B e B→A podiam passar | média | advisory lock de transação (`pg_advisory_xact_lock`) antes da checagem; auto-referência continua bloqueada |
| F3 | Guardas escritas como `NOT ((auth.jwt() ->> 'role') = 'service_role' OR has_role(...))`: sem a claim `role` no JWT a comparação devolve `NULL`, e `NOT (NULL)` é `NULL` — a guarda **não bloqueia** | alta | COALESCE fecha a condição na nova implementação **e** nas rotinas de escrita da `0157` (`consumir_insumo_fefo`, `receber_compra_item_detalhado`), corrigidas por patch estrito (falha se o texto não bater) |
| F4 | O consumo do pedido tinha duas cópias de regra: a RPC pública e o worker privado `neia_operacao.consumir_insumos_pedido_interno` (criado fora do repositório, lote 06, ajustado pela `0150`) chamado pelo gatilho de produção. A `0161` anterior reescrevia só a RPC pública, **perdeendo a regra da `0150`** (embalagem cadastrada não é baixada pela ficha) e deixando o gatilho com a lógica antiga | alta | implementação única `consumir_insumos_pedido_impl`: RPC pública **e** worker privado delegam a ela; a exclusão de embalagem da `0150` passa a valer nos dois caminhos |
| F5 | O consumo por pedido não serializava concorrência nem consolidava o mesmo insumo repetido (ficha direta + sub-receita) em uma única baixa | média | `pg_advisory_xact_lock` por pedido (evita baixa dupla) e consolidação por insumo em **uma** baixa FEFO, com custo histórico |
| F6 | `consumir_insumos_pedido_impl` e o worker ficariam executáveis pela aplicação se fossem criados sem ACL | média | `REVOKE ALL ... FROM PUBLIC, anon, authenticated, service_role` na implementação; worker privado mantém o ACL do lote 06; RPC pública só para `authenticated` |

Itens verificados e **mantidos** (sem achado): RLS ativa nas tabelas novas com
leitura por papel e escrita direta restrita a receitas/fichas; `SECURITY DEFINER`
com `search_path` fixo; identidade no servidor via `auth.uid()`/`has_role`;
atomicidade das transações de fabricação/custo/CMV; idempotência por chave
(chave de lote, chave de fabricação/fingerprint, chave de evento de CMV);
imutabilidade do histórico (custo de lote, eventos de CMV, versões de ficha);
recusa de ciclo de receita no banco antes de qualquer cálculo; preservação das
RPCs financeiras `0144`/`0145` e da `0143`.

### Compatibilidade com o banco publicado (E02)

O banco de homologação não é reproduzível a partir do repositório: o worker
privado do lote 06 não tem migration no repositório. Para fechar esse buraco:

- `scripts/homologacao-pg17/publicado-consumo-insumos.sql` **emula** o estado
  publicado (worker privado com cópia literal do corpo público, RPC pública
  delegadora com guarda por papel, adaptador do gatilho e ACLs). É material de
  ensaio local, não migration.
- Com essa emulação, a `0150` voltou a ser replayável no ensaio: a coexistência
  com o contrato publicado passa a ser **provada**, não apenas analisada.
- A `0161` é idempotente quanto ao worker: se ele não existir (cluster limpo),
  a migration avisa e segue; se existir, ele delega à implementação única sem
  alterar dono, assinatura ou ACL.

## 4. Ensaio local no schema completo (resultado real)

Harness: `scripts/homologacao-pg17/ensaiar-e02-12-4.ps1`
Evidência: `C:\Users\User\AppData\Local\Temp\opencode\neia-pg17-e02124-f9fb336699814910b068798171b0cf3f\sql.log`

- Cluster PostgreSQL 17 **novo**, fora do ERP, senha aleatória, loopback,
  `SHOW data_directory` conferido antes da primeira escrita, servidor encerrado
  ao final. Nada remoto.
- Cadeia aplicada: `plataforma-sintetica.sql` → manifesto de instalação limpa
  (`0000`–`0123`) → `plataforma-e02-12-4.sql` → **emulação do estado publicado**
  → `0129`, `0142`–`0155` (incluindo `0149`/`0150`/`0151`/`0153`/`0155`) →
  `0156`–`0161` → dois ensaios SQL.
- Resultado: **OK** em todas as migrations e nos dois ensaios; `0` ocorrências de
  `FALHA`, `0` `ERROR`, `0` `FATAL` no log. Os avisos do log são os ruídos
  conhecidos de transação aninhada do harness.
- Ambos os ensaios terminam em `ROLLBACK`: não restou dado no cluster.

| Ensaio | Arquivo | Asserções |
| --- | --- | --- |
| Persistência (4.1) | `scripts/homologacao-pg17/e02-12-4-persistencia.test.sql` | 58 |
| Integração e segurança (4.2) | `scripts/homologacao-pg17/e02-12-4-2-integracao.test.sql` | 53 |
| Adaptadores (puro) | `scripts/persistencia-e02-12-4-2.test.mjs` | 31 |

Cobertura nova do ensaio de integração (4.2):

| Bloco | Verificado |
| --- | --- |
| Coexistência | worker privado presente e delegando à implementação única; tabelas da `0150` presentes; RPC pública autenticada e não anônima; worker e implementação **sem** EXECUTE para `anon`/`authenticated`/`service_role`; `0144`/`0145`/`0143`, `0149`, `0151`, `0153`, `0155` preservados |
| Consumo por sub-receita | 2 un × (50 g direto + 100 g via receita-base) = **300 g em uma única baixa** com custo 3,00 (lote 1); replay do status não duplica baixa |
| Gatilho e papel | o gatilho de produção continua exigindo papel (atendente é recusado, como no contrato publicado) |
| Embalagem (`0150`) | insumo cadastrado em `comercial_embalagens` **não** é baixado pela ficha; a baixa explícita de embalagem funciona depois da `0161` e usa a referência do uso, não a do pedido |
| RPC pública | atendente recusado; sessão sem papel privilegiado recusada no FEFO (guarda NULL-safe); repetição devolve `ja consumido` |
| E2E | compra → lote com custo → receita → ficha → fabricação (FEFO entre dois lotes, 18,00) → venda → alocação de lote → reconhecimento de CMV (2,00) → apurado do período → estorno sem perda inventada |
| GUC | `neia.manutencao=on` sem papel privilegiado **não** autoriza; histórico continua imutável para atendente; admin + GUC autoriza; admin sem GUC não altera |
| Ciclo | auto-referência de receita continua bloqueada após a `0161` |

Limite do ensaio: `0124`–`0128`/`0130`–`0141` dependem de objetos exclusivos da
plataforma Supabase e continuam fora do replay local; o harness aplica a cadeia
mínima exigida (a mesma limitação declarada na E02.12.4.1). O ledger/restauração
da publicação mais recente da E02 foi conferido por análise dos artefatos
locais (`relatorio-e02-publicacao.md`, `relatorio-e02-10.md`,
`relatorio-e02-10-4.md`), sem nova leitura remota.

## 5. Testes executados

- `npm run teste:e02-12-4-2-persistencia` — 31 verificações, todas passando.
- `npx tsc --noEmit` — sem erros.
- Regressões: `teste:e02-12-4-fichas`, `teste:e02-12-4-receitas`,
  `teste:e02-12-4-custos`, `teste:e02-12-4-estoque-cmv`, `teste:insumos`,
  `teste:precificacao` — todas verdes.
- Ensaio SQL completo (schema local) — verde, evidência na seção 4.
- Falha pré-existente fora de escopo: `teste:e02-8d` (mantida como está).

Capturas autenticadas de tela: não disponíveis nesta etapa (sem sessão do
proprietário e sem deploy). A validação visual das oito telas continua
pendente de um Preview local/homologação.

## 6. O que **não** foi decidido nem inventado

- **CMV por entrega** permanece **proposta**: o reconhecimento é manual
  (`reconhecer_cmv_pedido`), com um CMV ativo por pedido. Entregas parciais não
  são suportadas pelo contrato atual e exigem decisão do proprietário (e, se
  necessário, nova migration).
- **Nenhum lucro definitivo** com custos incompletos: no Financeiro, apurado
  `parcial`/`desconhecido` fica fora do resultado e aparece como aviso; as
  compras de insumos continuam como proxy explícito quando não há apurado.
- Dados reais ainda pendentes: FT-002 (Fermix/farinha/rendimento), colheres da
  FT-001, recheios e rendimentos, rendimentos finais por produto, custos de
  óleo/gás/energia/mão de obra/fixos, embalagem por modalidade, composição
  efetiva dos 25 combos/7 kits, quais produtos são congelados × preparados,
  política de devolução e quem autoriza estorno. Nenhum valor foi inventado.
- Preservados sem alteração: 26 sabores, 25 combos, 7 kits inativos,
  3 refrigerantes, 4 embalagens, modalidades/preços, FT-001 (1.600 un), dados da
  FT-002 e a metodologia de rateio.
- Não se iniciou E02.12.5 nem E03.

## 7. Plano de publicação e reversão (exige autorização expressa)

**Não executar agora.** O alvo é a homologação `lflzlcqinarrcgncafol`; a
produção `ruioyioynwwwiqbjznoa` está fora de qualquer plano desta etapa.

Pré-janela (leitura, sem escrita):

1. Confirmar que a última migration aplicada é `0155` e que
   `neia_operacao.consumir_insumos_pedido_interno(uuid)` existe (o `0150` só
   aplicou porque ele existia).
2. Capturar o corpo atual da RPC pública e do worker, seus ACLs e donos, e o
   hash da RPC `0145` (`811ecf6606108cbea0c7c42e5da36ff`, conforme a publicação
   de 07/12).
3. Backup/snapshot verificado antes da janela (o ponto de recuperação da E02
   continua sendo o backup nativo de 04/12, já conferido).

Janela (escrita única, transação por arquivo, `ON_ERROR_STOP`):

4. Aplicar `0156` → `0160` → `0161` na ordem.
5. Pós-aplicação: `ficha_necessidades` e `cmv_apurado_periodo` respondem; o
   worker e a RPC pública delegam à implementação única; ACLs conferidos
   (`anon` sem EXECUTE; worker privado); `cmv_eventos` e `lote_fabricado_custo`
   vazios; preços, 26 sabores, 25 combos, 7 kits e 4 embalagens inalterados; a
   RPC `0145` com o mesmo hash.
6. Só então liberar as telas para usar os adaptadores (a telemetria de
   `ehRpcAusente` deve zerar).

Reversão:

- Como nenhuma migration anterior foi editada, reverter é reexecutar os corpos
  anteriores: `0160` (guards), `0157` (`consumir_insumos_pedido` por
  `ficha_itens`), `0156` (guard de ciclo) e, no banco publicado, restaurar o
  worker privado a partir do backup da janela. Alternativa: reverter por
  `DROP` dos objetos novos — **sem** tocar em `ficha_itens`, `reservas_estoque`,
  `estoque_movimentacoes`, `lotes` nem em dados de `cmv_eventos`/
  `lote_fabricado_custo`/`insumo_consumo_lote` (exportar antes, se houver uso
  real).
- A `0161` não altera tabela nem dado: só funções, guardas e ACLs.

## 8. Git

Arquivos novos:

- `drizzle/migrations/0161_e02_12_4_2_seguranca_integracao.sql`
- `scripts/homologacao-pg17/e02-12-4-2-integracao.test.sql`
- `scripts/homologacao-pg17/publicado-consumo-insumos.sql`
- `scripts/persistencia-e02-12-4-2.test.mjs`
- `src/components/admin/estoque/receitas-base-admin.tsx`
- este relatório

Arquivos alterados:

- `package.json` (script `teste:e02-12-4-2-persistencia`)
- `scripts/homologacao-pg17/ensaiar-e02-12-4.ps1` (emulação do estado publicado
  e `0150` no replay)
- `scripts/homologacao-pg17/plataforma-e02-12-4.sql`
- `src/lib/persistencia-e02-12-4.ts`
- `src/components/admin/estoque/{compras,fichas,insumos,salgados}-admin.tsx`
- `src/components/admin/precificacao-admin.tsx`
- `src/routes/financeiro.tsx`

Nenhuma migration anterior (`0156`–`0160`) foi editada. Sem push, sem deploy,
sem migration remota. Tag prevista:
`checkpoint-e02-12-4-2-integracao-operacional` (somente com a integração
operacional local comprovada).
