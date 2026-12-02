# E02.8 — requisito aprovado: lançamento múltiplo de fabricação dos 26 sabores

Data do registro: 02/12/2026

Status: **requisito aprovado e registrado — não implementado**

Origem: ajuste solicitado pelo proprietário durante a E02.7.3, registrado como
pendência da E02.8 na entrega `relatorio-e02-7-3.md`. Esta entrega **não**
altera a tela de fabricação, o PDV, o estoque ou qualquer outro módulo.

## Requisito

O lançamento de fabricação precisa permitir, em uma única ação, informar as
quantidades dos 26 sabores oficiais:

1. **Quantidades individuais por sabor** — cada um dos 26 sabores do catálogo
   canônico recebe a sua própria quantidade; não há total único distribuído.
2. **Lotes separados** — cada sabor gravado vira um lote próprio, com a sua
   fabricação, validade e saldo, preservando FEFO e bloqueio de vencidos já
   existentes no Estoque de Salgados.
3. **Confirmação única** — uma única confirmação do operador grava o conjunto
   inteiro; não é exigida uma confirmação por sabor.
4. **Sem inventário automático** — quantidades em branco não geram lote; o
   lançamento só grava o que foi digitado, com validação de soma/intervalo já
   prevista no módulo.

## Restrições ao implementar

- Preservar o layout aprovado do Estoque de Salgados e os componentes
  compartilhados `.e02-7-*`; não reconstruir telas.
- Reutilizar a fonte única de classificação de vínculos
  (`src/lib/vinculos-operacionais.ts`) e as regras de estoque por período já
  testadas; nenhum fallback legado.
- Não gravar vínculos nem confirmar correspondências automaticamente.
- Sem migrations novas sem autorização; produção `ruioyioynwwwiqbjznoa`
  permanece protegida e nenhuma escrita remota sem aprovação.
- Testes direcionados próprios da E02.8, sem reexecutar auditorias concluídas.

## Fora do escopo desta E02.8

Migrations 0129/0133/0146, contrato 0144, definitivação de vínculos e preços
no banco e publicação em homologação continuam sendo pendências separadas,
dependentes de autorização expressa do proprietário.
