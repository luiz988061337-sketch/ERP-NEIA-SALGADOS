# Barreiras obrigatórias de publicação em homologação

Data: 28/11/2026

Após a [aprovação da recuperação](aprovacao-recuperacao-auth-2026-11-28.md),
nenhuma publicação em homologação pode seguir sem as quatro verificações abaixo.
Elas falham fechado e não imprimem valores de chave.

| Barreira | Implementação | O que exige |
| --- | --- | --- |
| Destino e ambiente | `scripts/proteger-build.mjs`, `scripts/ambiente-seguro.mjs` | `lflzlcqinarrcgncafol` na URL e no projeto, `NEIA_AMBIENTE=homologacao`, `VITE_DEMO_PREVIEW=0`, zero referência a produção |
| Chave pública | `scripts/proteger-build.mjs`, `vite.config.ts`, `scripts/verificar-bundle-homolog.mjs` | `sb_publishable_...` válida, igual em cliente/servidor, uma única chave no bundle e igual à oficial |
| Autenticação | `scripts/verificar-auth-publicacao.mjs` | `GET /auth/v1/settings` com `HTTP 200` (401 ou qualquer outro status bloqueia) |
| Flags | `scripts/verificar-flags-publicacao.mjs` | cutover aprovado (`on/on/on/off`, versão `1792429500000`, rótulo `cutover-2026-10-19-a1`) e `VITE_FF_PDV_CONTRATO_0144` desligada por padrão; exceção autorizada exige `NEIA_EXCECAO_0144=2026-11-28-autorizada` e a flag efetivamente `on` |

## Comando único de conferência

```bash
node scripts/verificar-publicacao-homolog.mjs \
  --env=.vercel/.env.preview.local --dir=.vercel/output/static
```

O arquivo `.vercel/.env.preview.local` deve ser obtido com
`vercel pull --environment=preview --git-branch=resgate-visual-h01-h07-codex`.
Ele é a autoridade das variáveis: heranças do terminal para `VITE_SUPABASE_*`
e `VITE_FF_*` são descartadas antes da verificação.

Sequência obrigatória antes de qualquer `vercel deploy`/`alias set`:

1. `npm run typecheck`;
2. suítes pertinentes de regressão;
3. build limpo, sem reaproveitar `.output` antigo;
4. comando único de conferência acima;
5. somente após todas as etapas `✔`, deploy no alias fixo oficial.

`npm run build:homolog` também executa as barreiras de destino, chave e flags
antes do `vite build`. A verificação de autenticação e a conferência final do
bundle são executadas pelo comando único porque dependem do ambiente baixado da
Vercel e do artefato já gerado.

## Testes das barreiras

| Comando | Cobertura |
| --- | --- |
| `npm run teste:seguranca` | destino, chave, build e bloqueio de produção |
| `npm run teste:verificar-bundle` | JWT truncado, formato inválido e divergência da chave oficial |
| `npm run verificar:flags` | cutover, 0144 desligada, demo e fail-closed |
| `npm run verificar:auth` | 200/401/500/falha de rede e configuração ausente |
