# E02.8.C.1 — fabricação múltipla e Movimentações e Histórico

Data: 03/12/2026
Base: `972f56b`
Escopo: somente Estoque de Salgados, fachada/minuta 0148 e testes/documentação dessas duas pendências.

## 1. Fabricação múltipla

- A janela passa a usar diretamente `saboresEstoque`: **26 sabores oficiais em cinco categorias**, sem filtro por produto ou vínculo comercial local.
- Categorias em abas preservam `qtds` e `fabValidades` ao alternar; cada aba mostra total e sabores preenchidos, com total da categoria aberta e total geral.
- Quantidades em branco não entram no payload; valores não inteiros, menores que 1, soma acima do limite, datas inválidas e códigos acima do limite bloqueiam a confirmação.
- Fabricação abre com a data atual de Brasília, editável. Validade padrão é editável e cada sabor aceita exceção individual.
- Cada abertura gera uma base UUID legível (`FAB-aaaammdd-xxxxxxxxxxxx`); o código final inclui a chave canônica do sabor e aparece no item e no resumo.
- Responsável autenticado, observações e resumo com sabor, quantidade, validade e código aparecem antes da confirmação.
- A tentativa mantém a mesma chave de idempotência e fingerprint determinístico após erro de rede; alterar dados cria outra intenção.
- O botão permanece bloqueado sem sessão/perfil, no modo demonstração, durante o preflight, com dados inválidos, sem contrato v2 ou quando algum sabor preenchido não tem `produto_id` canônico retornado pelo banco.

### Contrato real da minuta 0148 — ainda não aplicado

A minuta local foi revista para não simular recursos:

1. `consultar_contrato_fabricacao_multipla()` — preflight `STABLE`, somente admin/produção, retorna versão 2, recursos e identidades de `sabores_estoque`; não grava.
2. `registrar_fabricacao_multipla(...)` — aceita `validade` opcional por item, usando `p_validade` como padrão; resposta inclui a validade efetiva de cada lote.
3. Cada item mantém lote, quantidade, código, data e movimento individualizados; a confirmação continua única e transacional.
4. `pg_advisory_xact_lock` serializa repetições concorrentes da mesma chave antes de criar lotes.
5. A observação recebe o marcador `Fabricação múltipla`, e `referencia_id` mantém a chave comum usada para agrupar o lançamento no histórico.

A UI só habilita a gravação quando o preflight confirma `validade_individual`, `codigo_automatico` e `lotes_individualizados`. Sem aplicação da 0148, a janela pode ser conferida, mas **não grava**.

## 2. Movimentações e Histórico

Abas definitivas: **Visão geral, Por período, Lotes, Reservas, Movimentações e Histórico, Perdas, Inventário, Reposição e Vínculos**.

- Removidos a aba Histórico separada e o botão superior duplicado; os diálogos internos anteriores continuam compatíveis.
- Preservados filtros individuais e acrescentados grupos: entradas, saídas, reservas/liberações, perdas e ajustes; também sabor, categoria, lote, pedido, responsável, hoje, 7 dias, 30 dias e período personalizado.
- Indicadores de entradas, saídas, perdas/vencimentos e ajustes usam o conjunto completo dos filtros de período/contexto, não a página atual. O transporte lê todas as páginas de 1.000 registros.
- Reservas, liberações e cancelamentos são identificados como **Reserva comercial** e não entram nas quatro somas físicas; ajustes usam somatório absoluto.
- Tabela e detalhe mantêm data/hora, sabor, lote, operação, quantidade, saldos, responsável, pedido e observações, com paginação de 25 lançamentos/eventos.
- Registros da 0148 são agrupados pela referência comum de idempotência. O lançamento pode ser expandido e cada sabor/lote continua individualmente selecionável e rastreável.
- Impressão e exportação não foram implementadas.

## 3. Bolinho de Calabresa — entradas sem lote de 02/12/2026

Nenhum registro foi excluído, convertido, duplicado ou ajustado. Foi executada **somente leitura de homologação** (`lflzlcqinarrcgncafol`) com a sessão local já autenticada; produção não foi acessada. As linhas e os comprovantes estão em `investigacao-e02-8c1-entradas-sem-lote.json`.

### Origem confirmada pelos metadados

As duas linhas têm `tipo='entrada_manual'`, `lote_id=NULL`, `referencia_id=NULL`, `referencia_tipo='manual'`, o mesmo autor e observação vazia. Nos **mesmos timestamps** existem duas operações `entrada` em `estoque_mov_operacoes` e seus registros em `estoque_mov`, com quantidades 100 e 1.000. Isso confirma a RPC `movimentar_estoque_manual_atomico` (0107).

