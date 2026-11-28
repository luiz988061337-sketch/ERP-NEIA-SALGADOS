# Correções da validação manual — Fase 1 da Central da Atendente (rodada atual)

## Estado geral

- Worktree isolada: `central-atendente-retomada-opencode`, base `c7f344c`.
- Checkpoint local: tag `checkpoint-central-correcoes-validacao-local-01`.
- **Nenhuma migration remota foi aplicada, nenhuma capacidade foi concedida, nenhum usuário foi criado, nenhum push/deploy foi realizado nesta rodada.**
- Homologação: `lflzlcqinarrcgncafol`, `VITE_DEMO_PREVIEW=0`, alias fixo `https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app`.
- Produção `ruioyioynwwwiqbjznoa` intacta (`dpl_DK144zp5kG9FSsL4J5HdniQ34Ukk`).
- A Fase 1 **não** é considerada aprovada: depende de nova validação manual pelo proprietário.

## Causas e correções

### P0.01 — Suprimento de R$ 100,00 não registrado em caixa aberto

- Consultas somente leitura confirmaram a sessão `c4504ae1-...`, `status=aberta`, `responsavel=8a788a93-...`, `saldo_inicial=0`, e que `public.contas` está vazia.
- O corpo vigente de `public.registrar_movimento_caixa` em homologação contém a guarda `neia_operacao.tem_capacidade(auth.uid(),'executar_financeiro')`. A única capacidade concedida à conta administrativa em homologação é `receber_pagamento`; `executar_financeiro` está ausente. A RPC devolve `nao_autorizado` em JSON (sem erro HTTP).
- O frontend descartava o `status` e exibia apenas “O movimento não foi registrado.” Agora exibe o status efetivo e orientação (`nao_autorizado` → capacidade `executar_financeiro`; `dados_invalidos`; conflito de idempotência).
- Correção operacional **pendente de autorização expressa**: conceder `executar_financeiro` à conta administrativa com `concedido_por`/`motivo`, pela barreira oficial com `--project-ref lflzlcqinarrcgncafol --confirmar`. Não foi feito nesta rodada.
- Suprimentos/sangrias continuam fora de receita/despesa operacional de vendas (`financeiro.ts` já exclui `entradasOperacionaisCentavos` e DRE).

### P0.02 — Pedido #1013 com ledger correto, mas sem forma efetiva/entregue/troco

- `registrar_pagamento_pedido_efetivo` **não** é chamada pelo PDV; o único call site está na Central. O PDV cria o pedido já `pago` (`pagamento_imediato`) e o trigger da 0106 grava o ledger com a preferência `forma_pagamento`, sem preencher `forma_pagamento_efetiva`, `valor_entregue_centavos` nem `troco_centavos`.
- A modalidade `online` em retirada é regra derivada no servidor (0095/0103) e no legado; não foi alterada sem decisão expressa.
- #1013 permanece com o ledger original: **sem backfill, sem segundo evento, sem reescrita histórica**. Os rótulos existentes já distinguem “Não registrada neste lançamento” e troco não registrado.
- Proposta para vendas futuras (depende de aprovação; não implementada): não nascer `pago` no PDV; após criar o pedido, chamar a RPC efetiva uma vez por linha de pagamento com chaves distintas; capturar “valor entregue” somente para dinheiro; confirmar Pix/cartão; usar `sem_saldo` como guarda contra duplicidade. Regra para dinheiro com caixa fechado: **nenhum bloqueio automático foi introduzido**; o ledger não depende de `caixa_sessoes`, então não há receita duplicada, mas a reconciliação da sessão deve ser feita peloFinanceiro.

### P0.03 — Edição de #2147000302 ausente no Histórico

- A auditoria `pedido_edicoes_auditoria` estava gravada corretamente pela 0142; o detalhe H02 consultava apenas `pedido_status_historico` e nunca invalidava `["h02-historico", id]` após salvar.
- Agora o Histórico lê também `pedido_edicoes_auditoria` (leitura permitida pela política 0140 para admin/atendente/produção/financeiro) e mostra responsável, motivo, valor anterior e posterior. A edição pela Central invalida a mesma query.
- A tabela e sua imutabilidade não foram alteradas. "Identificação indisponível" foi substituído por dois estados honestos: `Sem identificação registrada` (ator nulo) e `Nome não disponível para este perfil` (RLS de `profiles`).

### P0.04 — #1013: “1”, “unidade a conferir”, “combos não informados”

- Consultas canônicas: 1 item “Kit Reunião 50 Mini”, `produto_id` cadastrado como `unidade` em `kits-para-festa`; `pedido_item_componentes` vazio em todo o banco; `fichas_tecnicas` vazio; nenhuma remessa de produção para o pedido.
- Não há fonte canônica de composição do kit; inferir 50 unidades/1 combo pelo nome seria conversão arbitrária. **Nenhuma conversão nem alteração de estoque foi feita.**
- A Central agora diz explicitamente `composição operacional não cadastrada` e `combos não registrados na produção`. Dependência para exibir números reais: cadastrar a composição do kit (fonte mestre) e persistir `pedido_item_componentes` no pedido; combos passam a vir de `producao_remessas`.

### P1 — itens pequenos

