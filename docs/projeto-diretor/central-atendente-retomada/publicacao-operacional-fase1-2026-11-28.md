# Publicação operacional da Fase 1 — PDV atômico 0144

Data: 28/11/2026
Destino: homologação `lflzlcqinarrcgncafol`, branch `resgate-visual-h01-h07-codex`, projeto Vercel `erp-neia-salgados`
Endereço oficial (inalterado): <https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app>

**Estado: publicado em homologação, aguardando aprovação expressa do proprietário para encerrar a Fase 1.**
Produção `ruioyioynwwwiqbjznoa` não foi modificada.

## Checkpoint publicado

| Item | Valor |
| --- | --- |
| Deployment aprovado | `dpl_47h7iWvjccEd2a7M2QoSgYP3XmZR` |
| URL do deployment | `https://erp-neia-salgados-nma3b8gn7-luiz988061337-3147s-projects.vercel.app` |
| Alias oficial | aponta para o deployment acima |
| Deployment funcional anterior (recuperação) | `dpl_9tG1oZ7SfD5MdzVm6E9a5FSv8RXv` — `https://erp-neia-salgados-g89wqlk3j-luiz988061337-3147s-projects.vercel.app` |
| Flag | `VITE_FF_PDV_CONTRATO_0144=on`, como exceção controlada autorizada |
| Conteúdo | contrato atômico 0144 ativo; fallback legado eliminado fisicamente do bundle |

## 1. Histórico de migrations

Autorização expressa recebida e execução concluída somente em homologação. A
ata completa está em
[reconciliação de migrations](reconciliacao-migrations-0143-0144.md).

- Versões canônicas: 0143 → `20261128071001`; 0144 → `20261128071002`.
- Correspondência integral dos arquivos com os objetos aplicados: confirmada.
- Conflitos de versão/nome: zero.
- Backup do histórico antes da escrita: `sha256=594873d460a00d03`.
- Simulação local idempotente: 15 → 17 → 17; remoção controlada volta a 15.
- Escrita: apenas registro no histórico; nenhuma DDL reaplicada, nenhum dado
  operacional alterado.
- Leitura final: 17 versões, última `20261128071002`, `0143=1`, `0144=1`,
  0142 preservada.

## 2. Permissões

Nenhuma conta ou permissão adicional foi criada. A conta administrativa existente
`8a788a93-0ecf-483e-a402-cc09f84fcd9c` foi relida após a publicação:

- papel `admin`;
- capacidades `receber_pagamento`, `executar_financeiro`, `conferir_caixa`.

A conta de atendente continua pendente de UUID indicado pelo proprietário; as
instruções estão em
[instruções da conta de atendente](instrucoes-conta-atendente-homologacao.md).

## 3. Controle do deploy automático

Antes do push, o campo `commandForIgnoringBuildStep` do projeto Vercel foi
temporariamente ajustado para `exit 0`, inibindo deploys automáticos não
validados. O push da branch foi feito nessa janela, com `8a1321f..c086572`
(fast-forward, 5 commits, sem force), e o commit levou o marcador
`[skip vercel]` como segunda barreira. Após o push, o campo foi lido de volta
como `null`, seu valor original. `origin/resgate-visual-h01-h07-codex` está
alinhado a `c086572` (0 à frente / 0 atrás). Nenhuma configuração de domínio ou
alias foi trocada além do direcionamento controlado para o deployment validado.

## 4. Barreiras da publicação

| Barreira | Resultado |
| --- | --- |
| Build limpo | `vercel build --target preview` com artefatos removidos; sem reaproveitamento |
| Variáveis oficiais do Preview | `.vercel/.env.preview.local` puxado com `--git-branch=resgate-visual-h01-h07-codex` |
| Chave pública íntegra | formato `sb_publishable_...`, tamanho 46, `sha256=1f2315807669`, uma única chave no bundle |
| Chaves truncadas / JWT legado | 0 |
| Referências à produção | 0 no ambiente e 0 no bundle |
| `NEIA_AMBIENTE` / `VITE_NEIA_AMBIENTE` | `homologacao` |
| `VITE_DEMO_PREVIEW` | `0` |
| Flag 0144 | efetivamente `on`, com marcador de exceção `NEIA_EXCECAO_0144` |
| Fallback legado | ausente no bundle `on`: 0 ocorrências de `Falha ao gravar itens...` e `pdv balcão agendado` |
| RPC atômica | `registrar_venda_pdv_atomica` e `Valor entregue em dinheiro` presentes |
| Autenticação | `GET /auth/v1/settings` → HTTP 200 |
| Layouts aprovados | nenhuma alteração em menu lateral, tokens, tema, autenticação ou CSS global |
| Testes | `typecheck` OK; `teste:seguranca` 32/32; `verificar:flags` 6/6; comando único de publicação aprovado |

