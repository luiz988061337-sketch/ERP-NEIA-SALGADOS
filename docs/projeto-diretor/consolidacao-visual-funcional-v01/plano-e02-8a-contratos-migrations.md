# E02.8.A — contratos operacionais, migrations e solução definitiva de persistência

Data: 03/12/2026
Status: **PREPARADO LOCAL — nada aplicado.** Nenhuma migration foi executada em
homologação (`lflzlcqinarrcgncafol`) ou produção (`ruioyioynwwwiqbjznoa`). Sem
push, deploy, gravação remota ou alteração de flags. Este documento não
autoriza nada: toda aplicação depende de autorização expressa do proprietário,
janela combinada e barreira `scripts/ambiente-seguro.mjs` com
`--project-ref lflzlcqinarrcgncafol`.

## 1. Artefatos revisados

- `drizzle/migrations/0129_vinculos_operacionais_salgados.sql` — branch
  `estoque-operacional-vinculos` (`ffd6265`), 1.928 linhas.
- `drizzle/migrations/0133_acl_reserva_estoque_dia.sql` — mesma branch.
- `drizzle/migrations/0146_e02_5_catalogo_comercial.sql` — árvore atual
  (minuta local, não aplicada).
- `drizzle/migrations/0144_pdv_atomico_contrato_0142.sql` e contexto
  `0143`/`0145` — árvore atual (minutas não aplicadas).
- Documentos: `revisao-0129-0133.md`, `plano-migrations-e02-5.md`,
  `relatorio-e02-7.md`.
- Branch oficial `resgate-visual-h01-h07-codex` (`c78c99c`) e inventário de
  numeração de todas as refs.

## 2. Estado diagnosticado

- Homologação: 18 migrations em `supabase_migrations.schema_migrations`, mais
  recente `20261128071003`; `0129` e `0133` **ausentes** (revisão E02.2).
- Árvore atual: `0129` e `0133` **ausentes**; `0137`/`0138` **nunca existiram**
  em nenhuma ref (verificado) — são apenas números livres, não conflito.
  `0144`/`0145`/`0146` presentes como minutas locais não aplicadas.
- Branch `estoque-operacional-vinculos` não é ancestral da árvore atual nem da
  oficial; contém `0129`/`0133` e não contém `0130`–`0146`. A oficial contém
  `0130`–`0132` (Central da Atendente) e `0134` em diante.
- A `0129` registra a versão `20261126190000`, **anterior** à já aplicada
  `20261128071003`: aplicar agora seria inserção fora de ordem no histórico,
  sem renumerar, reescrever ou reaplicar nada.

## 3. Dependências, ordem e conflitos

| Artefato | Exige | Conflito / observação |
| --- | --- | --- |
| `0129` | `0128` (sabores canônicos) | DDL não conflita com `0143`–`0145` (acrescenta colunas, tabelas, views e funções). Cria **zero** vínculos automáticos; `habilitado=false`; margem 100. Registra histórico fora de ordem (`20261126190000`). |
| `0133` | `0129` + `0130`–`0132` (todos presentes na árvore atual) | Só reconcilia `EXECUTE` de `reservar_estoque_atomica` e `reservar_pedido_atomico` para `authenticated`; não altera corpo, RLS nem dados. Aplicada isoladamente não resolve a ponte semântica de reservas. |
| `0146` | `0129` (`sabores_estoque_vinculos`) + `pedido_item_componentes` | Falha fechado se ausentes. `disponivel=false` por padrão; não reabre componentes no PDV; não importa `localStorage`. |
| `0144`/`0145` | `0142` | Transportam `p_itens jsonb` opaco — **não precisam ser alterados** para levar componentes. Intocados. |
| Ponte reserva↔estoque | `0095`/`0089` (reserva por `produto_id`) × `0129` (contagem por `sabor_chave`) | Conflito semântico: mesmo saldo pode ser visível por um caminho e invisível pelo outro. Ponte explícita é pendência da sequência de componentes (plano E02.5 §4.5). |
| Componentes no PDV | `0143` vigente rejeita item com `produto_id = null` (`montagem_sem_modelagem`) | Caminho de componentes bloqueado funcionalmente; attestation `DependenciasPdvComponentes` permanece **falsa**. |

