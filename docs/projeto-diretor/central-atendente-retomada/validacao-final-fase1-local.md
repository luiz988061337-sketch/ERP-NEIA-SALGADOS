# Consolidação final da Fase 1 — validação local

Data: 28/11/2026  
Branch isolada: `central-atendente-retomada-opencode`  
Base: `b618c82` (`checkpoint-central-pdv-contrato-integracao-local-01`)  
Homologação: `lflzlcqinarrcgncafol`, alias fixo
<https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app>,
`VITE_DEMO_PREVIEW=0` e `NEIA_AMBIENTE=homologacao`  
Produção `ruioyioynwwwiqbjznoa`: absolutamente protegida, sem leitura de
alteração, migration, deploy ou credencial nesta etapa.

> **Estado:** trabalho exclusivamente local. Nenhuma migration remota, concessão
> de permissão, push ou deploy foi executado. A publicação em homologação
> continua dependendo de autorização expressa do proprietário. A aprovação
> definitiva da Fase 1 depende ainda da validação manual no alias oficial.

## 1. Checkpoints locais

| Checkpoint | Commit | Finalidade |
| --- | --- | --- |
| `checkpoint-central-pdv-contrato-integracao-local-01` | `b618c82` | Contrato 0144 corrigido e integração PDV preparada, flag desligada |
| `checkpoint-central-corte-build-expectativa-local-01` | `3dcddce` | Correção da expectativa obsoleta em `scripts/corte-build.test.mjs` |
| `checkpoint-central-validacao-final-local-01` | commit deste documento | Registro da recuperação, dos testes e do plano de publicação |

Todos os checkpoints são **locais**. Nenhum foi enviado para a branch oficial
`resgate-visual-h01-h07-codex`.

## 2. Recuperação comprovada do backup atual

Pacote autorizado: `LFL-NATIVO-20261128-120749-2b67a29e`, em
`C:\Users\User\ERP-NEIA-BACKUPS`. Não há dump, segredo, credencial ou arquivo
temporário versionado; o pacote permanece fora do repositório.

Conferências anteriores à restauração: 6/6 arquivos com bytes e SHA-256 iguais
ao manifesto; `database-full.dump` com 1.307.715 bytes; inventário com 2.035
linhas idêntico ao índice do `pg_restore -l`; 3 objetos de Storage exportados e
conferidos. O pacote é posterior à 0142 e contém o histórico até
`20261128071000`.

Ambiente: Docker Engine 29.9.2, Docker Desktop 4.98.0, WSL2 `docker-desktop`
operacional, Supabase CLI 2.122.0. O ensaio usou a imagem
`public.ecr.aws/supabase/postgres:17.11.0.006`, que fornece `pg_cron` e
`supabase_vault`. PostgreSQL 17 nativo não serve para este ensaio.

Restauração executada em banco novo e descartável dentro do container isolado,
com `pg_restore --exit-on-error` e **exit 0**. Foi necessário ajustar apenas
`cron.database_name` no container porque o `pg_cron` só cria extensões no banco
configurado. Nada disso tocou o remoto. O container foi encerrado ao final da
primeira etapa e novamente isolado para a validação das migrations.

| Verificação no banco restaurado | Resultado |
| --- | --- |
| Versão | PostgreSQL 17.11 |
| Extensões | `pg_cron`, `supabase_vault`, `pgcrypto`, `uuid-ossp` |
| Histórico | 15 versões; última `20261128071000`; 0142 exatamente 1x |
| Ledger | 3 eventos, 17.470 centavos |
| Colunas da 0142 | 3 presentes; eventos antigos com `NULL`, nenhum troco preenchido |
| RPCs | `registrar_pagamento_pedido_efetivo` (6 args) e `verificar_recebimento_por_chave` |
| 0144 antes da aplicação | `registrar_venda_pdv_atomica` ausente, como esperado |
| Grants | EXECUTE da RPC efetiva para `authenticated`; negado para `anon` |
| RLS/objetos | RLS ativa no ledger; 154 policies; 59 triggers; 1 usuário Auth; 3 objetos Storage |

