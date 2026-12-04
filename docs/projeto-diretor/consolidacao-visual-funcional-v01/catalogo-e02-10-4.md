# E02.10.4 — Catálogo comercial e os 21 sabores

**Estado local · nenhuma gravação remota · carga ensaiada com rollback**

Base `b9f0007`, branch `consolidacao-visual-funcional-v01`, 04/12/2026. Este documento fecha o diagnóstico comercial iniciado no [relatório E02.10.3](relatorio-e02-10-3.md#proveniência-e-os-21-sabores) e descreve o pacote que será carregado somente na janela autorizada.

## Snapshot restaurado

O clone `neia_e02104_ensaio`, derivado da restauração integral, contém:

| Item | Quantidade | Observação |
| --- | ---: | --- |
| Sabores canônicos | 26 | `sabores_estoque`, todos com `produto_id` nulo antes da carga |
| Produtos comerciais | 5 | Bolinha de queijo, Bolinho de calabresa, Bolinho de milho com queijo, Coxinha de frango, Risoles de presunto e queijo |
| Vínculos aprovados | 5 | Nenhum vínculo automático; somente os cinco UUIDs conferidos |
| Preços por categoria | 15 | 5 categorias × 3 modalidades |
| Combos fixos | 25 | Todos nascem `disponivel=false` |
| Kits promocionais | 7 | Todos nascem `disponivel=false`, `disponivel_pdv=false`, `disponivel_cardapio=false` |
| Bebidas | 3 | Coca-Cola 2L, Fanta Laranja 2L, Vedete Taubaina 2L |
| Embalagens | 4 | Caixa 50, Caixa 100, Saquinho pequeno, Saquinho grande |
| Sabores sem vínculo | 21 | Permanecem sem produto comercial identificado |

A tabela `comercial_*` está vazia no snapshot; a carga é uma etapa separada da instalação da sequência. Os cinco produtos históricos mantêm o campo `preco = 0,85` do dump. Esse valor **não** é preço comercial: a comercialização usa os 15 preços de categoria. Nenhum preço novo de R$ 0,85 é criado e nenhum preço existente é sobrescrito.

## Cinco vínculos aprovados

| Chave | Sabor | Produto (`produtos.id`) |
| --- | --- | --- |
| `bolinho-calabresa` | Bolinho de calabresa | `bb7a2821-ddd8-496f-ba9f-bd6a8de66b74` |
| `bolinho-milho-queijo` | Bolinho de milho com queijo | `0d365131-59f4-49a6-a384-ddccb2f4f43d` |
| `bolinha-queijo` | Bolinha de queijo | `ec11f2c4-996c-4f0b-b6f2-440091f879e6` |
| `coxinha-frango` | Coxinha de frango | `3b1119dd-93c3-49ee-99d3-327baed0438c` |
| `risoles-presunto-queijo` | Risoles de presunto e queijo | `5d25d634-ec6a-467d-b3ad-b85a7760c3d7` |

A RPC `vincular_sabor_estoque_produto` grava o vínculo e a projeção `sabores_estoque.produto_id` na mesma transação. Ela recusa substituição, produto repetido, sabor inexistente e usuário sem papel `admin`. A repetição idempotente devolve `ja_registrado`.

## Os 21 sabores restantes

Estes sabores existem no catálogo canônico, mas não têm produto comercial identificado neste snapshot. **Não criar produto por semelhança de nome, não inventar composição, preço, custo ou estoque.** Cada um depende de decisão do proprietário: criar o produto correspondente ou reconciliar um cadastro que ele comprove.

| Categoria | Sabores sem vínculo aprovado | Ação necessária |
| --- | --- | --- |
| Fritos (4) | Croquete, Bolinho de azeitona, Trouxinha de milho com catupiry, Kibe | Criar ou reconciliar 4 produtos e registrar os vínculos por chave |
| Mini pastéis (4) | Mini pastel de carne, de queijo, de pizza, de palmito | Criar ou reconciliar 4 produtos e registrar os vínculos por chave |
| Assados (8) | Esfirra de carne, Esfirra de frango, Esfirra de brócolis, Enroladinho de presunto e queijo, Hamburguinho, Ricota com zaatar, Trouxinha de calabresa, Enroladinho de salsicha | Criar ou reconciliar 8 produtos e registrar os vínculos por chave |
| Mini empadas (2) | Mini empada de palmito, Mini empada de frango | Criar ou reconciliar 2 produtos e registrar os vínculos por chave |
| Mini pizzas (3) | Mini pizza de calabresa, de queijo, de presunto e queijo | Criar ou reconciliar 3 produtos e registrar os vínculos por chave |

Enquanto não houver vínculo e lote físico comprovado, o saldo desses sabores permanece **desconhecido**, não zero. A ausência de vínculo não libera estoque e não bloqueia a venda dos cinco sabores já vinculados.

## Preços por categoria (15)

| Categoria | Monte combo (50) | Sabor 50 | Congelado (unidade) |
| --- | ---: | ---: | ---: |
| Fritos | R$ 42,50 | R$ 42,50 | R$ 0,75 |
| Mini pastéis | R$ 45,00 | R$ 45,00 | R$ 0,80 |
| Assados | R$ 50,00 | R$ 50,00 | R$ 0,90 |
| Mini empadas | R$ 54,00 | R$ 54,00 | R$ 0,98 |
| Mini pizzas | R$ 54,00 | R$ 54,00 | R$ 0,98 |

Os valores são os mesmos do pacote aprovado da E02.5. A carga não altera preços já existentes e falha fechada em payload parcial.

## 25 combos fixos

Os 25 combos fixos são os já documentados em [cadastro-preparado-e02-5.md](cadastro-preparado-e02-5.md): cinco de Fritos, cinco de Mini pastéis, cinco de Assados, cinco de Mini empadas e cinco de Mini pizzas, todos com 50 unidades físicas e preço de R$ 42,50 a R$ 54,00. A carga persiste composição e preço, mantendo `disponivel=false`.

## 7 kits promocionais inativos

| Kit | Preço | Bebida incluída | Estado |
| --- | ---: | --- | --- |
| Econômico | R$ 52,90 | Vedete Taubaina 2L | Inativo |
| Clássico | R$ 57,90 | Coca-Cola 2L | Inativo |
| Pastel | R$ 57,90 | Fanta Laranja 2L | Inativo |
| Assados | R$ 64,90 | Coca-Cola 2L | Inativo |
| Família | R$ 99,90 | Coca-Cola 2L | Inativo |
| Festa | R$ 199,90 | Coca-Cola 2L | Inativo |
| Super Festa | R$ 299,90 | Coca-Cola 2L | Inativo |

Os sete kits permanecem inativos nesta etapa. A ativação depende de conferência de bebidas, embalagens e disponibilidade física, em decisão separada.

## Carga comercial definitiva

O roteiro versionado é `scripts/homologacao-pg17/carga-catalogo-e02-10-4.sql`. Ele:

1. exige a cópia restaurada isolada (`data_directory` da E02.10.3 e `cron.launch_active_jobs=off`);
2. grava os 5 vínculos pelos UUIDs aprovados;
3. persiste os 15 preços de categoria;
4. persiste os 32 combos (25 fixos + 7 kits), todos inativos;
5. cria as 3 bebidas e as 4 embalagens;
6. confere 5 vínculos ativos, 21 sabores sem produto, 15 preços, 32 combos, 7 kits com bebida, 3 bebidas, 4 embalagens e zero combo ativo;
7. não cria lote, não movimenta estoque, não altera pedidos, pagamentos, ledger, reservas ou produtos históricos.

O ensaio executou a carga **duas vezes na mesma transação** e terminou com `ROLLBACK`:

```text
E02104_CARGA_CATALOGO_IDEMPOTENTE_COM_ROLLBACK_OK
```

A repetição manteve as mesmas contagens, sem duplicar vínculos, preços, combos, bebidas ou embalagens. Os hashes de pedidos, itens, pagamentos, reservas, caixa, contas, ledger, produtos e sabores permaneceram iguais aos da restauração.

## Pendências reais

1. **21 sabores:** o proprietário precisa aprovar a criação/reconciliação de cada produto. Sem isso, eles continuam sem vínculo e com saldo desconhecido.
2. **Inventário físico:** os cinco vínculos aprovados também não têm lote físico comprovado. A ativação comercial exige contagem assistida e registro de lotes.
3. **Ativação:** a carga nasce inativa. Liberar PDV, cardápio ou kits é uma decisão posterior, com estoque conferido.
4. **#1023:** pedido de R$ 0,85 com produto real e reserva ativa; não faz parte dos dez e aguarda decisão separada.
