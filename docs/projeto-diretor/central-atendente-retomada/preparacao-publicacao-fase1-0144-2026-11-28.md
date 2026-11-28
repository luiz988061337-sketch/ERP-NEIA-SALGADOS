# Preparação controlada da publicação da Fase 1 — PDV 0144

Data: 28/11/2026
Branch oficial local: `resgate-visual-h01-h07-codex` alinhada ao trabalho local, sem push
Checkpoints integrados: `e3b5e52` (`checkpoint-retomada-local-fase1-0144-2026-11-28`) e `b79e300` (`checkpoint-preparacao-liberacao-fase1-2026-11-28`); correções documentais posteriores permanecem no mesmo conjunto local
Base publicada: `8a1321f` e deployment aprovado `dpl_9tG1oZ7SfD5MdzVm6E9a5FSv8RXv`
Alias oficial: <https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app>

> **Estado:** preparação concluída e executada. O resultado final, o deployment
> publicado e o roteiro de testes manuais estão em
> [publicação operacional da Fase 1](publicacao-operacional-fase1-2026-11-28.md).
> Produção `ruioyioynwwwiqbjznoa` permanece intocada.

## 1. Integração na branch oficial

Foi feito `fetch` e integração por `merge --ff-only` na worktree oficial
`C:\Users\User\ERP-NEIA-RESGATE-WT`, primeiro de `e3b5e52` e depois do conjunto
de preparação. A branch local oficial permanece à frente de
`origin/resgate-visual-h01-h07-codex`, que continua em `8a1321f`, deliberadamente
sem push.

Não houve conflito, rebase, squash, force push ou alteração da autenticação
recuperada. Os commits `1cc132d` e `8a1321f` são ancestrais diretos do
checkpoint e permanecem preservados.

## 2. Dependências do corte 0144

| Dependência | Situação |
| --- | --- |
| 0142 — forma efetiva e RPC canônica | aplicada e preservada; versão `20261128071000` |
| 0143 — retirada sem telefone no PDV | DDL aplicado; versão `20261128071001` registrada e verificada |
| 0144 — contrato atômico | DDL aplicado; versão `20261128071002` registrada e verificada |
| Gate `src/lib/pdv-venda-atomica.ts` | fail-closed; sem flag não emite RPC; sem attestation completa não emite RPC |
| Attestation de build | `DEPENDENCIAS_PDV_0144_CORTE` usada somente com o interruptor de corte ligado |
| Remoção do fallback legado | comprovada no bundle `on`; detalhes no item 4 |
| Capacidade de caixa Admin | `executar_financeiro` e `conferir_caixa` concedidas e verificadas |
| Perfil atendente | depende de conta indicada pelo proprietário |
| Flag `VITE_FF_PDV_CONTRATO_0144` | `on` no Preview do branch, como exceção autorizada |

O histórico oficial passou a registrar 0143/0144 com as versões canônicas; a ata
da execução está em `reconciliacao-migrations-0143-0144.md`.

## 3. Proteções obrigatórias de publicação

| Barreira | Evidência disponível | Na publicação final |
| --- | --- | --- |
| Destino e ambiente | barreira passou com `lflzlcqinarrcgncafol`, `NEIA_AMBIENTE=homologacao`, `VITE_DEMO_PREVIEW=0`, variáveis de terminal sanitizadas; `teste:seguranca` 32/32 | repetir com env puxado da Vercel |
| Chave pública íntegra | bundle publicado anterior: 1 chave `sb_publishable_...`, tamanho 46, `sha256=1f2315807669`; `teste:verificar-bundle` 4/4 | conferir chave única, íntegra e igual à oficial no novo artefato |
| Autenticação HTTP 200 | pré e pós-publicação anteriores registraram `GET /auth/v1/settings` → HTTP 200; `verificar:auth` 3/3 | executar verificação real com a chave do env oficial da Vercel |
| Flags do corte | `verificar:flags` 5/5; cutover aprovado preservado (`on/on/on/off`, `1792429500000`, `cutover-2026-10-19-a1`); 0144 desligada | objetivo é exceção explícita: ajustar a expectativa somente após autorização |
| Ausência de produção | verificador de bundle: 0 referências a `ruioyioynwwwiqbjznoa`; nenhuma escrita em produção nesta rodada | repetir no artefato final |
| Layouts aprovados | `e3b5e52` altera call site do PDV e contrato atômico; não toca menu lateral, tokens, tema, autenticação nem CSS global | conferência visual manual no alias oficial |

