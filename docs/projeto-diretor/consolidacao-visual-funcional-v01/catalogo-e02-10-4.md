# E02.10.4 — Catálogo comercial completo: 26 sabores

**Preparado e ensaiado localmente · nenhuma gravação remota · vendas bloqueadas**

Base `cc8785a`, branch `consolidacao-visual-funcional-v01`, 05/12/2026. Este documento substitui o diagnóstico comercial parcial do [relatório E02.10.4](relatorio-e02-10-4.md) e registra o catálogo completo, com os 26 sabores oficiais vinculados à identidade comercial.

## Resultado

| Item | Quantidade | Estado |
| --- | ---: | --- |
| Sabores canônicos | 26 | Todos com `produto_id` vinculado |
| Vínculos ativos | 26 | 5 preservados + 21 criados |
| Produtos comerciais de sabor | 26 | 5 históricos preservados + 21 novos deterministas |
| Produtos totais | 29 | 26 sabores + 3 bebidas |
| Preços por categoria | 15 | 5 categorias × 3 modalidades, valores aprovados |
| Combos fixos | 25 | Inativos |
| Kits promocionais | 7 | Inativos, com bebida conferida |
| Bebidas | 3 | Sem estoque e indisponíveis |
| Embalagens | 4 | Cadastradas, sem custo inventado |
| Sabores sem produto | 0 | Nenhum vínculo inferido por nome |
| Lotes criados pela carga | 0 | Estoque físico desconhecido |
| Duplicidades | 0 | UUID determinista e índices únicos por chave/produto |

## Os cinco vínculos preservados

| Chave | Produto (`produtos.id`) | Nome legado | Preço legado |
| --- | --- | --- | ---: |
| `bolinho-calabresa` | `bb7a2821-ddd8-496f-ba9f-bd6a8de66b74` | bolinho de calabresa | R$ 0,85 |
| `bolinho-milho-queijo` | `0d365131-59f4-49a6-a384-ddccb2f4f43d` | bolinho de milho com queijo | R$ 0,85 |
| `bolinha-queijo` | `ec11f2c4-996c-4f0b-b6f2-440091f879e6` | bolinho de queijo | R$ 0,85 |
| `coxinha-frango` | `3b1119dd-93c3-49ee-99d3-327baed0438c` | coxinha | R$ 0,85 |
| `risoles-presunto-queijo` | `5d25d634-ec6a-467d-b3ad-b85a7760c3d7` | risolis | R$ 0,85 |

Os cinco UUIDs, nomes, preços, estoques legados e disponibilidade **não foram alterados**. A carga apenas registra o vínculo e a configuração comercial.

## Os 21 produtos criados

Cada produto nasce com UUID determinista `md5('e02.10:sabor:' || chave)`, nome canônico do sabor, categoria comercial correspondente, `disponivel=false`, `estoque=0`, `custo=NULL` e `tipo_venda='unidade'`. O preço unitário é o preço aprovado de `sabor_50` dividido por 50 — exatamente a mesma regra que já produz os R$ 0,85 dos cinco fritos históricos.

| Chave | Produto (`produtos.id`) | Categoria comercial | Preço unitário |
| --- | --- | --- | ---: |
| `croquete` | `bbb4e310-2ad7-d81f-0630-646611618e4e` | Mini Fritos | R$ 0,85 |
| `bolinho-azeitona` | `c6109e48-7d6a-56f0-6faf-4c320e4f2084` | Mini Fritos | R$ 0,85 |
| `trouxinha-milho-catupiry` | `78331f79-3540-e25d-9768-6bea2c589eca` | Mini Fritos | R$ 0,85 |
| `kibe` | `b4c98587-d1b7-23ac-1f37-e9add120664e` | Mini Fritos | R$ 0,85 |
| `pastel-carne` | `785d2920-8452-339d-9345-f788455003c6` | Mini Pastéis | R$ 0,90 |
| `pastel-queijo` | `794c8f4c-204f-af45-d162-a75641af7ee7` | Mini Pastéis | R$ 0,90 |
| `pastel-pizza` | `5782ae19-5cd5-058c-0df9-97d3478b62e3` | Mini Pastéis | R$ 0,90 |
| `pastel-palmito` | `c5c7256a-1db9-2015-9db3-12f5a36fa974` | Mini Pastéis | R$ 0,90 |
| `esfirra-carne` | `f8f9f6cb-4687-1b1e-9cc5-09249ffbb19f` | Mini Assados | R$ 1,00 |
| `esfirra-frango` | `8c395aa6-a5d7-4618-1bee-e909f21ce92a` | Mini Assados | R$ 1,00 |
| `esfirra-brocolis` | `c1defbae-7d99-709e-0bcf-e0f2aaea7d53` | Mini Assados | R$ 1,00 |
| `enroladinho-presunto-queijo` | `fe3c9529-fbff-a1a5-6111-284f01609b7d` | Mini Assados | R$ 1,00 |
| `hamburguinho` | `82387ad8-ba60-2ab5-1cf7-45b8b2b6b2b2` | Mini Assados | R$ 1,00 |
| `ricota-zaatar` | `e0aae938-abc7-b86a-f63f-fd4f2037a51f` | Mini Assados | R$ 1,00 |
| `trouxinha-calabresa` | `d4b3d953-2a31-d7a2-a69b-3cb705e5d35f` | Mini Assados | R$ 1,00 |
| `enroladinho-salsicha` | `e7874e1b-e6b5-5b51-5ffe-b51281df3fc9` | Mini Assados | R$ 1,00 |
| `empada-palmito` | `9c8b407f-920b-d8f8-fceb-ac8cb7fd5cb5` | Mini Empadinhas | R$ 1,08 |
| `empada-frango` | `6e4d065f-7379-a642-8c36-5acd078291fd` | Mini Empadinhas | R$ 1,08 |
| `pizza-calabresa` | `af775d24-0db3-1633-3464-0b07e6a98970` | Mini Pizzas | R$ 1,08 |
| `pizza-queijo` | `391729e4-934f-3873-df5d-d1c5649999e9` | Mini Pizzas | R$ 1,08 |
| `pizza-presunto-queijo` | `618d9722-2ccd-aef5-7770-855490e54478` | Mini Pizzas | R$ 1,08 |

