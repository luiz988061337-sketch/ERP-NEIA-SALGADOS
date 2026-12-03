# E02.8.B — correspondências de vínculo e preços de referência (para aprovação)

**Status:** proposta **para aprovação manual do proprietário**. Nenhum vínculo
foi criado, nenhum preço foi gravado e nenhum dado remoto foi alterado.

- Fonte das correspondências: `SUGESTOES_CONFIRMADAS` em
  `src/lib/vinculos-operacionais.ts` (conferência manual de 30/11/2026).
- Fonte dos preços: `cadastro-preparado-e02-5.md` (25 combos + refrigerantes).
- Regra permanente: **vínculo só por confirmação explícita**; nunca por
  semelhança de nome. Enquanto o vínculo não for confirmado e persistido, o
  produto pode ficar ativo e **indisponível para venda** (seção 8 do
  `requisito-e02-8-fabricacao-multipla.md`).
- Regra de preço: **R$ 0,85 continua vedado** como preço comercial; estoque
  desconhecido não é zero; nada abaixo é aplicado automaticamente.

## 1. As cinco correspondências (nome do sabor → produto oficial)

| # | Nome operacional | Sabor (`sabores_estoque.chave`) | Rótulo oficial | Produto (`produtos`) | Decisão |
| --- | --- | --- | --- | --- | --- |
| 1 | Bolinho de calabresa | `bolinho-calabresa` | Bolinho de calabresa | *a confirmar na homologação* | **Aguardando aprovação** |
| 2 | Bolinho de milho com queijo | `bolinho-milho-queijo` | Bolinho milho/queijo | *a confirmar na homologação* | **Aguardando aprovação** |
| 3 | Bolinho de queijo | `bolinha-queijo` | Bolinha de queijo | *a confirmar na homologação* | **Aguardando aprovação** |
| 4 | Coxinha | `coxinha-frango` | Coxinha de frango | *a confirmar na homologação* | **Aguardando aprovação** |
| 5 | Risoles | `risoles-presunto-queijo` | Risoles presunto/queijo | *a confirmar na homologação* | **Aguardando aprovação** |

Notas:

- O `produto_id` é preenchido **somente** depois que o proprietário confirmar
  cada linha e a persistência existir em `sabores_estoque.produto_id`
  (estado `persistido` da regra canônica da seção 8).
- A RPC `salvar_combo_comercial` da minuta `0147` bloqueia ativação de combo
  enquanto **qualquer** sabor estiver sem vínculo persistido
  (`vinculo_persistido_ausente`).
- Nenhum par é derivado por algoritmo: a lista acima é a única fonte e é
  conferida manualmente.

## 2. Preços de referência — por 50 unidades (combos)

| Categoria | Preço por 50 un. (referência) | Centavos | Observação |
| --- | --- | --- | --- |
| Fritos | R$ 42,50 | 4250 | 5 combos `cadastro-preparado-e02-5.md` |
| Mini Pastéis | R$ 45,00 | 4500 | 5 combos |
| Assados | R$ 50,00 | 5000 | 5 combos |
| Mini Empadas | R$ 54,00 | 5400 | 5 combos |
| Mini Pizzas | R$ 54,00 | 5400 | 5 combos |

## 3. Preços de referência — refrigerantes (por garrafa)

| Produto | Preço (referência) | Centavos | Estoque |
| --- | --- | --- | --- |
| Coca-Cola 2L | R$ 18,00 | 1800 | não informado (≠ zero) |
| Fanta Laranja 2L | R$ 15,00 | 1500 | não informado (≠ zero) |
| Vedete Taubaína 2L | R$ 12,00 | 1200 | não informado (≠ zero) |

## 4. Congelados — sem preço inventado

Não há preço de referência aprovado para a modalidade **congelado**. A coluna
`preco_congelado_centavos` permanece `null` ("não configurado") até decisão
expressa; a interface mostra "Modalidade não configurado" e **não** exibe
número algum. Nenhum valor é deduzido dos fritos.

## 5. Como esta proposta será aplicada (somente após aprovação)

1. Aprovação manual do proprietário linha a linha (vínculos e preços).
2. Persistência em homologação (`lflzlcqinarrcgncafol`) na ordem
   `0129 → 0133 → 0146 → 0147 → 0148 → componentes`, com backup, preflight e
   reversão conforme `plano-e02-8a-contratos-migrations.md` §7–§9.
3. Gravação dos vínculos e preços pelas RPCs da `0147` (admin only,
   idempotentes), com exportação assistida das chaves locais — nunca
   importação automática de `localStorage`.
4. Registro documental + commit/checkpoint de cada etapa aprovada.

## 6. Pendências reais

- Aprovar as 5 correspondências (§1).
- Aprovar os preços por 50 un. e por garrafa (§2–§3).
- Decidir o preço da modalidade congelado (§4).
- Confirmar a migração assistida das chaves locais
  (`neia.e02.2.*`, `neia.e02.3.*`, `neia.e02.7.embalagens.v1`).
- Integrar `0129`/`0133` da branch `estoque-operacional-vinculos`
  (merge de conteúdo, sem renumerar) e confirmar se `0133` é aplicada.
- Aceitar a inserção fora de ordem do histórico `20261126190000` da `0129`.
