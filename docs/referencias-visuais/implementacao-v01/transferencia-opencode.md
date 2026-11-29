# ERP Néia Salgados — Transferência de continuidade visual v01

## Ponto de retomada

| Item | Registro |
| --- | --- |
| Branch visual | `feat/implementacao-visual-v01` |
| Worktree visual | `C:\workspace\neia-implementacao-visual-v01` |
| Último commit de código visual | `114322d` |
| Checkpoint desta transferência | `checkpoint-visual-v01-transferencia-2026-11-29` |
| Entrega visual anterior | `4bd4043` |
| Base oficial conferida | `65ee2cf` na branch `resgate-visual-h01-h07-codex` |
| Checkpoint funcional do OpenCode | `36cc5a0` em `correcoes-homologacao-funcional` |
| Aprovação visual | `62e9660` e tag `checkpoint-aprovacao-visual-geral-v01-2026-11-28` |
| Galeria aprovada | [galeria.html](../galeria.html) em `C:\workspace\neia-implementacao-visual-v01\docs\referencias-visuais\galeria.html` |
| Originais 1920 × 1080 | [Índice dos PNGs](../indice-propostas.md) em `C:\workspace\neia-implementacao-visual-v01\docs\referencias-visuais\v01` |
| Homologação oficial | [Alias fixo](https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app), Supabase `lflzlcqinarrcgncafol` |

A implementação estava pausada e foi retomada em 29/11/2026 com a consolidação local das duas frentes. A [matriz das 28 propostas](matriz-v01.md) registra rota, PNG, fidelidade, estado funcional, commit e pendências de cada referência. O balanço inclui **6 implementadas visualmente nos estados disponíveis**, **16 parcialmente implementadas** e **6 aguardando integração na rota**. A validação autenticada, as capturas de tela completa e a conferência responsiva permanecem pendentes nas 28.

## Arquivos por proposta

Os caminhos abaixo são relativos à worktree visual. A matriz indica o commit mais recente de cada proposta. A [entrega anterior](README.md) contém as referências dos 12 checkpoints preservados.

| Propostas | Arquivos modificados ou adicionados |
| --- | --- |
| A02.2-01 e A02.3-01 | `src/components/admin/neia-inteligencia.tsx`, `src/components/admin/neia-inteligencia-visual-v01.tsx` |
| A05-01 | `src/routes/admin.tsx`, `src/components/admin/erp-ui.tsx` |
| A06-01 e A06-02 | `src/components/admin/estoque/salgados-admin.tsx`, `src/components/admin/estoque/salgados-admin.css`, `src/components/admin/estoque/salgados-visual-v01.tsx` |
| A06-03 a A06-06 | `src/components/admin/estoque/salgados-admin.tsx`, `src/components/admin/estoque/salgados-admin.css`, `src/components/admin/estoque/salgados-visual-v01.tsx`, `src/components/admin/estoque/salgados-historico.tsx` |
| A06-07 e A06-08 | `src/components/admin/estoque/salgados-admin.tsx`, `src/components/admin/estoque/salgados-admin.css`, `src/components/admin/estoque/salgados-visual-v01.tsx` |
| A09-01 | `src/routes/admin.tsx`, `src/components/admin/acertos-motoboy.tsx` |
| A11-01 | `src/routes/fiscal.tsx`, `src/routes/contador.tsx` |
| A12-01 | `src/components/admin/estoque/compras-admin.tsx` |
| A13-01 | `src/routes/admin.tsx`, `src/components/admin/precificacao-admin.tsx` |
| A14-01 | `src/routes/clientes.tsx`, `src/routes/campanhas.tsx`, `src/components/admin/crm-resumo.tsx` |
| A15-01 | `src/routes/equipe.tsx` |
| A16-01 | `src/routes/admin.tsx`, `src/routes/impressao.tsx`, `src/components/admin/loja-panel.tsx` |
| F1-01 a F1-04 | `src/routes/financeiro.tsx` |
| F1-05 a F1-10 | `src/components/admin/recebimento-visual-v01.tsx`. A ligação com as rotas operacionais faz parte da etapa de integração. |
| Tema compartilhado | `src/components/admin/visual-v01.tsx`, `src/components/admin/visual-v01.css` |
| Execução local | `scripts/homologacao-visual-local.mjs` |

## Acesso local e evidências

- A execução inicial via Vite anunciou a porta, mas o navegador integrado e o navegador do Windows apresentaram timeout em `127.0.0.1`. Uma requisição em outro processo também falhou. A causa do isolamento entre os processos do navegador e do servidor continua sem confirmação.
- O commit `b92733f` acrescentou execução local com o preset Nitro `node-server`, homologação obrigatória e bind em `127.0.0.1`. Os testes HTTP dentro do processo do servidor retornaram 200 em `/api/versao`, `/admin`, `/clientes`, `/financeiro`, `/equipe`, `/fiscal`, `/contador`, `/impressao`, `/pdv` e `/auth`. São respostas do servidor antes da autenticação do navegador.
- O build já concluído verificou 400 arquivos e zero referências a produção no bundle. Há registro de 62 testes de regressão aprovados e typecheck aprovado em revisão anterior. O build e o typecheck de verificação após o ajuste dos acertos de motoboy foram interrompidos quando a pausa foi solicitada. A tentativa de servir enquanto o build estava em curso encontrou `.output/nitro.json` ausente. Gere o artefato total antes de servir quando houver autorização de retomada.
- As duas imagens A02 da entrega anterior registram componentes renderizados em isolamento. A matriz deixa as capturas de rota autenticada em aberto.