**Barreira de recuperação superada.** O backup atual é recuperável em ambiente
isolado com as extensões exigidas.

## 3. Testes locais da consolidação

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | OK |
| `npm run teste:correcoes-homologacao` | OK (10/10) |
| `npm run teste:recebimento-balcao` | OK (14/14) |
| `npm run teste:central` | OK |
| `npm run teste:aceite-local` | OK |
| `npm run teste:criacao` | OK (203 asserções) |
| `npm run teste:criacao-wrapper` | OK |
| `npm run teste:seguranca` | OK (31/31) |
| `npm run teste:pdv-atomico-proposta` | OK (12/12) |
| `npm run teste:pdv-atomico-adaptador` | OK (30 asserções) |
| `node --test scripts/corte-build.test.mjs` | OK após a correção registrada abaixo |
| `npm run seguranca:destino -- --project-ref lflzlcqinarrcgncafol` | aprovado |
| `npm run build:homolog` | OK — 396 arquivos, 13 referências de homologação, 0 de produção |

### Correção da expectativa obsoleta

`scripts/corte-build.test.mjs` exigia `if (!BUILD_DE_CORTE && status ===
"cancelado")` em `src/routes/admin.tsx`. O commit aprovado `968664d` (Central
H02) removeu esse caminho: o arquivo não contém `BUILD_DE_CORTE`,
`onStatus(p, "cancelado")` nem UPDATE direto de status de pedido.

A expectativa foi substituída por uma **asserção mais forte**: esses três
trechos precisam estar ausentes. As demais proteções do teste — gate de criação,
gate de cancelamento, decisão atômica, chamada exclusiva à RPC 0093, attestation
de remoção de fallback e bloqueio de bundle antigo — permanecem intactas e
passaram. Nenhuma proteção de segurança foi enfraquecida e nenhuma funcionalidade
foi alterada; a mudança é apenas no teste.

## 4. Validação efetiva das migrations 0143 e 0144

Executada somente em banco local descartável, clonado do backup restaurado.
Ordem: **0143 → 0144**. A 0142 já estava aplicada no backup e **não foi
reaplicada**.

### 4.1 Dependências e aplicação

Antes da aplicação: `reservar_pedido_atomico(uuid)`,
`pedido_cobertura_reserva(uuid)`, `distancia_linha_reta_km(...)` e
`criar_pedido_com_reserva(uuid,text,jsonb,jsonb)` presentes;
`registrar_venda_pdv_atomica` ausente. A 0143 e a 0144 foram aplicadas com
`psql -v ON_ERROR_STOP=1`, ambas com exit 0, dentro do container local.

Evidência de linha de base: antes da 0143, retirada no PDV com nome e sem
telefone retornava `dados_invalidos/campo=telefone`, sem criar pedido.

### 4.2 Estrutura, permissões e integridade após a 0144

| Verificação | Resultado |
| --- | --- |
| Colunas novas | `origem` (text) e `caixa_sessao_id` (uuid) |
| Constraint de origem | aceita `NULL`, `checkout`, `pdv`, `atendente` |
| FK da sessão | `caixa_sessoes(id)` com `ON DELETE SET NULL` |
| Índice | `pedido_pagamento_eventos_caixa_sessao_idx` (parcial) |
| RPCs | 0142 preservada; `registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)`; consulta por chave atualizada |
| Grants | venda: `authenticated` sim, `anon` não; consulta por chave: `authenticated` sim, `service_role` não |
| Histórico anterior | 3 eventos e 17.470 centavos intactos, com `origem`/`caixa_sessao_id` nulos |
| Schema migrations | última versão continua `20261128071000`; 0143/0144 não reescreveram histórico |

### 4.3 Testes positivos e negativos

Todos executados sobre o banco restaurado, com produto real do catálogo, ledger
real, reservas reais, caixa real e usuários sintéticos criados apenas no banco
descartável. Nenhuma cobrança, QR Code ou cobrança externa foi gerada.

- **0143:** retirada no PDV sem telefone passa da validação; checkout sem
  telefone, telefone inválido e entrega sem telefone continuam recusados.
