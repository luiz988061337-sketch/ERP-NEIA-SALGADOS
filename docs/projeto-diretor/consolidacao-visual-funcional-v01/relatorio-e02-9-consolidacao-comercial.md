# E02.9 e E02.9.1 — Consolidação comercial

03/12/2026 · Base `2ce74d7` · Branch `consolidacao-visual-funcional-v01`

Worktree `C:\workspace\neia-consolidacao-visual-funcional-v01`. A preparação
é local e parcial. A publicação depende dos bloqueios e da autorização abaixo.
Nenhum push, deploy, migration, escrita remota ou acesso à produção foi executado.

## A — Fabricação múltipla e histórico

Foram mantidos do OpenCode o formulário compacto, as cinco categorias, o
preenchimento com Enter, o resumo, o rodapé com totalizadores e as seis colunas
do histórico. A tabela agora deixa as observações, o pedido e o responsável no
painel lateral e identifica as reservas comerciais e os registros legados sem
lote. As nove abas, os filtros, a paginação e o agrupamento foram preservados.

A minuta 0148 informa se aceita mais de um lote do mesmo sabor. Cada lote extra
tem código próprio e permite exceção de validade. O lançamento mantém
confirmação única e serializa o acesso aos produtos em ordem de ID. O replay
confere o autor e o conteúdo do lançamento. Qualquer erro desfaz todo o
lançamento. A interface exige a rotina instalada antes de habilitar a gravação.

## B — Aprovação comercial registrada

| Produto existente | Chave canônica |
| --- | --- |
| Bolinho de calabresa | `bolinho-calabresa` |
| Bolinho de milho com queijo | `bolinho-milho-queijo` |
| Bolinho de queijo | `bolinha-queijo` |
| Coxinha | `coxinha-frango` |
| Risolis | `risoles-presunto-queijo` |

| Categoria | Monte seu Combo por 50 | Venda por sabor por 50 | Congelado por unidade |
| --- | ---: | ---: | ---: |
| Fritos | R$ 42,50 | R$ 42,50 | R$ 0,75 |
| Mini Pastéis | R$ 45,00 | R$ 45,00 | R$ 0,80 |
| Assados | R$ 50,00 | R$ 50,00 | R$ 0,90 |
| Mini Empadas | R$ 54,00 | R$ 54,00 | R$ 0,98 |
| Mini Pizzas | R$ 54,00 | R$ 54,00 | R$ 0,98 |

Coca-Cola 2L a R$ 18,00, Fanta Laranja 2L a R$ 15,00 e Vedete Taubaína 2L a
R$ 12,00, por garrafa. Os 25 combos prontos mantêm os IDs, os preços e as
composições do E02.5. Os 26 sabores e os 25 combos constam do pacote de dados.
As antigas propostas de preço e vínculo da E02.8.B ficam substituídas pelas
aprovações acima. Ainda é necessário conferir os UUIDs e executar a carga
assistida depois da autorização de homologação. Nenhum UUID foi inferido pelo
nome e nenhum saldo inicial foi atribuído.

## C — Embalagens

Caixa pequena de 50 e caixa grande de 100 para preparados. Saquinho pequeno e
saquinho grande para congelados, ambos com capacidade variável. O cadastro
reutiliza a identidade de insumos. A minuta do banco e a tela reconhecem os
quatro tipos. O estoque e o custo continuam no cadastro de insumos. Os tipos
anteriores continuam legíveis e o tipo genérico aceita tamanhos adicionais.

Ainda faltam a gravação atômica das regras de cadastro com o insumo, a sugestão
de caixa no pedido e a baixa do material efetivamente usado. A implementação da
baixa precisa conferir o consumo automático da ficha técnica da 0075/0083
para evitar dupla baixa. Para preparados, a sugestão deve priorizar caixas de
100 e respeitar a solicitação de separar tudo em caixas de 50. Para congelados,
a conferência registra o tamanho e o número real de saquinhos. A baixa deve ter
uma chave por conferência ou remessa e movimentos rastreáveis por pedido.

## D — Kits e refrigerantes

