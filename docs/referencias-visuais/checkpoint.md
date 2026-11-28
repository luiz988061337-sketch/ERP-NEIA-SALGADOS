# Checkpoint visual local v01

| Item | Registro |
| --- | --- |
| Data | 28/11/2026 |
| Branch da entrega | `docs/padronizacao-visual-2026-11-28` em checkout isolado |
| Base da branch oficial | `79609a2`, descendente de `67b1a83` |
| Referências | A01 `0c11da6` e captura reafirmada em 28/11. A02.1.1 `51ee744`. Histórico `visual-aprovados-01`. |
| Situação da v01 | 28 propostas aguardando aprovação individual |
| Alterações | Somente `docs/referencias-visuais/` |
| Conteúdo | 10 propostas dos módulos administrativos, 8 complementos A06 e 10 estados da Fase 1 |
| Evidências | [Índice e matriz](README.md), [diagnóstico e plano](diagnostico-e-plano.md), [galeria](galeria.html), [catálogo de PNGs](catalogo.json) |

O checkout principal já tinha alterações locais e a branch oficial estava aberta em outra worktree. A criação de uma worktree vinculada foi bloqueada pela área de metadados Git do checkout principal. Um clone isolado de um bundle local preservou a base de integração e o trabalho paralelo.

A rodada foi documental, sem conexão com o ERP operacional. A implementação visual da Fase 1 depende de aprovação e confirmação do checkpoint consolidado com o OpenCode. Qualquer publicação em homologação segue o endereço fixo e exige a autorização prevista no Projeto Diretor.

## Verificações locais

- 28 PNGs distintos com tamanho de 1920 × 1080 e links correspondentes no índice.
- Para cada tela, o Chromium verificou as duas fontes, o menu, o item ativo, os limites verticais, a largura das tabelas e a disponibilidade das fotos.
- Conferência visual de Previsões, Consulta, Cadastro de Produtos e Combos, Extrato e Troco.
- Galeria testada em arquivo local. Seleção, anterior/próxima, visualização em resolução integral e destino do download conferidos.
- Sessão ilustrativa reconciliada. R$ 100,00 + R$ 244,90 − R$ 25,10 = R$ 319,80. Pela visão líquida, R$ 100,00 + R$ 239,80 − R$ 20,00 = R$ 319,80.
- As provas desta rodada são de apresentação. Os testes funcionais das telas seguem as pendências da matriz.

## Reprodução das imagens

O gerador usa o `AdminShell` e o CSS da A01 do checkout, o CSS compilado do ERP e o Chromium local. Os dados e os controles das referências estão em `modulos.mjs`, `estoque.mjs`, `fase-1.mjs`, `shell.tsx` e `referencia.css`. As fontes Baloo 2 e Nunito Sans são distribuídas com os respectivos arquivos OFL. As fotos usam os ativos que já constam no projeto.

```powershell
node docs/referencias-visuais/gerar.mjs "CAMINHO_DO_CHROMIUM" "CAMINHO_DO_CSS_STYLES_DO_BUILD"
```

Se as dependências locais estiverem instaladas em outro checkout, o terceiro argumento aceita o caminho da raiz desse checkout. A galeria HTML contém as imagens e pode ser aberta diretamente em um navegador. O catálogo mantém os caminhos dos PNGs para consulta individual.