## Instruções para a retomada autorizada

1. Compare o HEAD oficial com `65ee2cf` e revise os diffs do checkpoint visual e de `36cc5a0` em worktrees independentes. O commit funcional observado altera `src/routes/pdv.tsx` e `src/lib/pdv-recebimento.ts`, além de testes e artefatos de verificação. Trabalhe apenas nos arquivos da worktree designada. A transferência inclui apenas o trabalho visual e a documentação. O arquivo modificado `supabase/.temp/cli-latest` da worktree funcional fica fora.
2. Na worktree visual, use o arquivo local já autorizado de homologação, com o projeto `lflzlcqinarrcgncafol`, `NEIA_AMBIENTE=homologacao` e `VITE_DEMO_PREVIEW=0`. Se o ambiente oficial ainda usar o PDV atômico, informe ao processo de build o marcador da exceção vigente `NEIA_EXCECAO_0144=2026-11-28-autorizada`. Mantenha o arquivo de configuração e as credenciais fora do Git. Execute sequencialmente:

   ```powershell
   node scripts/homologacao-visual-local.mjs build $arquivoEnvHomologacao
   node scripts/homologacao-visual-local.mjs servir $arquivoEnvHomologacao 8172
   ```

3. Abra `http://127.0.0.1:8172/auth` em um navegador que alcance a mesma instância de loopback do processo. Se a página der timeout, compare a conexão com `127.0.0.1:8172` a partir do computador que hospeda o navegador. Rode a ação `provar` em outra porta livre para separar resposta do build de alcance externo ao processo. Quando a rota carregar, o proprietário entra pela tela normal com a conta de homologação. Mantenha o alias oficial para referência, já que ele mostra a base publicada.
4. Use a matriz para revisar somente as diferenças ainda abertas. Compare cada rota no estado anotado com seu PNG, capture a tela completa em 1920 × 1080 e confira a versão estreita. Registre a evidência e o commit na linha correspondente. A marca de validação autenticada requer a rota de fato aberta no navegador com uma sessão de homologação.
5. Para Caixa, preserve `resumoCaixaSessao()`, `extratoCaixaSessao()` e `diferencaCaixa`. Falta e sobra já têm sinalização. A justificativa obrigatória continua pendente de um destino persistente e autorizado no fechamento. Preserve a classificação e os valores efetivos já homologados.
6. No Grupo 3, ligue `recebimento-visual-v01.tsx` ao contrato funcional apenas após a confirmação da base e a autorização de integração. Use os estados canônicos para Registrar pedido, Receber agora, Pagar na retirada, adiantamentos, pagamentos múltiplos e saldo. Confirme o aceite autorizado de pedido interno, a independência entre produção e pagamento e a retirada após o preparo e a entrega efetiva. Para A02, mantenha os estados de indisponibilidade até haver fontes, histórico, consulta e permissões definidos.
7. Na próxima alteração, rode testes pertinentes, typecheck e build do conjunto atualizado. Registre checkpoints locais por módulo. Merge definitivo, push, deploy, migrations, mudanças em banco remoto e alterações no alias oficial requerem a autorização cabível. Produção fica fora do trabalho.

## Execução da retomada — 29/11/2026

A retomada foi executada localmente, sem push, deploy, migration ou escrita remota. O relatório completo está em [consolidacao-grupo1-2026-11-29.md](consolidacao-grupo1-2026-11-29.md).

| Item | Resultado |
| --- | --- |
| Repositórios | frente visual trazida como remote local de leitura para a worktree funcional |
| Base comum | `65ee2cf`; nenhum arquivo alterado em comum entre as duas frentes |
| Branch e worktree | `consolidacao-visual-funcional-v01` em `C:\workspace\neia-consolidacao-visual-funcional-v01` |
| Merge | `4a34123`, sem conflitos; `pdv.tsx` e `pdv-recebimento.ts` idênticos a `36cc5a0` |
| Checkpoint | `checkpoint-consolidacao-grupo1-2026-11-29` |
| Validação | typecheck, PDV, Central, financeiro, segurança, flags, autenticação, build protegido e demais suítes locais aprovados; `teste:fases` mantém 1 falha preexistente de `65ee2cf` |
| Build de homologação | 400 arquivos, 0 referências de produção, chave íntegra; barreira de publicação completa aprovada |
| Timeout do navegador | não se reproduziu: loopback entre processos OK e dez rotas do build servido responderam `200` |
| Integração F1-05 a F1-10 | não executada; depende de autorização específica |

O passo 6 deste documento permanece aberto: a ligação de `recebimento-visual-v01.tsx` às rotas operacionais exige autorização de integração e conferência autenticada.