| Rascunho | Composição expandida a partir do E02.5 | Preço sugerido |
| --- | --- | ---: |
| Econômico | 50 Clássico da Néia + 1 Vedete 2L | R$ 52,90 |
| Clássico | 50 Clássico da Néia + 1 Coca-Cola 2L | R$ 57,90 |
| Pastel | 50 Pastéis da Festa + 1 Fanta Laranja 2L | R$ 57,90 |
| Assados | 50 Esfirras da Casa + 1 Coca-Cola 2L | R$ 64,90 |
| Família | 100 Clássico da Néia + 1 Coca-Cola 2L | R$ 99,90 |
| Festa | 200 Clássico da Néia + 2 Coca-Cola 2L | R$ 199,90 |
| Super Festa | 300 Clássico da Néia + 3 Coca-Cola 2L | R$ 299,90 |

O cadastro agrupa os kits em **Combos com Refrigerantes** na aba Combos
Prontos. Permite editar sabores de categorias diferentes usando a categoria
Variados, garrafas, nome, fotografia, preço, desconto e os canais de um
rascunho. Os sete kits seguem inativos, inclusive se um operador editar a
composição. A minuta guarda os refrigerantes em componentes próprios,
apontando para as chaves comerciais de bebida. Nenhum kit aninha outro combo.

A reserva heterogênea, o cancelamento e o encaminhamento à produção ainda
dependem do contrato servidor. A função de criação que serve ao PDV atômico
recusa itens estruturados sem `produto_id` na definição 0143 da worktree.
Forçar a flag do PDV ou enviar apenas os salgados faria o pedido divergir da
composição comprada. A ativação permanece bloqueada no cadastro e na minuta.

## E — Contratos de estoque e migrations

Estoque, PDV e leitura dos combos no Cardápio consultam o vínculo persistido.
Entradas legadas sem lote mantêm o saldo desconhecido, e lotes com validade
vencida ficam fora da disponibilidade do PDV e do Cardápio. A finalização no
PDV verifica o consumo agregado por sabor também no caminho atômico. A venda
por sabor exige preço configurado por porção. A validação canônica completa de
preços no servidor, o vínculo operacional das bebidas, o transporte dos kits
e o consumo de embalagens continuam pendentes.

| Migration | Evidência nesta entrega |
| --- | --- |
| 0129 | Lida na branch `estoque-operacional-vinculos` (`ffd6265`, blob `f9eb3bd`). Fornece a tabela de vínculos exigida pela 0146. |
| 0133 | Lida na mesma branch (blob `304a30c`). Revisar ACL das rotinas de reserva/estoque antes da integração. |
| 0143 | A função de criação desta revisão recusa montagem estruturada sem produto de catálogo. |
| 0144 | Contrato financeiro preservado. O histórico anterior registra aplicação. |
| 0145 | Preserva o pagamento posterior e chama a criação com reserva. Há registro anterior de aplicação em homologação. |
| 0146 | Minuta local do catálogo, incluindo bebidas e composição heterogênea em rascunho. |
| 0147 | Minuta local para escrita administrativa de regras, embalagens e combos. Mantém os kits inativos. |
| 0148 | Minuta local da fabricação múltipla, com validade e código por lote. |

A consulta em leitura ao ledger de homologação foi rejeitada pela revisão
automática porque o destino não pôde ser verificado nessa operação. A ordem
efetiva e as assinaturas instaladas ficam pendentes até o preflight. O arquivo
`scripts/central-pg17/preflight-e02-9.sql` está preparado para essa conferência.

## F — Plano seguro de homologação

1. Validar a identidade do destino `lflzlcqinarrcgncafol`, somente no alias
   oficial. Executar o preflight em leitura, comparar hashes e inventariar RLS,
   grants e dependências. Conferir quais mudanças de 0129/0133 já existem.
2. Com janela autorizada, gerar backup nativo de banco e arquivos do Storage, conferir
   integridade e restaurar uma cópia isolada em PostgreSQL 17. Preservar ledger,
   sessões de caixa, pedidos, reservas e movimentos já registrados.
3. Comparar as versões instaladas com a restauração. Ensaiar somente as
   dependências ausentes e `0146 → 0147 → 0148` conforme o preflight. Manter
   atributos autenticados por função e validar RLS com admin, atendente,
   produção e anônimo. Ensaiar também concorrência e cancelamento com o motor
   real de reservas. A inclusão de bebidas precisa integrar a mesma transação
   de reserva e o mesmo identificador do pedido, com componentes congelados
   no histórico e separação distinta dos salgados.