- **P1.01 (PDV sem telefone):** o PDV marca telefone como opcional, mas a RPC vigente (0103) exige 10–13 dígitos para todos os canais; o fallback legado aceitava `''`. A mensagem agora inclui o campo (`Dados do pedido inválidos: telefone`). Foi preparada a minuta local `drizzle/migrations/0143_pdv_retirada_sem_telefone.sql`, copiada da definição vigente lida por `pg_get_functiondef` e alterada **somente** no bloco de telefone: vazio é aceito apenas em `pdv` + `retirada`; qualquer telefone informado continua validado; demais canais/entregas continuam obrigatórios. **Minuta não aplicada** — depende de autorização, backup e janela coordenada.
- **P1.02 (alertas sonoros):** os padrões do código já são ativo/75%/30s e o reconhecimento é individual e persistido por usuário. O observado (desativado/15s) é preferência salva. A UI agora mostra o padrão aprovado e oferece “Restaurar padrão aprovado” como ação explícita; nada é alterado automaticamente.
- **P1.03 (aba Pagamento cortada):** `overflow-x:auto` escopado a `.h02-dialogo [role="tabpanel"]` e `.h02-dialogo .h02-tabela`. As cinco abas e o layout aprovado foram preservados.
- **P1.04 (Financeiro Premium):** rótulos distinguem “Contas a receber (financeiras)” de “pedidos a receber” da conciliação; “Baixas de conta sem meio registrado” deixa de ser confundida com forma efetiva do pedido; eixo deixa de mostrar `R$ 0k` para valores abaixo de mil; data de abertura é formatada e o responsável é resolvido por `profiles` com fallback explícito.
- **P1.05 (Coca-Cola 2L e taxa zerada):** `imagem_url` da Coca-Cola 2L é nula no catálogo e não há asset aprovado/referência no repositório. #1013 é retirada (taxa 0 por regra do servidor) e #2147000302 é pedido de homologação; não há evidência de zeragem automática. **Nenhum dado foi inventado nem valor histórico foi alterado.**

## Arquivos alterados (locais)

- `src/components/admin/pedidos-h02-detalhes.tsx`
- `src/components/central-pedidos.tsx`
- `src/components/recebimentos-pedido.tsx`
- `src/components/alertas-operacionais.tsx`
- `src/components/admin/pedidos-h02.css`
- `src/lib/pedido-pagamento-ledger.ts`
- `src/lib/pedidos-h02.ts`
- `src/lib/criacao-atomica.ts`
- `src/routes/financeiro.tsx`
- `drizzle/migrations/0143_pdv_retirada_sem_telefone.sql` (minuta, não aplicada)
- `scripts/correcoes-homologacao.test.mjs` (novo) e `package.json` (script `teste:correcoes-homologacao`)

## Testes executados nesta rodada

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | OK |
| `npm run teste:correcoes-homologacao` | 10/10 |
| `npm run teste:recebimento-balcao` | 14/14 |
| `npm run teste:central` | todos OK (inclui padrão 75%/30s e reconhecimento individual) |
| `npm run teste:aceite-local` | OK |
| `npm run teste:criacao` | 203 asserções locais OK |
| `npm run teste:criacao-wrapper` | OK |
| `npm run teste:seguranca` | 31/31 |
| `npm run seguranca:destino -- --project-ref lflzlcqinarrcgncafol` | destino autorizado |
| `npm run build:homolog` | OK; 0 referências de produção no bundle |

Não foi executado ensaio remoto com escrita; o ensaio PG17 da rodada anterior (94 asserções) permanece válido porque nenhuma migration aplicada foi alterada.

## Dependências e pendências reais

1. **Backup recuperável de `lflzlcqinarrcgncafol` não confirmado** — bloqueia qualquer migration/concessão remota.
2. Autorização expressa do proprietário para: (a) conceder `executar_financeiro`; (b) aplicar a minuta 0143; (c) publicar/deployar.
3. Homologação não tem perfil `atendente`; testes com conta administrativa **não** substituem a validação pelo perfil real de atendente.
4. Cadastro canônico da composição do kit e asset aprovado da Coca-Cola 2L dependem do proprietário/Comercial; não foram inventados.
5. P0.02 (novas vendas do PDV) e regra de dinheiro com caixa fechado dependem de decisão expressa para não duplicar recebimento.

## Roteiro de homologação manual (após autorização)

1. Conferir o alias fixo e `VITE_DEMO_PREVIEW=0`; abrir caixa no Financeiro e tentar suprimento de R$ 100,00: com a capacidade concedida deve registrar; sem ela deve aparecer `nao_autorizado`.
2. Repetir o mesmo suprimento com a mesma chave: status `repetido` e nenhuma linha duplicada; sangria e fechamento devem fechar com saldo coerente; DRE não deve incluir suprimento/sangria.
3. Pedido #1013: conferir que o ledger continua com um único evento e que a UI mostra “Não registrada neste lançamento”/troco não registrado, sem valores inventados; modalidade permanece a regra aprovada.
4. Pedido #2147000302: aba Histórico deve mostrar a edição de observações com responsável, data/hora, motivo e valores anterior/posterior; atualizar observação na Central e recarregar para confirmar invalidação.
5. Pedido #1013 na Central: conferir “composição operacional não cadastrada” e “combos não registrados na produção”; nenhuma quantidade inferida pelo nome.
6. PDV: criar retirada com nome sem telefone (após aplicar 0143) e entrega sem telefone (deve continuar recusando com `Dados do pedido inválidos: telefone`); informar telefone inválido em qualquer canal e confirmar recusa.
7. Alertas: verificar padrão exibido, restaurar padrão explicitamente e confirmar reconhecimento individual por pedido entre usuários.
8. Detalhe H02: aba Pagamento sem corte horizontal, com as cinco abas preservadas.
9. Financeiro: Conciliação vs Contas a receber, eixo sem `R$ 0k` em valores baixos, data/responsável da abertura do caixa legíveis.
10. Confirmar que o deploy anterior e a produção não foram alterados.
