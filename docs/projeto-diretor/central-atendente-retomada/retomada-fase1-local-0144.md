# Retomada local da Fase 1 — integração final do PDV 0144

Data: 28/11/2026
Branch isolada: `central-atendente-retomada-opencode`
Base: `8a1321f` (`checkpoint-barreiras-publicacao-obrigatorias-2026-11-28`),
publicada na branch oficial e derivada do deployment aprovado `8467d94`.
Homologação: `lflzlcqinarrcgncafol`, alias fixo
<https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app>,
`VITE_DEMO_PREVIEW=0`, `NEIA_AMBIENTE=homologacao`.
Produção `ruioyioynwwwiqbjznoa`: **intocada** — sem deploy, migration,
concessão, leitura de escrita ou credencial.

> **Estado:** trabalho exclusivamente local. Nenhum push, deploy, ativação de
> flag, concessão remota ou reaplicação de migration foi executado nesta
> retomada. A Fase 1 continua sem aprovação definitiva.

## 1. Compatibilidade com a versão oficial atual

As alterações pendentes foram recuperadas na árvore de trabalho da branch
isolada e conferidas contra `8a1321f`. Não houve necessidade de merge, rebase ou
resolução de conflito: a base já contém a aprovação da recuperação de login
(`1cc132d`) e as barreiras obrigatórias de publicação (`8a1321f`).

A homologação já possui 0142, 0143 e 0144 aplicadas; a versão
`20261128071000` continua como última registrada. Nenhuma migration foi
reaplicada. A reconciliação está consolidada em
[reconciliação documentada](reconciliacao-migrations-0143-0144.md).

## 2. Integração concluída no código

| Arquivo | Ajuste |
| --- | --- |
| `src/lib/corte.ts` | acesso literal `import.meta.env.VITE_FF_PDV_CONTRATO_0144`, permitindo constant-folding; documentação do comportamento no bundle de corte com a flag desligada |
| `src/env.d.ts` | declaração de tipo da flag 0144 |
| `src/lib/pdv-venda-atomica.ts` | attestation explícita de corte (`DEPENDENCIAS_PDV_0144_CORTE`) e attestation efetiva (`ATTESTACAO_PDV_0144`), fail-closed no build comum |
| `src/routes/pdv.tsx` | call site passa `{ dependencias: ATTESTACAO_PDV_0144 }` à RPC atômica; nenhum fallback é executado quando a flag está ligada |
| `scripts/pdv-0144-integracao.test.mjs` | novo ensaio local, sem banco/rede, com cliente RPC simulado |
| `scripts/verificar-bundle-pdv-0144.mjs` | verificador local dos três perfis de bundle |
| `package.json` | scripts locais `teste:pdv-0144-integracao` e `teste:pdv-0144-bundle`, preservando os scripts de barreira já publicados |

O gate continua fail-closed: sem flag, estado `desativado`; com flag e sem as
quatro dependências declaradas, estado `preparado` e nenhuma RPC emitida. A
attestation de corte só é usada quando o próprio interruptor de build que remove
o bloco legado está ligado.

## 3. Testes pertinentes reaproveitados e executados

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

O ensaio de integração cobriu: attestation de corte, pedido pendente, dinheiro
com valor entregue e troco, Pix confirmado, pagamento dividido, chaves
distintas por linha, idempotência em duas chamadas simultâneas,
`nao_autorizado` propagado sem nova tentativa e recuperação por chave após
resposta inconclusiva.

## 4. Validação do fallback legado nos bundles

Foram gerados três builds locais limpos, com variáveis herdadas de terminal
sanitizadas, em diretórios temporários fora do repositório. O plugin TanStack
grava em `.output`; cada artefato foi copiado imediatamente após o build.

| Perfil | Flags | Arquivos | Resultado do verificador |
| --- | --- | ---: | --- |
| `corte-off` (estado atual de homologação) | corte aprovado, 0144 ausente | 375 | sem marcas legadas do PDV e sem contrato atômico |
| `on` (bundle de corte 0144) | corte aprovado, 0144 ligada | 375 | marcas legadas do PDV ausentes; RPC atômica e mensagens de dinheiro presentes |
| `legado` (build de desenvolvimento) | sem corte, 0144 ausente | 374 | comportamento legado aprovado preservado; contrato atômico não vazou |

Comandos:

```bash
node scripts/verificar-bundle-pdv-0144.mjs --esperar=corte-off --dir=<artefato>
node scripts/verificar-bundle-pdv-0144.mjs --esperar=on --dir=<artefato>
node scripts/verificar-bundle-pdv-0144.mjs --esperar=legado --dir=<artefato>
```

Durante a validação, duas marcas foram corrigidas no verificador para evitar
falso positivo: `pagamento_modalidade` é campo comum a outros módulos aprovados
e `verificar_recebimento_por_chave` pertence à RPC canônica da 0142, usada pela
Central. As marcas retidas são exclusivas do bloco legado do PDV
(`Falha ao gravar itens...` e `pdv balcão agendado`) e do contrato 0144
(`registrar_venda_pdv_atomica` e `Valor entregue em dinheiro`).

Conclusão: **a remoção do fallback legado foi comprovada no bundle de corte,
com a flag 0144 ligada e também desligada**, preservando o comportamento
aprovado fora do corte.

## 5. Permissões e flag operacional

A proposta individualizada está em
[proposta de permissões](proposta-permissoes-individualizadas-homologacao-fase1.md).
Resumo do que ainda depende do proprietário:

1. autorizar `executar_financeiro` para a conta administrativa existente;
2. indicar o UUID da conta Auth de atendente, se desejar validar esse perfil;
3. decidir se `conferir_caixa` também deve ser concedido;
4. autorizar, em momento coordenado, a ativação de
   `VITE_FF_PDV_CONTRATO_0144` e um novo deploy no alias fixo.

Nada disso foi executado. A flag permanece ausente/desligada em homologação.

## 6. Efeito permanente já registrado

- Aprovação pessoal do login administrativo, painéis e layouts preservados,
  vinculada a `cd2bf59` e `8467d94`: commit `1cc132d` e tag
  `checkpoint-aprovacao-recuperacao-auth-2026-11-28`, enviados ao GitHub.
- Barreiras obrigatórias de destino, chave pública, autenticação e flags:
  commit `8a1321f` e tag
  `checkpoint-barreiras-publicacao-obrigatorias-2026-11-28`, enviados ao GitHub.
- O alias oficial continua em
  <https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app>,
  apontando para o deployment corrigido `dpl_9tG1oZ7SfD5MdzVm6E9a5FSv8RXv`.

## 7. Checkpoint local

Ao final dos testes, o trabalho local é registrado com o tag
`checkpoint-retomada-local-fase1-0144-2026-11-28` na branch isolada. O tag é
**local**: não foi enviado ao GitHub e não autoriza publicação.

## 8. Pendências reais

- Validação funcional manual no alias oficial com as dependências de caixa e
  perfil de atendente concedidas mediante autorização.
- Autorização expressa para ativar a flag 0144 e publicar o bundle de corte
  0144, após as barreiras de publicação passarem com o ambiente da Vercel.
- Aprovação definitiva da Fase 1 pelo proprietário.
- Fases 2–5, WhatsApp, composições de produtos e novos módulos permanecem fora
  do escopo.