- **Dinheiro com caixa aberto:** pedido nasce pendente e é quitado pela RPC da
  0142; evento único com líquido, valor entregue, troco separado, forma efetiva,
  origem `pdv`, sessão vinculada, autor e chave derivada; trigger da 0106 não
  duplicou; reserva de estoque criada e estoque baixado em uma unidade;
  histórico de criação atômico gravado.
- **Reenvio:** `ja_criado` + linha `repetido`; pedido, evento e reserva não
  duplicados.
- **Sessão divergente:** recusada; sessão original preservada.
- **Caixa fechado:** sem sessão e com sessão explicitamente fechada, recusa
  antes de criar pedido. A restrição real de uma única sessão aberta foi
  respeitada nos testes.
- **Pix, crédito e débito:** sem confirmação, recusa sem criar pedido;
  confirmados, registro com forma efetiva, sem troco e sem sessão inventada.
- **Dividido:** duas linhas, chaves distintas, troco apenas na linha em dinheiro
  e quitação do pedido.
- **Parcial:** dois recebimentos pela RPC canônica da Central; saldo
  intermediário `pendente`, quitação apenas no segundo, dois eventos.
- **Soma divergente:** transação inteira desfeita — nenhum pedido, evento ou
  reserva persistiu.
- **Chave conflitante:** valor divergente recusado; evento original preservado.
- **Sem autorização:** usuário sem papel/capacidade e atendente sem capacidade
  receberam `nao_autorizado`, sem criar pedido; consulta por chave também negada.
- **Permissões individualizadas:** atendente com `receber_pagamento` concluiu a
  venda com autor individualizado, mas não operou caixa; Admin sem
  `executar_financeiro` teve suprimento negado; após concessão **local** da
  capacidade, suprimento e sangria foram registrados, repetição devolveu
  `repetido`, valor divergente foi recusado e nenhum valor virou receita ou
  despesa automática. A capacidade local foi revogada ao final.
- **Recuperação por chave:** consulta informou evento, origem, troco e sessão;
  chave inexistente retornou `nao_registrado`.
- **Preservação:** os três eventos anteriores são idênticos aos do snapshot; o
  histórico de migrations e a RPC da 0142 permanecem inalterados.
- **Concorrência:** duas chamadas simultâneas com o mesmo identificador
  retornaram `criado` e `ja_criado`; resultado final: 1 pedido, 1 evento, 1
  reserva, pedido pago.

Resultado: `0143_RESTAURADO_OK`, `0144_RESTAURADO_OK` e concorrência aprovada.

### 4.4 Reversão

Em clone separado do banco já migrado, `scripts/central-pg17/reverter-0144.sql`
removeu a RPC da 0144, as duas colunas, a constraint, a FK e o índice; restaurou
a consulta por chave da 0142 e manteve seus grants. Os 3 eventos anteriores, os
17.470 centavos e a versão `20261128071000` permaneceram intactos. Resultado:
reversão aprovada. Nada foi revertido em homologação.

### 4.5 Falhas encontradas e correções necessárias

Não houve falha nas migrations nem nas regras operacionais. As três intercorrências
foram do próprio ensaio e foram corrigidas no procedimento, sem alterar o
produto:

1. O `pg_cron` exige `cron.database_name` igual ao banco da extensão — ajuste
   apenas no container descartável.
2. O banco real permite apenas uma sessão de caixa aberta — o teste passou a
   usar a sessão existente e a alternar sessões localmente.
3. O backup já contém um evento antigo com chave `pedido:confirmacao:` — a
   asserção de não duplicidade foi restrita ao pedido novo, como deveria ser
   desde o início.

Nenhuma dessas correções enfraqueceu uma verificação.

## 5. Preparação da publicação — NÃO EXECUTADA

Sequência proposta, somente após autorização expressa do proprietário:

1. **Branch e sincronização:** conferir a oficial
   `resgate-visual-h01-h07-codex`, buscar alterações e integrar os commits
   locais sem force push. A publicação deve sair somente da branch oficial.
2. **Barreira de destino:** `npm run seguranca:destino -- --project-ref
   lflzlcqinarrcgncafol`, com variáveis explícitas de homologação; recusar
   qualquer herança de produção ou `.env` divergente.
