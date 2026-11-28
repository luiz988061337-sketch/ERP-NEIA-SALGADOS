# Publicação da correção de autenticação no alias oficial de homologação

Data: 28/11/2026

Destino: Supabase `lflzlcqinarrcgncafol`, branch
`resgate-visual-h01-h07-codex`, projeto Vercel `erp-neia-salgados`, alias fixo
<https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app>

Produção `ruioyioynwwwiqbjznoa` e <https://erp-neia-salgados.vercel.app>:
**intocadas**, sem deploy, migration, concessão ou alteração de usuários.

> Esta publicação restaura somente o acesso administrativo. A Fase 1 continua
> suspensa e depende de validação funcional e aprovação expressa do proprietário.

## 1. Base versionada

| Item | Registro |
| --- | --- |
| Correção | `cd2bf59060f22265aa833d02fb1fa1936f8342e1` |
| Checkpoint do código | `checkpoint-correcao-auth-alias-homolog-01` (`06bc3097f2889cc1ca214ad2d4c705ac3310f5d8`) |
| Branch publicada | `resgate-visual-h01-h07-codex` |
| Base anterior | `348fd86bdf03481aa450fd73059b5ba230f6c05c` |
| Autorização | Opção 1 do [incidente](incidente-autenticacao-alias-348fd86.md), concedida em 28/11/2026 |

O commit contém apenas as barreiras de autenticação e a documentação do
incidente. O trabalho local do PDV 0144 permanece fora do commit e fora do
deploy.

## 2. Build limpo

O build foi executado em worktree isolado e desanexado, exatamente em `cd2bf59`,
com `vercel pull --environment=preview --git-branch=resgate-visual-h01-h07-codex`
e `vercel build`. Nenhum artefato `.output` antigo foi reaproveitado; a fonte foi
o `.vercel/output` recém-gerado.

Variáveis efetivas confirmadas antes do build: `NEIA_AMBIENTE=homologacao`,
`VITE_NEIA_AMBIENTE=homologacao`, `VITE_DEMO_PREVIEW=0`, `VERCEL_ENV=preview`,
`VITE_SUPABASE_PROJECT_ID=lflzlcqinarrcgncafol` e
`SUPABASE_PROJECT_ID=lflzlcqinarrcgncafol`. As chaves publishable das duas
variáveis eram iguais, no formato `sb_publishable_...`; o valor completo não foi
impresso em nenhum log ou documento.

Resultado do bundle local:

| Verificação | Resultado |
| --- | --- |
| Arquivos verificados | 401 |
| Arquivos com homologação | 13 |
| Arquivos com produção | 0 |
| Chaves publishable | 1, prefixo `sb_publishable_`, tamanho 46, `sha256=1f2315807669` |
| Header JWT truncado | 0 |
| `VITE_FF_PDV_CONTRATO_0144` | ausente/desligada |
| Attestation otimista 0144 | 0 |
| Cutover aprovado | `criacao=on`, `consumo=on`, `cancelamento=on`, `reserva=off`, versão `1792429500000` preservados |

Antes do deploy, `GET /auth/v1/settings` com a chave publishable oficial retornou
`HTTP 200`.

## 3. Deploy e alias

| Etapa | Resultado |
| --- | --- |
| Comando | `vercel deploy --prebuilt --yes --target preview` |
| Deployment | `dpl_9tG1oZ7SfD5MdzVm6E9a5FSv8RXv` |
| URL do deployment | <https://erp-neia-salgados-g89wqlk3j-luiz988061337-3147s-projects.vercel.app> |
| Alias configurado | `erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app` |
| Alias apontando para | `dpl_9tG1oZ7SfD5MdzVm6E9a5FSv8RXv` (confirmado pela CLI) |

## 4. Validação pós-publicação

O HTML raiz e os assets `index-C5rIU9Yj.js` e `client-D6dGUqJX.js` foram
consultados no deployment e, em seguida, no alias fixo. Em ambos:

| Verificação | Resultado |
| --- | --- |
| Chave servida | 1 chave, prefixo `sb_publishable_`, tamanho 46, `sha256=1f2315807669` |
| Header JWT truncado | 0 |
| Referência a produção | 0 |
| `VITE_FF_PDV_CONTRATO_0144` compilada como ligada | 0 |
| `GET /auth/v1/settings` | `HTTP 200` |

## 5. Pendência

A validação funcional do login administrativo é manual e compete ao
proprietário, no endereço oficial de homologação:

<https://erp-neia-salgados-git-resga-dcaca5-luiz988061337-3147s-projects.vercel.app>

Até a confirmação manual, não retomar Fase 1, migrations, permissões, rollback,
publicação adicional ou qualquer alteração em produção.