Regras inegociáveis desta sequência: não reaplicar migrations existentes, não
alterar seu histórico, não reutilizar numeração, não simultanear migrations no
mesmo banco.

## 4. Solução definitiva — mapa de domínio → fonte persistida

| Domínio | Fonte definitiva (servidor) | Estado atual no app | Migration / contrato | Pendência |
| --- | --- | --- | --- | --- |
| Vínculos por `sabor_chave` | `sabores_estoque_vinculos` | `localStorage` `neia.e02.2.vinculos.v1` (`src/lib/vinculos-operacionais.ts`) | `0129` + RPC `vincular_sabor_estoque_produto` (já escrita na 0129) | Aplicação da `0129`; nenhuma correspondência automática por semelhança de nome |
| Modalidades comerciais | `comercial_produto_config` | `localStorage` `neia.e02.3.configuracao-produtos.v1` (`src/lib/configuracao-comercial.ts`) | `0146` | RPC de escrita (`salvar_configuracao_comercial`) — minuta `0147` na E02.8.B |
| Preços por modalidade | `comercial_categoria_precos` + exceções em `comercial_produto_config` | `localStorage` `neia.e02.3.modalidades.v1` | `0146` | Sementes de referência (fritos 42,50; mini pastéis 45,00; assados 50,00; empadas 54,00; mini pizzas 54,00; Coca 18,00; Fanta 15,00; Vedete 12,00) **somente como proposta para aprovação**; nunca sobrescrever preço existente; nada de `R$ 0,85` |
| Composições de combos | `comercial_combos` + `comercial_combo_sabores` | `localStorage` `neia.e02.2.combos.v1` + rascunhos em `src/lib/catalogo-comercial-preparado.ts` | `0146` | 25 combos nascem `disponivel=false`; ativação só por RPC posterior com validação |
| Canais de venda | `disponivel_pdv` / `disponivel_cardapio` em `comercial_produto_config` e `comercial_combos` | flags na configuração local | `0146` | Colunas, não tabela de canais: PDV e cardápio leem a **mesma** coluna, sem espelho |
| Promoções | `produtos.promo_inicio/promo_fim/promo_ativo/preco_promocional` (**já remotos**) | já gravados no Supabase; validação da E02.7.3 contra `precoCheioComercial` | contrato existente de `produtos` | Sem preço cheio comercial válido → `invalida`; sem promocional válido → não libera venda; sem fallback legado |
| Embalagens (regras de catálogo) | **nova** tabela `comercial_embalagens` | `localStorage` `neia.e02.7.embalagens.v1` (`src/lib/cadastro-embalagens.ts`) | minuta `0147` (E02.8.B) | Saldo físico permanece em `insumos`; exportação assistida para aprovação, nunca importação automática |
| Estoque físico, lotes, reservas, movimentações | `lotes`, `reservas_estoque`, `estoque_movimentacoes`, `reserva_consumos`, `estoque_mov_operacoes` + view `vw_saldos_sabores_estoque` | já existentes (`0042`, `0087`, `0095` etc.) | `0129` completa identidade por `sabor_chave`, FEFO, idempotência, compromissos e bloqueios | Ponte `produto_id` ↔ `sabor_chave` (item 5 do plano E02.5) |
| Fabricação múltipla (E02.8.C/D) | RPC transacional `registrar_fabricacao_multipla` sobre `lotes`/`registrar_mov_estoque` + preflight `consultar_contrato_fabricacao_multipla` | E02.8.C/D — fachada canônica `src/lib/fabricacao-salgados.ts` + UI de confirmação única via fachada | minuta `0148` (E02.8.C/C.1; fachada E02.8.D) | Idempotência por chave, validação de todos os itens antes de gravar, um lote por sabor, validade padrão/individual, zero gravação parcial; sem migration aplicada sem autorização — integração PDV/cardápio/produção permanece local |
| Refrigerantes | produtos próprios, estoque independente (`insumos`) | já remotos | contrato existente | Preços por garrafa apenas como referência para aprovação |

