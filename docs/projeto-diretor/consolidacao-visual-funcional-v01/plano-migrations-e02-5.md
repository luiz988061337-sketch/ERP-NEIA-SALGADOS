# E02.5 — Plano de aplicação e reversão das migrations (somente após autorização)

Data: 01/12/2026
Status: **PREPARADO, NÃO APLICADO**. Nenhuma migration foi executada em
homologação (`lflzlcqinarrcgncafol`) ou produção (`ruioyioynwwwiqbjznoa`).

Este documento consolida a revisão somente leitura de contratos da E02.5. Ele
não autoriza nada: toda aplicação depende de autorização expressa do
proprietário, janela combinada e barreira `scripts/ambiente-seguro.mjs` com
`--project-ref lflzlcqinarrcgncafol`.

## 1. Estado diagnosticado

- `0129` e `0133` continuam **não aplicadas** em homologação. Existem apenas na
  branch `estoque-operacional-vinculos` (`ffd6265`), que **não** é ancestral de
  `c78c99c`/`1999c41`; integração depende de autorização e conferência de
  conflitos.
- A `0143` substituiu `criar_pedido_com_reserva` e rejeita todo item com
  `produto_id = null` (`montagem_sem_modelagem`). Portanto, mesmo com a
  `0095` correta no repositório, **o caminho de componentes está bloqueado
  funcionalmente pela função vigente**.
- `0144`/`0145` transportam `p_itens jsonb` opaco e **não precisam ser
  alterados** para levar componentes; o bloqueio está na criação chamada por
  elas, não no contrato financeiro.
- A `0089` reserva por `produto_id` com `referencia_tipo='reserva_estoque'`;
  a `0129` reserva por `sabor_chave` com `referencia_tipo='reserva_sabor'`.
  A cobertura da `0095` só reconhece o primeiro formato — não existe ponte
  reserva↔cobertura por sabor hoje.
- Preços locais (modalidades, exceções por produto, preços de combo) não são
  lidos pelo servidor; a `0095` usa preço/promoção do produto e
  `categorias.combo_preco_unit`.
- Contratos com componentes permanecem **bloqueados** no PDV por attestation
  (`DEPENDENCIAS_PDV_COMPONENTES_DESATIVADAS`, toda `false`).

## 2. Artefatos preparados nesta etapa

| Artefato | Papel | Aplicado? |
| --- | --- | --- |
| `drizzle/migrations/0146_e02_5_catalogo_comercial.sql` | Tabelas de configuração por produto, preços por categoria/modalidade, combos e componentes de combo, idempotência de cadastro, RLS de leitura da equipe e escrita direta revogada. Falha fechado se `sabores_estoque_vinculos` (0129) ou `pedido_item_componentes` estiverem ausentes. Mantém `disponivel=false` por padrão. | **Não** |
| `src/lib/pdv-venda-atomica.ts` — `DependenciasPdvComponentes` | Attestation separada, falsa por padrão, para liberação futura de componentes no `0144`. | Não (código local) |
| `src/lib/catalogo-comercial-preparado.ts` | 26 sabores + 3 refrigerantes + 25 combos fixos como rascunhos locais (`disponivel=false`). | Não (código local) |
| `docs/.../cadastro-preparado-e02-5.md` / `.json` | Relação completa para aprovação do proprietário. | Não (documento local) |

A `0146` é propositalmente posterior à `0145`, não reutiliza numeração e não
cria RPCs de escrita nesta versão: a ativação remota exigirá RPC posterior
(`salvar_configuracao_comercial` / `salvar_combo_comercial`) com validação
transacional de admin, composição, vínculos e idempotência.

## 3. Pré-requisitos antes de qualquer aplicação remota

1. Congelar a base: revisar este diff, branch, merge-base e trabalho concorrente.
2. Numerar migrations novas sem reutilizar versões antigas.
3. Ensaio em cluster PostgreSQL descartável (PG17) com as migrations reais
   `0089`, `0095`, `0097`, `0103`, `0129`, `0142`–`0145` + novas.
4. Registrar hashes dos corpos atuais de `criar_pedido_com_reserva` e
   `registrar_venda_pdv_atomica` no preflight.
5. Preflight autorizado: `npm run seguranca:destino -- --project-ref
   lflzlcqinarrcgncafol`, confirmar histórico, ausência de `0129`/`0133`,
   ausência de migrations simultâneas e backup recuperável.
6. Confirmar estado real da flag `0144` na homologação diagnosticada.

## 4. Sequência de aplicação (após autorização)

1. **`0129`** — somente conteúdo revisado e aprovado; documentar a inserção fora
   de ordem do histórico `20261126190000` sem renumerar; verificar zero vínculo
   automático, `habilitado=false`, grants e objetos.
2. **`0133`** — somente se o acesso PostgREST direto for necessário; não é
   dependência dos componentes.
3. **`0146`** — catálogo comercial; publicar com combos `disponivel=false`;
   cadastrar/vincular manualmente; **nunca importar `localStorage`
   automaticamente**.
4. **RPCs de escrita do catálogo** (versão nova da `0146` ou `0147`) — admin
   only, `SECURITY DEFINER`, `search_path` fixo, idempotência por chave +
   fingerprint.
5. **Componentes no fluxo financeiro** — migration nova e separada, posterior à
   `0145`, que: restaura a gravação transacional de `pedido_item_componentes`
   a partir da definição da `0143`; resolve preço no servidor por modalidade;
   integra reserva e cobertura por `sabor_chave` **sem dupla reserva**; inclui
   `combo_chave`/modalidade/`sabor_chave` no fingerprint de idempotência.
   Só então a attestation `DependenciasPdvComponentes` pode ser ligada.
6. Habilitar por etapa, com regressões financeiras e de estoque aprovadas,
   conferência no endereço oficial e aprovação manual antes de cada avanço.

## 5. Reversão

- Antes do `COMMIT`: deixar a transação reverter.
- Depois do `COMMIT`:
  1. desligar primeiro flags/attestations (componentes, depois combos);
  2. revogar RPCs e leituras novas quando necessário;
  3. **preservar** pedidos, componentes, catálogo, reservas, ledger e histórico;
  4. restaurar corpo anterior de função somente a partir do hash capturado no
     preflight — nunca reaplicar `0095`, `0143`, `0144` ou `0145`;
  5. para a frente de estoque, avaliar em clone os scripts já ensaiados na
     branch `estoque-operacional-vinculos`
     (`reverter-0129-...sql` e `reverter-0133-...sql`), revertendo `0133`
     antes de `0129`;
  6. nunca usar `DROP` improvisado nem reaplicar migration para “consertar”
     histórico.

## 6. Testes que dependem de banco (pendentes de ensaio autorizado)

Cenários mínimos em cluster descartável: combo 50/100 com componentes; carrinho
misto (bebida + combo + sabor avulso); preço de exceção/categoria/combo;
replay idêntico e divergente; rollback integral; pagamento imediato/retirada/
parcial; reserva+cobertura por sabor sem baixa dupla; RLS/ACL (admin escreve,
equipe lê, motoboy/cliente não acessam); zero importação automática de dados
locais.

Os ensaios atuais de `0144`/`0145` usam stub que grava apenas `pedido_itens`
(`scripts/central-pg17/criar-pedido-stub-0144.sql`) — **não provam**
compatibilidade com componentes nem com preço canônico.
