# Publicação controlada da Fase 1 — 0143/0144 em homologação

Data: 28/11/2026  \nDestino: Supabase `lflzlcqinarrcgncafol`, branch
`resgate-visual-h01-h07-codex`, projeto Vercel `erp-neia-salgados`, alias fixo
<https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app>  \nProdução `ruioyioynwwwiqbjznoa`: **intocada**, sem deploy, migration, concessão
ou leitura de escrita.

> Esta publicação **não** representa aprovação definitiva da Fase 1. Ela
> depende da validação funcional e da aprovação expressa do proprietário.

## 1. Conferência prévia

| Item | Resultado |
| --- | --- |
| Checkpoints reconhecidos | `b618c82`, `3dcddce`, `4804e4e` |
| Documentação oficial | Protocolo do Projeto Diretor e documentos da Fase 1 conferidos |
| Divergência Git | Oficial e `origin` em `c7f344c`; cinco commits validados adiante, sem commit remoto ausente na candidata |
| Destino | CLI linkada em `lflzlcqinarrcgncafol`; URL efetiva do terminal corrigida para homologação antes de qualquer escrita |
| Histórico remoto | 15 versões, última `20261128071000` (0142); 0143/0144 ausentes |
| Backup anterior | Estado remoto idêntico ao pacote validado `LFL-NATIVO-20261128-120749-2b67a29e`: 3 eventos/17.470 centavos, 5 pedidos, 31 produtos/3.099 estoque, 1 reserva, 1 sessão aberta, 1 usuário, 1 capacidade |
| Dependências | `reservar_pedido_atomico`, `pedido_cobertura_reserva`, `distancia_linha_reta_km`, `criar_pedido_com_reserva`, `auth.uid()`, `neia_operacao.tem_capacidade`, `public.has_role` — todas presentes |
| Reversão | `scripts/central-pg17/reverter-0144.sql` ensaiado em clone local; preserva 0142, eventos e grants |

A aparente divergência de contagem de policies/triggers (159/61 no remoto
contra número menor registrado em documento anterior) foi verificada: o banco
restaurado do backup apresenta exatamente os mesmos 159 policies e 61 triggers
quando consultado com o mesmo critério. Não havia alteração posterior ao backup.

## 2. Backup atualizado

Pasta: `C:\Users\User\ERP-NEIA-BACKUPS\LFL-NATIVO-20261128-PUBLICACAO-PREFLIGHT`,
fora do repositório. Nenhum dump, segredo, credencial ou arquivo temporário foi
versionado.

| Arquivo | Bytes | SHA-256 |
| --- | --- | --- |
| `database-full.sql` (schema) | 592.407 | `68518974A885857CEDC377B1BCFDDB013D68FD99A8B5D914D604EF2F1BE13171` |
| `database-data.sql` (dados) | 98.154 | `EAAC289F1C4979B943899FA8365A642B55A0D751FD731A49BB9061D31AD9D8E1` |

Gerado por `supabase db dump --linked --project-ref lflzlcqinarrcgncafol`, com
destino explícito e sem senha em argumento, arquivo ou relatório.

Validação: os dois arquivos foram restaurados em instância Supabase local limpa
e isolada (`restauro-lfl-publicacao`), com `ON_ERROR_STOP=1`. Antes da carga de
dados foram removidos apenas os registros gerenciados criados pelo próprio
Supabase local, para evitar colisão de chaves. Resultado: 3 eventos/17.470
centavos, 5 pedidos, 31 produtos/3.099 estoque, 1 usuário, 1 capacidade, 1
sessão aberta, 1 reserva, colunas da 0142 presentes, RPC da 0144 ausente.

Limitações documentadas do dump da CLI: ele não inclui a tabela
`supabase_migrations.schema_migrations` nem todos os objetos internos das
plataformas Auth/Storage/Realtime; a lista das 15 versões ficou registrada na
conferência prévia. O pacote nativo anterior, com `pg_restore --exit-on-error`,
continua sendo a prova completa de recuperação e permanece disponível.

## 3. Integração, checkpoints e versionamento

`git merge --ff-only` na worktree oficial, sem conflitos e sem force push.
Push de `resgate-visual-h01-h07-codex` de `c7f344c` para `1c8f4ec` e push das
três tags reconhecidas:

| Checkpoint | Commit |
| --- | --- |
| `checkpoint-central-pdv-contrato-integracao-local-01` | `b618c82` |
| `checkpoint-central-corte-build-expectativa-local-01` | `3dcddce` |
| `checkpoint-central-validacao-final-local-01` | `4804e4e` |
| Checkpoint deste relatório | commit corrente |