A chave completa não foi impressa, versionada nem inclusa em relatório.

## 4. Validação dos três bundles locais

Builds limpos gerados com variáveis de terminal sanitizadas e artefatos copiados
para fora do repositório.

| Perfil | Resultado do verificador |
| --- | --- |
| `corte-off` | 375 arquivos; sem marcas do legado do PDV e sem contrato atômico — estado atual de homologação |
| `on` | 375 arquivos; `Falha ao gravar itens...` e `pdv balcão agendado` ausentes; `registrar_venda_pdv_atomica` e `Valor entregue em dinheiro` presentes |
| `legado` | 374 arquivos; comportamento legado aprovado preservado e contrato 0144 não vazou |

Comandos:

```bash
node scripts/verificar-bundle-pdv-0144.mjs --esperar=corte-off --dir=<artefato>
node scripts/verificar-bundle-pdv-0144.mjs --esperar=on --dir=<artefato>
node scripts/verificar-bundle-pdv-0144.mjs --esperar=legado --dir=<artefato>
```

Conclusão: **o caminho legado é eliminado fisicamente no bundle de corte com
0144 ativada**, e o comportamento aprovado fora do corte permanece intacto.
`pagamento_modalidade` e `verificar_recebimento_por_chave` não são usados como
marcas porque pertencem, respectivamente, a outros módulos e à 0142/Central.

## 5. Testes pertinentes já executados

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | OK |
| `npm run teste:seguranca` | 32/32 |
| `npm run teste:verificar-bundle` | 4/4 |
| `npm run verificar:flags` | 5/5 |
| `npm run verificar:auth` | 3/3 |
| `npm run teste:pdv-atomico-proposta` | 13/13 |
| `npm run teste:pdv-atomico-adaptador` | 30 asserções |
| `node scripts/pdv-0144-integracao.test.mjs` | 25 asserções |
| `node --test scripts/corte-build.test.mjs` | OK |
| três verificações de bundle PDV | OK |

Não houve necessidade de repetir auditorias já comprovadas nesta rodada.

## 6. Exceção controlada da flag 0144

A configuração padrão mantém `VITE_FF_PDV_CONTRATO_0144` desligada. Ativá-la não
é uma mudança comum de variável: foi uma exceção explícita autorizada pelo
proprietário em 28/11/2026, registrada com marcador `NEIA_EXCECAO_0144` e com as
seguintes etapas executadas:

1. autorização por escrito recebida;
2. ata da exceção registrada neste conjunto documental;
3. verificador de flags ajustado para exigir a flag ligada somente com o marcador;
4. comando único executado com o env oficial puxado da Vercel e artefato novo;
5. publicação no alias fixo após todas as etapas retornarem `✔`;
6. validação funcional manual ainda pendente do proprietário.

A flag está efetivamente `on` no deployment publicado.

## 7. Recuperação segura

- O alias oficial passou a apontar para `dpl_47h7iWvjccEd2a7M2QoSgYP3XmZR`;
  o endereço oficial não foi trocado.
- O deployment anterior `dpl_9tG1oZ7SfD5MdzVm6E9a5FSv8RXv` foi preservado como
  recuperação.
- Em caso de falha no artefato 0144, a recuperação é manter/restaurar o alias
  para o deployment corrigido já aprovado, sem reaplicar 0142 nem usar backup
  anterior à 0142.
- Se a falha for de banco, `scripts/central-pg17/reverter-0144.sql` foi ensaiado
  em clone local e preserva 0142, eventos, grants e a versão
  `20261128071000`. Sua execução remota depende de autorização e janela
  coordenada.
- Nenhuma reversão foi executada em homologação.

## 8. Decisões necessárias

1. ~~autorizar a escrita do histórico 0143/0144~~ — executada;
2. criar e informar o UUID da conta Auth de atendente de homologação;
3. ~~autorizar a exceção da flag 0144 e a publicação no alias fixo~~ — executada;
4. executar a validação funcional manual e conceder a aprovação definitiva da
   Fase 1.

O detalhamento final está em
[publicação operacional da Fase 1](publicacao-operacional-fase1-2026-11-28.md).