Os UUIDs são deterministas: reexecutar a carga não cria produto novo nem duplica vínculo. Se já existir um produto com o mesmo nome e UUID divergente, a carga **falha fechada** e exige reconciliação manual — nenhum vínculo é inferido por semelhança.

## Preços e modalidades aprovados

A configuração dos 26 produtos usa os 15 preços por categoria já aprovados:

| Categoria | Monte combo (50) | Sabor 50 | Congelado (unidade) |
| --- | ---: | ---: | ---: |
| Fritos | R$ 42,50 | R$ 42,50 | R$ 0,75 |
| Mini pastéis | R$ 45,00 | R$ 45,00 | R$ 0,80 |
| Assados | R$ 50,00 | R$ 50,00 | R$ 0,90 |
| Mini empadas | R$ 54,00 | R$ 54,00 | R$ 0,98 |
| Mini pizzas | R$ 54,00 | R$ 54,00 | R$ 0,98 |

Cada produto recebe `monte_combo=true`, `venda_sabor_50=true`, `venda_congelada=true`, com `preco_monte_50_centavos`, `preco_sabor_50_centavos` e `preco_congelado_centavos` iguais aos da sua categoria. A disponibilidade comercial nasce **bloqueada** (`disponivel_pdv=false`, `disponivel_cardapio=false`). Ativar é uma decisão posterior, por item.

## Integração com os módulos

| Módulo | Como o catálogo se integra | Estado nesta etapa |
| --- | --- | --- |
| Estoque | `sabores_estoque.produto_id` liga a identidade canônica ao produto; `sabores_estoque_vinculos` registra o vínculo conferido | 26 vínculos; nenhum lote, nenhum movimento |
| PDV | Lista somente produto disponível; os 21 novos nascem `disponivel=false` e com config `disponivel_pdv=false` | Bloqueado |
| Cardápio | Mesma regra de disponibilidade e `disponivel_cardapio=false` | Bloqueado |
| Produção/Fabricação | A 0148 resolve o produto pelo `sabores_estoque.produto_id`; sem vínculo o sabor não entra no lançamento | 26 sabores resolvíveis, sem produção lançada |
| Kits | A 0149 resolve sabor e bebida por `produto_id`; composição dos 7 kits agora resolve por inteiro | 7 kits inativos |
| Combos | Os 25 combos fixos referenciam apenas sabores com vínculo | 25 inativos |

O saldo canônico continua **desconhecido** (`null`) enquanto não houver lote ou movimento: `src/lib/estoque-canonico-sabores.ts` não usa `produtos.estoque` como fallback. O `estoque=0` dos 21 produtos é apenas o campo legado, não um saldo contado. Nenhum custo, validade ou lote foi inventado.

## Combos, bebidas, embalagens e gifts

- **25 combos fixos:** mantidos com composição e preço já aprovados, todos `disponivel=false`;
- **7 kits promocionais:** Econômico, Clássico, Pastel, Assados, Família, Festa e Super Festa, com as bebidas conferidas, todos inativos; a 0147 bloqueia ativação de kit por desenho;
- **3 bebidas:** Coca-Cola 2L (R$ 18,00), Fanta Laranja 2L (R$ 15,00) e Vedete Taubaína 2L (R$ 12,00), com produto `estoque=0` e `disponivel=false`;
- **4 embalagens:** Caixa 50, Caixa 100, Saquinho pequeno e Saquinho grande, sem custo inventado.

## Carga e ensaio

Roteiro: `scripts/homologacao-pg17/carga-catalogo-26-e02-10-4.sql`. Ele exige banco local isolado (`neia_e02104_ensaio` via socket), administrador autenticado e identidade canônica de 26 sabores. Falha fechada em produto estranho, nome duplicado com UUID divergente, preço divergente, ativação indevida, lote criado ou contagem final diferente.

Ensaio: `scripts/homologacao-pg17/ensaiar-catalogo-26-e02-10-4.test.sql`. Executa a carga **duas vezes na mesma transação** e termina com `ROLLBACK`:

```text
E02104_CATALOGO_26_COM_ROLLBACK_OK
```

O ensaio comprova: 26 vínculos sem duplicidade; 21 produtos novos com preço unitário aprovado; 5 produtos históricos inalterados; 26 configurações bloqueadas; 15 preços exatos; 25 combos sem bebida e 7 kits com bebida, todos inativos; 3 bebidas e 4 embalagens; zero lote; hashes de pedidos, itens, pagamentos, reservas, caixa, contas e ledger iguais aos da restauração; auditoria única; permissões de leitura e escrita corretas; e recusa de ativação de kit.

## Pendências que dependem do proprietário

1. **Inventário físico:** contar e registrar lotes dos 26 sabores. Sem isso, o saldo permanece desconhecido.
2. **Liberação comercial:** autorizar, por item ou grupo, a ativação em PDV/cardápio e a liberação dos 25 combos e 7 kits.
3. **Preço legado dos cinco:** o campo `produtos.preco` dos cinco históricos continua R$ 0,85; a comercialização usa os preços de categoria. Nenhum valor foi sobrescrito.