O comando único usou:

```bash
node scripts/verificar-publicacao-homolog.mjs \
  --env=.vercel/.env.preview.local --dir=.vercel/output/static
```

Todas as etapas retornaram `✔`.

## 5. Validação do deployment servido

Antes de mover o alias, o deployment recém-criado foi conferido diretamente pela
URL própria. Depois da troca, a mesma conferência foi repetida no alias oficial.

| Arquivo servido | Igual ao artefato local | RPC atômica | Legado | Produção | Chave |
| --- | --- | --- | --- | --- | --- |
| `index-D2T6Jvwo.js` | sim | presente | ausente | ausente | `1f2315807669` |
| `client-HAuQm1Rf.js` | sim | — | ausente | ausente | `1f2315807669` |
| `central-atribuicao-7wzt8tv1.js` | sim | — | ausente | ausente | `1f2315807669` |
| `central-pedidos-tP4NVxgm.js` | sim | — | ausente | ausente | `1f2315807669` |
| `map-view-B1kt2qJp.js` | sim | — | ausente | ausente | `1f2315807669` |

`vercel inspect` confirma que o alias aponta para
`dpl_47h7iWvjccEd2a7M2QoSgYP3XmZR`, `target=preview`, `status=Ready`.

## 6. Recuperação preservada

Se qualquer falha operacional aparecer nos testes manuais:

1. manter/restaurar o alias para `dpl_9tG1oZ7SfD5MdzVm6E9a5FSv8RXv`, que é o
   deployment corrigido já aprovado;
2. não reaplicar 0142 e não usar backup anterior à 0142;
3. se a falha for de banco, avaliar `scripts/central-pg17/reverter-0144.sql`,
   ensaiado apenas em clone local, com autorização e janela coordenada;
4. não alterar dados operacionais durante a recuperação de frontend.

## 7. Roteiro de testes manuais do proprietário

Acessar <https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app>
e validar, nesta ordem:

1. **Login:** entrar com a conta administrativa de homologação; confirmar que não
   há 401 e que o menu lateral aprovado aparece com 224 px, paleta, grupos,
   item ativo, logo e rodapé do usuário inalterados.
2. **PDV — venda comum:** registrar uma venda; conferir que o pagamento é gravado
   uma única vez e que o recibo/número permanece correto.
3. **PDV — retirada sem telefone:** criar pedido de retirada com nome e sem
   telefone; confirmar que não aparece `dados_invalidos/campo=telefone`.
4. **PDV — dinheiro:** informar valor entregue em dinheiro e conferir troco e
   evento de pagamento com `origem` e sessão de caixa.
5. **Idempotência:** repetir o envio da mesma venda/chave; conferir que não há
   segundo evento nem duplicidade em `verificar_recebimento_por_chave`.
6. **Caixa administrativo:** abrir caixa, suprir, sangrar, fechar e conferir com
   a conta administrativa; as capacidades `executar_financeiro` e
   `conferir_caixa` estão presentes.
7. **Perfil atendente:** após informar o UUID da conta exclusiva, validar que o
   atendente recebe pagamento no balcão, mas não abre/fecha/supre/sangra/confere
   caixa.
8. **Logout e retrilha:** sair e entrar novamente; confirmar persistência da
   sessão e ausência de erro de autenticação.

Registrar cada item como aprovado ou com evidência de falha. A Fase 1 só será
considerada encerrada após a aprovação expressa do proprietário.

## 8. Pendências reais

1. UUID da conta Auth de atendente de homologação.
2. Aprovação expressa dos testes manuais para encerrar a Fase 1.

Não há pendência de reconciliação de histórico, push, configuração de
auto-deploy, flag, build, alias, chave ou autenticação. O checkpoint versionado
é `checkpoint-publicacao-fase1-0144-2026-11-28`, no commit `c086572`.