Há ainda dois `admin_logs` posteriores em menos de um segundo, com o mesmo autor e os detalhes `bolinho de calabresa entrada 100` e `bolinho de calabresa entrada 1000`. Esse é o padrão exato do componente genérico `MovEstoque` em `src/routes/admin.tsx`; portanto a tela genérica é fortemente indicada pelos logs, embora log best-effort não seja prova absoluta de interface.

A consulta confirmou `produtos.estoque=1200` e **zero lotes** para o produto. Esse caminho difere do Estoque de Salgados atual e da 0148, que criam lote e referência `lote_manual`. Não há indício de exclusão posterior de lote nas linhas: suas referências nasceram como `manual`, não `lote_manual`.

`produtos.estoque` é o contador legado. O estoque canônico usa lotes ativos menos reservas; assim, 1.200 nesse contador **não comprova 1.200 unidades físicas nem disponibilidade comercial**.

### Proposta de reconciliação para aprovação — sem execução automática

1. **Concluído em leitura:** linhas reais, IDs, horários, produto, autor, observações, referências, lotes e `processada_em` preservados no JSON de investigação.
2. **Concluído em leitura:** companions da 0107 correlacionados por timestamp exato, produto, quantidade e autor; logs de interface anexados como indício.
3. Conferir fisicamente o sabor e reconciliar todos os lotes, reservas e consumos antes de qualquer escrita.
4. Se não houve produção física, propor ajuste compensatório autorizado e justificado, preservando as entradas originais.
5. Se houve produção, aprovar códigos, fabricação, validade e quantidades e preparar reconciliação transacional que crie os lotes reais **sem somar novamente os +1.100 ao contador legado**.
6. Não usar a entrada comum por lote para corrigir: ela poderia duplicar o estoque e atualmente é bloqueada pela divergência. Retomar operações somente após conciliação aprovada.

## 4. Validação local

| Teste                                                   | Resultado                                                                                                    |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run typecheck`                                     | exit 0                                                                                                       |
| `npm run teste:e02-8c1`                                 | `E02_8C1_OK (10 verificações)`                                                                               |
| `npm run teste:e02-8c`                                  | `E02_8C_OK (4 verificações)`                                                                                 |
| `npm run teste:e02-8d`                                  | `E02_8D_OK (7 verificações)`                                                                                 |
| `npm run teste:e02-7`                                   | `E02_7_OK (15 verificações)`                                                                                 |
| `npm run teste:e02-8b`                                  | `E02_8B_OK (9 verificações)`                                                                                 |
| `npm run teste:e02-5`                                   | `E02_5_OK (18 verificações)`                                                                                 |
| Ensaio PG17 descartável da 0148                         | `ENSAIO_FINAL_0148_OK`; 14 blocos, incluindo preflight, validade individual e rollback                       |
| `npm run build`                                         | build client/SSR concluído; somente avisos conhecidos de chunks                                              |
| `node scripts/capturas-e02-8c1.mjs`                     | `CAPTURAS_E02_8C1_OK`; sessão autenticada, 26 sabores/5 categorias, quantidades preservadas, resumo e 9 abas |
| `node scripts/investigar-entradas-sem-lote-e02-8c1.mjs` | `INVESTIGACAO_E02_8C1_OK`; 2 movimentos + 2 operações 0107, somente leitura                                  |
| ESLint dos arquivos centrais                            | 0 erros; 1 aviso Fast Refresh já existente em `salgados-admin.tsx`                                           |

Capturas revisadas em `capturas-e02-8c1/`: formulário, totalizadores/resumo com confirmação bloqueada pela ausência da 0148 e a aba unificada já carregada com os dois registros reais.

## 5. Limites e pendências

- Nenhum push, deploy, migration ou gravação remota; produção não foi acessada. A única operação remota foi a leitura de homologação documentada acima.
- A 0148 continua minuta local; a conferência de gravação real depende de autorização e aplicação futura em homologação.
- A captura confirma o bloqueio da confirmação enquanto o contrato não estiver instalado; nenhuma gravação foi tentada ou simulada.
- A reconciliação física/contábil dos +1.100 depende de decisão do proprietário; nenhum ajuste foi executado.
- Servidor local mantido em `http://127.0.0.1:8172` para conferência manual.