4. Para o cadastro assistido, gerar `node --experimental-transform-types
   scripts/exportar-pacote-e02-9.mjs --json`. Em uma lista revisada, informar
   os UUIDs dos cinco produtos existentes e verificar se o vínculo já existe.
   Reaproveitar os 26 registros por chave. Para os sabores que continuarem
   sem produto, preparar o registro comercial inativo e conferir a categoria.
   Aplicar os preços em centavos por modalidade e gravar as composições por
   chave. Conferir se as três bebidas já têm registros próprios. Gravar os
   25 combos com a ativação pendente e os sete rascunhos inativos. Reexecutar
   o ensaio para verificar que o procedimento não altera IDs ou cria duplicatas.
5. Reconciliação do Bolinho de Calabresa. Os 1.200 registrados no contador
   comercial legado não comprovam estoque físico. Conferir a contagem e os
   lotes reais, preservar os movimentos históricos e as reservas e registrar
   o ajuste auditado somente após a conferência do proprietário.
6. Antes de publicar, concluir o fluxo de baixas e reservas na cópia isolada,
   validar as telas autenticadas e conferir PDV, Cardápio, Estoque e Produção
   com operações reais. Confirmar pagamentos múltiplos, parciais, troco e caixa
   contra o ledger. A ativação é separada da implantação.
7. Para reversão, congelar a ativação do catálogo, restaurar a versão anterior
   do app e revisar as diferenças de dados. Preservar os pedidos e movimentos
   posteriores. Reverter migrations aditivas apenas enquanto não houver
   dependentes, ou usar correção compensatória auditada. Restaurar o backup
   somente com autorização e preservação das operações ocorridas na janela.

## Validação executada

| Verificação | Resultado |
| --- | --- |
| `npm run typecheck` e build client/SSR | Passaram. O verificador do bundle confirmou a configuração de homologação e zero referências de produção. |
| Pacote comercial | 26 sabores, cinco vínculos assistidos, 15 preços por categoria/modalidade, três refrigerantes, 25 combos aprovados, sete kits inativos e quatro embalagens. |
| PDV isolado | 24 verificações, sendo 17 regras e sete de interface. O navegador usou o cliente Supabase de teste em memória. |
| Regressões | E02.5, E02.7.2, E02.7.3, E02.8.B/C/C.1/D, cadastro de combos, produção, pagamento posterior, PDV P0 e integração 0144 passaram. |
| PostgreSQL 17 descartável | Ensaios 0147 e 0148 passaram com base mínima. Incluem gravação e replay de lotes, validade individual, rollback e kit com bebida inativo. |
| HTTP local | O build respondeu 200 em `/api/versao`, `/admin`, `/pdv` e `/auth` em uma execução de teste na porta 8174. A porta 8172 retornou `EADDRINUSE` e a conexão expirou. A execução na 8173 informou que estava ouvindo no loopback. |
| Navegação autenticada e concorrência do pedido misto | Pendente. Testes com a base mínima e com o PDV em memória não substituem a conferência com o contrato real instalado. |

## Arquivos e preservação

- A — `salgados-admin.tsx`, `salgados-admin.css`, `salgados-historico.tsx`,
  `fabricacao-salgados.ts` e 0148.
- B/C/D — `catalogo-comercial-preparado.ts`, `cadastro-embalagens.ts`,
  `insumos-admin.tsx`, `combo-cadastro.ts`, `cadastro-combos-admin.tsx`,
  `vinculos-operacionais.ts` e as minutas 0146 e 0147.
- E/F — `estoque-canonico-sabores.ts`, `pdv.tsx`,
  `combos-prontos-cardapio.tsx`, testes/fixtures, preflight e exportador.

O Git da worktree recusou criar `index.lock` nos metadados protegidos.
O checkpoint portátil preserva a sequência e a tag requerida em um bundle
com base em `2ce74d7`. A branch original ainda aponta para esse commit e
contém as alterações em arquivos locais. O arquivo preexistente de captura
`scripts/capturas-e02-9.mjs` ficou fora do checkpoint.