Commit de integração adicional: `1c8f4ec` — consulta de preflight de
homologação. Tag de publicação: `checkpoint-central-fase1-publicacao-homolog-01`.

## 4. Migrations aplicadas

Executor: `npm run sql:homolog -- --arquivo <arquivo> --project-ref
lflzlcqinarrcgncafol`, sempre com simulação sem `--confirmar` antes da aplicação.
Barreira de destino aprovada com variáveis explícitas de homologação.

| Migration | Simulação | Aplicação | Evidência |
| --- | --- | --- | --- |
| `0143_pdv_retirada_sem_telefone.sql` | exit 0 | exit 0 | regra `v_canal = 'pdv' AND v_tipo_entrega = 'retirada'` presente em `criar_pedido_com_reserva` |
| `0144_pdv_atomico_contrato_0142.sql` | exit 0 | exit 0 | colunas, constraints, índice e RPCs conferidos |

A 0142 **não** foi reaplicada.

Conferência pós-aplicação:

| Verificação | Resultado |
| --- | --- |
| Colunas novas | `origem` e `caixa_sessao_id` presentes |
| Constraint de origem | `pedido_pagamento_eventos_origem_check` presente |
| FK da sessão | `pedido_pagamento_eventos_caixa_sessao_fk` para `caixa_sessoes(id)` |
| Índice | `pedido_pagamento_eventos_caixa_sessao_idx` presente |
| RPCs | 0142 preservada; `verificar_recebimento_por_chave(text)`; `registrar_venda_pdv_atomica(uuid,jsonb,jsonb,jsonb,uuid)` |
| Grants | venda: `authenticated` sim, `anon` não; consulta por chave: `authenticated` sim, `service_role` não |
| Ledger | 3 eventos e 17.470 centavos; `origem` e `caixa_sessao_id` nulos nos registros antigos; 0 chaves duplicadas |
| Operação | 5 pedidos, 1 reserva, 1 sessão aberta, 31 produtos/3.099 estoque |
| Histórico de migrations | permanece com 15 versões e última `20261128071000` |

As migrations foram aplicadas por SQL direto, conforme autorização. O histórico
não foi reescrito e nenhuma versão foi inventada; esta ata é a reconciliação
documentada exigida para esse modo de aplicação. A 0144 não foi reaplicada.

Idempotência, vínculo de sessão, reservas e não duplicidade foram provados no
banco restaurado com testes funcionais e de concorrência. Em homologação não
foram criados pedidos de teste: a conferência remota foi estrutural e de
integridade, para não alterar dados operacionais.

## 5. Capacidades financeiras

Situação atual em homologação, sem e-mail ou credencial:

| Conta |Papel | Capacidade |
| --- | --- | --- |
| `8a788a93-0ecf-483e-a402-cc09f84fcd9c` | `admin` | `receber_pagamento` |
| Nenhuma outra conta | nenhum outro papel | nenhuma outra capacidade |

Necessárias para a Fase 1:

| Capacidade/papel | Finalidade | Situação |
| --- | --- | --- |
| `receber_pagamento` | autorizar RPCs de recebimento, inclusive para Admin | já concedida ao administrador |
| `executar_financeiro` | suprimento, sangria e operações de caixa | **em falta**; não concedida |
| `conferir_caixa` | conferência final de caixa, se o fluxo exigir | não concedida |
| papel `atendente` + `receber_pagamento` | testing real do perfil da Central | **em falta**; conta não indicada pelo proprietário |

Nenhuma permissão foi concedida nesta rodada. Não houve ampliação de
privilégios administrativos nem criação de usuário ou papel.

Flag operacional `VITE_FF_PDV_CONTRATO_0144`: **ausente/desligada** no Preview
da branch oficial. O gate do adaptador é fail-closed e exige 0142, 0143, 0144 e
remoção do fallback legado; sem a indicação da conta de atendente e sem
`executar_financeiro`, habilitá-la interromperia o PDV com estado `preparado`.
A flag permanece como está até o proprietário autorizar as dependências.