Todos os salgados continuam com **estoque físico único por sabor**, compartilhado entre modalidades e canais.

## 5. Eliminação do `localStorage` como fonte definitiva

1. **Servidor é a única fonte.** O `localStorage` passa a ser cache de leitura
   e espelho de conferência; nunca autoriza venda, preço, vínculo ou estoque.
2. **Ausência de linha remota = configuração inexistente → indisponível.**
   Nunca converter ausência em default `true` (regra já operante na E02.7.3 via
   `disponivelVendaEfetivo`/`situacaoVinculo`).
3. **Nunca importar `localStorage` automaticamente** (norma da `0146`). A
   migração do estado local será **assistida**: exportação em JSON versionado,
   diff exibido, aprovação explícita por domínio e gravação somente via RPC
   administrativa idempotente.
4. **Ordem por domínio:** vínculos (`0129`) → modalidades/preços/combos
   (`0146` + `0147`) → embalagens (`0147`) → promoções (já remotas: apenas
   validação).
5. **Enquanto as migrations não forem aplicadas**, o comportamento atual é
   preservado com falha fechada: sem vínculo efetivo e sem preço/modalidade
   confirmados, o produto fica indisponível para venda — sem regressão e sem
   declaração de integração definitiva.

## 6. Preservação dos contratos financeiros

- `0142`/`0143`/`0144`/`0145` **intocados**: ledger único da `0106`, pagamentos
  múltiplos e parciais, troco, sessão de caixa e `registrar_pagamento_pedido_efetivo`
  permanecem como estão.
- Nenhuma migration nova desta sequência toca `pedido_pagamento_eventos`,
  `caixa_sessoes`, `pedido_itens` históricos ou faz backfill.
- Pedidos existentes **não** são modificados retroativamente.
- A `0146` não reabre componentes no PDV; a attestation
  `DependenciasPdvComponentes` continua falsa até a migration separada de
  componentes (posterior à `0145`).

## 7. Backup e preflight (antes de qualquer aplicação)

1. `pg_dump` lógico completo do projeto de homologação, com destino declarado
   `--project-ref lflzlcqinarrcgncafol` através da barreira
   `scripts/ambiente-seguro.mjs`; restauração ensaiada em clone PG17.
2. Registrar no preflight os hashes dos corpos atuais de
   `criar_pedido_com_reserva` e `registrar_venda_pdv_atomica`.
3. Confirmar histórico (`0129`/`0133` ausentes), ausência de migrations
   simultâneas e flag de componentes na homologação diagnosticada.
4. Exportar o estado local comercial (vínculos, combos, modalidades,
   embalagens) em JSON versionado para aprovação — insumo da migração
   assistida, nunca importado automaticamente.
5. Ensaio em cluster descartável com as migrations reais `0089`, `0095`,
   `0097`, `0103`, `0129`, `0142`–`0146` + novas, conforme plano E02.5 §3.

## 8. Ordem de aplicação (somente após autorização expressa)

1. **`0129`** — conteúdo revisado desta etapa; documentar a inserção fora de
   ordem do histórico `20261126190000` sem renumerar; conferir zero vínculo
   automático, `habilitado=false`, grants e objetos.
2. **`0133`** — somente se o acesso PostgREST direto for necessário; opcional
   para os componentes.
3. **`0146`** — catálogo comercial com combos `disponivel=false`; vínculos e
   cadastros manuais; nunca importação automática de `localStorage`.
4. **`0147`** (produzida na E02.8.B; minuta local, não aplicada) — RPCs de
   escrita do catálogo
   (`salvar_configuracao_comercial`, `salvar_combo_comercial`,
   `salvar_cadastro_embalagem`), admin only, `SECURITY DEFINER`, `search_path`
   fixo, idempotência por chave + fingerprint.
