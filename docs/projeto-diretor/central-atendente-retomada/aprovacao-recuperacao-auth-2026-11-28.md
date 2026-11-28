# Aprovação do proprietário — recuperação do acesso administrativo

Data: 28/11/2026

O proprietário confirmou pessoalmente, no endereço oficial de homologação
<https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app>:

- login administrativo restabelecido;
- todos os painéis administrativos abrem normalmente;
- navegação e layouts aprovados preservados.

## Checkpoints vinculados

| Checkpoint | Commit | Finalidade aprovada |
| --- | --- | --- |
| `checkpoint-correcao-auth-alias-homolog-01` | `cd2bf59060f22265aa833d02fb1fa1936f8342e1` | Correção da chave publishable no bundle e barreiras de autenticação |
| `checkpoint-correcao-auth-alias-homolog-publicado-01` | `8467d944565b6585db98fd4fb5443fd9d40423ef` | Registro da publicação controlada e das validações pós-deploy |

O deployment aprovado é `dpl_9tG1oZ7SfD5MdzVm6E9a5FSv8RXv`. A aprovação
cobre exclusivamente a recuperação do acesso administrativo no ambiente de
homologação e a preservação dos layouts/fluxos já aprovados.

## Efeito permanente

A validação de autenticação (incluindo `/auth/v1/settings` sem 401), de chave
pública íntegra e igual nas variáveis cliente/servidor, de destino
(`lflzlcqinarrcgncafol`, sem referência a produção, `VITE_DEMO_PREVIEW=0`) e de
flags de build (`NEIA_AMBIENTE=homologacao`, cutover preservado e
`VITE_FF_PDV_CONTRATO_0144` desligada) passa a ser barreira obrigatória de
todas as publicações futuras.

Esta aprovação **não** autoriza:

- aprovação definitiva da Fase 1;
- aplicação ou reaplicação de migrations em homologação;
- concessão remota de permissões;
- ativação remota da flag 0144;
- novo deploy sem autorização expressa específica;
- qualquer alteração em `ruioyioynwwwiqbjznoa` ou no domínio de produção.

A retomada autorizada restringe-se ao trabalho local pendente da Fase 1,
com checkpoint local após os testes pertinentes.
