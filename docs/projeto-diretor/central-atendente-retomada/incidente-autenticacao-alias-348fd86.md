# Bloqueio de autenticação no alias oficial após a publicação 348fd86

Data: 28/11/2026  
Worktree: `central-atendente-retomada`  
Base publicada: `348fd86` (alias servia `1c8f4ec`, o commit imediatamente anterior)  
Ambiente: homologação `lflzlcqinarrcgncafol`, alias fixo  
Produção `ruioyioynwwwiqbjznoa`: não foi lida com finalidade de alteração, não foi publicada nem migrada nesta investigação.

> Estado: **somente investigação e correção local**. Não houve redefinição de senha,
> exclusão de usuário, alteração de papel/capacidade, migration, push, deploy ou
> troca de alias. A Fase 1 permanece suspensa até o acesso administrativo ser
> recuperado e validado pelo proprietário.

## 1. Sintoma e localização da mensagem

Mensagem apresentada no formulário `/auth`:

> Falha de autenticação. Verifique a conexão e os dados da conta de testes.

Texto localizado em `src/routes/auth.tsx:94`. É o fallback genérico usado quando
`supabase.auth.signInWithPassword(...)` retorna um erro cujo `code` não é
`invalid_credentials` nem `email_not_confirmed`. Portanto a mensagem não indicava
credenciais inválidas: ela ocultava um erro de API/Auth ainda não classificado.

## 2. Causa exata

O deployment ativo no alias oficial (`dpl_Dd8yoUUfCfjyZFwUP2Cs7FSpwgHw`,
READY/preview) contém no bundle uma chave pública Supabase truncada:

| Fonte | Formato | Tamanho | SHA-256 curto | Resultado em `/auth/v1/settings` |
| --- | --- | ---: | --- | --- |
| Bundle publicado | `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9` (apenas header de JWT) | 36 | `d328d517e090` | **401** |
| Variável do Preview da branch oficial | `sb_publishable_…` | 46 | `1f2315807669` | **200** |

A URL e o projeto no bundle estão corretos (`lflzlcqinarrcgncafol`); não há
referência a produção e `VITE_DEMO_PREVIEW` está compilado como `0`. O erro
ocorre porque toda requisição de autenticação do navegador chega ao Supabase com
`apikey` inválido. O Supabase responde 401 e o formulário exibe o fallback
genérico.

As 11 variáveis do Preview da branch `resgate-visual-h01-h07-codex` foram
conferidas sem imprimir valores: URL, `PROJECT_ID`, `NEIA_AMBIENTE`,
`VITE_DEMO_PREVIEW` e a chave `sb_publishable_…` estão presentes e corretas. A
chave correta já existia no Vercel antes da criação do deployment. O valor
inválido veio do contexto de build que gerou o artefato, não da conta Auth, da
senha, das permissões ou do banco.

## 3. Diferença entre versões

`git diff c7f344c..348fd86` não altera nenhum arquivo do fluxo de autenticação:

- `src/routes/auth.tsx`
- `src/lib/session.ts`
- `src/integrations/supabase/client.ts`
- `src/integrations/supabase/client.server.ts`
- `src/integrations/supabase/auth-middleware.ts`
- `src/integrations/supabase/previewAuthStorage.ts`
- `src/lib/demo-preview.ts`
- `src/lib/redirect-seguro.ts`
- `vite.config.ts` (no intervalo publicado; a alteração local posterior está na
  seção 4)
- scripts de build/proteção

No intervalo, apenas scripts de teste foram adicionados a `package.json`. O
código de login é o mesmo da versão anterior; a regressão é do artefato
publicado.

## 4. Correção local preparada

Para impedir que um build com chave truncada volte a ser publicado:

1. `scripts/ambiente-seguro.mjs`: `carregarConfiguracao()` agora expõe as chaves
   publishable de Vite e de servidor sem imprinti-las.
2. `scripts/proteger-build.mjs`: o build de homologação passa a exigir
   `VITE_SUPABASE_PUBLISHABLE_KEY` no formato `sb_publishable_...` e igualdade
   com `SUPABASE_PUBLISHABLE_KEY`.
3. `vite.config.ts`: a validação da chave publishable deixou de depender apenas
   de `VERCEL_GIT_COMMIT_REF` e agora também cobre Preview de homologação
   executado por CLI, onde aquela variável estava ausente.
4. `scripts/verificar-bundle-homolog.mjs`: passa a rejeitar o header JWT truncado
   encontrado no bundle quebrado e qualquer chave publishable inválida.