5. **`0148`** (produzida na E02.8.C; minuta local, não aplicada) — RPC
   transacional de lançamento múltiplo de fabricação
   (`registrar_fabricacao_multipla`), um lote por sabor, confirmação única,
   validade padrão/exceções individuais, idempotência serializada e preflight
   somente leitura (`consultar_contrato_fabricacao_multipla`, contrato v2).
6. **Integração (E02.8.D; local)** — fachada canônica
   `src/lib/fabricacao-salgados.ts` repassando o contrato completo da RPC; UI
   de Admin, disponibilidade PDV/cardápio e registro de produção passam a usar
   as mesmas fontes (`consultarSaldosCanonicosProdutos`, catálogo comercial
   local). Nada disso substitui a aplicação remota das migrations.
7. **Componentes no fluxo financeiro** — migration nova e separada, posterior
   à `0145` (plano E02.5 §4.5), com ponte de reserva por `sabor_chave` sem
   dupla reserva; só então avaliar a attestation de componentes.

Cada etapa: preflight, ensaio em clone, conferência no endereço oficial de
homologação, aprovação manual e checkpoint versionado antes do avanço.

## 9. Reversão

- Antes do `COMMIT`: a própria transação reverte.
- Depois do `COMMIT`, nesta ordem: desligar flags/attestations → reverter as
  RPCs/tabelas novas (`0148` → `0147` → `0146`) → `0133` antes de `0129`
  somente com os scripts já ensaiados da branch
  `estoque-operacional-vinculos` (`scripts/reverter-0133-*.sql`,
  `scripts/reverter-0129-*.sql`) e **apenas em clone**, após aprovação.
- **Preservar** sempre pedidos, componentes, catálogo, reservas, ledger e
  histórico. Restaurar corpo de função somente a partir do hash capturado no
  preflight. Nunca `DROP` improvisado, nunca reaplicar migration para
  "consertar" histórico.

## 10. Pendências que exigem decisão do proprietário

1. Integrar o conteúdo de `0129`/`0133` da branch `estoque-operacional-vinculos`
   (merge de conteúdo, sem renumerar) — e confirmar se `0133` será aplicada ou
   mantida opcional.
2. Aceitar a inserção fora de ordem do histórico `20261126190000` da `0129`.
3. As cinco correspondências nome → produto (Bolinho de calabresa, Bolinho de
   milho com queijo, Bolinha de queijo, Coxinha de frango, Risoles de presunto e
   queijo): conferência manual; **nunca** vínculo automático por semelhança.
   Proposta detalhada em `vinculos-e-precos-e02-8b.md` §1 — **aguardando
   aprovação**; nenhum vínculo criado.
4. Aprovar os preços de referência por 50 unidades e por garrafa
   (`vinculos-e-precos-e02-8b.md` §2–§3) e decidir o preço da modalidade
   congelado (§4 — permanece sem preço, sem valor inventado).
5. Confirmar a migração das chaves locais (`neia.e02.2.*`, `neia.e02.3.*`,
   `neia.e02.7.embalagens.v1`) via exportação assistida.

## 11. Relação de migrations e status

| Migration | Conteúdo | No repositório | Aplicada |
| --- | --- | --- | --- |
| `0129` | Vínculos/identidade por `sabor_chave`, estoque operacional | branch `estoque-operacional-vinculos` | **Não** |
| `0133` | ACL das RPCs de reserva | branch `estoque-operacional-vinculos` | **Não** |
| `0144`/`0145` | PDV atômico no contrato `0142` | árvore atual | **Não** |
| `0146` | Catálogo comercial (tabelas) | árvore atual | **Não** |
| `0147` | Escrita do catálogo + embalagens (RPCs idempotentes, admin only) | árvore atual (minuta local) | **Não** — ensaio em cluster descartável PG17 verde |
| `0148` | Fabricação múltipla (RPC transacional `registrar_fabricacao_multipla`) | árvore atual (minuta local) | **Não** — ensaio em cluster descartável PG17 verde |

Enquanto `0129`/`0133`/`0146` não forem aplicadas em homologação com
autorização, a persistência comercial segue dependente de aplicação remota e
**não** pode ser declarada integração operacional definitiva.