## 6. Testes, build e publicação

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` | OK |
| `npm run seguranca:destino -- --project-ref lflzlcqinarrcgncafol` | aprovado |
| `teste:correcoes-homologacao`, `teste:recebimento-balcao`, `teste:central` | OK |
| `teste:seguranca`, `teste:criacao` (203 asserções) | OK |
| `teste:pdv-atomico-proposta`, `teste:pdv-atomico-adaptador` (30 asserções) | OK |
| `npm run build:homolog` | OK — 396 arquivos, 13 de homologação, 0 de produção |
| `verificar-bundle-homolog.mjs .vercel/output` | OK — 401 arquivos, 13 de homologação, 0 de produção |
| `vercel curl <alias>` | HTML servido sem banner de demonstração e sem referência de produção |

O primeiro `vercel build` foi bloqueado pelo verificador porque o terminal
herdava `VITE_SUPABASE_URL` de produção. Nenhum deploy foi feito nessa condição:
o output foi descartado, as variáveis de homologação foram definidas
explicitamente e o build foi refeito. Esse bloqueio comprovou a eficácia da
barreira.

| Item de deploy | Resultado |
| --- | --- |
| Comandos | `vercel pull --environment=preview --git-branch=resgate-visual-h01-h07-codex`, `vercel build`, `vercel deploy --prebuilt --yes --target preview`, `vercel alias set <url> <alias>` |
| Deployment | `dpl_Dd8yoUUfCfjyZFwUP2Cs7FSpwgHw` — READY, target `preview` |
| URL própria | <https://erp-neia-salgados-emluprnbd-luiz988061337-3147s-projects.vercel.app> |
| Alias oficial | aponta para o deployment acima, conferido por `vercel inspect` |
| Proteção | `vercel_authentication` preservada |
| Produção | `erp-neia-salgados.vercel.app` continua em `dpl_DK144zp5kG9FSsL4J5HdniQ34Ukk`, target `production`, sem promoção |

## 7. Roteiro para validação manual do proprietário

Abrir o alias fixo em homologação, autenticar e confirmar: ausência do banner de
demonstração, menu lateral aprovado, Central da Atendente e módulos H01–H07
intactos.

1. **PDV — retirada sem telefone:** registrar venda de retirada com nome e sem
   telefone; a venda deve ser aceita pelo contrato atômico. Informar telefone
   inválido e confirmar recusa; entrega sem telefone continua recusada.
2. **Dinheiro:** informar valor entregue maior que o devido; conferir líquido,
   troco separado, forma efetiva, origem `pdv`, sessão de caixa vinculada,
   estoque baixado e pedido quitado. Tentar sem caixa aberto: deve bloquear.
3. **Pix, crédito e débito:** sem confirmação efetiva, bloquear; confirmados,
   registrar sem troco e sem sessão inventada. Conferir no ledger e no
   Financeiro Premium.
4. **Dividido e parcial:** duas linhas na mesma venda e dois recebimentos
   parciais pela Central; quitação somente com saldo zero.
5. **Duplicidade e recuperação:** repetir o mesmo pedido/chave; deve devolver
   `ja_criado`/`repetido` sem segundo evento. Após queda de conexão, consultar
   por chave e confirmar o primeiro lançamento.
6. **Sessão divergente e soma divergente:** sessão diferente para a mesma chave
   e valor total diferente do pedido devem ser recusados sem gravar.
7. **Caixa:** com `executar_financeiro` concedido à conta indicada, testar
   suprimento e sangria, repetição da chave e valor divergente. Troco e
   suprimento não podem virar receita; sangria não pode virar despesa automática.
8. **Perfil de atendente:** com a conta Auth indicada pelo proprietário,
   papéis/capacidades mínimos concedidos, conferir recebimento, edição apenas
   de observações com auditoria e bloqueio em estados finais. Conta Admin não
   substitui esse teste.
9. **Histórico/CSV:** registros anteriores à 0142 aparecem como “não
   registrado”; troco fora da receita; exportar e comparar.
10. **Regressão visual e funcional:** H01–H07, checkout, pedidos, estoque,
    financeiro, áreas públicas e App Motoboy, preservando layouts aprovados.
    Não gerar cobrança externa real.

## 8. Reversão

Se houver falha funcional ou visual, voltar o alias ao deployment anterior
`dpl_FExuR8eCwnzEAJo7DzTNrFNbQj9v` (ou ao imediatamente anterior verificado no
momento), sem promover produção. Para o banco, usar
`scripts/central-pg17/reverter-0144.sql` no destino explicitamente autorizado e
registrar a operação. A 0142 não deve ser reaplicada nem usada como rollback.
Nenhuma reversão foi executada nesta etapa.

## 9. Pendências reais

1. Validação funcional e aprovação expressa do proprietário no alias oficial.
2. Indicação da conta Auth de atendente e autorização para conceder
   `executar_financeiro` (e, se necessário, `conferir_caixa`).
3. Decisão sobre habilitar `VITE_FF_PDV_CONTRATO_0144` após as dependências.
4. Fases 2–5, WhatsApp, composições de produtos e novos módulos permanecem
   fora do escopo.
5. A aprovação definitiva da Fase 1 não foi concedida; produção permanece
   protegida.