3. **Simulação:** `npm run sql:homolog -- --arquivo
   drizzle/migrations/0143_pdv_retirada_sem_telefone.sql --project-ref
   lflzlcqinarrcgncafol` (sem `--confirmar`), depois o mesmo para
   `0144_pdv_atomico_contrato_0142.sql`. Nada é executado nessa etapa.
4. **Aplicação autorizada:** repetir os dois comandos com `--confirmar`, nessa
   ordem, um por vez, conferindo cada saída antes do seguinte. A 0142 não entra
   nesta sequência.
5. **Conferência pós-aplicação:** executar as verificações de estrutura, RPCs,
   grants, ledger e preservação já usadas no item 4.2 e registrar o resultado.
   A 0143 e a 0144 são minutas SQL aplicadas diretamente; se for adotado o
   registro de versão, ele deve ser documentado como reconciliação explícita,
   sem reaplicar DDL.
6. **Capacidades:** manter a conta administrativa já autorizada com
   `receber_pagamento`; conceder `executar_financeiro` somente a ela, se o
   proprietário autorizar. `conferir_caixa` e qualquer papel `atendente` só
   mediante indicação da conta Auth pelo proprietário. Nenhuma capacidade
   ampla, usuário ou papel novo deve ser criado automaticamente.
7. **Flag operacional:** `VITE_FF_PDV_CONTRATO_0144` permanece desligada até
   que migrations, grants, publicação e remoção do fallback estejam
   coordenados. O gate do adaptador é fail-closed e exige 0142, 0143, 0144 e a
   remoção do fallback legado antes de habilitar.
8. **Build e publicação:** `npm run build:homolog` com `.env.homolog.local`,
   conferindo 0 referência de produção; `vercel pull --environment=preview
   --git-branch=resgate-visual-h01-h07-codex`, `vercel build`, `vercel deploy
   --prebuilt --yes --target preview` e `vercel alias set <url> <alias>` com o
   alias fixo. `VITE_DEMO_PREVIEW=0` e `NEIA_AMBIENTE=homologacao`.
9. **Recuperação e reversão:** manter o pacote atual fora do Git; em caso de
   falha, usar `scripts/central-pg17/reverter-0144.sql` e, se autorizado, a
   reversão da 0143 documentada no ensaio, sempre com destino declarado e sem
   reaplicar a 0142. Nunca usar backup anterior à 0142 como rollback direto.
10. **Validação manual:** executar no alias oficial os cenários do roteiro de
    `consolidacao-operacional-fase1.md`, incluindo caixa fechado, dinheiro com
    troco, Pix/cartão confirmados, dividido/parcial, chave repetida, conectividade,
    suprimento/sangria, histórico/CSV, Financeiro Premium, regressão visual e
    testes com conta real de atendente indicada pelo proprietário. Sem gerar
    cobrança real.

Nenhuma dessas etapas foi executada nesta rodada.

## 6. Pendências reais

1. Autorização expressa para aplicar 0143 e 0144 em homologação.
2. Autorização para conceder `executar_financeiro` à conta administrativa e
   indicação da conta Auth real de atendente, se desejar testar esse perfil.
3. Integração dos commits locais na oficial e publicação no alias fixo.
4. Validação manual do proprietário no alias oficial, inclusive com atendente
   real; sem ela não há aprovação definitiva da Fase 1.
5. Cadastro canônico da composição dos produtos e do asset aprovado da
   Coca-Cola 2L — nenhum valor, imagem ou quantidade foi inventado.
6. Fases 2–5, W01, cadastro de produtos/fotos e novos módulos permanecem fora do
   escopo.

## 7. Parecer

**Apto para publicação condicionada em homologação**, desde que cumpridas as
etapas autorizadas do item 5 e a validação manual do proprietário.

**Não apto para aprovação definitiva nem para produção.** O parecer refere-se
ao estado local validado; não substitui a autorização expressa, a publicação
coordenada, os testes com atendente real ou a conferência manual no alias
oficial. Produção permanece intocada.