5. `scripts/verificar-bundle-homolog.test.mjs`: três testes locais com valores
   fictícios cobrem bundle válido, JWT truncado e formato inválido.
6. `scripts/ambiente-seguro.test.mjs`: cobre a nova barreira de chave.

Nenhuma senha, token, chave completa ou dado de conta foi registrado neste
documento.

## 5. Evidências locais

| Comando | Resultado |
| --- | --- |
| `npm run typecheck` | OK |
| `npm run teste:seguranca` | 32 testes OK |
| `npm run teste:verificar-bundle` | 3 testes OK |
| `npm run build:homolog` com as 11 variáveis oficiais do Preview, carregadas do Vercel somente em arquivo temporário fora do repositório | OK: 398 arquivos, 12 com homologação, 0 com produção, 1 chave publishable íntegra, 0 headers JWT truncados |
| Hash da chave no bundle local reconstruído | `len=46`, `sha256=1f2315807669` — igual ao da variável oficial do Preview |

O build local não foi publicado. O diretório `.vercel/output` gerado localmente
é artefato temporário de verificação. O verificador escolhe esse diretório
quando `VERCEL_ENV=preview` está presente; o diretório `.output` mais antigo
continua com a chave truncada de 36 caracteres e **não deve ser usado** como
fonte de publicação. A reconstrução remota precisa ser feita a partir do código
da branch, em ambiente limpo, sem reaproveitar artefato local:

`node scripts/verificar-bundle-homolog.mjs .vercel/output` → 398 arquivos,
12 com homologação, 0 com produção, 1 chave publishable íntegra, 0 headers JWT
truncados.

## 6. Autorização do proprietário

Em 28/11/2026 o proprietário autorizou expressamente a **opção 1**: publicação
controlada da correção, exclusivamente em homologação, no alias fixo oficial,
com commit/push permitidos somente para esta correção. A opção 2 (rollback para
`dpl_FExuR8eCwnzEAJo7DzTNrFNbQj9v`) não foi escolhida.

Condições aceitas: checkpoint versionado, diff revisado e limitado à correção de
autenticação, build limpo sem reaproveitar `.output`, variáveis oficiais do
Preview, chave íntegra conferida pelo hash `1f2315807669`, zero chaves truncadas,
zero referências a produção, flag 0144 desligada no bundle, interrupção diante de
qualquer falha de proteção. A validação final do login é manual e compete ao
proprietário.

Não publicar em `https://erp-neia-salgados.vercel.app` e não alterar
`ruioyioynwwwiqbjznoa`.

## 8. Resolução das flags de build e checkpoint

O arquivo versionado `.env.production` contém as sete variáveis do cutover
aprovado (`VITE_FF_CRIACAO_ATOMICA=on`, `VITE_FF_CONSUMO_RESERVA=on`,
`VITE_FF_CANCELAMENTO_ATOMICO=on`, `VITE_FF_RESERVA_ATOMICA=off` e as três de
versão). As variáveis oficiais do Preview da branch `resgate-visual-h01-h07-codex`
**não definem** nenhuma dessas sete variáveis com valor divergente; portanto não
há conflito entre elas. O build limpo declara explicitamente os valores aprovados
do cutover e mantém `VITE_FF_PDV_CONTRATO_0144` ausente/desligada.

Checkpoint desta correção: `checkpoint-correcao-auth-alias-homolog-01`, aplicado
ao commit que contém somente as barreiras de autenticação e a documentação do
incidente. O trabalho local da Fase 1 (PDV atômico) permanece fora desse commit.

## 7. Estado da Fase 1

A correção de autenticação **não** implica aprovação da Fase 1. O trabalho local
do PDV atômico permanece separado e não publicado. A flag
`VITE_FF_PDV_CONTRATO_0144` continua ausente/desligada. Pendências de
reconciliação de histórico, permissões e validação funcional permanecem conforme
os relatórios anteriores.

## 9. Publicação executada

A correção foi publicada em 28/11/2026 no deployment
`dpl_9tG1oZ7SfD5MdzVm6E9a5FSv8RXv` e o alias fixo foi atualizado para esse
deployment. O bundle servido no alias foi conferido: chave íntegra com hash
`1f2315807669`, zero headers JWT truncados, zero referências a produção, flag
0144 desligada e `/auth/v1/settings` com `HTTP 200`. Ver detalhes e evidências em
[publicação da correção](publicacao-correcao-auth-alias-348fd86.md).

A confirmação manual do login pelo proprietário ainda está pendente. Nenhuma
outra etapa foi retomada.
